const jwt = require('jsonwebtoken');
const db = require('../db');
const bus = require('../events/appEvents');

const ROOM = 'lobby';
const MAX_LENGTH = 500;

function initialsOf(name) {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase())
    .join('');
}

/**
 * Real-time layer. The handshake token is verified before any socket event is
 * accepted, so a socket can never act as another user.
 */
function initChat(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error('AUTH_MISSING'));

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = { id: payload.sub, name: payload.name, role: payload.role };
      return next();
    } catch (err) {
      return next(new Error(err.name === 'TokenExpiredError' ? 'AUTH_EXPIRED' : 'AUTH_INVALID'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket;
    console.log(`[socket] connected  ${user.name} (role=${user.role}, id=${socket.id})`);

    socket.join(ROOM);
    socket.emit('chat:history', db.filter('messages', (message) => message.room === ROOM).slice(-20));
    io.to(ROOM).emit('presence:join', { user: user.name, initials: initialsOf(user.name), at: new Date().toISOString() });

    socket.on('chat:message', (payload, ack) => {
      const text = String((payload && payload.text) || '').trim();

      if (!text) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Message text is required' });
        return;
      }
      if (text.length > MAX_LENGTH) {
        if (typeof ack === 'function') ack({ ok: false, error: `Message exceeds ${MAX_LENGTH} characters` });
        return;
      }

      const message = db.insert('messages', {
        room: ROOM,
        userId: user.id,
        username: user.name,
        text,
        createdAt: new Date().toISOString(),
      });

      io.to(ROOM).emit('chat:message', message);
      bus.emit('chat:message', { user, text });
      if (typeof ack === 'function') ack({ ok: true, id: message.id });
    });

    socket.on('chat:typing', (isTyping) => {
      socket.to(ROOM).emit('chat:typing', { user: user.name, typing: Boolean(isTyping) });
    });

    socket.on('disconnect', (reason) => {
      console.log(`[socket] disconnected ${user.name} (${reason})`);
      io.to(ROOM).emit('presence:leave', { user: user.name, at: new Date().toISOString() });
    });
  });
}

module.exports = { initChat, ROOM };
