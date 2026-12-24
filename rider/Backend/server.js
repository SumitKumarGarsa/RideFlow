const http = require('http');
const app = require('./app');
const connectToDb = require('./db/db');
const { disconnectFromDb } = require('./db/db');
const { initializeSocket } = require('./socket');

const port = process.env.PORT || 4000;

async function startServer() {
    try {
        await connectToDb();
        const server = http.createServer(app);
        initializeSocket(server);

        server.listen(port, () => {
            console.log(`RideFlow Backend running on http://localhost:${port}`);
        });

        const shutdown = async () => {
            console.log('Shutting down gracefully...');
            server.close(async () => {
                await disconnectFromDb();
                process.exit(0);
            });
        };

        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
    } catch (err) {
        console.error('Failed to start server:', err);
        process.exit(1);
    }
}

startServer();
