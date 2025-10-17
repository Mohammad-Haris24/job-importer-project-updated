const { Queue, QueueScheduler } = require('bullmq');
const IORedis = require('ioredis');

let jobQueue;
let scheduler;

function getRedisConnection() {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error('REDIS_URL required');
  return new IORedis(url, { maxRetriesPerRequest: null });
}

function initQueues() {
  const prefix = process.env.BULLMQ_PREFIX || 'job-importer';
  const connection = getRedisConnection();
  jobQueue = new Queue('jobQueue', { connection, defaultJobOptions: { removeOnComplete: true, attempts: 3 } , prefix});
  scheduler = new QueueScheduler('jobQueue', { connection, prefix });
  console.log('Queue initialized');
}

function getJobQueue() {
  if (!jobQueue) initQueues();
  return jobQueue;
}

module.exports = { initQueues, getJobQueue };
