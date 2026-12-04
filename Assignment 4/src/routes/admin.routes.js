const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// The whole router is admin-only: authenticate first, then check the role.
router.use(authenticate, authorize('admin'));

// GET /api/admin/users
router.get('/users', (req, res) => {
  const users = db.filter('users', () => true).map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    noteCount: db.filter('notes', (note) => note.userId === user.id).length,
  }));

  return res.json({ success: true, count: users.length, users });
});

// PATCH /api/admin/users/:id/role
router.patch('/users/:id/role', (req, res) => {
  const { role } = req.body || {};

  if (!['user', 'admin'].includes(role)) {
    return res.status(400).json({ success: false, error: 'role must be "user" or "admin"' });
  }

  const target = db.find('users', (user) => user.id === Number(req.params.id));
  if (!target) {
    return res.status(404).json({ success: false, error: 'User not found' });
  }

  const updated = db.update('users', target.id, { role });

  return res.json({
    success: true,
    message: `Role updated to ${role}`,
    user: { id: updated.id, name: updated.name, email: updated.email, role: updated.role },
  });
});

// GET /api/admin/audit  (event log written by the EventEmitter listeners)
router.get('/audit', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const entries = db.read().audit.slice(-limit).reverse();
  return res.json({ success: true, count: entries.length, entries });
});

module.exports = router;
