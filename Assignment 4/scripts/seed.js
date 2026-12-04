require('dotenv').config();

const bcrypt = require('bcrypt');
const db = require('../src/db');

const ROUNDS = Number(process.env.BCRYPT_ROUNDS) || 10;

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL || 'root@secureconnect.local';
  const password = process.env.SEED_ADMIN_PASSWORD || 'Admin#2026';

  const existing = db.find('users', (user) => user.email === email);
  if (existing) {
    existing.role = 'admin';
    db.write(db.read());
    console.log(`[seed] promoted existing account ${email} to admin`);
    return;
  }

  const user = db.insert('users', {
    name: 'Lab Admin',
    email,
    passwordHash: await bcrypt.hash(password, ROUNDS),
    role: 'admin',
    createdAt: new Date().toISOString(),
  });

  console.log(`[seed] admin created: ${user.email} (id ${user.id})`);
  console.log('[seed] password comes from SEED_ADMIN_PASSWORD, default Admin#2026');
}

main().catch((err) => {
  console.error('[seed] failed:', err.message);
  process.exit(1);
});
