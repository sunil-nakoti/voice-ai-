const User = require('../models/User');
const jwt = require('jsonwebtoken');
// [Hydrogen 4] Auto-provision isolated Tenant and Setting for newly registered / logged-in users
const Setting = require('../models/Setting');
const { ensureTenantForUser } = require('../middleware/authMiddleware');

// Generate JWT
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '30d',
  });
};

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public (Locked in [Hydrogen 4] — provisioned by SuperAdmin or Stripe/PayPal payment checkout)
exports.register = async (req, res, next) => {
  // [Hydrogen 4] Public self-signup disabled to match CloudDialer security architecture.
  // Accounts are provisioned exclusively via SuperAdmin Portal or confirmed SaaS payment checkout.
  return res.status(410).json({
    success: false,
    code: 'SIGNUP_REQUIRES_PAYMENT_OR_ADMIN',
    msg: 'Open registration is disabled. Please subscribe via a paid plan checkout or ask the Platform Super Admin to provision your workspace.',
  });

  /* [Hydrogen 4] Original self-registration code preserved below:
  try {
    // [Hydrogen 4] Original: const { name, email, password, role } = req.body;
    const { name, email, password, role, company, industry } = req.body;

    // Check if user already exists
    let user = await User.findOne({ email });
    if (user) {
      return res.status(400).json({ success: false, msg: 'User already exists' });
    }

    // Create user
    user = await User.create({
      name,
      email,
      password,
      role,
    });

    // [Hydrogen 4] Provision an isolated Tenant (with API key) & default Settings for this workspace user
    try {
      await ensureTenantForUser(user, { companyName: company || name, industry });
      const existingSetting = await Setting.findOne({ user: user._id });
      if (!existingSetting) {
        await Setting.create({ user: user._id, appName: company || 'Agent Simulator' });
      }
    } catch (provErr) {
      console.error('[Auth][Hydrogen 4] Workspace provisioning warning:', provErr.message);
    }

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      token,
      user: user.toJSON() // Use toJSON() to get the transformed object
    });
  } catch (err) {
    res.status(400).json({ success: false, msg: err.message });
  }
  */
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res, next) => {
  const { email, password } = req.body;

  // Validate email & password
  if (!email || !password) {
    return res.status(400).json({ success: false, msg: 'Please provide an email and password' });
  }

  // [Hydrogen 4] Case-insensitive email lookup + suspension / overdue gating
  const normalizedEmail = String(email).trim().toLowerCase();
  // [Hydrogen 4] Original: const user = await User.findOne({ email }).select('+password');
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user) {
    return res.status(401).json({ success: false, msg: 'Invalid credentials' });
  }

  // Check if password matches
  const isMatch = await user.matchPassword(password);

  if (!isMatch) {
    return res.status(401).json({ success: false, msg: 'Invalid credentials' });
  }

  // [Hydrogen 4] Reject suspended users immediately at login
  if (user.isSuspended) {
    return res.status(403).json({
      success: false,
      code: 'ACCOUNT_SUSPENDED',
      msg: 'Your account has been suspended. Please contact the Platform Super Admin.',
    });
  }

  const token = generateToken(user._id);

  res.status(200).json({
    success: true,
    token,
    user: user.toJSON() // Use toJSON() to get the transformed object
  });
};

// [Hydrogen 4] Get current authenticated user profile (respects suspension / overdue guard on protect)
exports.getMe = async (req, res) => {
  res.status(200).json({ success: true, user: req.user.toJSON ? req.user.toJSON() : req.user });
};

// [Hydrogen 4] Authenticated password update
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ success: false, msg: 'Current password and new password (min 6 chars) are required.' });
    }
    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ success: false, msg: 'Current password is incorrect.' });
    }
    user.password = newPassword;
    await user.save();
    return res.status(200).json({ success: true, msg: 'Password updated successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, msg: err.message });
  }
};