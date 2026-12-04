const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const bus = require('../events/appEvents');
const { authenticate } = require('../middleware/auth');
const { validateSignup } = require('../utils/validate');

const router = express.Router();

const ROUNDS = Number(process.env.BCRYPT_ROUNDS) || 10;

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt };
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, name: user.name, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
  );
}

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  const { name, email, password } = req.body || {};
  const errors = validateSignup({ name, email, password });

  if (errors.length) {
    return res.status(400).json({ success: false, error: 'Validation failed', details: errors });
  }

  const normalisedEmail = email.trim().toLowerCase();
  if (db.find('users', (user) => user.email === normalisedEmail)) {
    return res.status(409).json({ success: false, error: 'An account with that email already exists' });
  }

  // Self-signup can never mint an admin; roles are promoted through the admin API.
  const passwordHash = await bcrypt.hash(password, ROUNDS);
  const user = db.insert('users', {
    name: name.trim(),
    email: normalisedEmail,
    passwordHash,
    role: 'user',
    createdAt: new Date().toISOString(),
  });

  bus.emit('user:registered', { user });

  return res.status(201).json({
    success: true,
    message: 'Account created',
    user: publicUser(user),
    token: signToken(user),
  });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ success: false, error: 'email and password are required' });
  }

  const user = db.find('users', (candidate) => candidate.email === email.trim().toLowerCase());

  // Same response for unknown email and wrong password so accounts cannot be enumerated.
  const storedHash = user ? user.passwordHash : '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinvalid';
  const passwordMatches = await bcrypt.compare(password, storedHash);

  if (!user || !passwordMatches) {
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }

  bus.emit('user:logged-in', { user });

  return res.json({
    success: true,
    message: 'Logged in',
    user: publicUser(user),
    token: signToken(user),
  });
});

// GET /api/auth/me  (protected)
router.get('/me', authenticate, (req, res) => {
  const user = db.find('users', (candidate) => candidate.id === req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, error: 'User no longer exists' });
  }
  return res.json({ success: true, user: publicUser(user) });
});

module.exports = router;
