/**
 * Worker process: consumes queue tasks and upserts into MongoDB.
 * Tracks new vs updated vs failed counts and writes updates to ImportLog per job.
 * Emits realtime events via socket.io-client to backend for admin UI updates.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const { Worker } = require('bullmq');
const IORedis = require('ioredis');
const JobModel = require('./models/job');
const ImportLog = require('./models/importLog');
const { io: Client } = require('socket.io-client');

const MONGO_URI = process.env.MONGO_URI;
const REDIS_URL = process.env.REDIS_URL;
const concurrency = parseInt(process.env.WORKER_CONCURRENCY || '5');
const BACKEND_WS_URL = process.env.BACKEND_WS_URL || 'http://localhost:4000';

if (!MONGO_URI || !REDIS_URL) {
  console.error('MONGO_URI and REDIS_URL must be set in .env');
  process.exit(1);
}

mongoose.connect(MONGO_URI).then(()=> {
  console.log('Worker connected to MongoDB');
}).catch(err => {
  console.error('Worker mongo connect error', err);
  process.exit(1);
});

const connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });

// connect socket client for realtime events
const socket = Client(BACKEND_WS_URL, { reconnectionDelayMax: 5000 });
socket.on('connect', () => {
  console.log('Worker connected to backend websocket', socket.id);
});
socket.on('connect_error', (err) => {
  console.warn('Socket connect error', err.message);
});

const worker = new Worker('jobQueue', async job => {
  // Each job.data: { feedUrl, importLogId, payload }
  const { feedUrl, payload, importLogId } = job.data;
  // derive a unique jobId
  const jobId = (payload.guid && payload.guid._) || payload.id || payload.link || payload.title || Math.random().toString(36).slice(2,9);
  const doc = {
    jobId: String(jobId),
    title: payload.title && (payload.title._ || payload.title) || payload['job:title'] || '',
    description: (payload.description && (payload.description._ || payload.description)) || payload.summary || '',
    company: payload.company || payload['job:company'] || '',
    location: payload.location || payload['job:location'] || '',
    url: (payload.link && (payload.link._ || payload.link)) || payload.url || '',
    raw: payload,
    lastImportedAt: new Date()
  };
  try {
    const existing = await JobModel.findOne({ jobId: doc.jobId });
    if (!existing) {
      await JobModel.create(doc);
      // update import log: newJobs +1, totalImported +1
      if (importLogId) {
        await ImportLog.updateOne({ _id: importLogId }, { $inc: { totalImported: 1, newJobs: 1 } });
        // emit realtime update
        socket.emit('import-log-updated', { importLogId });
      }
      return { status: 'created', jobId: doc.jobId, feedUrl };
    } else {
      // simple update
      await JobModel.updateOne({ jobId: doc.jobId }, { $set: { ...doc } });
      if (importLogId) {
        await ImportLog.updateOne({ _id: importLogId }, { $inc: { totalImported: 1, updatedJobs: 1 } });
        socket.emit('import-log-updated', { importLogId });
      }
      return { status: 'updated', jobId: doc.jobId, feedUrl };
    }
  } catch (err) {
    console.error('Import error', err);
    // record failure in importLog
    if (importLogId) {
      try {
        await ImportLog.updateOne({ _id: importLogId }, { $push: { failedJobs: { jobId: String(jobId), reason: err.message } } });
        socket.emit('import-log-updated', { importLogId });
      } catch (e) {
        console.error('Failed to update import log for failure', e.message);
      }
    }
    throw new Error('DB_ERROR:' + err.message);
  }
}, { connection, concurrency });

worker.on('completed', async (job, result) => {
  console.log('Job completed', job.id, result);
});

worker.on('failed', (job, err) => {
  console.error('Job failed', job.id, err.message);
});

// Graceful shutdown
process.on('SIGINT', async ()=> {
  console.log('Shutting down worker...');
  await worker.close();
  await mongoose.disconnect();
  socket.close();
  process.exit(0);
});
