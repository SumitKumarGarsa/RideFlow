const http = require('http');

const PORT = Number(process.env.DRIVER_API_PORT || 4001);
const CORE_URL = new URL(process.env.CORE_API_URL || 'http://localhost:4000');

const server = http.createServer((req, res) => {
    const proxyReq = http.request(
        {
            hostname: CORE_URL.hostname,
            port: CORE_URL.port || (CORE_URL.protocol === 'https:' ? 443 : 80),
            path: req.url,
            method: req.method,
            headers: {
                ...req.headers,
                host: CORE_URL.host,
            },
        },
        (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
            proxyRes.pipe(res, { end: true });
        }
    );

    proxyReq.on('error', (err) => {
        if (res.headersSent) {
            res.end();
            return;
        }
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(
            JSON.stringify({
                message: 'RideFlow Core API unreachable',
                coreUrl: CORE_URL.origin,
                error: err.message,
            })
        );
    });

    req.pipe(proxyReq, { end: true });
});

server.listen(PORT, () => {
    console.log(`RideFlow Drivers Gateway listening on http://localhost:${PORT} -> ${CORE_URL.origin}`);
});
