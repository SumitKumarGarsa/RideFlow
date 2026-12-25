function canonicalVehicleType(type) {
    const t = String(type || '').toLowerCase().trim();
    if (t === 'motorcycle' || t === 'moto') return 'moto';
    if (t === 'car' || t === 'go') return 'go';
    if (['auto', 'ev', 'premier', 'xl'].includes(t)) return t;
    return t;
}

function expandVehicleTypes(type) {
    const canonical = canonicalVehicleType(type);
    if (canonical === 'moto') return ['moto', 'motorcycle'];
    if (canonical === 'go') return ['go', 'car'];
    return canonical ? [canonical] : [];
}

function isVehicleMatch(captainVehicleType, rideVehicleType) {
    return canonicalVehicleType(captainVehicleType) === canonicalVehicleType(rideVehicleType);
}

module.exports = {
    canonicalVehicleType,
    expandVehicleTypes,
    isVehicleMatch,
};
