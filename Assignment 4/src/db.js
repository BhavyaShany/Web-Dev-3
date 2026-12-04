const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const EMPTY = { users: [], notes: [], messages: [], audit: [] };

function ensureFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(EMPTY, null, 2));
}

function read() {
  ensureFile();
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    return { ...EMPTY, ...parsed };
  } catch (err) {
    console.error('[db] unreadable store, starting from an empty one:', err.message);
    return { ...EMPTY };
  }
}

function write(data) {
  ensureFile();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function nextId(rows) {
  return rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;
}

const db = {
  read,
  write,
  find(collection, predicate) {
    return read()[collection].find(predicate);
  },
  filter(collection, predicate) {
    return read()[collection].filter(predicate);
  },
  insert(collection, document) {
    const data = read();
    const row = { id: nextId(data[collection]), ...document };
    data[collection].push(row);
    write(data);
    return row;
  },
  update(collection, id, patch) {
    const data = read();
    const row = data[collection].find((item) => item.id === Number(id));
    if (!row) return null;
    Object.assign(row, patch);
    write(data);
    return row;
  },
  remove(collection, id) {
    const data = read();
    const index = data[collection].findIndex((item) => item.id === Number(id));
    if (index === -1) return false;
    data[collection].splice(index, 1);
    write(data);
    return true;
  },
  reset() {
    ensureFile();
    write({ users: [], notes: [], messages: [], audit: [] });
  },
};

module.exports = db;
