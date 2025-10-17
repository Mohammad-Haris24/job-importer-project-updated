require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const fetcher = require('./services/fetcher');
const logsRouter = require('./routes/logs');
const healthRouter = require('./routes/health');
const { initQueues } = require('./queue/queue');

const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI;

console.log("URI:", process.env.MONGO_URI); // Debug check

async function main() {
  if (!MONGO_URI) {
    console.error('MONGO_URI is required in .env');
    process.exit(1);
  }
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  initQueues(); // initialize queue connections

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.use('/api/import-logs', logsRouter);
  app.use('/api/health', healthRouter);

  // Trigger immediate fetch for testing
  app.get('/api/fetch-now', async (req, res) => {
    try {
      const result = await fetcher.fetchAllAndEnqueue();
      res.json({ ok: true, result });
    } catch (err) {
      console.error(err);
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // Create HTTP server and attach socket.io
  const http = require('http');
  const server = http.createServer(app);
  const { Server } = require('socket.io');
  const io = new Server(server, {
    cors: { origin: '*' }
  });

  // Expose io for other modules via app.locals
  app.locals.io = io;

  io.on('connection', (socket) => {
    console.log('Socket client connected:', socket.id);
    socket.on('disconnect', () => {
      console.log('Socket disconnected:', socket.id);
    });
  });

  server.listen(PORT, () => {
    console.log(`Backend listening on http://localhost:${PORT}`);
    console.log('Call GET /api/fetch-now to run a fetch immediately');
  });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
