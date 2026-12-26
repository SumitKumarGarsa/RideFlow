// Permanent PostgreSQL Schema for RideFlow (System of Record: ACID, FKs, constraints)
// MongoDB handles real-time GPS streams, live chat messages, and unstructured audit logs.

const PG_SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    firstname VARCHAR(100) NOT NULL CHECK (char_length(firstname) >= 2),
    lastname VARCHAR(100) NOT NULL DEFAULT '',
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(30) NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    socket_id VARCHAR(120),
    rating NUMERIC(3,2) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
    wallet_balance INTEGER NOT NULL DEFAULT 0 CHECK (wallet_balance >= 0),
    pay_later_used INTEGER NOT NULL DEFAULT 0 CHECK (pay_later_used >= 0),
    pay_later_limit INTEGER NOT NULL DEFAULT 2000 CHECK (pay_later_limit >= 0),
    pass_active BOOLEAN NOT NULL DEFAULT FALSE,
    saved_places JSONB NOT NULL DEFAULT '[]'::jsonb,
    trusted_contacts JSONB NOT NULL DEFAULT '[]'::jsonb,
    preferences JSONB NOT NULL DEFAULT '{"quietRide":false,"acOn":true,"femalePreferred":false,"petFriendly":false,"rideInsurance":true,"pinAlwaysOn":true,"audioSafety":true,"nightCheckIn":true}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS captains (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    firstname VARCHAR(100) NOT NULL CHECK (char_length(firstname) >= 2),
    lastname VARCHAR(100) NOT NULL DEFAULT '',
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(30) NOT NULL DEFAULT '',
    avatar TEXT NOT NULL DEFAULT '',
    city VARCHAR(100) NOT NULL DEFAULT '',
    bio VARCHAR(240) NOT NULL DEFAULT '',
    languages JSONB NOT NULL DEFAULT '["Hindi","English"]'::jsonb,
    emergency_contact JSONB NOT NULL DEFAULT '{"name":"","relation":"Family","phone":""}'::jsonb,
    payout_details JSONB NOT NULL DEFAULT '{"accountHolder":"","upiId":"","bankName":"","accountLast4":"","ifsc":""}'::jsonb,
    preferences JSONB NOT NULL DEFAULT '{"acceptCash":true,"acceptRentals":true,"acceptOutstation":true,"nightShift":false,"longTripsOnly":false,"voiceAlerts":true}'::jsonb,
    password_hash TEXT NOT NULL,
    socket_id VARCHAR(120),
    status VARCHAR(20) NOT NULL DEFAULT 'inactive' CHECK (status IN ('active', 'inactive')),
    rating NUMERIC(3,2) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
    trips INTEGER NOT NULL DEFAULT 0 CHECK (trips >= 0),
    withdrawn_total INTEGER NOT NULL DEFAULT 0 CHECK (withdrawn_total >= 0),
    documents JSONB NOT NULL DEFAULT '[{"key":"dl","name":"Driving License (Commercial)","number":"","status":"pending"},{"key":"rc","name":"Vehicle Registration (RC)","number":"","status":"pending"},{"key":"insurance","name":"Comprehensive Insurance","number":"","status":"pending"},{"key":"puc","name":"Pollution Under Control (PUC)","number":"","status":"pending"},{"key":"bg","name":"Background Verification","number":"","status":"pending"}]'::jsonb,
    vehicle_model VARCHAR(120) NOT NULL DEFAULT 'Standard Vehicle',
    vehicle_color VARCHAR(60) NOT NULL CHECK (char_length(vehicle_color) >= 3),
    vehicle_plate VARCHAR(40) NOT NULL UNIQUE CHECK (char_length(vehicle_plate) >= 3),
    vehicle_capacity INTEGER NOT NULL CHECK (vehicle_capacity >= 1 AND vehicle_capacity <= 12),
    vehicle_type VARCHAR(20) NOT NULL CHECK (vehicle_type IN ('moto','motorcycle','auto','ev','go','car','premier','xl')),
    last_ltd DOUBLE PRECISION,
    last_lng DOUBLE PRECISION,
    last_heading DOUBLE PRECISION NOT NULL DEFAULT 0,
    last_accuracy_m INTEGER,
    last_location_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rides (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ride_code VARCHAR(32) UNIQUE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    captain_id UUID REFERENCES captains(id) ON DELETE SET NULL,
    category VARCHAR(20) NOT NULL DEFAULT 'daily' CHECK (category IN ('daily','rental','outstation')),
    rental_package_id VARCHAR(40),
    outstation_trip_type VARCHAR(20) CHECK (outstation_trip_type IN ('oneway','roundtrip') OR outstation_trip_type IS NULL),
    outstation_days INTEGER NOT NULL DEFAULT 1 CHECK (outstation_days >= 1 AND outstation_days <= 30),
    vehicle_type VARCHAR(20) NOT NULL DEFAULT 'go' CHECK (vehicle_type IN ('moto','auto','ev','go','car','premier','xl')),
    pickup TEXT NOT NULL,
    pickup_place JSONB,
    destination TEXT NOT NULL,
    destination_place JSONB,
    stops JSONB NOT NULL DEFAULT '[]'::jsonb,
    distance_m INTEGER NOT NULL DEFAULT 0 CHECK (distance_m >= 0),
    duration_s INTEGER NOT NULL DEFAULT 0 CHECK (duration_s >= 0),
    base_fare INTEGER NOT NULL DEFAULT 0,
    distance_fare INTEGER NOT NULL DEFAULT 0,
    time_fare INTEGER NOT NULL DEFAULT 0,
    stop_fee INTEGER NOT NULL DEFAULT 0,
    driver_allowance INTEGER NOT NULL DEFAULT 0,
    insurance_fee INTEGER NOT NULL DEFAULT 0,
    discount INTEGER NOT NULL DEFAULT 0,
    tip INTEGER NOT NULL DEFAULT 0 CHECK (tip >= 0),
    fare INTEGER NOT NULL CHECK (fare >= 0),
    promo_code VARCHAR(60) NOT NULL DEFAULT '',
    payment_method VARCHAR(20) NOT NULL DEFAULT 'upi' CHECK (payment_method IN ('upi','wallet','paylater','card','cash')),
    co2_saved_kg NUMERIC(6,2) NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    for_other JSONB,
    scheduled_at VARCHAR(100),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','scheduled','accepted','arrived','ongoing','completed','cancelled')),
    cancel_reason VARCHAR(240),
    cancelled_by VARCHAR(20) CHECK (cancelled_by IN ('rider','captain') OR cancelled_by IS NULL),
    reported_behavior BOOLEAN NOT NULL DEFAULT FALSE,
    rating INTEGER CHECK ((rating >= 1 AND rating <= 5) OR rating IS NULL),
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    rider_rating INTEGER CHECK ((rider_rating >= 1 AND rider_rating <= 5) OR rider_rating IS NULL),
    rider_review TEXT NOT NULL DEFAULT '',
    rider_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    payment_id VARCHAR(120),
    order_id VARCHAR(120),
    signature TEXT,
    otp VARCHAR(10) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
    id VARCHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ride_id UUID REFERENCES rides(id) ON DELETE SET NULL,
    tx_type VARCHAR(10) NOT NULL CHECK (tx_type IN ('credit','debit')),
    title VARCHAR(255) NOT NULL,
    date_label VARCHAR(80) NOT NULL,
    amount INTEGER NOT NULL CHECK (amount >= 0),
    method VARCHAR(60) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS captain_payouts (
    id VARCHAR(64) PRIMARY KEY,
    captain_id UUID NOT NULL REFERENCES captains(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL CHECK (amount > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'processed' CHECK (status IN ('processed','pending')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
    token_hash VARCHAR(64) PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_captains_status_type ON captains (status, vehicle_type);
CREATE INDEX IF NOT EXISTS idx_rides_user_created ON rides (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rides_captain_status ON rides (captain_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_rides_pending_type ON rides (status, vehicle_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user_created ON wallet_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_captain_payouts_captain_created ON captain_payouts (captain_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens (expires_at);
`;

async function ensurePgSchema(pool) {
    await pool.query(PG_SCHEMA_SQL);
    // Clean expired revoked tokens periodically on startup
    await pool.query('DELETE FROM revoked_tokens WHERE expires_at < NOW()').catch(() => {});
}

module.exports = {
    PG_SCHEMA_SQL,
    ensurePgSchema,
};
