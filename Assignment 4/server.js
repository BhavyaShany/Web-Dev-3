require('dotenv').config();

const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('socket.io');

const authRoutes = require('./src/routes/auth.routes');
const noteRoutes = require('./src/routes/notes.routes');
const adminRoutes = require('./src/routes/admin.routes');
const { initChat } = require('./src/socket/chat');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || '*' },
});

app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    service: 'secure-connect',
    realtime: 'socket.io',
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/notes', noteRoutes);
app.use('/api/admin', adminRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, error: `No route for ${req.method} ${req.originalUrl}` });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'Malformed JSON body' });
  }
  console.error('[error]', err);
  return res.status(500).json({ success: false, error: 'Internal server error' });
});

initChat(io);

const PORT = Number(process.env.PORT) || 4100;

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[server] secure-connect on http://localhost:${PORT}`);
  console.log(`[server] chat client        http://localhost:${PORT}/chat.html`);
});

module.exports = { app, server, io };
