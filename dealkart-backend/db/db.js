const path = require('path');
const fs   = require('fs');
require('dotenv').config();

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(__dirname, 'dealkart.db');

const initSqlJs = require('sql.js');

let _db = null;

function loadDB() {
  if (_db) return _db;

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

  _db.run('PRAGMA foreign_keys = ON;');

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

function bindParams(args) {

  return args.flat();
}

const adapter = {
  prepare(sql) {
    return {

      get(...args) {
        if (!_db) throw new Error('DB not initialised');
        const stmt = _db.prepare(sql);
        const rows = [];
        stmt.bind(bindParams(args));
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows[0];
      },

      all(...args) {
        if (!_db) throw new Error('DB not initialised');
        const stmt = _db.prepare(sql);
        stmt.bind(bindParams(args));
        const rows = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
      },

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

  exec(sql) {
    if (!_db) throw new Error('DB not initialised');
    _db.run(sql);
    flush();
  },

  pragma() {}
};

module.exports = { adapter, initDB, flush };

