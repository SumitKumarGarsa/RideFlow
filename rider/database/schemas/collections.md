# RideFlow Rider Database Schema

Database engine: **MongoDB (WiredTiger)**  
- Local development: real persistent files in `rider/database/data/` (zero external install required)  
- Production / Cloud: set `DB_CONNECT=mongodb+srv://...` in `rider/Backend/.env` — exact same schema & indexes!

## Collections

```mermaid
erDiagram
    USERS ||--o{ RIDES : books
    CAPTAINS ||--o{ RIDES : fulfills
    USERS {
        ObjectId _id PK
        string email UK
        string phone
        string password "select:false"
        number walletBalance "default 485"
        number payLaterUsed "default 0"
        number payLaterLimit "default 2000"
        boolean passActive
        array savedPlaces
        array trustedContacts
        array transactions
        object preferences
    }
    CAPTAINS {
        ObjectId _id PK
        string email UK
        string password "select:false"
        string status "active | inactive"
        number rating
        number trips
        object vehicle "plate UK, vehicleType"
        object geoLocation "2dsphere [lng, lat]"
    }
    RIDES {
        ObjectId _id PK
        string rideCode UK
        ObjectId user FK
        ObjectId captain FK
        string category "daily | rental | outstation"
        string vehicleType "moto | auto | ev | go | premier | xl"
        string status "pending | scheduled | accepted | arrived | ongoing | completed | cancelled"
        number fare
        number insuranceFee
        number driverAllowance
        number discount
        number tip
        string paymentMethod "upi | wallet | paylater | card | cash"
        string otp "select:false"
        array chatMessages
    }
    BLACKLISTTOKENS {
        ObjectId _id PK
        string token UK
        date createdAt "TTL 86400s"
    }
```

## Indexes
- `users`: unique `email`
- `captains`: unique `email`, unique `vehicle.plate`, `2dsphere` on `geoLocation`
- `rides`: unique sparse `rideCode`, compound `{ user: 1, createdAt: -1 }`, `{ user: 1, status: 1 }`, `{ captain: 1, status: 1 }`
- `blacklisttokens`: unique `token`, TTL `createdAt` (`86400` seconds)

## Pending External API Keys
- `GOOGLE_MAPS_API` (`rider/Backend/.env`) — left as placeholder; mock Delhi NCR geocoding/suggestions active until provided.
- `VITE_GOOGLE_MAPS_API_KEY` (`rider/frontend/.env`) — left as placeholder; frontend uses free monochrome OpenStreetMap tiles via Leaflet.
