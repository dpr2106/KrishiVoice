const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = process.env.DB_PATH || path.join(__dirname, '../../krishivoice.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const schemaPath = path.join(__dirname, 'schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');
db.exec(schema);

// Safe column migrations for existing databases
const providerCols = db.prepare(`PRAGMA table_info(providers)`).all().map((c) => c.name);
const providerMigrations = [
  ['equipment_model', "TEXT NOT NULL DEFAULT 'Standard'"],
  ['horsepower', "TEXT NOT NULL DEFAULT '45 HP'"],
  ['hourly_rate', 'INTEGER NOT NULL DEFAULT 600'],
  ['rating', 'REAL NOT NULL DEFAULT 4.7'],
  ['distance_km', 'REAL NOT NULL DEFAULT 2.0']
];
for (const [col, def] of providerMigrations) {
  if (!providerCols.includes(col)) {
    db.exec(`ALTER TABLE providers ADD COLUMN ${col} ${def}`);
  }
}

const bookingCols = db.prepare(`PRAGMA table_info(bookings)`).all().map((c) => c.name);
const bookingMigrations = [
  ['acres', 'REAL'],
  ['duration_minutes', 'INTEGER'],
  ['specification', 'TEXT'],
  ['estimated_cost', 'INTEGER'],
  ['eta_minutes', 'INTEGER']
];
for (const [col, def] of bookingMigrations) {
  if (!bookingCols.includes(col)) {
    db.exec(`ALTER TABLE bookings ADD COLUMN ${col} ${def}`);
  }
}

module.exports = db;
