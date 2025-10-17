# Backend - Job Importer

## Setup
1. Copy `.env.example` to `.env` and fill values: `MONGO_URI`, `REDIS_URL`.
2. Install:
```bash
cd backend
npm install
```

## Commands
- `npm run dev` - starts Express server (also runs cron fetcher)
- `npm run worker` - starts the BullMQ worker to process queue

## Endpoints
- `GET /api/fetch-now` - trigger a fetch immediately
- `GET /api/import-logs` - list import logs (admin UI uses this)
- `GET /api/health` - health check
