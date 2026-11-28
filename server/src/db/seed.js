const db = require('./database');

const seedProviders = [
  {
    owner_name: 'Ravi Kumar',
    equipment_type: 'tractor',
    equipment_model: 'Mahindra 575 DI XP Plus',
    horsepower: '47 HP',
    hourly_rate: 650,
    rating: 4.9,
    distance_km: 1.2,
    location_zone: 'pune',
    phone_number: '+91-9876543210',
    is_available: 1
  },
  {
    owner_name: 'Suresh Patel',
    equipment_type: 'harvester',
    equipment_model: 'John Deere W70 Combine',
    horsepower: '100 HP',
    hourly_rate: 1850,
    rating: 4.8,
    distance_km: 2.4,
    location_zone: 'indore',
    phone_number: '+91-9876543211',
    is_available: 1
  },
  {
    owner_name: 'Ramesh Yadav',
    equipment_type: 'cultivator',
    equipment_model: 'Fieldking 9-Tyne Rigid',
    horsepower: '45 HP',
    hourly_rate: 500,
    rating: 4.7,
    distance_km: 1.8,
    location_zone: 'lucknow',
    phone_number: '+91-9876543212',
    is_available: 1
  },
  {
    owner_name: 'Manoj Sharma',
    equipment_type: 'tractor',
    equipment_model: 'Swaraj 744 FE',
    horsepower: '48 HP',
    hourly_rate: 620,
    rating: 4.8,
    distance_km: 2.1,
    location_zone: 'jaipur',
    phone_number: '+91-9876543213',
    is_available: 1
  },
  {
    owner_name: 'Anita Devi',
    equipment_type: 'tiller',
    equipment_model: 'VST Shakti Power Tiller',
    horsepower: '13 HP',
    hourly_rate: 400,
    rating: 4.9,
    distance_km: 0.9,
    location_zone: 'hyderabad',
    phone_number: '+91-9876543214',
    is_available: 1
  },
  {
    owner_name: 'Kiran Rao',
    equipment_type: 'tractor',
    equipment_model: 'Sonalika DI 50 Sikander',
    horsepower: '52 HP',
    hourly_rate: 700,
    rating: 4.6,
    distance_km: 3.1,
    location_zone: 'nagpur',
    phone_number: '+91-9876543215',
    is_available: 1
  },
  {
    owner_name: 'Gurpreet Singh',
    equipment_type: 'harvester',
    equipment_model: 'Kubota HarvesKing DC-68G',
    horsepower: '68 HP',
    hourly_rate: 1650,
    rating: 4.9,
    distance_km: 2.7,
    location_zone: 'karnal',
    phone_number: '+91-9876543216',
    is_available: 1
  }
];

const seedBookings = [
  {
    requested_equipment: 'tractor',
    timeframe: 'tomorrow morning',
    location: 'Pune',
    matched_provider_id: 1,
    status: 'confirmed'
  },
  {
    requested_equipment: 'harvester',
    timeframe: 'today evening',
    location: 'Indore',
    matched_provider_id: 2,
    status: 'confirmed'
  },
  {
    requested_equipment: 'cultivator',
    timeframe: 'next monday',
    location: 'Lucknow',
    matched_provider_id: 3,
    status: 'confirmed'
  }
];

function seed() {
  const insertProvider = db.prepare(`
    INSERT INTO providers (
      owner_name, equipment_type, equipment_model, horsepower,
      hourly_rate, rating, distance_km, location_zone, phone_number, is_available
    )
    VALUES (
      @owner_name, @equipment_type, @equipment_model, @horsepower,
      @hourly_rate, @rating, @distance_km, @location_zone, @phone_number, @is_available
    )
  `);

  const insertBooking = db.prepare(`
    INSERT INTO bookings (requested_equipment, timeframe, location, matched_provider_id, status)
    VALUES (@requested_equipment, @timeframe, @location, @matched_provider_id, @status)
  `);

  const existingProviders = db.prepare('SELECT count(*) as count FROM providers').get();

  if (existingProviders.count === 0) {
    const insertManyProviders = db.transaction((providers) => {
      for (const provider of providers) {
        insertProvider.run(provider);
      }
    });
    insertManyProviders(seedProviders);
    console.log(`Seeded ${seedProviders.length} providers.`);
  }

  const existingBookings = db.prepare('SELECT count(*) as count FROM bookings').get();
  if (existingBookings.count === 0) {
    const insertManyBookings = db.transaction((bookings) => {
      for (const booking of bookings) {
        insertBooking.run(booking);
      }
    });
    insertManyBookings(seedBookings);
    console.log(`Seeded ${seedBookings.length} initial bookings.`);
  }
}

if (require.main === module) {
  seed();
}

module.exports = { seed, seedProviders, seedBookings };
