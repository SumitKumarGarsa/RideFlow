const userModel = require('../models/user.model');

module.exports.createUser = async ({ firstname, lastname = '', email, password, phone }) => {
    if (!firstname || !email || !password) {
        throw new Error('First name, email, and password are required');
    }
    const user = await userModel.create({
        fullname: { firstname, lastname },
        email: email.toLowerCase().trim(),
        password,
        ...(phone ? { phone } : {}),
    });
    return user;
};
