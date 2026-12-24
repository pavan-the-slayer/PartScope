-- PartsScope Database Schema (SQLite / PostgreSQL compatible)
-- Never store IMEI, passwords, or personal files.

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    role TEXT DEFAULT 'technician',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------------------------------------------------------------------------
-- manufacturer_profiles
-- Reference specifications from manufacturers.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS manufacturer_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    manufacturer TEXT NOT NULL,
    reference_profile TEXT NOT NULL,          -- JSON blob of reference specs
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------------------------------------------------------------------------
-- device_models
-- Known device models and their expected component profiles.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS device_models (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    manufacturer TEXT NOT NULL,
    model TEXT NOT NULL,
    display_panel TEXT,                       -- expected panel identifier
    battery_model TEXT,                       -- expected battery model identifier
    expected_refresh_rates TEXT,              -- JSON array, e.g. [60, 90, 120]
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (manufacturer, model)
);

-- ---------------------------------------------------------------------------
-- devices
-- Detected/connected devices. serial_hash is a one-way hash only -- never raw serial/IMEI.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    serial_hash TEXT UNIQUE NOT NULL,
    manufacturer TEXT,
    model TEXT,
    android_version TEXT,
    build_number TEXT,
    screen_resolution TEXT,
    screen_density TEXT,
    battery_health TEXT,
    battery_level TEXT,
    battery_temperature TEXT,
    battery_voltage TEXT,
    cycle_count TEXT,
    status TEXT DEFAULT 'unknown',            -- connected, unauthorized, disconnected, unsupported
    first_seen TEXT,
    last_seen TEXT
);

-- ---------------------------------------------------------------------------
-- diagnostic_sessions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS diagnostic_sessions (
    session_id TEXT PRIMARY KEY,
    device_serial_hash TEXT NOT NULL,
    started_at TEXT NOT NULL,
    completed_at TEXT,
    overall_status TEXT,
    operating_mode TEXT NOT NULL,             -- 'real'
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (device_serial_hash) REFERENCES devices(serial_hash)
);

-- ---------------------------------------------------------------------------
-- diagnostic_results
-- Per-component results produced by the analysis engine.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS diagnostic_results (
    result_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    component TEXT NOT NULL,                  -- battery, display, touchscreen, speaker, ...
    status TEXT NOT NULL,                     -- Verified, Replacement Suspected, Mismatch Detected, Unable to Verify, Degraded
    confidence TEXT NOT NULL,                 -- High, Medium, Low, Unknown
    observed_value TEXT,
    expected_value TEXT,
    deviation TEXT,
    evidence_source TEXT,
    explanation TEXT,
    recorded_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES diagnostic_sessions(session_id)
);

-- ---------------------------------------------------------------------------
-- reference_measurements
-- Calibration / baseline measurements for comparisons.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reference_measurements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    component TEXT NOT NULL,
    measurement_type TEXT NOT NULL,
    min_value REAL,
    max_value REAL,
    typical_value REAL,
    unit TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------------------------------------------------------------------------
-- scan_cache (SQLite local cache / offline history)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scan_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cache_key TEXT UNIQUE NOT NULL,
    payload TEXT NOT NULL,                    -- JSON
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_devices_serial_hash ON devices(serial_hash);
CREATE INDEX IF NOT EXISTS idx_results_session ON diagnostic_results(session_id);
CREATE INDEX IF NOT EXISTS idx_sessions_device ON diagnostic_sessions(device_serial_hash);
CREATE INDEX IF NOT EXISTS idx_cache_key ON scan_cache(cache_key);

-- ---------------------------------------------------------------------------
-- phone_sessions
-- Tracks phone testing sessions paired with the laptop via QR code / pairing code.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS phone_sessions (
    pairing_code TEXT PRIMARY KEY,
    device_serial_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',       -- pending, active, completed, disconnected
    laptop_ws_sid TEXT,                           -- Socket.IO session ID for laptop
    phone_ws_sid TEXT,                            -- Socket.IO session ID for phone
    test_url TEXT,                                -- Full URL for phone to open
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT,
    FOREIGN KEY (device_serial_hash) REFERENCES devices(serial_hash)
);

CREATE INDEX IF NOT EXISTS idx_phone_sessions_device ON phone_sessions(device_serial_hash);
CREATE INDEX IF NOT EXISTS idx_phone_sessions_status ON phone_sessions(status);
