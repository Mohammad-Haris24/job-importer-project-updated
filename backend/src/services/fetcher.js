/**
 * Fetches configured RSS/XML feeds, converts to JSON, enqueues jobs
 * into BullMQ queue in batches.
 *
 * For each feed run we create an ImportLog document (one per feed URL per run)
 * and include importLogId in job data so workers can update counters as they process.
 */
const axios = require('axios');
const xmlToJson = require('./xmlToJson');
const { getJobQueue } = require('../queue/queue');
const cron = require('node-cron');
const ImportLog = require('../models/importLog');

const FEEDS = [
  'https://jobicy.com/?feed=job_feed',
  'https://jobicy.com/?feed=job_feed&job_categories=smm&job_types=full-time',
  'https://jobicy.com/?feed=job_feed&job_categories=seller&job_types=full-time&search_region=france',
  'https://jobicy.com/?feed=job_feed&job_categories=design-multimedia',
  'https://jobicy.com/?feed=job_feed&job_categories=data-science',
  'https://jobicy.com/?feed=job_feed&job_categories=copywriting',
  'https://jobicy.com/?feed=job_feed&job_categories=business',
  'https://jobicy.com/?feed=job_feed&job_categories=management',
  'https://www.higheredjobs.com/rss/articleFeed.cfm'
];

const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || '50');

async function fetchFeed(url) {
  const res = await axios.get(url, { responseType: 'text', timeout: 20000 });
  const json = await xmlToJson(res.data);
  // RSS -> channel.item or feed.entry depending on format
  const items = (json.rss && json.rss.channel && json.rss.channel.item) ||
                (json.feed && json.feed.entry) || [];
  // Normalize to array
  return Array.isArray(items) ? items : (items ? [items] : []);
}

async function fetchAllAndEnqueue() {
  const queue = getJobQueue();
  let totalFetched = 0;
  let enqueued = 0;
  for (const feedUrl of FEEDS) {
    try {
      const items = await fetchFeed(feedUrl);
      const count = items.length || 0;
      totalFetched += count;

      // Create ImportLog document for this feed run
      const importLog = await ImportLog.create({
        fileName: feedUrl,
        totalFetched: count,
        totalImported: 0,
        newJobs: 0,
        updatedJobs: 0,
        failedJobs: []
      });

      // Prepare jobs and include importLogId so worker can update ImportLog
      for (let i = 0; i < items.length; i += BATCH_SIZE) {
        const batch = items.slice(i, i + BATCH_SIZE).map(item => ({
          feedUrl,
          importLogId: importLog._id.toString(),
          payload: item
        }));
        // Bulk add
        await queue.addBulk(batch.map(x => ({ name: 'import-job', data: x })));
        enqueued += batch.length;
      }
      console.log(`Fetched ${count} from ${feedUrl} and created importLog ${importLog._id}`);
    } catch (err) {
      console.warn('Fetch error for', feedUrl, err.message);
      // create a failed import log entry
      try {
        await ImportLog.create({
          fileName: feedUrl,
          totalFetched: 0,
          totalImported: 0,
          newJobs: 0,
          updatedJobs: 0,
          failedJobs: [{ jobId: null, reason: 'FETCH_ERROR: ' + err.message }]
        });
      } catch (e) {
        console.error('Failed to create error import log', e.message);
      }
    }
  }
  return { totalFetched, enqueued };
}

// Cron schedule: every hour by default. Using env CRON_SCHEDULE to override.
const schedule = process.env.CRON_SCHEDULE || '0 * * * *'; // hourly at minute 0
cron.schedule(schedule, async () => {
  try {
    console.log('Running scheduled fetchAllAndEnqueue');
    const res = await fetchAllAndEnqueue();
    console.log('Enqueued', res);
  } catch (err) {
    console.error('Scheduled fetch failed', err);
  }
});

module.exports = { fetchAllAndEnqueue };
