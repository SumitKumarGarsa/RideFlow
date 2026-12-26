const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'rideflow-test-secret-key-min-32-chars';
process.env.DB_CONNECT = ''; // force in-memory MongoDB for isolated tests
process.env.GOOGLE_MAPS_API = 'your_mock_key';

const app = require('../app');
const connectToDb = require('../db/db');
const { disconnectFromDb } = require('../db/db');

let server;
let baseUrl;

async function req(method, path, { token, cookie, body } = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
}

test.before(async () => {
    await connectToDb('memory', { skipSeed: true });
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await disconnectFromDb();
});

test('health endpoint responds ok with hybrid PostgreSQL + MongoDB', async () => {
    const res = await req('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
    assert.equal(res.data.architecture, 'hybrid-postgres-mongodb');
    assert.equal(res.data.postgres.connected, true);
    assert.equal(res.data.mongodb.connected, true);
});

test('auth, security, wallet, paylater, and full non-auto-completing ride lifecycle', async () => {
    // 1. Register rider
    const regUser = await req('POST', '/users/register', {
        body: {
            fullname: { firstname: 'Anurag', lastname: 'Verma' },
            email: 'anurag.test@rideflow.in',
            password: 'password123',
        },
    });
    assert.equal(regUser.status, 201);
    assert.ok(regUser.data.token);
    assert.equal(regUser.data.user.password, undefined, 'password must never be leaked on register');
    const riderToken = regUser.data.token;

    // 2. Duplicate email rejected
    const dupUser = await req('POST', '/users/register', {
        body: {
            fullname: { firstname: 'Anurag' },
            email: 'ANURAG.TEST@rideflow.in',
            password: 'password123',
        },
    });
    assert.equal(dupUser.status, 400);

    // 3. Login rider (password must NOT leak)
    const loginUser = await req('POST', '/users/login', {
        body: { email: 'anurag.test@rideflow.in', password: 'password123' },
    });
    assert.equal(loginUser.status, 200);
    assert.equal(loginUser.data.user.password, undefined, 'password must never be leaked on login');

    // 4. Register two captains
    const regCap1 = await req('POST', '/captains/register', {
        body: {
            fullname: { firstname: 'Rajesh', lastname: 'Sharma' },
            email: 'rajesh.cap@rideflow.in',
            password: 'password123',
            vehicle: { model: 'WagonR', color: 'Silver', plate: 'DL01AB1111', capacity: 4, vehicleType: 'go' },
        },
    });
    assert.equal(regCap1.status, 201);
    assert.equal(regCap1.data.captain.password, undefined);
    const cap1Token = regCap1.data.token;

    const regCap2 = await req('POST', '/captains/register', {
        body: {
            fullname: { firstname: 'Vikram', lastname: 'Singh' },
            email: 'vikram.cap@rideflow.in',
            password: 'password123',
            vehicle: { model: 'Dzire', color: 'White', plate: 'DL02CD2222', capacity: 4, vehicleType: 'premier' },
        },
    });
    assert.equal(regCap2.status, 201);
    const cap2Token = regCap2.data.token;

    // 5. Role isolation
    const badRole = await req('GET', '/captains/profile', { token: riderToken });
    assert.equal(badRole.status, 403);

    // 6. Rider profile edit (persists in MongoDB, validates email) + wallet top-up
    const badProfileEmail = await req('PATCH', '/users/profile', {
        token: riderToken,
        body: { email: 'not-an-email' },
    });
    assert.equal(badProfileEmail.status, 400);

    const riderEdit = await req('PATCH', '/users/profile', {
        token: riderToken,
        body: { fullname: { firstname: 'Anurag', lastname: 'K.' }, phone: '+91 98765 43210' },
    });
    assert.equal(riderEdit.status, 200);
    assert.equal(riderEdit.data.user.fullname.lastname, 'K.');
    assert.equal(riderEdit.data.user.phone, '+91 98765 43210');

    const capEdit = await req('PATCH', '/captains/profile', {
        token: cap1Token,
        body: {
            fullname: { firstname: 'Rajesh', lastname: 'Verma' },
            phone: '+91 90000 11111',
            city: 'Jaipur',
            bio: 'Safe and punctual city rides',
            languages: ['Hindi', 'English'],
            emergencyContact: { name: 'Suresh Verma', relation: 'Brother', phone: '+91 90000 22222' },
            payoutDetails: { accountHolder: 'Rajesh Verma', upiId: 'rajesh@upi', bankName: 'HDFC Bank', accountLast4: '4321', ifsc: 'HDFC0001234' },
            preferences: { acceptCash: true, nightShift: true },
        },
    });
    assert.equal(capEdit.status, 200);
    assert.equal(capEdit.data.captain.fullname.lastname, 'Verma');
    assert.equal(capEdit.data.captain.phone, '+91 90000 11111');
    assert.equal(capEdit.data.captain.city, 'Jaipur');
    assert.equal(capEdit.data.captain.payoutDetails.upiId, 'rajesh@upi');
    assert.equal(capEdit.data.captain.emergencyContact.name, 'Suresh Verma');
    assert.equal(capEdit.data.captain.preferences.nightShift, true);

    const badUpi = await req('PATCH', '/captains/profile', {
        token: cap1Token,
        body: { payoutDetails: { upiId: 'invalid-upi' } },
    });
    assert.equal(badUpi.status, 400);

    const badPwd = await req('POST', '/captains/change-password', {
        token: cap1Token,
        body: { currentPassword: 'wrongpassword', newPassword: 'newpassword123' },
    });
    assert.equal(badPwd.status, 401);

    const chgPwd = await req('POST', '/captains/change-password', {
        token: cap1Token,
        body: { currentPassword: 'password123', newPassword: 'newpassword123' },
    });
    assert.equal(chgPwd.status, 200);

    const loginNewPwd = await req('POST', '/captains/login', {
        body: { email: 'rajesh.cap@rideflow.in', password: 'newpassword123' },
    });
    assert.equal(loginNewPwd.status, 200);

    const topup = await req('POST', '/users/wallet/topup', {
        token: riderToken,
        body: { amount: 200 },
    });
    assert.equal(topup.status, 200);
    assert.equal(topup.data.user.walletBalance, 200);
    assert.equal(topup.data.user.savedPlaces.length, 0, 'new riders must start with zero dummy saved places');
    assert.equal(topup.data.user.trustedContacts.length, 0, 'new riders must start with zero dummy contacts');

    // 7. Create Daily ride paid via PayLater with ₹1 insurance & RIDEFIRST promo
    const createRide = await req('POST', '/rides/create', {
        token: riderToken,
        body: {
            pickup: 'Connaught Place',
            destination: 'DLF CyberHub',
            category: 'daily',
            vehicleType: 'go',
            distanceKm: 18,
            insuranceFee: 1,
            promoCode: 'RIDEFIRST',
            paymentMethod: 'paylater',
            note: 'Near Gate 2',
        },
    });
    assert.equal(createRide.status, 201);
    assert.equal(createRide.data.status, 'pending');
    assert.ok(createRide.data.otp, 'owning rider receives start OTP');
    assert.equal(createRide.data.insuranceFee, 1);
    assert.equal(createRide.data.discount, 60);
    const rideId = createRide.data._id;
    const otp = createRide.data.otp;

    // 8. Active ride stays strictly pending (never auto-completes!)
    const activeCheck = await req('GET', '/rides/active', { token: riderToken });
    assert.equal(activeCheck.status, 200);
    assert.equal(activeCheck.data.ride.status, 'pending');

    // 9. Captain 1 accepts atomically; Captain 2 gets 409 conflict
    const accept1 = await req('POST', '/rides/confirm', { token: cap1Token, body: { rideId } });
    assert.equal(accept1.status, 200);
    assert.equal(accept1.data.status, 'accepted');
    assert.equal(accept1.data.otp, undefined, 'captain must not receive OTP on confirm');

    const accept2 = await req('POST', '/rides/confirm', { token: cap2Token, body: { rideId } });
    assert.equal(accept2.status, 409);

    // 10. Captain marks arrived
    const arrived = await req('POST', '/rides/arrived', { token: cap1Token, body: { rideId } });
    assert.equal(arrived.status, 200);
    assert.equal(arrived.data.status, 'arrived');

    // 11. Wrong OTP rejected & wrong captain rejected
    const badOtp = await req('POST', '/rides/start-ride', { token: cap1Token, body: { rideId, otp: '0000' } });
    assert.equal(badOtp.status, 400);

    const badCap = await req('POST', '/rides/start-ride', { token: cap2Token, body: { rideId, otp } });
    assert.equal(badCap.status, 403);

    // 12. Right OTP starts ride -> status ongoing
    const started = await req('POST', '/rides/start-ride', { token: cap1Token, body: { rideId, otp } });
    assert.equal(started.status, 200);
    assert.equal(started.data.status, 'ongoing');

    // 13. Chat message persists
    const chat = await req('POST', `/rides/${rideId}/message`, {
        token: riderToken,
        body: { text: 'I am near Gate 2' },
    });
    assert.equal(chat.status, 201);
    assert.equal(chat.data.msg.sender, 'rider');

    // 14. End ride -> completed & charges PayLater
    const ended = await req('POST', '/rides/end-ride', { token: cap1Token, body: { rideId } });
    assert.equal(ended.status, 200);
    assert.equal(ended.data.status, 'completed');

    const profAfter = await req('GET', '/users/profile', { token: riderToken });
    assert.equal(profAfter.data.user.payLaterUsed, createRide.data.fare);

    // 15. Settle PayLater
    const settle = await req('POST', '/users/paylater/settle', { token: riderToken });
    assert.equal(settle.status, 200);
    assert.equal(settle.data.user.payLaterUsed, 0);

    // 16. Rate ride (tip stays separate from fare so Sarathi earnings never double-count tip)
    const rated = await req('POST', '/rides/rate', {
        token: riderToken,
        body: { rideId, rating: 5, tip: 20, tags: ['Smooth driving'] },
    });
    assert.equal(rated.status, 200);
    assert.equal(rated.data.ride.rating, 5);
    assert.equal(rated.data.ride.tip, 20);
    assert.equal(rated.data.ride.fare, createRide.data.fare);

    // 16b. Spoofed tiny distanceKm cannot underprice real straight-line coordinates
    const tampered = await req('POST', '/rides/create', {
        token: riderToken,
        body: {
            pickup: 'Connaught Place',
            pickupPlace: { name: 'Connaught Place', coords: [28.6315, 77.2167] },
            destination: 'India Gate',
            destinationPlace: { name: 'India Gate', coords: [28.6129, 77.2295] },
            vehicleType: 'go',
            distanceKm: 0.1,
            paymentMethod: 'upi',
        },
    });
    assert.equal(tampered.status, 201);
    assert.ok(tampered.data.distance >= 2000, `Expected straight-line floor >= 2000m, got ${tampered.data.distance}`);
    await req('POST', '/rides/cancel', {
        token: riderToken,
        body: { rideId: tampered.data._id, reason: 'Cleanup' },
    });

    // 17. Rental & cancel flow
    const rental = await req('POST', '/rides/create', {
        token: riderToken,
        body: {
            pickup: 'Hauz Khas',
            destination: 'Rental · 4 hrs / 40 km',
            category: 'rental',
            rentalPackageId: '4h-40',
            vehicleType: 'premier',
            paymentMethod: 'upi',
        },
    });
    assert.equal(rental.status, 201);
    assert.equal(rental.data.category, 'rental');
    assert.equal(rental.data.status, 'pending');

    const cancelled = await req('POST', '/rides/cancel', {
        token: riderToken,
        body: { rideId: rental.data._id, reason: 'Changed plan' },
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.ride.status, 'cancelled');

    // 18. SOS, Support ticket, Captain earnings/payout/documents/message, and dev routes removed
    const sos = await req('POST', `/rides/${rideId}/sos`, {
        token: riderToken,
        body: { note: 'Test SOS alert' },
    });
    assert.equal(sos.status, 201);
    assert.equal(sos.data.count, 1);

    const ticket = await req('POST', `/rides/${rideId}/support`, {
        token: riderToken,
        body: { message: 'Left my umbrella' },
    });
    assert.equal(ticket.status, 201);
    assert.equal(ticket.data.ticket.status, 'open');

    const capMsg = await req('POST', `/captains/message/${rideId}`, {
        token: cap1Token,
        body: { text: 'Reached gate' },
    });
    assert.equal(capMsg.status, 201);
    assert.equal(capMsg.data.msg.sender, 'captain');

    const capStatus = await req('PATCH', '/captains/status', {
        token: cap1Token,
        body: { status: 'active' },
    });
    assert.equal(capStatus.status, 200);
    assert.equal(capStatus.data.captain.status, 'active');

    const capPending = await req('GET', '/captains/pending-rides?all=true', { token: cap1Token });
    assert.equal(capPending.status, 200);

    const capActive = await req('GET', '/captains/active-ride', { token: cap1Token });
    assert.equal(capActive.status, 200);
    assert.equal(capActive.data.ride, null);

    const capEarnings = await req('GET', '/captains/earnings', { token: cap1Token });
    assert.equal(capEarnings.status, 200);
    assert.equal(
        capEarnings.data.summary.totalEarnings,
        Math.round(createRide.data.fare * 0.85) + 20
    );
    assert.ok(capEarnings.data.summary.availableBalance > 0);

    const capPayout = await req('POST', '/captains/payout', { token: cap1Token });
    assert.equal(capPayout.status, 201);
    assert.equal(capPayout.data.payout.status, 'processed');

    const capEarningsAfter = await req('GET', '/captains/earnings', { token: cap1Token });
    assert.equal(capEarningsAfter.data.summary.availableBalance, 0);

    const capDocs = await req('PATCH', '/captains/documents', {
        token: cap1Token,
        body: { key: 'dl', number: 'DL01-2026-9988' },
    });
    assert.equal(capDocs.status, 200);
    const dlDoc = capDocs.data.captain.documents.find((d) => d.key === 'dl');
    assert.equal(dlDoc.status, 'verified');
    assert.equal(dlDoc.number, 'DL01-2026-9988');

    const devAssignGone = await req('POST', '/rides/dev/assign-captain', {
        token: riderToken,
        body: { rideId },
    });
    assert.equal(devAssignGone.status, 404, 'dev shortcut route must be removed');

    // 18b. Regression checks: Bearer beats shared-host cookie, ownership, duplicate plate 409, invalid ObjectId 400, double end-ride & wallet underflow
    const bearerOverCookie = await req('GET', '/users/profile', {
        token: riderToken,
        cookie: `token=${cap1Token}`,
    });
    assert.equal(bearerOverCookie.status, 200, 'explicit Bearer token must override shared-host cookie');

    const badChatCap = await req('POST', `/captains/message/${rideId}`, {
        token: cap2Token,
        body: { text: 'Unauthorized message' },
    });
    assert.equal(badChatCap.status, 403, 'other captain must not post messages to unassigned ride');

    const badRideIdSos = await req('POST', '/rides/not-a-valid-id/sos', {
        token: riderToken,
        body: { note: 'bad id' },
    });
    assert.equal(badRideIdSos.status, 400, 'invalid mongo id must return 400, not 500');

    const dupPlate = await req('POST', '/captains/register', {
        body: {
            fullname: { firstname: 'Dup', lastname: 'Driver' },
            email: 'dup.plate@rideflow.in',
            password: 'password123',
            vehicle: { model: 'Dzire', color: 'White', plate: 'DL01AB1111', capacity: 4, vehicleType: 'go' },
        },
    });
    assert.equal(dupPlate.status, 409, 'duplicate plate must return 409 Conflict');

    const walletOverdraw = await req('POST', '/rides/create', {
        token: riderToken,
        body: {
            pickup: 'Connaught Place',
            destination: 'Agra Taj Mahal',
            category: 'outstation',
            outstationTripType: 'roundtrip',
            outstationDays: 3,
            vehicleType: 'xl',
            distanceKm: 230,
            paymentMethod: 'wallet',
        },
    });
    assert.equal(walletOverdraw.status, 400, 'wallet payment exceeding balance must be rejected');

    const doubleEnd = await req('POST', '/rides/end-ride', { token: cap1Token, body: { rideId } });
    assert.equal(doubleEnd.status, 400, 'completed ride cannot be ended twice');

    const doublePayout = await req('POST', '/captains/payout', { token: cap1Token });
    assert.equal(doublePayout.status, 400, 'zero balance payout must be rejected');

    // 18c. Captain reviews passenger (updates ride + rider average rating in MongoDB) & captain-cancel with behavior flag
    const wrongCapRate = await req('POST', '/rides/rate-rider', {
        token: cap2Token,
        body: { rideId, rating: 1, review: 'Unauthorized review' },
    });
    assert.equal(wrongCapRate.status, 404, 'unassigned captain cannot review passenger');

    const capRate = await req('POST', '/rides/rate-rider', {
        token: cap1Token,
        body: { rideId, rating: 4, review: 'Polite passenger, slightly late', tags: ['Polite & respectful', 'Late arrival'] },
    });
    assert.equal(capRate.status, 200);
    assert.equal(capRate.data.ride.riderRating, 4);
    assert.equal(capRate.data.updatedRiderRating, 4);

    const riderAfterRate = await req('GET', '/users/profile', { token: riderToken });
    assert.equal(riderAfterRate.data.user.rating, 4, 'rider average rating must persist on user document');

    const rudeRide = await req('POST', '/rides/create', {
        token: riderToken,
        body: {
            pickup: 'Connaught Place',
            destination: 'India Gate',
            category: 'daily',
            vehicleType: 'go',
            distanceKm: 3.1,
            paymentMethod: 'upi',
        },
    });
    await req('POST', '/rides/confirm', { token: cap1Token, body: { rideId: rudeRide.data._id } });
    const capCancel = await req('POST', '/rides/captain-cancel', {
        token: cap1Token,
        body: {
            rideId: rudeRide.data._id,
            reason: 'Passenger was rude / abusive',
            review: 'Shouted at pickup gate',
            reportedBehavior: true,
        },
    });
    assert.equal(capCancel.status, 200);
    assert.equal(capCancel.data.ride.status, 'cancelled');
    assert.equal(capCancel.data.ride.cancelledBy, 'captain');
    assert.equal(capCancel.data.ride.reportedBehavior, true);

    // 19. Logout revokes token
    const logout = await req('GET', '/users/logout', { token: riderToken });
    assert.equal(logout.status, 200);
    const revoked = await req('GET', '/users/profile', { token: riderToken });
    assert.equal(revoked.status, 401);
});

test('JWT-authenticated Socket.IO broadcasts GPS, rejects unauth sockets, relays WebRTC call signals, and emits captain-disconnected', async () => {
    const { initializeSocket, broadcastCaptainLocation } = require('../socket');
    const ioClient = require('../../frontend/node_modules/socket.io-client');
    initializeSocket(server);

    const cfg = await req('GET', '/maps/config');
    assert.equal(cfg.status, 200);
    assert.equal(cfg.data.socketAuth, 'jwt');
    assert.equal(cfg.data.callingMode, 'webrtc');

    const regRider = await req('POST', '/users/register', {
        body: {
            fullname: { firstname: 'Live', lastname: 'Rider' },
            email: 'live.rider@rideflow.in',
            password: 'password123',
        },
    });
    const regCap = await req('POST', '/captains/register', {
        body: {
            fullname: { firstname: 'Live', lastname: 'Captain' },
            email: 'live.cap@rideflow.in',
            password: 'password123',
            vehicle: { model: 'Dzire', color: 'White', plate: 'DL09LV9999', capacity: 4, vehicleType: 'go' },
        },
    });
    const regOutsider = await req('POST', '/users/register', {
        body: {
            fullname: { firstname: 'Out', lastname: 'Sider' },
            email: 'outsider@rideflow.in',
            password: 'password123',
        },
    });
    const capId = regCap.data.captain._id;

    // Driving route endpoint returns real OSRM or graceful curved fallback
    const routeRes = await req('GET', '/maps/route?fromLat=28.6315&fromLng=77.2167&toLat=28.6129&toLng=77.2295', {
        token: regRider.data.token,
    });
    assert.equal(routeRes.status, 200);
    assert.ok(Array.isArray(routeRes.data.path) && routeRes.data.path.length >= 2);
    assert.ok(['google', 'osrm', 'fallback'].includes(routeRes.data.provider));

    // Unauthenticated socket MUST be rejected by JWT handshake middleware
    const unauthErr = await new Promise((resolve, reject) => {
        const s = ioClient(baseUrl, { transports: ['websocket'], reconnection: false });
        const t = setTimeout(() => { s.disconnect(); reject(new Error('Expected unauth socket rejection')); }, 3000);
        s.once('connect', () => { clearTimeout(t); s.disconnect(); reject(new Error('Unauth socket must not connect')); });
        s.once('connect_error', (err) => { clearTimeout(t); s.disconnect(); resolve(err.message); });
    });
    assert.match(unauthErr, /Unauthorized/i);

    const regMotoCap = await req('POST', '/captains/register', {
        body: {
            fullname: { firstname: 'Moto', lastname: 'Rider' },
            email: 'moto.only@rideflow.in',
            password: 'password123',
            vehicle: { model: 'Splendor', color: 'Black', plate: 'DL05MT5555', capacity: 1, vehicleType: 'moto' },
        },
    });
    // Explicitly go Online (syncPresence must NOT force offline captains online!)
    await req('PATCH', '/captains/status', { token: regMotoCap.data.token, body: { status: 'active' } });
    await req('PATCH', '/captains/status', { token: regCap.data.token, body: { status: 'active' } });

    // Public nearby-captains endpoint must NOT leak sensitive private fields
    const nearbyPub = await req('GET', '/rides/captains-nearby');
    assert.equal(nearbyPub.status, 200);
    assert.ok(nearbyPub.data.captains.length >= 2);
    for (const c of nearbyPub.data.captains) {
        assert.equal(c.email, undefined, 'nearby captains must not leak email');
        assert.equal(c.documents, undefined, 'nearby captains must not leak documents');
        assert.equal(c.payouts, undefined, 'nearby captains must not leak payouts');
        assert.equal(c.socketId, undefined, 'nearby captains must not leak socketId');
    }

    // Reverse geocoding endpoint validation
    const badReverse = await req('GET', '/maps/reverse?lat=999&lng=77.2', { token: regRider.data.token });
    assert.equal(badReverse.status, 400);

    const motoSocket = ioClient(baseUrl, { transports: ['websocket'], auth: { token: regMotoCap.data.token } });
    const goPreviewSocket = ioClient(baseUrl, { transports: ['websocket'], auth: { token: regCap.data.token } });
    await Promise.all([
        new Promise((resolve) => motoSocket.on('connect', resolve)),
        new Promise((resolve) => goPreviewSocket.on('connect', resolve)),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 150));

    let motoGotCarRide = false;
    motoSocket.on('new-ride', () => {
        motoGotCarRide = true;
    });
    const goNotifiedPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Expected GO captain to receive new-ride')), 3000);
        goPreviewSocket.once('new-ride', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });

    const rideRes = await req('POST', '/rides/create', {
        token: regRider.data.token,
        body: {
            pickup: 'Connaught Place',
            pickupPlace: { name: 'Connaught Place', coords: [28.6315, 77.2167] },
            destination: 'India Gate',
            destinationPlace: { name: 'India Gate', coords: [28.6129, 77.2295] },
            category: 'daily',
            vehicleType: 'go',
            distanceKm: 3.1,
            paymentMethod: 'upi',
        },
    });
    const rideId = rideRes.data._id;

    const goNotified = await goNotifiedPromise;
    assert.equal(String(goNotified._id), String(rideId));
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(motoGotCarRide, false, 'moto captain must NOT receive car (go) ride notification');

    const motoPending = await req('GET', '/captains/pending-rides?all=true', { token: regMotoCap.data.token });
    assert.equal(motoPending.status, 200);
    assert.equal(motoPending.data.rides.length, 0, 'moto captain must NOT see pending go rides even with ?all=true');

    const motoAcceptWrong = await req('POST', '/rides/confirm', { token: regMotoCap.data.token, body: { rideId } });
    assert.equal(motoAcceptWrong.status, 403, 'moto captain must be blocked from accepting a car (go) ride');

    motoSocket.disconnect();
    goPreviewSocket.disconnect();

    await req('POST', '/rides/confirm', { token: regCap.data.token, body: { rideId } });

    const riderSocket = ioClient(baseUrl, { transports: ['websocket'], auth: { token: regRider.data.token } });
    const riderSocketTab2 = ioClient(baseUrl, { transports: ['websocket'], auth: { token: regRider.data.token } });
    const capSocket = ioClient(baseUrl, { transports: ['websocket'], auth: { token: regCap.data.token } });
    const outsiderSocket = ioClient(baseUrl, { transports: ['websocket'], auth: { token: regOutsider.data.token } });
    await Promise.all([
        new Promise((resolve) => riderSocket.on('connect', resolve)),
        new Promise((resolve) => riderSocketTab2.on('connect', resolve)),
        new Promise((resolve) => capSocket.on('connect', resolve)),
        new Promise((resolve) => outsiderSocket.on('connect', resolve)),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 150));

    // 1. Live GPS relay hits ALL open tabs/devices of the assigned rider simultaneously
    const receivedPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for captain-location-update')), 3000);
        riderSocket.once('captain-location-update', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });
    const receivedTab2Promise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for tab2 captain-location-update')), 3000);
        riderSocketTab2.once('captain-location-update', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });

    const movedPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for captain-moved')), 3000);
        outsiderSocket.once('captain-moved', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });

    await broadcastCaptainLocation({
        captainId: capId,
        ltd: 28.635,
        lng: 77.219,
        progress: 0.4,
    });

    const [gps, gps2, moved] = await Promise.all([receivedPromise, receivedTab2Promise, movedPromise]);
    assert.equal(gps2.location.ltd, 28.635, 'second rider tab/device must also receive live GPS');
    assert.equal(moved.captainId, capId, 'connected riders must also receive live fleet captain-moved event');
    riderSocketTab2.disconnect();
    assert.equal(gps.rideId, rideId);
    assert.equal(gps.captainId, capId);
    assert.equal(gps.location.ltd, 28.635);
    assert.equal(gps.location.lng, 77.219);
    assert.equal(gps.progress, 0.4);
    assert.ok(gps.distanceKm > 0);
    assert.ok(typeof gps.distanceM === 'number' && gps.distanceM > 0);
    assert.ok(typeof gps.heading === 'number');

    // 1b. HTTP PATCH /captains/location fallback validation, role guard, and socket fanout
    const badHttpGps = await req('PATCH', '/captains/location', {
        token: regCap.data.token,
        body: { location: { ltd: 999, lng: 77.22 } },
    });
    assert.equal(badHttpGps.status, 400, 'out-of-range latitude must return 400');

    const nullIslandGps = await req('PATCH', '/captains/location', {
        token: regCap.data.token,
        body: { location: { ltd: 0, lng: 0 } },
    });
    assert.equal(nullIslandGps.status, 400, 'Null Island (0,0) coordinates must return 400');

    const riderHttpGps = await req('PATCH', '/captains/location', {
        token: regRider.data.token,
        body: { location: { ltd: 28.63, lng: 77.22 } },
    });
    assert.equal(riderHttpGps.status, 403, 'rider must not call captain location endpoint');

    const httpGpsEvtPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for HTTP-relayed captain-location-update')), 3000);
        riderSocket.once('captain-location-update', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });
    const httpGpsRes = await req('PATCH', '/captains/location', {
        token: regCap.data.token,
        body: { location: { ltd: 28.633, lng: 77.218 }, accuracy: 8 },
    });
    assert.equal(httpGpsRes.status, 200);
    assert.equal(httpGpsRes.data.ok, true);
    const httpGpsEvt = await httpGpsEvtPromise;
    assert.equal(httpGpsEvt.location.ltd, 28.633);
    assert.equal(httpGpsEvt.accuracyM, 8);
    assert.ok(typeof httpGpsEvt.distanceM === 'number');

    // 2. Outsider cannot inject WebRTC call offer into someone else's ride
    const callErrPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for call:error')), 3000);
        outsiderSocket.once('call:error', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });
    outsiderSocket.emit('call:offer', { rideId, sdp: { type: 'offer', sdp: 'fake' } });
    const callErr = await callErrPromise;
    assert.match(callErr.message, /Not authorized/i);

    // 3. Real participant WebRTC offer -> answer -> hangup signalling
    const incomingPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for call:incoming')), 3000);
        capSocket.once('call:incoming', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });
    riderSocket.emit('call:offer', { rideId, sdp: { type: 'offer', sdp: 'v=0' } });
    const incoming = await incomingPromise;
    assert.equal(incoming.rideId, rideId);
    assert.equal(incoming.fromRole, 'rider');

    const answeredPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for call:answered')), 3000);
        riderSocket.once('call:answered', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });
    capSocket.emit('call:answer', { rideId, sdp: { type: 'answer', sdp: 'v=0' } });
    const answered = await answeredPromise;
    assert.equal(answered.fromRole, 'captain');

    const recPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for call:recording-state')), 3000);
        capSocket.once('call:recording-state', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });
    riderSocket.emit('call:recording-state', { rideId, recording: true });
    const recEvt = await recPromise;
    assert.equal(recEvt.recording, true);
    assert.equal(recEvt.fromRole, 'rider');

    const endedPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for call:ended')), 3000);
        capSocket.once('call:ended', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });
    riderSocket.emit('call:hangup', { rideId });
    const ended = await endedPromise;
    assert.equal(ended.fromRole, 'rider');

    // 4. Disconnect captain socket -> rider receives captain-disconnected
    const disconnectPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for captain-disconnected')), 3000);
        riderSocket.once('captain-disconnected', (payload) => {
            clearTimeout(timeout);
            resolve(payload);
        });
    });
    capSocket.disconnect();
    const disconnected = await disconnectPromise;
    assert.equal(disconnected.captainId, capId);

    riderSocket.disconnect();
    outsiderSocket.disconnect();
});
