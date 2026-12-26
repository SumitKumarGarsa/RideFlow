const axios = require('axios');
const mongoLogs = require('../db/repos/mongoLogs.repo');

function isGoogleMapsConfigured() {
    const apiKey = process.env.GOOGLE_MAPS_API;
    return Boolean(apiKey && !apiKey.includes('your_') && apiKey.length > 10);
}

function isTelephonyConfigured() {
    const sid = process.env.TELEPHONY_ACCOUNT_SID;
    const token = process.env.TELEPHONY_AUTH_TOKEN;
    const num = process.env.TELEPHONY_VIRTUAL_NUMBER;
    return Boolean(
        sid && token && num &&
        !sid.includes('your_') &&
        !token.includes('your_')
    );
}

// Decode Google Directions encoded polyline into [[lat, lng], ...]
function decodePolyline(encoded) {
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;

    while (index < encoded.length) {
        let shift = 0;
        let result = 0;
        let b;
        do {
            b = encoded.charCodeAt(index++) - 63;
            result |= (b & 0x1f) << shift;
            shift += 5;
        } while (b >= 0x20);
        lat += result & 1 ? ~(result >> 1) : result >> 1;

        shift = 0;
        result = 0;
        do {
            b = encoded.charCodeAt(index++) - 63;
            result |= (b & 0x1f) << shift;
            shift += 5;
        } while (b >= 0x20);
        lng += result & 1 ? ~(result >> 1) : result >> 1;

        points.push([lat / 1e5, lng / 1e5]);
    }
    return points;
}

function haversineKm(a, b) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b[0] - a[0]);
    const dLng = toRad(b[1] - a[1]);
    const x =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
}

function buildFallbackCurve(from, to, segments = 20) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const sign = (from[0] + to[1]) % 0.02 > 0.01 ? 1 : -1;
    const midLat = (from[0] + to[0]) / 2 + -dy * 0.14 * sign;
    const midLng = (from[1] + to[1]) / 2 + dx * 0.14 * sign;
    const pts = [];
    for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const inv = 1 - t;
        pts.push([
            inv * inv * from[0] + 2 * inv * t * midLat + t * t * to[0],
            inv * inv * from[1] + 2 * inv * t * midLng + t * t * to[1],
        ]);
    }
    const distanceKm = Number((haversineKm(from, to) * 1.24).toFixed(2));
    return {
        provider: 'fallback',
        distanceKm,
        durationMin: Math.max(4, Math.round((distanceKm / 26) * 60)),
        path: pts,
    };
}

module.exports.isGoogleMapsConfigured = isGoogleMapsConfigured;
module.exports.isTelephonyConfigured = isTelephonyConfigured;

module.exports.getAddressCoordinate = async (address) => {
    if (!isGoogleMapsConfigured()) {
        // Nominatim OSM free geocoder fallback with Delhi NCR guard
        try {
            const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
            const res = await axios.get(url, {
                timeout: 3500,
                headers: { 'User-Agent': 'RideFlow-App/1.0' },
            });
            if (Array.isArray(res.data) && res.data[0]) {
                return { ltd: Number(res.data[0].lat), lng: Number(res.data[0].lon) };
            }
        } catch {
            // fall through to local Delhi NCR coordinates
        }
        return { ltd: 28.6315, lng: 77.2167 };
    }

    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${process.env.GOOGLE_MAPS_API}`;
    const response = await axios.get(url);
    if (response.data.status === 'OK') {
        const location = response.data.results[0].geometry.location;
        return { ltd: location.lat, lng: location.lng };
    }
    throw new Error('Unable to fetch coordinates');
};

module.exports.getDistanceTime = async (origin, destination) => {
    if (!origin || !destination) {
        throw new Error('Origin and destination are required');
    }

    if (!isGoogleMapsConfigured()) {
        try {
            const [from, to] = await Promise.all([
                module.exports.getAddressCoordinate(origin),
                module.exports.getAddressCoordinate(destination),
            ]);
            const roadKm = Math.max(0.8, haversineKm([from.ltd, from.lng], [to.ltd, to.lng]) * 1.25);
            const durMin = Math.max(4, Math.round((roadKm / 26) * 60));
            return {
                distance: { text: `${roadKm.toFixed(1)} km`, value: Math.round(roadKm * 1000) },
                duration: { text: `${durMin} mins`, value: durMin * 60 },
            };
        } catch {
            return {
                distance: { text: '12 km', value: 12000 },
                duration: { text: '26 mins', value: 1560 },
            };
        }
    }

    const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(origin)}&destinations=${encodeURIComponent(destination)}&key=${process.env.GOOGLE_MAPS_API}`;
    const response = await axios.get(url);
    if (response.data.status === 'OK') {
        const el = response.data.rows[0].elements[0];
        if (el.status === 'ZERO_RESULTS') {
            throw new Error('No routes found');
        }
        return el;
    }
    throw new Error('Unable to fetch distance and time');
};

module.exports.getDrivingRoute = async (fromCoords, toCoords) => {
    const from = [Number(fromCoords[0]), Number(fromCoords[1])];
    const to = [Number(toCoords[0]), Number(toCoords[1])];
    if (!from.every(Number.isFinite) || !to.every(Number.isFinite)) {
        throw new Error('Invalid route coordinates');
    }

    if (isGoogleMapsConfigured()) {
        const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${from[0]},${from[1]}&destination=${to[0]},${to[1]}&mode=driving&key=${process.env.GOOGLE_MAPS_API}`;
        const res = await axios.get(url, { timeout: 5000 });
        if (res.data.status === 'OK' && res.data.routes?.[0]) {
            const route = res.data.routes[0];
            const leg = route.legs?.[0];
            return {
                provider: 'google',
                distanceKm: Number(((leg?.distance?.value || 0) / 1000).toFixed(2)),
                durationMin: Math.max(1, Math.round((leg?.duration?.value || 0) / 60)),
                path: decodePolyline(route.overview_polyline.points),
            };
        }
    }

    // Free real road-hugging driving geometry via OSRM (no API key required)
    try {
        const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
        const res = await axios.get(url, { timeout: 3500 });
        const route = res.data?.routes?.[0];
        if (route?.geometry?.coordinates?.length >= 2) {
            return {
                provider: 'osrm',
                distanceKm: Number((route.distance / 1000).toFixed(2)),
                durationMin: Math.max(1, Math.round(route.duration / 60)),
                path: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
            };
        }
    } catch {
        // Gracefully degrade if OSRM is unreachable or rate-limited
    }

    return buildFallbackCurve(from, to);
};

module.exports.getAutoCompleteSuggestions = async (input) => {
    if (!input) {
        throw new Error('query is required');
    }

    if (!isGoogleMapsConfigured()) {
        try {
            const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&q=${encodeURIComponent(input)}`;
            const res = await axios.get(url, {
                timeout: 3500,
                headers: { 'User-Agent': 'RideFlow-App/1.0' },
            });
            if (Array.isArray(res.data) && res.data.length) {
                return res.data.map((p) => p.display_name).filter(Boolean);
            }
        } catch {
            // fall through
        }
        return [
            `${input}, Connaught Place, New Delhi`,
            `${input}, Hauz Khas, New Delhi`,
            `${input}, DLF CyberHub, Gurugram`,
        ];
    }

    const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input)}&key=${process.env.GOOGLE_MAPS_API}`;
    const response = await axios.get(url);
    if (response.data.status === 'OK') {
        return response.data.predictions.map((p) => p.description).filter(Boolean);
    }
    throw new Error('Unable to fetch suggestions');
};

module.exports.reverseGeocode = async (lat, lng) => {
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
        throw new Error('Invalid coordinates');
    }
    const fallbackLabel = {
        name: 'Current Location',
        address: `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`,
        area: 'GPS Pin',
        coords: [latNum, lngNum],
    };

    if (isGoogleMapsConfigured()) {
        try {
            const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latNum},${lngNum}&key=${process.env.GOOGLE_MAPS_API}`;
            const res = await axios.get(url, { timeout: 4000 });
            const first = res.data?.results?.[0];
            if (res.data?.status === 'OK' && first) {
                const parts = String(first.formatted_address || '').split(',');
                return {
                    name: parts[0]?.trim() || 'Current Location',
                    address: first.formatted_address,
                    area: parts[1]?.trim() || 'GPS Pin',
                    coords: [latNum, lngNum],
                };
            }
        } catch {
            // fall through to OSM Nominatim
        }
    }

    try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latNum}&lon=${lngNum}&zoom=17&addressdetails=1`;
        const res = await axios.get(url, {
            timeout: 3500,
            headers: { 'User-Agent': 'RideFlow-App/1.0' },
        });
        const data = res.data;
        if (data?.display_name) {
            const addr = data.address || {};
            const name =
                data.name ||
                addr.road ||
                addr.neighbourhood ||
                addr.suburb ||
                addr.city_district ||
                addr.city ||
                addr.town ||
                'Current Location';
            const area = addr.suburb || addr.city || addr.town || addr.county || addr.state || 'GPS Pin';
            return {
                name,
                address: data.display_name,
                area,
                coords: [latNum, lngNum],
            };
        }
    } catch {
        // graceful fallback to raw GPS coords
    }
    return fallbackLabel;
};

module.exports.getCaptainsInTheRadius = async (ltd, lng, radiusKm = 5) => {
    const latNum = Number(ltd);
    const lngNum = Number(lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
        return [];
    }
    // Ultra-fast geospatial lookup powered by MongoDB 2dsphere captain_live_state
    return mongoLogs.getCaptainsInRadius(latNum, lngNum, radiusKm);
};
