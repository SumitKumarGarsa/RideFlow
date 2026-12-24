# RideFlow Drivers Database

Because local WiredTiger MongoDB (`rider/database/data/`) enforces a single-process file lock, **Rider** and **Drivers** share the exact same database seamlessly:

- **Local dev**: connects via the shared API server (`http://localhost:4000`) backed by `rider/database/data/` — zero lock conflicts, instant real-time Socket.IO sync.
- **Cloud / Production**: set `DB_CONNECT=mongodb+srv://...` (MongoDB Atlas) in both services for multi-node scaling.

## Captain Fleet Snapshot
Run `npm run stats` (reads live from `http://localhost:4000/rides/captains-nearby` when backend is running, or falls back to inspecting `rider/database` directly when stopped).
