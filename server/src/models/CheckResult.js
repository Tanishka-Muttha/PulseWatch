const mongoose = require('mongoose');

const SEVEN_DAYS_IN_SECONDS = 7 * 24 * 60 * 60;

const checkResultSchema = new mongoose.Schema({
  service: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    required: [true, 'Service reference is required']
  },
  isUp: {
    type: Boolean,
    required: [true, 'isUp status is required']
  },
  statusCode: {
    type: Number,
    default: null
  },
  responseTime: {
    type: Number,
    required: [true, 'Response time is required'],
    min: 0
  },
  errorMessage: {
    type: String,
    default: null,
    maxlength: 300
  },
  checkedAt: {
    type: Date,
    default: Date.now
  }
});

checkResultSchema.index({ checkedAt: 1 }, { expireAfterSeconds: SEVEN_DAYS_IN_SECONDS });
checkResultSchema.index({ service: 1, checkedAt: -1 });

const CheckResult = mongoose.model('CheckResult', checkResultSchema);

module.exports = CheckResult;
