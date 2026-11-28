CREATE TABLE IF NOT EXISTS providers (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_name      TEXT    NOT NULL,
    equipment_type  TEXT    NOT NULL,
    equipment_model TEXT    NOT NULL DEFAULT 'Standard',
    horsepower      TEXT    NOT NULL DEFAULT '45 HP',
    hourly_rate     INTEGER NOT NULL DEFAULT 600,
    rating          REAL    NOT NULL DEFAULT 4.7,
    distance_km     REAL    NOT NULL DEFAULT 2.0,
    location_zone   TEXT    NOT NULL,
    phone_number    TEXT    NOT NULL,
    is_available    INTEGER NOT NULL DEFAULT 1,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookings (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    requested_equipment TEXT    NOT NULL,
    timeframe           TEXT    NOT NULL,
    location            TEXT    NOT NULL,
    acres               REAL,
    duration_minutes    INTEGER,
    specification       TEXT,
    estimated_cost      INTEGER,
    eta_minutes         INTEGER,
    matched_provider_id INTEGER,
    status              TEXT    NOT NULL DEFAULT 'confirmed',
    created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (matched_provider_id) REFERENCES providers(id)
);
