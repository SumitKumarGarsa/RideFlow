const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const path = require('node:path');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'rideflow-security-test-secret-32chars!';
process.env.DB_CONNECT = '';
process.env.DATABASE_URL = '';
process.env.GOOGLE_MAPS_API = 'your_mock_key';

const app = require('../app');
const connectToDb = require('../db/db');
const { disconnectFromDb } = require('../db/db');
const { initializeSocket } = require('../socket');
const { io: ioClient } = require(path.resolve(__dirname, '../../frontend/node_modules/socket.io-client'));

let server;
let baseUrl;

async function req(method, urlPath, { token, headers = {}, rawBody, body } = {}) {
    const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers: {
            ...(rawBody !== undefined || body !== undefined ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...headers,
        },
        body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = {};
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        data = { raw: text };
    }
    return { status: res.status, data, headers: res.headers };
}

test.before(async () => {
    await connectToDb('memory');
    server = http.createServer(app);
    initializeSocket(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await disconnectFromDb();
});

test('1. Security headers, hidden X-Powered-By, zero path leakage on /health, strict CORS', async () => {
    const health = await req('GET', '/health');
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-powered-by'), null, 'X-Powered-By must be disabled');
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(health.headers.get('content-security-policy'), 'CSP header required');
    assert.equal(health.headers.get('referrer-policy'), 'no-referrer');

    const rawHealth = JSON.stringify(health.data);
    assert.equal(rawHealth.includes('pgdata'), false, 'must not leak local pgdata path');
    assert.equal(rawHealth.includes('mongodb://'), false, 'must not leak internal mongo URI');
    assert.equal(rawHealth.includes('5433'), false, 'must not leak internal PG port');

    const evilCors = await req('GET', '/health', {
        headers: { Origin: 'https://evil-attacker.example.com' },
    });
    assert.equal(evilCors.status, 403, 'disallowed Origin must be rejected');
    assert.notEqual(evilCors.headers.get('access-control-allow-origin'), '*');
});

test('2. Malformed JSON, oversized payload, SQLi, and NoSQLi safely blocked', async () => {
    const badJson = await req('POST', '/users/login', { rawBody: '{not-valid-json' });
    assert.equal(badJson.status, 400);
    assert.equal(String(badJson.data.message).includes('SyntaxError'), false);

    const bigBody = JSON.stringify({ note: 'A'.repeat(700 * 1024) });
    const tooBig = await req('POST', '/users/login', { rawBody: bigBody });
    assert.equal(tooBig.status, 413);

    // SQL injection & NoSQL object injection attempts
    const sqli = await req('POST', '/users/login', {
        body: { email: "' OR 1=1 --@x.com", password: "' OR '1'='1" },
    });
    assert.ok([400, 401].includes(sqli.status));

    const dropAttempt = await req('POST', '/users/login', {
        body: { email: "a@b.com'; DROP TABLE users; --", password: 'password123' },
    });
    assert.ok([400, 401].includes(dropAttempt.status));

    const nosqli = await req('POST', '/users/login', {
        body: { email: { $ne: null }, password: { $gt: '' } },
    });
    assert.equal(nosqli.status, 400);

    // Table still intact & healthy
    const healthAfter = await req('GET', '/health');
    assert.equal(healthAfter.data.postgres.connected, true);
    assert.equal(typeof healthAfter.data.postgres.counts.users, 'number');
});

test('3. JWT algorithm confusion, forged tokens, revocation, RBAC, IDOR, OTP lockout, mass assignment, SVG XSS & race payout', async () => {
    // Alg=none forged token
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const nonePayload = Buffer.from(JSON.stringify({ _id: crypto.randomUUID(), role: 'user' })).toString('base64url');
    const noneToken = `${noneHeader}.${nonePayload}.`;
    assert.equal((await req('GET', '/users/profile', { token: noneToken })).status, 401);

    // Wrong signing secret token
    const forgedToken = jwt.sign({ _id: crypto.randomUUID(), role: 'user' }, 'wrong-secret-key-1234567890');
    assert.equal((await req('GET', '/users/profile', { token: forgedToken })).status, 401);

    // HS512 (non-HS256) algorithm rejected
    const hs512Token = jwt.sign({ _id: crypto.randomUUID(), role: 'user' }, process.env.JWT_SECRET, { algorithm: 'HS512' });
    assert.equal((await req('GET', '/users/profile', { token: hs512Token })).status, 401);

    // Register Yatri A & B, Sarathi A & B (with mass-assignment attack fields!)
    const yA = await req('POST', '/users/register', {
        body: {
            fullname: { firstname: 'YatriA', lastname: 'Test' },
            email: 'yatri.a@sec.local',
            password: 'Password@123',
            walletBalance: 999999,
            payLaterLimit: 999999,
            rating: 5,
        },
    });
    assert.equal(yA.status, 201);
    assert.equal(yA.data.user.walletBalance, 0, 'mass assignment of walletBalance must be ignored');
    assert.equal(yA.data.user.payLaterLimit, 2000, 'mass assignment of payLaterLimit must be ignored');
    assert.equal(yA.data.user.rating, 0, 'mass assignment of rating must be ignored');
    assert.equal(yA.data.user.password, undefined);

    const yB = await req('POST', '/users/register', {
        body: { fullname: { firstname: 'YatriB' }, email: 'yatri.b@sec.local', password: 'Password@123' },
    });
    assert.equal(yB.status, 201);

    const sA = await req('POST', '/captains/register', {
        body: {
            fullname: { firstname: 'SarathiA' },
            email: 'sarathi.a@sec.local',
            password: 'Password@123',
            trips: 999,
            withdrawnTotal: 0,
            vehicle: { model: 'Dzire', color: 'White', plate: 'DL01SEC001', capacity: 4, vehicleType: 'go' },
        },
    });
    assert.equal(sA.status, 201);
    assert.equal(sA.data.captain.trips, 0, 'mass assignment of trips must be ignored');
    assert.equal(sA.data.captain.password, undefined);

    const sB = await req('POST', '/captains/register', {
        body: {
            fullname: { firstname: 'SarathiB' },
            email: 'sarathi.b@sec.local',
            password: 'Password@123',
            vehicle: { model: 'Swift', color: 'Black', plate: 'DL01SEC002', capacity: 4, vehicleType: 'go' },
        },
    });
    assert.equal(sB.status, 201);

    // SVG XSS avatar rejected & oversized avatar rejected
    const svgAvatar = await req('PATCH', '/captains/profile', {
        token: sA.data.token,
        body: { avatar: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+' },
    });
    assert.equal(svgAvatar.status, 400, 'SVG avatar XSS vector must be blocked');

    // Cross-role RBAC checks
    assert.equal((await req('GET', '/captains/profile', { token: yA.data.token })).status, 403);
    assert.equal((await req('GET', '/users/profile', { token: sA.data.token })).status, 403);
    assert.equal((await req('POST', '/rides/create', { token: sA.data.token, body: { pickup: 'CP', destination: 'IG', vehicleType: 'go' } })).status, 403);

    // Validation & business logic attacks on createRide / wallet / saved-places
    assert.equal((await req('POST', '/users/wallet/topup', { token: yA.data.token, body: { amount: -500 } })).status, 400);
    assert.equal((await req('POST', '/users/wallet/topup', { token: yA.data.token, body: { amount: 9999999 } })).status, 400);
    assert.equal((await req('PUT', '/users/saved-places', { token: yA.data.token, body: { savedPlaces: Array(25).fill({ id: '1', label: 'X', name: 'Y' }) } })).status, 400);
    assert.equal((await req('POST', '/rides/create', { token: yA.data.token, body: { pickup: 'CP', destination: 'IG', vehicleType: 'go', paymentMethod: 'free' } })).status, 400);
    assert.equal((await req('POST', '/rides/create', { token: yA.data.token, body: { pickup: 'CP', destination: 'IG', vehicleType: 'go', stops: [{}, {}, {}, {}] } })).status, 400);

    // Book ride as Yatri A (XSS payload in pickup name should safely persist as inert text & be escaped on map)
    const rideRes = await req('POST', '/rides/create', {
        token: yA.data.token,
        body: {
            pickup: '<img src=x onerror=alert(1)>',
            pickupPlace: { name: 'Connaught Place', coords: [28.6315, 77.2167] },
            destination: 'India Gate',
            destinationPlace: { name: 'India Gate', coords: [28.6129, 77.2295] },
            vehicleType: 'go',
            distanceKm: 0.05, // spoofed low distance!
            paymentMethod: 'upi',
        },
    });
    assert.equal(rideRes.status, 201);
    assert.ok(rideRes.data.distance >= 2000, 'spoofed distanceKm must be floored by straight-line haversine');
    const rideId = rideRes.data._id;
    const realOtp = rideRes.data.otp;
    assert.ok(/^\d{4}$/.test(realOtp));

    // Sarathi A accepts ride -> response MUST NOT leak OTP, Yatri email, or socketIds!
    const confirmRes = await req('POST', '/rides/confirm', { token: sA.data.token, body: { rideId } });
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.data.otp, undefined, 'OTP must never leak to Sarathi');
    assert.equal(confirmRes.data.user.email, undefined, 'Yatri email must not leak to Sarathi');
    assert.equal(confirmRes.data.user.socketId, undefined, 'socketId must not leak');

    // IDOR: Yatri B cannot cancel, message, SOS, or support ticket on Yatri A's ride
    assert.equal((await req('POST', '/rides/cancel', { token: yB.data.token, body: { rideId } })).status, 404);
    assert.equal((await req('POST', `/rides/${rideId}/message`, { token: yB.data.token, body: { text: 'hijack' } })).status, 403);
    assert.equal((await req('POST', `/rides/${rideId}/sos`, { token: yB.data.token, body: { note: 'fake' } })).status, 404);
    assert.equal((await req('POST', `/rides/${rideId}/support`, { token: yB.data.token, body: { message: 'fake' } })).status, 404);

    // IDOR: Sarathi B cannot arrive/start/end/cancel/message Sarathi A's ride
    assert.equal((await req('POST', '/rides/arrived', { token: sB.data.token, body: { rideId } })).status, 400);
    assert.equal((await req('POST', '/rides/start-ride', { token: sB.data.token, body: { rideId, otp: realOtp } })).status, 403);
    assert.equal((await req('POST', `/captains/message/${rideId}`, { token: sB.data.token, body: { text: 'hijack' } })).status, 403);

    // GET /rides/start-ride must be disabled (no OTP in URL query strings!)
    const getStart = await req('GET', `/rides/start-ride?rideId=${rideId}&otp=${realOtp}`, { token: sA.data.token });
    assert.equal(getStart.status, 404, 'GET /rides/start-ride must be disabled');

    // 4-digit OTP brute-force lockout: 5 wrong guesses lock out even the real OTP!
    const wrongOtp = realOtp === '0000' ? '1111' : '0000';
    for (let i = 0; i < 4; i++) {
        const bad = await req('POST', '/rides/start-ride', { token: sA.data.token, body: { rideId, otp: wrongOtp } });
        assert.equal(bad.status, 400);
    }
    const fifth = await req('POST', '/rides/start-ride', { token: sA.data.token, body: { rideId, otp: wrongOtp } });
    assert.equal(fifth.status, 429, '5th wrong OTP attempt must trigger lockout');
    const lockedEvenReal = await req('POST', '/rides/start-ride', { token: sA.data.token, body: { rideId, otp: realOtp } });
    assert.equal(lockedEvenReal.status, 429, 'valid OTP must stay blocked during lockout window');

    // Test double-payout race on a fresh completed ride (without OTP lockout)
    const ride2 = await req('POST', '/rides/create', {
        token: yA.data.token,
        body: { pickup: 'Connaught Place', destination: 'India Gate', vehicleType: 'go', distanceKm: 3.1, paymentMethod: 'upi' },
    });
    await req('POST', '/rides/confirm', { token: sA.data.token, body: { rideId: ride2.data._id } });
    await req('POST', '/rides/start-ride', { token: sA.data.token, body: { rideId: ride2.data._id, otp: ride2.data.otp } });
    const ended = await req('POST', '/rides/end-ride', { token: sA.data.token, body: { rideId: ride2.data._id } });
    assert.equal(ended.status, 200);
    assert.equal((await req('POST', '/rides/rate', { token: yA.data.token, body: { rideId: ride2.data._id, rating: 5, tip: -50 } })).status, 400);
    assert.equal((await req('POST', '/rides/rate', { token: yA.data.token, body: { rideId: ride2.data._id, rating: 5, tip: 99999 } })).status, 400);

    // Fire 3 concurrent withdrawal requests — PostgreSQL FOR UPDATE MUST allow exactly 1!
    const payoutResults = await Promise.all([
        req('POST', '/captains/payout', { token: sA.data.token }),
        req('POST', '/captains/payout', { token: sA.data.token }),
        req('POST', '/captains/payout', { token: sA.data.token }),
    ]);
    const okPayouts = payoutResults.filter((r) => r.status === 201);
    assert.equal(okPayouts.length, 1, `Expected exactly 1 concurrent payout to succeed, got ${okPayouts.length}`);

    // Logout revokes JWT for BOTH HTTP and Socket.IO!
    const logoutRes = await req('GET', '/users/logout', { token: yB.data.token });
    assert.equal(logoutRes.status, 200);
    assert.equal((await req('GET', '/users/profile', { token: yB.data.token })).status, 401);

    const revokedSocketErr = await new Promise((resolve, reject) => {
        const s = ioClient(baseUrl, { transports: ['websocket'], auth: { token: yB.data.token }, reconnection: false });
        const t = setTimeout(() => { s.disconnect(); reject(new Error('Revoked token must be rejected by Socket.IO')); }, 3000);
        s.once('connect', () => { clearTimeout(t); s.disconnect(); reject(new Error('Revoked token connected!')); });
        s.once('connect_error', (err) => { clearTimeout(t); s.disconnect(); resolve(err.message); });
    });
    assert.match(revokedSocketErr, /Unauthorized/i);

    // Public nearby endpoint never leaks PII
    const nearby = await req('GET', '/rides/captains-nearby');
    assert.equal(nearby.status, 200);
    for (const c of nearby.data.captains) {
        assert.equal(c.email, undefined);
        assert.equal(c.phone, undefined);
        assert.equal(c.documents, undefined);
        assert.equal(c.payouts, undefined);
        assert.equal(c.socketId, undefined);
    }
});

test('4. Credential brute-force rate limit triggers 429', async () => {
    let hit429 = false;
    for (let i = 0; i < 30; i++) {
        const r = await req('POST', '/users/login', {
            body: { email: 'brute@sec.local', password: `wrong-${i}` },
        });
        if (r.status === 429) {
            hit429 = true;
            break;
        }
    }
    assert.equal(hit429, true, 'Auth rate limiter must block brute-force logins with 429');
});
