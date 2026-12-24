const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod = null;

async function connectToDb(overrideUri) {
    let uri = overrideUri || process.env.DB_CONNECT;

    const isPlaceholder =
        !uri ||
        uri.includes('<username>') ||
        uri.includes('<password>') ||
        uri.includes('your_') ||
        uri.trim() === '';

    if (isPlaceholder) {
        console.log('No real DB_CONNECT found — starting in-memory MongoDB for development...');
        mongod = await MongoMemoryServer.create();
        uri = mongod.getUri();
        console.log(`In-memory MongoDB running at: ${uri}`);
    }

    await mongoose.connect(uri);
    console.log('Connected to MongoDB');
    return mongoose.connection;
}

async function disconnectFromDb() {
    await mongoose.disconnect();
    if (mongod) {
        await mongod.stop();
        mongod = null;
    }
}

module.exports = connectToDb;
module.exports.disconnectFromDb = disconnectFromDb;
