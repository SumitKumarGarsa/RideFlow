const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { query, withTransaction } = require(path.resolve(__dirname, '../../../database/pgEngine'));

function formatDateLabel() {
    return new Date().toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function mapUserRow(row, transactions = [], includePassword = false) {
    if (!row) return null;
    const obj = {
        _id: row.id,
        id: row.id,
        fullname: {
            firstname: row.firstname,
            lastname: row.lastname || '',
        },
        email: row.email,
        phone: row.phone || '',
        socketId: row.socket_id || null,
        rating: Number(row.rating || 0),
        walletBalance: Number(row.wallet_balance || 0),
        payLaterUsed: Number(row.pay_later_used || 0),
        payLaterLimit: Number(row.pay_later_limit || 2000),
        passActive: Boolean(row.pass_active),
        savedPlaces: Array.isArray(row.saved_places) ? row.saved_places : [],
        trustedContacts: Array.isArray(row.trusted_contacts) ? row.trusted_contacts : [],
        preferences: row.preferences || {},
        transactions: transactions.map((t) => ({
            id: t.id,
            type: t.tx_type,
            title: t.title,
            date: t.date_label,
            amount: Number(t.amount),
            method: t.method,
        })),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
    if (includePassword) obj.password = row.password_hash;
    return obj;
}

async function getTransactions(userId, client = null) {
    const q = client ? client.query.bind(client) : query;
    const res = await q(
        'SELECT id, tx_type, title, date_label, amount, method FROM wallet_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100',
        [userId]
    );
    return res.rows;
}

function generateAuthToken(userId) {
    return jwt.sign({ _id: String(userId), role: 'user' }, process.env.JWT_SECRET, {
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

async function findById(id, { includePassword = false, includeTx = true } = {}) {
    if (!id) return null;
    const res = await query('SELECT * FROM users WHERE id = $1', [id]);
    if (!res.rows[0]) return null;
    const txs = includeTx ? await getTransactions(id) : [];
    return mapUserRow(res.rows[0], txs, includePassword);
}

async function findByEmail(email, { includePassword = false, includeTx = true } = {}) {
    if (!email) return null;
    const res = await query('SELECT * FROM users WHERE email = $1', [String(email).toLowerCase().trim()]);
    if (!res.rows[0]) return null;
    const txs = includeTx ? await getTransactions(res.rows[0].id) : [];
    return mapUserRow(res.rows[0], txs, includePassword);
}

async function create({ firstname, lastname = '', email, passwordHash, phone = '' }) {
    const res = await query(
        `INSERT INTO users (firstname, lastname, email, password_hash, phone)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [firstname.trim(), String(lastname || '').trim(), email.toLowerCase().trim(), passwordHash, String(phone || '').trim()]
    );
    return mapUserRow(res.rows[0], []);
}

async function updateProfile(userId, { firstname, lastname, email, phone }) {
    return withTransaction(async (client) => {
        const cur = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!cur.rows[0]) return { notFound: true };
        const row = cur.rows[0];
        const nextFirst = firstname !== undefined ? String(firstname).trim() : row.firstname;
        const nextLast = lastname !== undefined ? String(lastname).trim() : row.lastname;
        const nextEmail = email !== undefined ? String(email).toLowerCase().trim() : row.email;
        const nextPhone = phone !== undefined ? String(phone).trim().slice(0, 20) : row.phone;

        if (nextEmail !== row.email) {
            const dup = await client.query('SELECT 1 FROM users WHERE email = $1 AND id <> $2', [nextEmail, userId]);
            if (dup.rowCount > 0) return { conflictEmail: true };
        }
        const upd = await client.query(
            `UPDATE users SET firstname=$1, lastname=$2, email=$3, phone=$4, updated_at=NOW()
             WHERE id=$5 RETURNING *`,
            [nextFirst, nextLast, nextEmail, nextPhone, userId]
        );
        const txs = await getTransactions(userId, client);
        return { user: mapUserRow(upd.rows[0], txs) };
    });
}

async function topUpWallet(userId, amount, method = 'UPI') {
    const safeAmt = Math.round(amount);
    return withTransaction(async (client) => {
        const upd = await client.query(
            `UPDATE users SET wallet_balance = wallet_balance + $1, updated_at = NOW()
             WHERE id = $2 RETURNING *`,
            [safeAmt, userId]
        );
        if (!upd.rows[0]) return null;
        await client.query(
            `INSERT INTO wallet_transactions (id, user_id, tx_type, title, date_label, amount, method)
             VALUES ($1, $2, 'credit', 'Wallet top-up via UPI', $3, $4, $5)`,
            [`tx-${Date.now()}-${Math.floor(Math.random() * 999)}`, userId, formatDateLabel(), safeAmt, method]
        );
        const txs = await getTransactions(userId, client);
        return mapUserRow(upd.rows[0], txs);
    });
}

async function settlePayLater(userId) {
    return withTransaction(async (client) => {
        const cur = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!cur.rows[0]) return null;
        const used = Number(cur.rows[0].pay_later_used || 0);
        if (used <= 0) {
            const txs = await getTransactions(userId, client);
            return mapUserRow(cur.rows[0], txs);
        }
        const upd = await client.query(
            `UPDATE users SET pay_later_used = 0, updated_at = NOW()
             WHERE id = $1 RETURNING *`,
            [userId]
        );
        await client.query(
            `INSERT INTO wallet_transactions (id, user_id, tx_type, title, date_label, amount, method)
             VALUES ($1, $2, 'credit', 'PayLater bill settled via UPI', $3, $4, 'UPI')`,
            [`tx-${Date.now()}-${Math.floor(Math.random() * 999)}`, userId, formatDateLabel(), used]
        );
        const txs = await getTransactions(userId, client);
        return mapUserRow(upd.rows[0], txs);
    });
}

async function togglePass(userId, active) {
    return withTransaction(async (client) => {
        const cur = await client.query('SELECT pass_active FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!cur.rows[0]) return null;
        const next = typeof active === 'boolean' ? active : !cur.rows[0].pass_active;
        const upd = await client.query(
            'UPDATE users SET pass_active = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
            [next, userId]
        );
        const txs = await getTransactions(userId, client);
        return mapUserRow(upd.rows[0], txs);
    });
}

async function updateSavedPlaces(userId, savedPlaces) {
    const upd = await query(
        'UPDATE users SET saved_places = $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING *',
        [JSON.stringify(savedPlaces), userId]
    );
    if (!upd.rows[0]) return null;
    const txs = await getTransactions(userId);
    return mapUserRow(upd.rows[0], txs);
}

async function updateTrustedContacts(userId, trustedContacts) {
    const upd = await query(
        'UPDATE users SET trusted_contacts = $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING *',
        [JSON.stringify(trustedContacts), userId]
    );
    if (!upd.rows[0]) return null;
    const txs = await getTransactions(userId);
    return mapUserRow(upd.rows[0], txs);
}

async function updatePreferences(userId, updates) {
    return withTransaction(async (client) => {
        const cur = await client.query('SELECT preferences FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!cur.rows[0]) return null;
        const allowed = [
            'quietRide',
            'acOn',
            'femalePreferred',
            'petFriendly',
            'rideInsurance',
            'pinAlwaysOn',
            'audioSafety',
            'nightCheckIn',
        ];
        const next = { ...(cur.rows[0].preferences || {}) };
        for (const key of allowed) {
            if (typeof updates[key] === 'boolean') next[key] = updates[key];
        }
        const upd = await client.query(
            'UPDATE users SET preferences = $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING *',
            [JSON.stringify(next), userId]
        );
        const txs = await getTransactions(userId, client);
        return mapUserRow(upd.rows[0], txs);
    });
}

async function updateSocketId(userId, socketId, { onlyIfCurrentSocket = null } = {}) {
    if (onlyIfCurrentSocket) {
        await query('UPDATE users SET socket_id = $1 WHERE id = $2 AND socket_id = $3', [
            socketId,
            userId,
            onlyIfCurrentSocket,
        ]);
    } else {
        await query('UPDATE users SET socket_id = $1 WHERE id = $2', [socketId, userId]);
    }
}

async function count() {
    const res = await query('SELECT COUNT(*)::int AS c FROM users');
    return res.rows[0].c;
}

module.exports = {
    mapUserRow,
    formatDateLabel,
    generateAuthToken,
    hashPassword,
    comparePassword,
    findById,
    findByEmail,
    create,
    updateProfile,
    topUpWallet,
    settlePayLater,
    togglePass,
    updateSavedPlaces,
    updateTrustedContacts,
    updatePreferences,
    updateSocketId,
    count,
};
