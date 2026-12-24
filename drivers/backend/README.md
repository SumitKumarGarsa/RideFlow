# RideFlow Drivers Backend Gateway

Optional **Captain BFF (Backend-for-Frontend) Proxy** running on port `4001`, forwarding `/captains/*`, `/rides/*`, and `/health` seamlessly to the shared real-time RideFlow Core API (`http://localhost:4000`).

### Why Shared Core (`:4000`)?
- Real-time **Socket.IO dispatch** (`new-ride`, `ride-taken`, `ride-confirmed`, `ride-arrived`, `ride-started`, `ride-ended`, `ride-message`, `captain-location-update`) must share the same Socket.IO server instance.
- Local persistent **WiredTiger MongoDB** (`rider/database/data/`) allows one owner process at a time.

In production with MongoDB Atlas + Redis Adapter, this gateway can evolve into an independent horizontally-scaled Captain microservice.
