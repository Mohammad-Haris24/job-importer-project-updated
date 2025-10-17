const express = require('express');
const ImportLog = require('../models/importLog');

const router = express.Router();

// List import logs with simple pagination
router.get('/', async (req, res) => {
  const page = parseInt(req.query.page || '1');
  const limit = parseInt(req.query.limit || '20');
  const skip = (page - 1) * limit;
  const total = await ImportLog.countDocuments();
  const docs = await ImportLog.find().sort({ timestamp: -1 }).skip(skip).limit(limit).lean();
  res.json({ ok: true, total, page, limit, data: docs });
});

module.exports = router;
