# Secure Connect and Communication Platform — Lab 4

Node.js + Express backend with JWT authentication, bcrypt password hashing, role-based
access control, a protected Notes API, Socket.IO real-time chat and Node `EventEmitter`
event logging. No authentication boilerplate or starter kits are used: every token,
hash and socket handshake is handled by the code in this repo.

## Stack

| Requirement | Where it lives |
| --- | --- |
| Express routing + middleware | `server.js`, `src/routes/*` |
| bcrypt hashing / verification | `src/routes/auth.routes.js` |
| JWT issue + verify | `src/routes/auth.routes.js`, `src/middleware/auth.js` |
| Protected routes & RBAC | `src/middleware/auth.js` (`authenticate`, `authorize`) |
| Notes API (CRUD) | `src/routes/notes.routes.js` |
| Real-time chat | `src/socket/chat.js` (Socket.IO) |
| Event-driven features | `src/events/appEvents.js` |
| dotenv configuration | `.env` (loaded in `server.js`) |
| Persistence | `src/db.js` — JSON document store in `data/db.json` |

**On the database:** the brief allows "MongoDB / any preferred database". This lab uses a
small file-backed document store so it runs with no local database service and no driver
outside the permitted dependency list. All access goes through `src/db.js`
(`find` / `filter` / `insert` / `update` / `remove`), so swapping in MongoDB means
rewriting that one module.

## Setup

```bash
npm install
cp .env.example .env      # then set a long random JWT_SECRET
npm run seed              # creates the admin account (root@secureconnect.local / Admin#2026)
npm start
```

Server: `http://localhost:4100` · chat client: `http://localhost:4100/chat.html`

## API

Public

| Method | Route | Body | Notes |
| --- | --- | --- | --- |
| GET | `/api/health` | – | uptime check |
| POST | `/api/auth/signup` | `name, email, password` | password ≥ 8 chars with a letter and a digit; role is always `user` |
| POST | `/api/auth/login` | `email, password` | returns a JWT valid for `JWT_EXPIRES_IN` |

Protected — send `Authorization: Bearer <token>`

| Method | Route | Notes |
| --- | --- | --- |
| GET | `/api/auth/me` | current account |
| POST | `/api/notes` | create a note |
| GET | `/api/notes?search=` | own notes (admin: `?scope=all`) |
| GET | `/api/notes/:id` | owner or admin only |
| PUT | `/api/notes/:id` | partial update |
| DELETE | `/api/notes/:id` | owner or admin only |

Admin only (`authenticate` + `authorize('admin')`)

| Method | Route | Notes |
| --- | --- | --- |
| GET | `/api/admin/users` | accounts with note counts, never password hashes |
| PATCH | `/api/admin/users/:id/role` | promote or demote |
| GET | `/api/admin/audit` | EventEmitter audit trail |

## Socket.IO events

The handshake requires `auth: { token }`. Without a valid JWT the connection is rejected
with `AUTH_MISSING`, `AUTH_INVALID` or `AUTH_EXPIRED` before any listener runs.

| Direction | Event | Payload |
| --- | --- | --- |
| client → server | `chat:message` | `{ text }` (≤ 500 chars) + ack `{ ok, id }` |
| client → server | `chat:typing` | `boolean` |
| server → client | `chat:history` | last 20 lobby messages |
| server → client | `chat:message` | `{ id, username, text, createdAt }` |
| server → client | `chat:typing` | `{ user, typing }` |
| server → client | `presence:join` / `presence:leave` | `{ user, at }` |

## Proofs

`npm run proof` starts the server, exercises every module over HTTP and Socket.IO, and
writes the real transcript to `proofs/run-output.txt` plus the server console to
`proofs/server-console.txt`. `PROOFS.md` maps that output to each figure in the brief.
