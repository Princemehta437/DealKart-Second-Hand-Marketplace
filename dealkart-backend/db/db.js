// ===========================================
// Database - uses sql.js (pure JS SQLite)
// Works on Node v24, no build tools needed.
// ===========================================
const path = require('path');
const fs   = require('fs');
require('dotenv').config();

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(__dirname, 'dealkart.db');

const initSqlJs = require('sql.js');

let _db = null;

// Initialise synchronously by calling the promise and blocking.
// We use a trick: run the async init ONCE at startup using
// a synchronous-looking wrapper via a shared variable.
function loadDB() {
  if (_db) return _db;

  // sql.js v1.x: initSqlJs() returns a Promise<SqlJsStatic>
  // We need to resolve it synchronously at startup.
  // The cleanest way on Node is to use a child_process trick,
  // but the simplest is: call it and cache via a "ready" flag.
  throw new Error('DB not ready yet — call initDB() first and await it.');
}

async function initDB() {
  if (_db) return _db;

  const SQL = await initSqlJs();

  let filebuffer = null;
  if (fs.existsSync(DB_PATH)) {
    filebuffer = fs.readFileSync(DB_PATH);
  }

  _db = filebuffer
    ? new SQL.Database(filebuffer)
    : new SQL.Database();

  // Enable foreign keys
  _db.run('PRAGMA foreign_keys = ON;');

  // Run schema (CREATE TABLE IF NOT EXISTS — safe to run every time)
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  _db.run(schema);

  flush();
  console.log('[DB] SQLite ready at', DB_PATH);
  return _db;
}

function flush() {
  if (!_db) return;
  const data = _db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// ── Helper: bind params ──────────────────────
// sql.js uses positional ? params bound as an array.
// better-sqlite3 spread args, so we normalise here.
function bindParams(args) {
  // flatten one level so callers can do .get(a, b) or .get([a,b])
  return args.flat();
}

// ── Adapter: mimics better-sqlite3 sync API ──
// db.prepare('SELECT ...').get(a, b)
// db.prepare('INSERT ...').run(a, b)
// db.prepare('SELECT ...').all(a, b)
const adapter = {
  prepare(sql) {
    return {
      // Return first row as plain object, or undefined
      get(...args) {
        if (!_db) throw new Error('DB not initialised');
        const stmt = _db.prepare(sql);
        const rows = [];
        stmt.bind(bindParams(args));
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows[0];
      },
      // Return all rows as array of plain objects
      all(...args) {
        if (!_db) throw new Error('DB not initialised');
        const stmt = _db.prepare(sql);
        stmt.bind(bindParams(args));
        const rows = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
      },
      // Execute write statement, return { lastInsertRowid, changes }
      run(...args) {
        if (!_db) throw new Error('DB not initialised');
        _db.run(sql, bindParams(args));
        const idRow = _db.exec('SELECT last_insert_rowid()');
        const chRow = _db.exec('SELECT changes()');
        const lastInsertRowid = idRow[0]?.values[0][0] ?? 0;
        const changes         = chRow[0]?.values[0][0] ?? 0;
        flush();
        return { lastInsertRowid, changes };
      }
    };
  },

  // Execute raw SQL (schema, pragmas, etc.)
  exec(sql) {
    if (!_db) throw new Error('DB not initialised');
    _db.run(sql);
    flush();
  },

  // No-op — sql.js doesn't need pragma() calls the same way
  pragma() {}
};

module.exports = { adapter, initDB, flush };
