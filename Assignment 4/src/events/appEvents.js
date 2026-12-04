const EventEmitter = require('events');
const db = require('../db');

const AUDIT_LIMIT = 50;

/**
 * A single application-wide event bus. Routes and sockets only publish events;
 * listeners below decide what happens, which keeps side effects out of handlers.
 */
const bus = new EventEmitter();

function actorLabel(actor) {
  if (!actor) return 'system';
  // Socket users are built from the JWT payload and carry no email.
  return actor.email ? `${actor.name} <${actor.email}>` : `${actor.name} (${actor.role})`;
}

function record(type, actor, detail) {
  const entry = {
    type,
    actor: actorLabel(actor),
    detail,
    at: new Date().toISOString(),
  };

  const data = db.read();
  data.audit.push(entry);
  data.audit = data.audit.slice(-AUDIT_LIMIT);
  db.write(data);

  console.log(`[event] ${type} | ${entry.actor} | ${detail}`);
}

bus.on('user:registered', ({ user }) =>
  record('user:registered', user, `account created with role "${user.role}"`)
);

bus.on('user:logged-in', ({ user }) =>
  record('user:logged-in', user, 'issued a JWT for this session')
);

bus.on('note:created', ({ user, note }) =>
  record('note:created', user, `note #${note.id} "${note.title}"`)
);

bus.on('note:updated', ({ user, note, fields }) =>
  record('note:updated', user, `note #${note.id} changed ${fields.join(', ')}`)
);

bus.on('note:deleted', ({ user, note }) =>
  record('note:deleted', user, `note #${note.id} "${note.title}"`)
);

bus.on('note:access-denied', ({ user, noteId, action }) =>
  record('note:access-denied', user, `tried to ${action} note #${noteId}`)
);

bus.on('chat:message', ({ user, text }) =>
  record('chat:message', user, `${text.length} chars broadcast to lobby`)
);

module.exports = bus;
