const captainModel = require('../models/captain.model');

module.exports.createCaptain = async ({
    firstname,
    lastname = '',
    email,
    password,
    color,
    plate,
    capacity,
    vehicleType,
    model,
    ltd = null,
    lng = null,
}) => {
    if (!firstname || !email || !password || !color || !plate || !capacity || !vehicleType) {
        throw new Error('All fields are required');
    }
    const hasCoords =
        ltd != null &&
        lng != null &&
        Number.isFinite(Number(ltd)) &&
        Number.isFinite(Number(lng)) &&
        !(Number(ltd) === 0 && Number(lng) === 0);

    const captainData = {
        fullname: { firstname, lastname },
        email: email.toLowerCase().trim(),
        password,
        vehicle: {
            model: model || 'Standard Vehicle',
            color,
            plate: plate.toUpperCase().trim(),
            capacity,
            vehicleType,
        },
    };
    if (hasCoords) {
        captainData.location = { ltd: Number(ltd), lng: Number(lng) };
        captainData.geoLocation = {
            type: 'Point',
            coordinates: [Number(lng), Number(ltd)],
        };
    }

    const captain = await captainModel.create(captainData);
    return captain;
};
