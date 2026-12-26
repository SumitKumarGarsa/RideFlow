const crypto = require('crypto');
const path = require('path');
const { query } = require(path.resolve(__dirname, '../../../database/pgEngine'));

function hashToken(token) {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
}

async function blacklist(token) {
    if (!token) return;
    await query(
        `INSERT INTO revoked_tokens (token_hash, expires_at)
         VALUES ($1, NOW() + INTERVAL '24 hours')
         ON CONFLICT (token_hash) DO NOTHING`,
        [hashToken(token)]
    );
}

async function isBlacklisted(token) {
    if (!token) return false;
    const res = await query(
        'SELECT 1 FROM revoked_tokens WHERE token_hash = $1 AND expires_at > NOW()',
        [hashToken(token)]
    );
    return res.rowCount > 0;
}

module.exports = { blacklist, isBlacklisted };
