# Scalable Job Importer (Express + BullMQ + MongoDB + Next.js Admin)

This repository contains a full working **scalable job importer**:
- Fetches job feeds (XML RSS) and converts to JSON
- Enqueues job import tasks into Redis (BullMQ)
- Worker processes upsert jobs into MongoDB and records import logs
- Next.js admin UI to view import history

## Contents
- `backend/` — Express API, worker, fetcher (node-cron)
- `frontend/` — Next.js admin UI
- `.env.example` — environment variables

## How to run (local)
1. Copy `.env.example` to `.env` in `backend/` and `frontend/` and fill values.
2. Start MongoDB (or use Atlas) and Redis (or Redis Cloud – recommended).
3. Install dependencies and run apps:

### Backend
```bash
cd backend
npm install
# Start server + cron fetcher (development)
npm run dev
# In another terminal, start the worker
npm run worker
```

The backend runs on `PORT` (default 4000). Cron fetch runs every hour; you can trigger manual fetch via `GET /api/fetch-now`.

### Frontend (Admin UI)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` to view Import History.

## Important env variables (.env.example provided)
- `MONGO_URI` — MongoDB connection string
- `REDIS_URL` — Redis connection string (Redis Cloud)
- `BACKEND_URL` — URL the frontend uses to call backend (e.g. http://localhost:4000)

## Notes / Features Included
- XML -> JSON conversion using `xml2js`
- Queue with BullMQ (configurable concurrency via `.env`)
- Import logging to `import_logs` collection
- Retry logic for worker tasks (configurable)
- Basic Next.js admin UI to view import logs with filtering and refresh

This is a starter production-ready layout. Feel free to extend (auth, pagination, real-time via Socket.IO, Dockerfiles etc).


## Docker Compose (run local MongoDB + Redis)

Run:

```
docker-compose up -d
```

This starts MongoDB on `mongodb://localhost:27017` and Redis on `redis://localhost:6379`. Use these in backend `.env`.
