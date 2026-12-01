require('dotenv').config();
const path = require('path');
const fs = require('fs');

let poolAdapter;

const dbUrl = process.env.DATABASE_URL || '';
const useEmbedded = !dbUrl || dbUrl.includes('CHANGE_ME') || dbUrl.startsWith('embedded');

if (useEmbedded) {
  const { PGlite } = require('@electric-sql/pglite');
  const dataDir = path.resolve(__dirname, '../../data/pgdata');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const db = new PGlite(dataDir);

  const queryFn = async (text, params) => {
    if ((!params || params.length === 0) && text.includes(';')) {
      await db.exec(text);
      return { rows: [], rowCount: 0 };
    }
    return await db.query(text, params);
  };

  poolAdapter = {
    query: queryFn,
    on: () => {},
    end: () => db.close(),
  };
} else {
  const { Pool } = require('pg');
  const pgPool = new Pool({
    connectionString: dbUrl,
    max: 20,
    idleTimeoutMillis: 30000,
  });
  pgPool.on('error', (err) => {
    console.error('Unexpected PG pool error', err);
  });
  poolAdapter = pgPool;
}

module.exports = {
  query: (text, params) => poolAdapter.query(text, params),
  pool: poolAdapter,
};
