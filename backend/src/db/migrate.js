require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { isMysql, pool } = require('./pool');

(async () => {
  try {
    if (isMysql) {
      const mysql = require('mysql2/promise');
      const conn = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '3307', 10),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        multipleStatements: true,
      });
      const sql = fs.readFileSync(path.join(__dirname, 'schema.mysql.sql'), 'utf8');
      await conn.query(sql);
      await conn.end();
      console.log('MySQL migration completed.');
      process.exit(0);
    }

    const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await pool.query(sql);
    console.log('Migration completed.');
    process.exit(0);
  } catch (e) {
    console.error('Migration failed:', e);
    process.exit(1);
  }
})();
