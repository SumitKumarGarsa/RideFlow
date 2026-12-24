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
    ltd = 28.6315,
    lng = 77.2167,
}) => {
    if (!firstname || !email || !password || !color || !plate || !capacity || !vehicleType) {
        throw new Error('All fields are required');
    }
    const captain = await captainModel.create({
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
        location: { ltd, lng },
        geoLocation: {
            type: 'Point',
            coordinates: [lng, ltd],
        },
    });
    return captain;
};
