const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const toJSON = require('./plugins/toJSON');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add a name'],
  },
  email: {
    type: String,
    required: [true, 'Please add an email'],
    unique: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please add a valid email',
    ],
  },
  password: {
    type: String,
    required: [true, 'Please add a password'],
    minlength: 6,
    select: false, // Don't return password by default
  },
  role: {
    // [Hydrogen 4] Original: enum: ['user', 'admin'],
    type: String,
    enum: ['user', 'admin', 'superadmin'],
    default: 'user',
  },
  // [Hydrogen 4] SaaS platform account control, subscription & billing metadata (mirrors CloudDialer architecture)
  isSuspended: {
    type: Boolean,
    default: false,
  },
  planTier: {
    type: String,
    enum: ['starter', 'growth', 'enterprise'],
    default: 'starter',
  },
  subscriptionStatus: {
    type: String,
    enum: ['active', 'trialing', 'past_due', 'canceled', 'inactive'],
    default: 'active',
  },
  paymentGateway: {
    type: String,
    enum: ['stripe', 'paypal', 'manual', 'cash', 'bank_transfer', 'crypto', 'other'],
    default: 'manual',
  },
  company: {
    type: String,
    default: '',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Apply the transformation
UserSchema.plugin(toJSON);

// Encrypt password using bcrypt
UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Match user entered password to hashed password in database
UserSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', UserSchema);