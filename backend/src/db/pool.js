require('dotenv').config();
const path = require('path');
const fs = require('fs');

const dbClient = (process.env.DB_CLIENT || '').toLowerCase();
const dbUrl = process.env.DATABASE_URL || '';
const isMysql = dbClient === 'mysql' || dbUrl.startsWith('mysql://');

let poolAdapter;

/**
 * Converts PostgreSQL-style numbered placeholders ($1, $2, ...) into MySQL `?`
 * placeholders with an appropriately ordered parameter array, turning undefined into null.
 */
function mapPgPlaceholdersToMysql(sql, params = []) {
  const mappedParams = [];
  const mappedSql = sql.replace(/\$(\d+)/g, (_, idxStr) => {
    const idx = parseInt(idxStr, 10) - 1;
    const val = params[idx];
    mappedParams.push(val === undefined ? null : val);
    return '?';
  });
  return { mappedSql, mappedParams };
}

if (isMysql) {
  const mysql = require('mysql2/promise');

  const baseConfig = dbUrl.startsWith('mysql://')
    ? { uri: dbUrl }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '3307', 10),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'ggcc_portal',
      };

  const mysqlPool = mysql.createPool({
    ...baseConfig,
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: true,
    multipleStatements: true,
  });

  const queryFn = async (text, params = []) => {
    const { mappedSql, mappedParams } = mapPgPlaceholdersToMysql(text, params);
    const [result] = await mysqlPool.query(mappedSql, mappedParams);
    if (Array.isArray(result)) {
      return { rows: result, rowCount: result.length };
    }
    return {
      rows: result.insertId ? [{ id: result.insertId }] : [],
      insertId: result.insertId || 0,
      rowCount: result.affectedRows || 0,
      affectedRows: result.affectedRows || 0,
    };
  };

  poolAdapter = {
    isMysql: true,
    query: queryFn,
    rawPool: mysqlPool,
    end: () => mysqlPool.end(),
  };
} else {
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
      isMysql: false,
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
    poolAdapter.isMysql = false;
  }
}

module.exports = {
  isMysql,
  query: (text, params) => poolAdapter.query(text, params),
  pool: poolAdapter,
};
