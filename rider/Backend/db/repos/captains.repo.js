const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { query, withTransaction } = require(path.resolve(__dirname, '../../../database/pgEngine'));

function mapCaptainRow(row, payouts = [], includePassword = false) {
    if (!row) return null;
    const hasLoc = row.last_ltd != null && row.last_lng != null;
    const obj = {
        _id: row.id,
        id: row.id,
        fullname: {
            firstname: row.firstname,
            lastname: row.lastname || '',
        },
        email: row.email,
        phone: row.phone || '',
        avatar: row.avatar || '',
        city: row.city || '',
        bio: row.bio || '',
        languages: Array.isArray(row.languages) ? row.languages : ['Hindi', 'English'],
        emergencyContact: row.emergency_contact || { name: '', relation: 'Family', phone: '' },
        payoutDetails: row.payout_details || { accountHolder: '', upiId: '', bankName: '', accountLast4: '', ifsc: '' },
        preferences: row.preferences || {},
        socketId: row.socket_id || null,
        status: row.status || 'inactive',
        rating: Number(row.rating || 0),
        trips: Number(row.trips || 0),
        withdrawnTotal: Number(row.withdrawn_total || 0),
        payouts: payouts.map((p) => ({
            id: p.id,
            amount: Number(p.amount),
            status: p.status,
            createdAt: p.created_at,
        })),
        documents: Array.isArray(row.documents) ? row.documents : [],
        vehicle: {
            model: row.vehicle_model || 'Standard Vehicle',
            color: row.vehicle_color,
            plate: row.vehicle_plate,
            capacity: Number(row.vehicle_capacity),
            vehicleType: row.vehicle_type,
        },
        location: hasLoc
            ? {
                  ltd: Number(row.last_ltd),
                  lng: Number(row.last_lng),
                  heading: Number(row.last_heading || 0),
                  accuracyM: row.last_accuracy_m ?? null,
                  updatedAt: row.last_location_at || null,
              }
            : null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
    if (includePassword) obj.password = row.password_hash;
    return obj;
}

async function getPayouts(captainId, client = null) {
    const q = client ? client.query.bind(client) : query;
    const res = await q(
        'SELECT id, amount, status, created_at FROM captain_payouts WHERE captain_id = $1 ORDER BY created_at DESC LIMIT 100',
        [captainId]
    );
    return res.rows;
}

function generateAuthToken(captainId) {
    return jwt.sign({ _id: String(captainId), role: 'captain' }, process.env.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: '24h',
    });
}

async function hashPassword(password) {
    return bcrypt.hash(password, 10);
}

async function comparePassword(plain, hash) {
    return bcrypt.compare(plain, hash);
}

async function findById(id, { includePassword = false, includePayouts = true } = {}) {
    if (!id) return null;
    const res = await query('SELECT * FROM captains WHERE id = $1', [id]);
    if (!res.rows[0]) return null;
    const payouts = includePayouts ? await getPayouts(id) : [];
    return mapCaptainRow(res.rows[0], payouts, includePassword);
}

async function findByEmail(email, { includePassword = false, includePayouts = true } = {}) {
    if (!email) return null;
    const res = await query('SELECT * FROM captains WHERE email = $1', [String(email).toLowerCase().trim()]);
    if (!res.rows[0]) return null;
    const payouts = includePayouts ? await getPayouts(res.rows[0].id) : [];
    return mapCaptainRow(res.rows[0], payouts, includePassword);
}

async function create({
    firstname,
    lastname = '',
    email,
    passwordHash,
    color,
    plate,
    capacity,
    vehicleType,
    model = 'Standard Vehicle',
    ltd = null,
    lng = null,
}) {
    const hasCoords =
        ltd != null &&
        lng != null &&
        Number.isFinite(Number(ltd)) &&
        Number.isFinite(Number(lng)) &&
        !(Number(ltd) === 0 && Number(lng) === 0);

    const res = await query(
        `INSERT INTO captains (
            firstname, lastname, email, password_hash,
            vehicle_model, vehicle_color, vehicle_plate, vehicle_capacity, vehicle_type,
            last_ltd, last_lng, last_location_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        RETURNING *`,
        [
            firstname.trim(),
            String(lastname || '').trim(),
            email.toLowerCase().trim(),
            passwordHash,
            model || 'Standard Vehicle',
            String(color).trim(),
            String(plate).toUpperCase().trim(),
            Number(capacity),
            vehicleType,
            hasCoords ? Number(ltd) : null,
            hasCoords ? Number(lng) : null,
            hasCoords ? new Date() : null,
        ]
    );
    return mapCaptainRow(res.rows[0], []);
}

async function updateProfile(captainId, fields) {
    return withTransaction(async (client) => {
        const cur = await client.query('SELECT * FROM captains WHERE id = $1 FOR UPDATE', [captainId]);
        if (!cur.rows[0]) return { notFound: true };
        const row = cur.rows[0];

        const nextEmail = fields.email !== undefined ? String(fields.email).toLowerCase().trim() : row.email;
        if (nextEmail !== row.email) {
            const dup = await client.query('SELECT 1 FROM captains WHERE email = $1 AND id <> $2', [
                nextEmail,
                captainId,
            ]);
            if (dup.rowCount > 0) return { conflictEmail: true };
        }

        const nextPrefs = { ...(row.preferences || {}) };
        if (fields.preferences && typeof fields.preferences === 'object') {
            for (const k of ['acceptCash', 'acceptRentals', 'acceptOutstation', 'nightShift', 'longTripsOnly', 'voiceAlerts']) {
                if (typeof fields.preferences[k] === 'boolean') nextPrefs[k] = fields.preferences[k];
            }
        }

        const v = fields.vehicle || {};
        const upd = await client.query(
            `UPDATE captains SET
                firstname=$1, lastname=$2, email=$3, phone=$4, avatar=$5, city=$6, bio=$7,
                languages=$8::jsonb, emergency_contact=$9::jsonb, payout_details=$10::jsonb, preferences=$11::jsonb,
                vehicle_model=$12, vehicle_color=$13, vehicle_plate=$14, vehicle_capacity=$15, vehicle_type=$16,
                updated_at=NOW()
             WHERE id=$17 RETURNING *`,
            [
                fields.fullname?.firstname !== undefined ? String(fields.fullname.firstname).trim() : row.firstname,
                typeof fields.fullname?.lastname === 'string' ? fields.fullname.lastname.trim() : row.lastname,
                nextEmail,
                fields.phone !== undefined ? String(fields.phone).trim().slice(0, 20) : row.phone,
                fields.avatar !== undefined ? String(fields.avatar) : row.avatar,
                fields.city !== undefined ? String(fields.city).trim().slice(0, 80) : row.city,
                fields.bio !== undefined ? String(fields.bio).trim().slice(0, 220) : row.bio,
                JSON.stringify(Array.isArray(fields.languages) ? fields.languages.map((l) => String(l || '').trim()).filter(Boolean).slice(0, 8) : row.languages),
                JSON.stringify(fields.emergencyContact || row.emergency_contact),
                JSON.stringify(fields.payoutDetails || row.payout_details),
                JSON.stringify(nextPrefs),
                v.model ? String(v.model).trim() : row.vehicle_model,
                v.color ? String(v.color).trim() : row.vehicle_color,
                v.plate ? String(v.plate).toUpperCase().trim() : row.vehicle_plate,
                v.capacity != null ? Number(v.capacity) : row.vehicle_capacity,
                v.vehicleType || row.vehicle_type,
                captainId,
            ]
        );
        const payouts = await getPayouts(captainId, client);
        return { captain: mapCaptainRow(upd.rows[0], payouts) };
    });
}

async function updateStatus(captainId, status) {
    const safeStatus = status === 'active' ? 'active' : 'inactive';
    const upd = await query(
        'UPDATE captains SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
        [safeStatus, captainId]
    );
    if (!upd.rows[0]) return null;
    const payouts = await getPayouts(captainId);
    return mapCaptainRow(upd.rows[0], payouts);
}

async function updateSocketId(captainId, socketId, { onlyIfCurrentSocket = null } = {}) {
    if (onlyIfCurrentSocket) {
        const res = await query(
            'UPDATE captains SET socket_id = $1 WHERE id = $2 AND socket_id = $3 RETURNING id',
            [socketId, captainId, onlyIfCurrentSocket]
        );
        return res.rowCount > 0;
    }
    await query('UPDATE captains SET socket_id = $1 WHERE id = $2', [socketId, captainId]);
    return true;
}

async function updateLastLocation(captainId, { ltd, lng, heading, accuracyM, updatedAt }) {
    await query(
        `UPDATE captains SET
            last_ltd = $1, last_lng = $2, last_heading = $3, last_accuracy_m = $4, last_location_at = $5
         WHERE id = $6`,
        [ltd, lng, heading, accuracyM, updatedAt, captainId]
    );
}

async function updateDocument(captainId, key, number) {
    return withTransaction(async (client) => {
        const cur = await client.query('SELECT * FROM captains WHERE id = $1 FOR UPDATE', [captainId]);
        if (!cur.rows[0]) return { notFound: true };
        const docs = Array.isArray(cur.rows[0].documents) ? [...cur.rows[0].documents] : [];
        const doc = docs.find((d) => d.key === key);
        if (!doc) return { docNotFound: true };
        doc.number = String(number).trim().toUpperCase();
        doc.status = 'verified';
        doc.updatedAt = new Date().toISOString();
        const upd = await client.query(
            'UPDATE captains SET documents = $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING *',
            [JSON.stringify(docs), captainId]
        );
        const payouts = await getPayouts(captainId, client);
        return { captain: mapCaptainRow(upd.rows[0], payouts) };
    });
}

async function changePassword(captainId, newHash) {
    await query('UPDATE captains SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
        newHash,
        captainId,
    ]);
}

async function requestPayout(captainId) {
    return withTransaction(async (client) => {
        // Row-level lock makes double-withdrawal mathematically impossible in PostgreSQL
        const cur = await client.query('SELECT * FROM captains WHERE id = $1 FOR UPDATE', [captainId]);
        if (!cur.rows[0]) return { notFound: true };

        const earningsRes = await client.query(
            `SELECT COALESCE(SUM(GREATEST(0, ROUND(fare * 0.85)::int + tip)), 0)::int AS total
             FROM rides WHERE captain_id = $1 AND status = 'completed'`,
            [captainId]
        );
        const totalEarnings = Number(earningsRes.rows[0].total || 0);
        const prevWithdrawn = Number(cur.rows[0].withdrawn_total || 0);
        const available = Math.max(0, totalEarnings - prevWithdrawn);
        if (available <= 0) return { empty: true };

        const payout = {
            id: `PO-${Date.now().toString().slice(-6)}`,
            amount: available,
            status: 'processed',
            createdAt: new Date(),
        };
        await client.query(
            `INSERT INTO captain_payouts (id, captain_id, amount, status, created_at)
             VALUES ($1, $2, $3, 'processed', $4)`,
            [payout.id, captainId, payout.amount, payout.createdAt]
        );
        const upd = await client.query(
            'UPDATE captains SET withdrawn_total = withdrawn_total + $1, updated_at = NOW() WHERE id = $2 RETURNING *',
            [available, captainId]
        );
        const payouts = await getPayouts(captainId, client);
        return { payout, captain: mapCaptainRow(upd.rows[0], payouts) };
    });
}

async function listActivePublic(limit = 20) {
    const res = await query(
        `SELECT id, firstname, vehicle_model, vehicle_color, vehicle_plate, vehicle_capacity, vehicle_type,
                last_ltd, last_lng, last_heading, last_accuracy_m, last_location_at, status, rating, updated_at
         FROM captains WHERE status = 'active' ORDER BY updated_at DESC LIMIT $1`,
        [limit]
    );
    return res.rows.map((r) => ({
        _id: r.id,
        fullname: { firstname: r.firstname },
        vehicle: {
            model: r.vehicle_model,
            color: r.vehicle_color,
            plate: r.vehicle_plate,
            capacity: Number(r.vehicle_capacity),
            vehicleType: r.vehicle_type,
        },
        location:
            r.last_ltd != null && r.last_lng != null
                ? {
                      ltd: Number(r.last_ltd),
                      lng: Number(r.last_lng),
                      heading: Number(r.last_heading || 0),
                      accuracyM: r.last_accuracy_m ?? null,
                      updatedAt: r.last_location_at,
                  }
                : null,
        status: r.status,
        rating: Number(r.rating || 0),
        updatedAt: r.updated_at,
    }));
}

async function count() {
    const res = await query('SELECT COUNT(*)::int AS c FROM captains');
    return res.rows[0].c;
}

module.exports = {
    mapCaptainRow,
    generateAuthToken,
    hashPassword,
    comparePassword,
    findById,
    findByEmail,
    create,
    updateProfile,
    updateStatus,
    updateSocketId,
    updateLastLocation,
    updateDocument,
    changePassword,
    requestPayout,
    listActivePublic,
    count,
};
