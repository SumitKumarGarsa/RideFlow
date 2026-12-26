const path = require('path');
const { query, withTransaction } = require(path.resolve(__dirname, '../../../database/pgEngine'));
const { formatDateLabel } = require('./users.repo');

function mapRideRow(row, { includeOtp = false, messages = [] } = {}) {
    if (!row) return null;
    const obj = {
        _id: row.id,
        id: row.id,
        rideCode: row.ride_code,
        user: row.user_firstname
            ? {
                  _id: row.user_id,
                  fullname: { firstname: row.user_firstname, lastname: row.user_lastname || '' },
                  email: row.user_email,
                  phone: row.user_phone || '',
                  rating: Number(row.user_rating || 0),
                  socketId: row.user_socket_id || null,
              }
            : row.user_id,
        captain: row.captain_id
            ? row.cap_firstname
                ? {
                      _id: row.captain_id,
                      fullname: { firstname: row.cap_firstname, lastname: row.cap_lastname || '' },
                      phone: row.cap_phone || '',
                      avatar: row.cap_avatar || '',
                      rating: Number(row.cap_rating || 0),
                      trips: Number(row.cap_trips || 0),
                      socketId: row.cap_socket_id || null,
                      status: row.cap_status || 'inactive',
                      vehicle: {
                          model: row.cap_vehicle_model,
                          color: row.cap_vehicle_color,
                          plate: row.cap_vehicle_plate,
                          capacity: Number(row.cap_vehicle_capacity),
                          vehicleType: row.cap_vehicle_type,
                      },
                      location:
                          row.cap_last_ltd != null && row.cap_last_lng != null
                              ? {
                                    ltd: Number(row.cap_last_ltd),
                                    lng: Number(row.cap_last_lng),
                                    heading: Number(row.cap_last_heading || 0),
                                    accuracyM: row.cap_last_accuracy_m ?? null,
                                    updatedAt: row.cap_last_location_at || null,
                                }
                              : null,
                  }
                : row.captain_id
            : null,
        category: row.category,
        rentalPackageId: row.rental_package_id,
        outstationTripType: row.outstation_trip_type,
        outstationDays: Number(row.outstation_days || 1),
        vehicleType: row.vehicle_type,
        pickup: row.pickup,
        pickupPlace: row.pickup_place,
        destination: row.destination,
        destinationPlace: row.destination_place,
        stops: Array.isArray(row.stops) ? row.stops : [],
        distance: Number(row.distance_m || 0),
        duration: Number(row.duration_s || 0),
        baseFare: Number(row.base_fare || 0),
        distanceFare: Number(row.distance_fare || 0),
        timeFare: Number(row.time_fare || 0),
        stopFee: Number(row.stop_fee || 0),
        driverAllowance: Number(row.driver_allowance || 0),
        insuranceFee: Number(row.insurance_fee || 0),
        discount: Number(row.discount || 0),
        tip: Number(row.tip || 0),
        fare: Number(row.fare || 0),
        promoCode: row.promo_code || '',
        paymentMethod: row.payment_method,
        co2SavedKg: Number(row.co2_saved_kg || 0),
        note: row.note || '',
        forOther: row.for_other || null,
        scheduledAt: row.scheduled_at,
        status: row.status,
        cancelReason: row.cancel_reason,
        cancelledBy: row.cancelled_by,
        reportedBehavior: Boolean(row.reported_behavior),
        rating: row.rating != null ? Number(row.rating) : null,
        tags: Array.isArray(row.tags) ? row.tags : [],
        riderRating: row.rider_rating != null ? Number(row.rider_rating) : null,
        riderReview: row.rider_review || '',
        riderTags: Array.isArray(row.rider_tags) ? row.rider_tags : [],
        chatMessages: messages,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
    if (includeOtp) obj.otp = row.otp;
    return obj;
}

const RIDE_JOIN_SQL = `
SELECT r.*,
       u.firstname AS user_firstname, u.lastname AS user_lastname, u.email AS user_email,
       u.phone AS user_phone, u.rating AS user_rating, u.socket_id AS user_socket_id,
       c.firstname AS cap_firstname, c.lastname AS cap_lastname, c.phone AS cap_phone,
       c.avatar AS cap_avatar, c.rating AS cap_rating, c.trips AS cap_trips,
       c.socket_id AS cap_socket_id, c.status AS cap_status,
       c.vehicle_model AS cap_vehicle_model, c.vehicle_color AS cap_vehicle_color,
       c.vehicle_plate AS cap_vehicle_plate, c.vehicle_capacity AS cap_vehicle_capacity,
       c.vehicle_type AS cap_vehicle_type,
       c.last_ltd AS cap_last_ltd, c.last_lng AS cap_last_lng,
       c.last_heading AS cap_last_heading, c.last_accuracy_m AS cap_last_accuracy_m,
       c.last_location_at AS cap_last_location_at
FROM rides r
LEFT JOIN users u ON u.id = r.user_id
LEFT JOIN captains c ON c.id = r.captain_id
`;

async function findById(id, { includeOtp = false, client = null } = {}) {
    if (!id) return null;
    const q = client ? client.query.bind(client) : query;
    const res = await q(`${RIDE_JOIN_SQL} WHERE r.id = $1`, [id]);
    return res.rows[0] ? mapRideRow(res.rows[0], { includeOtp }) : null;
}

async function create(data) {
    const res = await query(
        `INSERT INTO rides (
            ride_code, user_id, category, rental_package_id, outstation_trip_type, outstation_days,
            vehicle_type, pickup, pickup_place, destination, destination_place, stops,
            distance_m, duration_s, base_fare, distance_fare, time_fare, stop_fee,
            driver_allowance, insurance_fee, discount, fare, promo_code, payment_method,
            co2_saved_kg, note, for_other, scheduled_at, status, otp
        ) VALUES (
            $1,$2,$3,$4,$5,$6,
            $7,$8,$9::jsonb,$10,$11::jsonb,$12::jsonb,
            $13,$14,$15,$16,$17,$18,
            $19,$20,$21,$22,$23,$24,
            $25,$26,$27::jsonb,$28,$29,$30
        ) RETURNING id`,
        [
            data.rideCode,
            data.user,
            data.category,
            data.rentalPackageId,
            data.outstationTripType,
            data.outstationDays,
            data.vehicleType,
            data.pickup,
            JSON.stringify(data.pickupPlace),
            data.destination,
            JSON.stringify(data.destinationPlace),
            JSON.stringify(data.stops || []),
            data.distance,
            data.duration,
            data.baseFare,
            data.distanceFare,
            data.timeFare,
            data.stopFee,
            data.driverAllowance,
            data.insuranceFee,
            data.discount,
            data.fare,
            data.promoCode || '',
            data.paymentMethod,
            data.co2SavedKg,
            data.note || '',
            data.forOther ? JSON.stringify(data.forOther) : null,
            data.scheduledAt || null,
            data.status,
            data.otp,
        ]
    );
    return findById(res.rows[0].id, { includeOtp: true });
}

async function confirmAtomic(rideId, captainId) {
    return withTransaction(async (client) => {
        const upd = await client.query(
            `UPDATE rides SET captain_id = $1, status = 'accepted', updated_at = NOW()
             WHERE id = $2 AND status = 'pending' RETURNING id`,
            [captainId, rideId]
        );
        if (!upd.rows[0]) return null;
        return findById(rideId, { includeOtp: true, client });
    });
}

async function markArrived(rideId, captainId) {
    return withTransaction(async (client) => {
        const upd = await client.query(
            `UPDATE rides SET status = 'arrived', updated_at = NOW()
             WHERE id = $1 AND captain_id = $2 AND status = 'accepted' RETURNING id`,
            [rideId, captainId]
        );
        if (!upd.rows[0]) return null;
        return findById(rideId, { includeOtp: false, client });
    });
}

async function startRideAtomic(rideId, captainId) {
    return withTransaction(async (client) => {
        const upd = await client.query(
            `UPDATE rides SET status = 'ongoing', updated_at = NOW()
             WHERE id = $1 AND captain_id = $2 AND status IN ('accepted','arrived') RETURNING id`,
            [rideId, captainId]
        );
        if (!upd.rows[0]) return null;
        return findById(rideId, { includeOtp: false, client });
    });
}

// Single ACID PostgreSQL transaction: completes ride + increments Sarathi trips + debits Wallet/PayLater + inserts ledger row!
async function endRideAtomic(rideId, captainId) {
    return withTransaction(async (client) => {
        const upd = await client.query(
            `UPDATE rides SET status = 'completed', updated_at = NOW()
             WHERE id = $1 AND captain_id = $2 AND status = 'ongoing' RETURNING *`,
            [rideId, captainId]
        );
        if (!upd.rows[0]) return null;
        const rideRow = upd.rows[0];

        await client.query('UPDATE captains SET trips = trips + 1, updated_at = NOW() WHERE id = $1', [
            captainId,
        ]);

        const total = Number(rideRow.fare || 0);
        const destLabel = rideRow.destination_place?.name || rideRow.destination;

        if (rideRow.payment_method === 'wallet') {
            await client.query(
                'UPDATE users SET wallet_balance = GREATEST(0, wallet_balance - $1), updated_at = NOW() WHERE id = $2',
                [total, rideRow.user_id]
            );
            await client.query(
                `INSERT INTO wallet_transactions (id, user_id, ride_id, tx_type, title, date_label, amount, method)
                 VALUES ($1, $2, $3, 'debit', $4, $5, $6, 'RideFlow Wallet')`,
                [`tx-${Date.now()}-${Math.floor(Math.random() * 999)}`, rideRow.user_id, rideId, `Ride to ${destLabel}`, formatDateLabel(), total]
            );
        } else if (rideRow.payment_method === 'paylater') {
            await client.query(
                'UPDATE users SET pay_later_used = LEAST(pay_later_limit, pay_later_used + $1), updated_at = NOW() WHERE id = $2',
                [total, rideRow.user_id]
            );
            await client.query(
                `INSERT INTO wallet_transactions (id, user_id, ride_id, tx_type, title, date_label, amount, method)
                 VALUES ($1, $2, $3, 'debit', $4, $5, $6, 'RideFlow PayLater')`,
                [`tx-${Date.now()}-${Math.floor(Math.random() * 999)}`, rideRow.user_id, rideId, `Ride to ${destLabel}`, formatDateLabel(), total]
            );
        }

        return findById(rideId, { includeOtp: false, client });
    });
}

async function cancelByUser(rideId, userId, reason) {
    const res = rideId
        ? await query(
              `UPDATE rides SET status = 'cancelled', cancel_reason = $1, cancelled_by = 'rider', fare = 0, updated_at = NOW()
               WHERE id = $2 AND user_id = $3 AND status IN ('pending','accepted','arrived','scheduled')
               RETURNING id`,
              [reason, rideId, userId]
          )
        : await query(
              `UPDATE rides SET status = 'cancelled', cancel_reason = $1, cancelled_by = 'rider', fare = 0, updated_at = NOW()
               WHERE id = (SELECT id FROM rides WHERE user_id = $2 AND status IN ('pending','accepted','arrived') ORDER BY created_at DESC LIMIT 1)
               RETURNING id`,
              [reason, userId]
          );
    if (!res.rows[0]) return null;
    return findById(res.rows[0].id);
}

async function cancelByCaptain(rideId, captainId, reason, review, reportedBehavior) {
    const res = await query(
        `UPDATE rides SET
            status = 'cancelled', cancelled_by = 'captain',
            cancel_reason = $1, rider_review = $2, reported_behavior = $3,
            fare = 0, updated_at = NOW()
         WHERE id = $4 AND captain_id = $5 AND status IN ('accepted','arrived','ongoing')
         RETURNING id`,
        [reason, review, Boolean(reportedBehavior), rideId, captainId]
    );
    if (!res.rows[0]) return null;
    return findById(res.rows[0].id);
}

async function rateByUser(rideId, userId, rating, tip, tags) {
    return withTransaction(async (client) => {
        const cur = await client.query(
            `SELECT * FROM rides WHERE id = $1 AND user_id = $2 AND status = 'completed' FOR UPDATE`,
            [rideId, userId]
        );
        if (!cur.rows[0]) return null;
        const nextTip = cur.rows[0].tip === 0 && tip > 0 ? tip : cur.rows[0].tip;
        await client.query(
            'UPDATE rides SET rating = $1, tip = $2, tags = $3::jsonb, updated_at = NOW() WHERE id = $4',
            [rating, nextTip, JSON.stringify(tags), rideId]
        );
        return findById(rideId, { client });
    });
}

async function rateRiderByCaptain(rideId, captainId, rating, review, tags) {
    return withTransaction(async (client) => {
        const cur = await client.query(
            `SELECT * FROM rides WHERE id = $1 AND captain_id = $2 AND status IN ('completed','cancelled') FOR UPDATE`,
            [rideId, captainId]
        );
        if (!cur.rows[0]) return null;
        const userId = cur.rows[0].user_id;
        await client.query(
            'UPDATE rides SET rider_rating = $1, rider_review = $2, rider_tags = $3::jsonb, updated_at = NOW() WHERE id = $4',
            [rating, review, JSON.stringify(tags), rideId]
        );
        const avgRes = await client.query(
            'SELECT ROUND(AVG(rider_rating)::numeric, 2) AS avg FROM rides WHERE user_id = $1 AND rider_rating IS NOT NULL',
            [userId]
        );
        const avg = avgRes.rows[0]?.avg != null ? Number(avgRes.rows[0].avg) : null;
        if (avg != null) {
            await client.query('UPDATE users SET rating = $1, updated_at = NOW() WHERE id = $2', [
                avg,
                userId,
            ]);
        }
        const ride = await findById(rideId, { client });
        return { ride, updatedRiderRating: avg };
    });
}

async function findActiveForUser(userId) {
    const res = await query(
        `${RIDE_JOIN_SQL} WHERE r.user_id = $1 AND r.status IN ('pending','accepted','arrived','ongoing')
         ORDER BY r.created_at DESC LIMIT 1`,
        [userId]
    );
    return res.rows[0] ? mapRideRow(res.rows[0], { includeOtp: true }) : null;
}

async function findActiveForCaptain(captainId) {
    const res = await query(
        `${RIDE_JOIN_SQL} WHERE r.captain_id = $1 AND r.status IN ('accepted','arrived','ongoing')
         ORDER BY r.updated_at DESC LIMIT 1`,
        [captainId]
    );
    return res.rows[0] ? mapRideRow(res.rows[0]) : null;
}

async function findPendingByVehicleTypes(types, limit = 20) {
    const res = await query(
        `${RIDE_JOIN_SQL} WHERE r.status = 'pending' AND r.vehicle_type = ANY($1::text[])
         ORDER BY r.created_at DESC LIMIT $2`,
        [types, limit]
    );
    return res.rows.map((r) => mapRideRow(r));
}

async function findHistoryForUser(userId, limit = 50) {
    const res = await query(
        `${RIDE_JOIN_SQL} WHERE r.user_id = $1 ORDER BY r.created_at DESC LIMIT $2`,
        [userId, limit]
    );
    return res.rows.map((r) => mapRideRow(r));
}

async function findHistoryForCaptain(captainId, limit = 50) {
    const res = await query(
        `${RIDE_JOIN_SQL} WHERE r.captain_id = $1 ORDER BY r.created_at DESC LIMIT $2`,
        [captainId, limit]
    );
    return res.rows.map((r) => mapRideRow(r));
}

async function findAllForCaptainEarnings(captainId) {
    const res = await query(
        `${RIDE_JOIN_SQL} WHERE r.captain_id = $1 ORDER BY r.created_at DESC`,
        [captainId]
    );
    return res.rows.map((r) => mapRideRow(r));
}

async function count() {
    const res = await query('SELECT COUNT(*)::int AS c FROM rides');
    return res.rows[0].c;
}

module.exports = {
    mapRideRow,
    findById,
    create,
    confirmAtomic,
    markArrived,
    startRideAtomic,
    endRideAtomic,
    cancelByUser,
    cancelByCaptain,
    rateByUser,
    rateRiderByCaptain,
    findActiveForUser,
    findActiveForCaptain,
    findPendingByVehicleTypes,
    findHistoryForUser,
    findHistoryForCaptain,
    findAllForCaptainEarnings,
    count,
};
