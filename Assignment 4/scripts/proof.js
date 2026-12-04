/**
 * Capture script for the Lab 4 report.
 *
 * Runs the real server and drives it over HTTP + Socket.IO so every screenshot
 * in PROOFS.md comes from an actual run, not from edited sample output.
 *
 *   node scripts/proof.js
 */
require('dotenv').config();

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { io } = require('socket.io-client');

const PORT = Number(process.env.PORT) || 4100;
const BASE = `http://localhost:${PORT}`;
const OUT = path.join(__dirname, '..', 'proofs');

const stamp = Date.now().toString().slice(-6);
const ROUTE = Math.random().toString(36).slice(2, 7);
const ACCOUNT_A = `mira.rao.${stamp}@northwind.dev`;
const ACCOUNT_B = `dev.patel.${stamp}@northwind.dev`;
const ADMIN = `root@secureconnect.local`;
const ADMIN_PASSWORD = 'Admin#2026';
const PASSWORD = `Orbit${stamp}A`;

const lines = [];
let failures = 0;

function say(text = '') {
  lines.push(text);
  console.log(text);
}

function block(title) {
  say('');
  say(`=== ${title} ===`);
}

async function call(method, url, { token, body } = {}) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await res.json().catch(() => ({}));
  return { status: res.status, payload };
}

function expect(label, actual, wanted) {
  const ok = actual === wanted;
  if (!ok) failures += 1;
  say(`[${ok ? 'PASS' : 'FAIL'}] ${label}: expected ${wanted}, got ${actual}`);
}

function waitForServer(timeoutMs = 15000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const res = await fetch(`${BASE}/api/health`);
        if (res.ok) return resolve();
      } catch (err) {
        /* server still booting */
      }
      if (Date.now() - started > timeoutMs) return reject(new Error('server did not start'));
      setTimeout(tick, 250);
    };
    tick();
  });
}

async function main() {
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const serverLog = [];
  server.stdout.on('data', (chunk) => serverLog.push(chunk.toString()));
  server.stderr.on('data', (chunk) => serverLog.push(chunk.toString()));

  try {
    await waitForServer();

    block('1. Health check');
    const health = await call('GET', '/api/health');
    say(JSON.stringify(health.payload));
    expect('health status', health.status, 200);

    block('2. Signup (bcrypt hashing + JWT issued)');
    const signupA = await call('POST', '/api/auth/signup', {
      body: { name: 'Mira Rao', email: ACCOUNT_A, password: PASSWORD },
    });
    say(`POST /api/auth/signup -> ${signupA.status}`);
    say(JSON.stringify(signupA.payload, null, 2));

    const signupB = await call('POST', '/api/auth/signup', {
      body: { name: 'Dev Patel', email: ACCOUNT_B, password: PASSWORD },
    });
    say(`second account -> ${signupB.status} (${signupB.payload.user.email})`);
    expect('signup A', signupA.status, 201);
    expect('signup B', signupB.status, 201);
    expect('duplicate email rejected', (await call('POST', '/api/auth/signup', {
      body: { name: 'Mira Rao', email: ACCOUNT_A, password: PASSWORD },
    })).status, 409);
    expect('weak password rejected', (await call('POST', '/api/auth/signup', {
      body: { name: 'No Digits', email: `weak.${stamp}@northwind.dev`, password: 'password' },
    })).status, 400);

    block('3. Login (bcrypt compare, wrong password rejected)');
    const loginA = await call('POST', '/api/auth/login', { body: { email: ACCOUNT_A, password: PASSWORD } });
    say(`POST /api/auth/login -> ${loginA.status}`);
    say(JSON.stringify(loginA.payload, null, 2));

    const wrongPassword = await call('POST', '/api/auth/login', { body: { email: ACCOUNT_A, password: 'Orbit000000X' } });
    say(`wrong password -> ${wrongPassword.status} ${JSON.stringify(wrongPassword.payload)}`);
    expect('login A', loginA.status, 200);
    expect('wrong password', wrongPassword.status, 401);

    const tokenA = loginA.payload.token;
    const tokenB = signupB.payload.token;

    block('4. Protected route without a token');
    const noToken = await call('GET', '/api/notes');
    say(`GET /api/notes (no header) -> ${noToken.status} ${JSON.stringify(noToken.payload)}`);
    const badToken = await call('GET', '/api/notes', { token: 'not.a.real.jwt' });
    say(`GET /api/notes (garbage token) -> ${badToken.status} ${JSON.stringify(badToken.payload)}`);
    expect('notes without token', noToken.status, 401);
    expect('notes with invalid token', badToken.status, 401);

    block('5. Notes API with a valid JWT');
    const created = await call('POST', '/api/notes', {
      token: tokenA,
      body: {
        title: `Orbit review ${ROUTE}`,
        content: `Track the ${ROUTE} hand-off and rotate the staging key before Friday.`,
        tags: ['orbit', ROUTE],
      },
    });
    say(`POST /api/notes -> ${created.status}`);
    say(JSON.stringify(created.payload, null, 2));
    const noteId = created.payload.note.id;

    const updated = await call('PUT', `/api/notes/${noteId}`, {
      token: tokenA,
      body: { content: `Hand-off closed for ${ROUTE}. Staging key rotated.` },
    });
    say(`PUT /api/notes/${noteId} -> ${updated.status} ${JSON.stringify(updated.payload.note.content)}`);

    const listed = await call('GET', '/api/notes', { token: tokenA });
    say(`GET /api/notes -> ${listed.status}, count=${listed.payload.count}`);

    block('6. Ownership isolation (user B cannot read user A note)');
    const stolen = await call('GET', `/api/notes/${noteId}`, { token: tokenB });
    say(`GET /api/notes/${noteId} as other user -> ${stolen.status} ${JSON.stringify(stolen.payload)}`);
    expect('cross-user read blocked', stolen.status, 403);

    block('7. Role-based access control');
    const adminLogin = await call('POST', '/api/auth/login', { body: { email: ADMIN, password: ADMIN_PASSWORD } });
    say(`admin login -> ${adminLogin.status}`);
    expect('admin login', adminLogin.status, 200);
    const adminToken = adminLogin.payload.token;

    const asUser = await call('GET', '/api/admin/users', { token: tokenA });
    say(`GET /api/admin/users as "user" -> ${asUser.status} ${JSON.stringify(asUser.payload)}`);
    expect('RBAC blocks normal user', asUser.status, 403);

    const asAdmin = await call('GET', '/api/admin/users', { token: adminToken });
    say(`GET /api/admin/users as "admin" -> ${asAdmin.status}, ${asAdmin.payload.count} accounts`);
    say(JSON.stringify(asAdmin.payload.users, null, 2));
    expect('RBAC allows admin', asAdmin.status, 200);

    block('8. EventEmitter audit trail');
    const audit = await call('GET', '/api/admin/audit?limit=8', { token: adminToken });
    say(JSON.stringify(audit.payload.entries, null, 2));

    block('9. Real-time chat over Socket.IO (two authenticated clients)');
    const socketA = io(BASE, { auth: { token: tokenA }, transports: ['websocket'] });
    const socketB = io(BASE, { auth: { token: tokenB }, transports: ['websocket'] });
    const receivedByB = [];
    socketB.on('chat:message', (message) => receivedByB.push(message));

    await Promise.all([
      new Promise((resolve, reject) => {
        socketA.on('connect', resolve);
        socketA.on('connect_error', reject);
      }),
      new Promise((resolve, reject) => {
        socketB.on('connect', resolve);
        socketB.on('connect_error', reject);
      }),
    ]);
    say(`socket A connected: ${socketA.id}`);
    say(`socket B connected: ${socketB.id}`);

    // A third socket with no token must be rejected at the handshake.
    const anonymous = io(BASE, { auth: {}, transports: ['websocket'], reconnection: false });
    const handshakeError = await new Promise((resolve) => {
      anonymous.on('connect', () => resolve('CONNECTED (unexpected)'));
      anonymous.on('connect_error', (err) => resolve(err.message));
    });
    say(`unauthenticated socket -> ${handshakeError}`);
    expect('socket handshake requires JWT', handshakeError, 'AUTH_MISSING');
    anonymous.close();

    const ack = await new Promise((resolve) => {
      socketA.emit('chat:message', { text: `route ${ROUTE} is live — deploy window confirmed` }, resolve);
    });
    say(`chat:message ack -> ${JSON.stringify(ack)}`);
    await new Promise((resolve) => setTimeout(resolve, 400));
    say(`socket B received ${receivedByB.length} message(s)`);
    if (receivedByB[0]) say(`  "${receivedByB[0].username}": ${receivedByB[0].text}`);
    expect('peer received broadcast', receivedByB.length, 1);

    socketA.emit('chat:typing', true);
    await new Promise((resolve) => setTimeout(resolve, 200));

    socketA.close();
    socketB.close();

    block('10. Delete note');
    const deleted = await call('DELETE', `/api/notes/${noteId}`, { token: tokenA });
    say(`DELETE /api/notes/${noteId} -> ${deleted.status} ${JSON.stringify(deleted.payload)}`);
    const gone = await call('GET', `/api/notes/${noteId}`, { token: tokenA });
    say(`GET after delete -> ${gone.status} ${JSON.stringify(gone.payload)}`);
    expect('delete removes note', gone.status, 404);

    say('');
    say(`RESULT: ${failures === 0 ? 'all checks passed' : failures + ' check(s) failed'}`);

    fs.writeFileSync(path.join(OUT, 'run-output.txt'), lines.join('\n') + '\n');
    fs.writeFileSync(path.join(OUT, 'server-console.txt'), serverLog.join(''));
    console.log(`\n[saved] proofs/run-output.txt and proofs/server-console.txt`);
  } finally {
    server.kill();
  }

  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('[proof] failed:', err);
  process.exit(1);
});
