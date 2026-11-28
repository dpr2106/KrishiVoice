const db = require('../db/database');

function findProvider(equipmentType, location) {
  if (!equipmentType || !location) return null;

  // 1. Cheapest compatible provider in the exact requested city/zone first
  const exactStmt = db.prepare(`
    SELECT id, owner_name, equipment_type, equipment_model, horsepower,
           hourly_rate, rating, distance_km, location_zone, phone_number, is_available
    FROM providers
    WHERE LOWER(equipment_type) = LOWER(?)
      AND LOWER(location_zone) = LOWER(?)
      AND is_available = 1
    ORDER BY hourly_rate ASC, distance_km ASC
    LIMIT 1
  `);

  const exactMatch = exactStmt.get(equipmentType.trim(), location.trim());
  if (exactMatch) return exactMatch;

  // 2. Pan-India fallback: cheapest compatible available partner for that equipment
  const regionalStmt = db.prepare(`
    SELECT id, owner_name, equipment_type, equipment_model, horsepower,
           hourly_rate, rating, distance_km, location_zone, phone_number, is_available
    FROM providers
    WHERE LOWER(equipment_type) = LOWER(?)
      AND is_available = 1
    ORDER BY hourly_rate ASC, distance_km ASC
    LIMIT 1
  `);

  return regionalStmt.get(equipmentType.trim()) || null;
}

/**
 * Analyze all compatible sellers for an equipment type & location, pick the cheapest
 * compatible vehicle, and prescribe duration + cost based on field area (acres) and crop.
 */
function analyzeBestDeal({
  equipmentType,
  location,
  acres = null,
  crop = null,
  customHours = null,
  customMinutes = null
}) {
  if (!equipmentType) return null;

  const allCompatible = db
    .prepare(
      `
    SELECT id, owner_name, equipment_type, equipment_model, horsepower,
           hourly_rate, rating, distance_km, location_zone, phone_number, is_available
    FROM providers
    WHERE LOWER(equipment_type) = LOWER(?)
      AND is_available = 1
    ORDER BY hourly_rate ASC, distance_km ASC
  `
    )
    .all(equipmentType.trim());

  if (allCompatible.length === 0) return null;

  const localSellers = location
    ? allCompatible.filter((p) => p.location_zone.toLowerCase() === location.trim().toLowerCase())
    : [];
  const pool = localSellers.length > 0 ? localSellers : allCompatible;
  const cheapest = pool[0];

  const hrsPerAcreMap = {
    cultivator: crop === 'paddy' || crop === 'dhaan' ? 1.5 : 1.25,
    tractor: crop === 'paddy' || crop === 'dhaan' ? 1.5 : 1.25,
    harvester: 1.0,
    tiller: 2.0,
    sprayer: 0.5
  };
  const ratePerAcre = hrsPerAcreMap[equipmentType.toLowerCase()] || 1.5;

  let prescribedMinutes = 120;
  if (customMinutes) {
    prescribedMinutes = Math.max(15, Math.round(Number(customMinutes)));
  } else if (customHours) {
    prescribedMinutes = Math.max(15, Math.round(Number(customHours) * 60));
  } else if (acres) {
    prescribedMinutes = Math.max(30, Math.round(acres * ratePerAcre * 60));
  }

  const prescribedHours = Number((prescribedMinutes / 60).toFixed(1));
  const estimatedCost = Math.max(100, Math.round((prescribedMinutes / 60) * cheapest.hourly_rate));
  const highestRate = Math.max(...allCompatible.map((p) => p.hourly_rate));
  const savings = Math.max(0, Math.round((highestRate - cheapest.hourly_rate) * (prescribedMinutes / 60)));

  return {
    cheapest,
    all_compatible: pool.slice(0, 3),
    sellers_analyzed: allCompatible.length,
    local_match: localSellers.length > 0,
    prescribed_minutes: prescribedMinutes,
    prescribed_hours: prescribedHours,
    estimated_cost: estimatedCost,
    savings_vs_highest: savings
  };
}

function getAllProviders({ equipment_type, location } = {}) {
  let query = `
    SELECT id, owner_name, equipment_type, equipment_model, horsepower,
           hourly_rate, rating, distance_km, location_zone, phone_number, is_available
    FROM providers
    WHERE 1=1
  `;
  const params = [];

  if (equipment_type && equipment_type !== 'all') {
    query += ' AND LOWER(equipment_type) = LOWER(?)';
    params.push(equipment_type.trim());
  }
  if (location && location !== 'all') {
    query += ' AND LOWER(location_zone) = LOWER(?)';
    params.push(location.trim());
  }

  query += ' ORDER BY distance_km ASC';
  return db.prepare(query).all(...params);
}

function findProviderByPhone(phoneNumber) {
  if (!phoneNumber) return null;
  const normalized = phoneNumber.replace(/[\s-]/g, '');
  const providers = db.prepare('SELECT * FROM providers').all();
  return (
    providers.find((p) => p.phone_number.replace(/[\s-]/g, '') === normalized) ||
    null
  );
}

function findProviderById(id) {
  return db.prepare('SELECT * FROM providers WHERE id = ?').get(id) || null;
}

function addProvider({
  owner_name,
  equipment_type,
  equipment_model,
  horsepower,
  hourly_rate,
  location_zone,
  phone_number
}) {
  const stmt = db.prepare(`
    INSERT INTO providers (
      owner_name, equipment_type, equipment_model, horsepower,
      hourly_rate, rating, distance_km, location_zone, phone_number, is_available
    )
    VALUES (?, ?, ?, ?, ?, 4.9, 1.2, ?, ?, 1)
  `);

  const info = stmt.run(
    owner_name.trim(),
    equipment_type.trim().toLowerCase(),
    (equipment_model || 'Standard Model').trim(),
    (horsepower || '45 HP').trim(),
    Number(hourly_rate) || 600,
    location_zone.trim().toLowerCase(),
    phone_number.trim()
  );

  return db.prepare('SELECT * FROM providers WHERE id = ?').get(info.lastInsertRowid);
}

function getAvailableLocationsForEquipment(equipmentType) {
  if (!equipmentType) return [];

  const stmt = db.prepare(`
    SELECT DISTINCT location_zone
    FROM providers
    WHERE LOWER(equipment_type) = LOWER(?)
      AND is_available = 1
  `);

  return stmt.all(equipmentType.trim()).map((row) =>
    row.location_zone.charAt(0).toUpperCase() + row.location_zone.slice(1)
  );
}

function createBooking({
  equipment_type,
  timeframe,
  location,
  acres = null,
  duration_minutes = null,
  specification = null,
  estimated_cost = null,
  provider_id
}) {
  const insert = db.prepare(`
    INSERT INTO bookings (
      requested_equipment, timeframe, location, acres, duration_minutes, specification, estimated_cost, matched_provider_id, status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')
  `);

  const info = insert.run(
    equipment_type.toLowerCase(),
    timeframe.toLowerCase(),
    location,
    acres,
    duration_minutes,
    specification,
    estimated_cost,
    provider_id
  );

  return getBookingById(info.lastInsertRowid);
}

function getBookingById(id) {
  return (
    db
      .prepare(
        `
      SELECT
        b.id,
        b.requested_equipment AS equipment_type,
        b.timeframe,
        b.location,
        b.acres,
        b.duration_minutes,
        b.specification,
        b.estimated_cost,
        b.eta_minutes,
        b.matched_provider_id,
        b.status,
        b.created_at,
        p.owner_name,
        p.phone_number,
        p.equipment_model,
        p.hourly_rate
      FROM bookings b
      LEFT JOIN providers p ON b.matched_provider_id = p.id
      WHERE b.id = ?
    `
      )
      .get(id) || null
  );
}

function getRecentBookings(limit = 15) {
  return db
    .prepare(
      `
    SELECT
      b.id,
      b.requested_equipment AS equipment_type,
      b.timeframe,
      b.location,
      b.acres,
      b.duration_minutes,
      b.specification,
      b.estimated_cost,
      b.eta_minutes,
      b.matched_provider_id,
      b.status,
      b.created_at,
      p.owner_name,
      p.phone_number,
      p.equipment_model,
      p.hourly_rate
    FROM bookings b
    LEFT JOIN providers p ON b.matched_provider_id = p.id
    ORDER BY b.id DESC
    LIMIT ?
  `
    )
    .all(limit);
}

function getPartnerRequests(providerId) {
  return db
    .prepare(
      `
    SELECT
      b.id,
      b.requested_equipment AS equipment_type,
      b.timeframe,
      b.location,
      b.acres,
      b.duration_minutes,
      b.specification,
      b.estimated_cost,
      b.eta_minutes,
      b.matched_provider_id,
      b.status,
      b.created_at
    FROM bookings b
    WHERE b.matched_provider_id = ?
    ORDER BY b.id DESC
    LIMIT 25
  `
    )
    .all(providerId);
}

function updateBookingStatus(id, status, etaMinutes = null) {
  const allowed = new Set(['confirmed', 'accepted', 'completed', 'cancelled']);
  if (!allowed.has(status)) return null;

  const stmt = db.prepare(`
    UPDATE bookings
    SET status = ?, eta_minutes = COALESCE(?, eta_minutes)
    WHERE id = ?
  `);
  const info = stmt.run(status, etaMinutes, id);
  if (info.changes === 0) return null;
  return getBookingById(id);
}

function cancelBooking(id) {
  return Boolean(updateBookingStatus(id, 'cancelled'));
}

module.exports = {
  findProvider,
  analyzeBestDeal,
  getAllProviders,
  findProviderByPhone,
  findProviderById,
  addProvider,
  getAvailableLocationsForEquipment,
  createBooking,
  getBookingById,
  getRecentBookings,
  getPartnerRequests,
  updateBookingStatus,
  cancelBooking
};
