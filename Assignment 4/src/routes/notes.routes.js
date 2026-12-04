const express = require('express');
const db = require('../db');
const bus = require('../events/appEvents');
const { authenticate, authorize } = require('../middleware/auth');
const { validateNote } = require('../utils/validate');

const router = express.Router();

// Every route below requires a valid JWT.
router.use(authenticate);

function canAccess(user, note) {
  return note.userId === user.id || user.role === 'admin';
}

function ownedBy(user, noteId) {
  return db.find('notes', (note) => note.id === Number(noteId));
}

// POST /api/notes
router.post('/', (req, res) => {
  const { title, content, tags } = req.body || {};
  const errors = validateNote({ title, content });

  if (errors.length) {
    return res.status(400).json({ success: false, error: 'Validation failed', details: errors });
  }

  const note = db.insert('notes', {
    userId: req.user.id,
    title: title.trim(),
    content: content.trim(),
    tags: Array.isArray(tags) ? tags.filter((tag) => typeof tag === 'string').slice(0, 5) : [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  bus.emit('note:created', { user: req.user, note });

  return res.status(201).json({ success: true, message: 'Note created', note });
});

// GET /api/notes?search=term  (admin may pass ?scope=all)
router.get('/', (req, res) => {
  const scope = req.query.scope === 'all' && req.user.role === 'admin' ? 'all' : 'own';
  const search = String(req.query.search || '').trim().toLowerCase();

  let notes = db.filter('notes', (note) => scope === 'all' || note.userId === req.user.id);
  if (search) {
    notes = notes.filter(
      (note) =>
        note.title.toLowerCase().includes(search) || note.content.toLowerCase().includes(search)
    );
  }

  notes.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  return res.json({ success: true, scope, count: notes.length, notes });
});

// GET /api/notes/:id
router.get('/:id', (req, res) => {
  const note = ownedBy(req.user, req.params.id);

  if (!note) {
    return res.status(404).json({ success: false, error: 'Note not found' });
  }
  if (!canAccess(req.user, note)) {
    bus.emit('note:access-denied', { user: req.user, noteId: note.id, action: 'read' });
    return res.status(403).json({ success: false, error: 'This note belongs to another user' });
  }

  return res.json({ success: true, note });
});

// PUT /api/notes/:id
router.put('/:id', (req, res) => {
  const note = ownedBy(req.user, req.params.id);

  if (!note) {
    return res.status(404).json({ success: false, error: 'Note not found' });
  }
  if (!canAccess(req.user, note)) {
    bus.emit('note:access-denied', { user: req.user, noteId: note.id, action: 'update' });
    return res.status(403).json({ success: false, error: 'This note belongs to another user' });
  }

  const { title, content, tags } = req.body || {};
  const errors = validateNote({ title, content }, { partial: true });

  if (errors.length) {
    return res.status(400).json({ success: false, error: 'Validation failed', details: errors });
  }

  const patch = { updatedAt: new Date().toISOString() };
  const changed = [];
  if (title !== undefined) (patch.title = title.trim()), changed.push('title');
  if (content !== undefined) (patch.content = content.trim()), changed.push('content');
  if (Array.isArray(tags)) (patch.tags = tags.filter((tag) => typeof tag === 'string').slice(0, 5)), changed.push('tags');

  if (changed.length === 0) {
    return res.status(400).json({ success: false, error: 'Nothing to update' });
  }

  const updated = db.update('notes', note.id, patch);
  bus.emit('note:updated', { user: req.user, note: updated, fields: changed });

  return res.json({ success: true, message: 'Note updated', note: updated });
});

// DELETE /api/notes/:id
router.delete('/:id', (req, res) => {
  const note = ownedBy(req.user, req.params.id);

  if (!note) {
    return res.status(404).json({ success: false, error: 'Note not found' });
  }
  if (!canAccess(req.user, note)) {
    bus.emit('note:access-denied', { user: req.user, noteId: note.id, action: 'delete' });
    return res.status(403).json({ success: false, error: 'This note belongs to another user' });
  }

  db.remove('notes', note.id);
  bus.emit('note:deleted', { user: req.user, note });

  return res.json({ success: true, message: 'Note deleted', deletedId: note.id });
});

module.exports = router;
