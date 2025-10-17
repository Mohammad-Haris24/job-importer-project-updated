const mongoose = require('mongoose');

const JobSchema = new mongoose.Schema({
  jobId: { type: String, index: true, unique: true, required: true },
  title: String,
  description: String,
  company: String,
  location: String,
  url: String,
  raw: mongoose.Schema.Types.Mixed,
  lastImportedAt: Date
}, { timestamps: true });

module.exports = mongoose.model('Job', JobSchema);
