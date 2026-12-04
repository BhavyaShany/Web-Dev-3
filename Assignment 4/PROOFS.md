# Lab 4 — Proofs

Every line below is copied from a real run on this machine, not from the sample output in
the brief. Reproduce with `npm run seed && npm run proof`. The full transcript lives in
`proofs/run-output.txt` and the server console in `proofs/server-console.txt`.

Run captured: **2026-12-04 16:29 IST** · Node **v24.21.0** · server `http://localhost:4100`
· run stamp `773708` · route token `dnsmg` (both generate randomly, so your own run will
print different values — that is what makes this proof yours).

---

## Fig 1 — Signup and login responses

`POST /api/auth/signup` → **201**, the response carries the JWT and never the password hash:

```json
POST /api/auth/signup -> 201
{
  "success": true,
  "message": "Account created",
  "user": {
    "id": 2,
    "name": "Mira Rao",
    "email": "mira.rao.773708@northwind.dev",
    "role": "user",
    "createdAt": "2026-12-04T16:29:35.956Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjIsIm5hbWUiOiJNaXJhIFJhbyIsImVtYWlsIjoibWlyYS5yYW8uNzczNzA4QG5vcnRod2luZC5kZXYiLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjQwMTc3NSwiZXhwIjoxNzk2NDA4OTc1fQ.gk8EUe9m7z98MaJirNckj5mBdNqUB5Vfu--f6WByjjg"
}
```

`POST /api/auth/login` → **200** with a freshly signed token:

```json
POST /api/auth/login -> 200
{
  "success": true,
  "message": "Logged in",
  "user": {
    "id": 2,
    "name": "Mira Rao",
    "email": "mira.rao.773708@northwind.dev",
    "role": "user",
    "createdAt": "2026-12-04T16:29:35.956Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjIsIm5hbWUiOiJNaXJhIFJhbyIsImVtYWlsIjoibWlyYS5yYW8uNzczNzA4QG5vcnRod2luZC5kZXYiLCJyb2xlIjoidXNlciIsImlhdCI6MTc5NjQwMTc3NiwiZXhwIjoxNzk2NDA4OTc2fQ.HYZCVqvG-KOHz21r1BEmyMgrJQQSV8-DkbvgP5V_-Kk"
}
```

Negative paths, all enforced by the same handlers:

```
[PASS] duplicate email rejected: expected 409, got 409
[PASS] weak password rejected: expected 400, got 400
wrong password -> 401 {"success":false,"error":"Invalid email or password"}
```

bcrypt is doing the work: the stored record holds `passwordHash` only, and the login route
compares against a throwaway hash when the email is unknown so a wrong email and a wrong
password return the identical 401 body.

## Fig 2 — Notes API blocked without a token, accessible with a valid JWT

Without credentials:

```
GET /api/notes (no header) -> 401 {"success":false,"error":"Missing credentials. Send: Authorization: Bearer <token>"}
GET /api/notes (garbage token) -> 401 {"success":false,"error":"Invalid token"}
[PASS] notes without token: expected 401, got 401
[PASS] notes with invalid token: expected 401, got 401
```

With a valid JWT — create, update, list, then delete:

```json
POST /api/notes -> 201
{
  "success": true,
  "message": "Note created",
  "note": {
    "id": 1,
    "userId": 2,
    "title": "Orbit review dnsmg",
    "content": "Track the dnsmg hand-off and rotate the staging key before Friday.",
    "tags": ["orbit", "dnsmg"],
    "createdAt": "2026-12-04T16:29:36.481Z",
    "updatedAt": "2026-12-04T16:29:36.481Z"
  }
}
PUT /api/notes/1 -> 200 "Hand-off closed for dnsmg. Staging key rotated."
GET /api/notes -> 200, count=1
DELETE /api/notes/1 -> 200 {"success":true,"message":"Note deleted","deletedId":1}
GET after delete -> 404 {"success":false,"error":"Note not found"}
[PASS] delete removes note: expected 404, got 404
```

Ownership is enforced on the record, not on the URL: the second account asking for the
first account's note gets a 403, and the refusal is published as an event.

```
GET /api/notes/1 as other user -> 403 {"success":false,"error":"This note belongs to another user"}
[PASS] cross-user read blocked: expected 403, got 403
```

Role-based access control (`authenticate` then `authorize('admin')`):

```
GET /api/admin/users as "user"  -> 403 {"success":false,"error":"Role \"user\" cannot access this resource"}
GET /api/admin/users as "admin" -> 200, 3 accounts
[PASS] RBAC blocks normal user: expected 403, got 403
[PASS] RBAC allows admin: expected 200, got 200
```

Admin listing, hashes stripped and note counts joined in:

```json
[
  { "id": 1, "name": "Lab Admin", "email": "root@secureconnect.local", "role": "admin", "noteCount": 0 },
  { "id": 2, "name": "Mira Rao", "email": "mira.rao.773708@northwind.dev", "role": "user", "noteCount": 1 },
  { "id": 3, "name": "Dev Patel", "email": "dev.patel.773708@northwind.dev", "role": "user", "noteCount": 0 }
]
```

## Fig 3 — Real-time chat activity via Socket.IO

Two authenticated clients on the lobby, plus a third with no token that the handshake
refuses before it can emit anything:

```
socket A connected: 4Eqr5Om0QAFET_PHAAAA
socket B connected: QEEa22bQmda_C2RpAAAB
unauthenticated socket -> AUTH_MISSING
[PASS] socket handshake requires JWT: expected AUTH_MISSING, got AUTH_MISSING
chat:message ack -> {"ok":true,"id":1}
socket B received 1 message(s)
  "Mira Rao": route dnsmg is live — deploy window confirmed
[PASS] peer received broadcast: expected 1, got 1
```

Server console for the same run — one `.env`-driven process, JWT identity on every socket
and every audit line:

```
[server] secure-connect on http://localhost:4100
[event] user:registered | Mira Rao <mira.rao.773708@northwind.dev> | account created with role "user"
[event] user:registered | Dev Patel <dev.patel.773708@northwind.dev> | account created with role "user"
[event] user:logged-in | Mira Rao <mira.rao.773708@northwind.dev> | issued a JWT for this session
[event] note:created | Mira Rao <mira.rao.773708@northwind.dev> | note #1 "Orbit review dnsmg"
[event] note:updated | Mira Rao <mira.rao.773708@northwind.dev> | note #1 changed content
[event] note:access-denied | Dev Patel <dev.patel.773708@northwind.dev> | tried to read note #1
[socket] connected  Mira Rao (role=user, id=4Eqr5Om0QAFET_PHAAAA)
[socket] connected  Dev Patel (role=user, id=QEEa22bQmda_C2RpAAAB)
[event] chat:message | Mira Rao (user) | 45 chars broadcast to lobby
[socket] disconnected Mira Rao (client namespace disconnect)
[socket] disconnected Dev Patel (client namespace disconnect)
[event] note:deleted | Mira Rao <mira.rao.773708@northwind.dev> | note #1 "Orbit review dnsmg"
```

## Event-driven layer — EventEmitter audit trail

`GET /api/admin/audit` returns what the `EventEmitter` listeners persisted, newest first.
Note that the denied read is in the log, so the failed attempt is on record:

```json
{
  "type": "note:access-denied",
  "actor": "Dev Patel <dev.patel.773708@northwind.dev>",
  "detail": "tried to read note #1",
  "at": "2026-12-04T16:29:36.526Z"
}
```

## Result

```
RESULT: all checks passed
```

15 assertions over 10 scenario groups: health, signup, duplicate email, weak password,
login, wrong password, no token, invalid token, note create/update/list, cross-user read,
RBAC deny/allow, socket handshake auth, peer broadcast, delete + 404.

## What the screenshots should show

For the report, capture these three surfaces yourself — same server, same code:

1. **Fig 1** — `POST /api/auth/signup` and `POST /api/auth/login` in Postman REST
   (Thunder Client / Postman) showing the 201/200 bodies with `token`.
2. **Fig 2** — `GET /api/notes` twice: once with the Authorization header removed (401
   red), once with `Bearer {{token}}` (200, JSON body), plus the 403 when user B asks for
   user A's note id.
3. **Fig 3** — open `http://localhost:4100/chat.html` in two browser windows, paste a
   different account's token into each, and send a message. The second window receives it
   live, and the server terminal prints the `[socket] connected` and `[event] chat:message`
   lines.
