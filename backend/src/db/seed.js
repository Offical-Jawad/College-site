require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('./pool');

async function getOrCreateUser(email, password, role, fullName, phone) {
  const found = await pool.query('SELECT id FROM users WHERE email=$1', [email]);
  if (found.rows.length) return found.rows[0].id;
  const hash = await bcrypt.hash(password, 10);
  const ins = await pool.query(
    'INSERT INTO users (email,password_hash,role,full_name,phone) VALUES ($1,$2,$3,$4,$5)',
    [email, hash, role, fullName, phone]
  );
  return ins.insertId || ins.rows[0].id;
}

(async () => {
  try {
    console.log('Ensuring admin account exists...');

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@ggcck.edu.pk';
    const adminPass = process.env.ADMIN_PASSWORD || 'Admin@12345';
    const adminName = process.env.ADMIN_NAME || 'Rana Sarfraz Nawaz';

    await getOrCreateUser(adminEmail, adminPass, 'admin', adminName, '+923001234567');
    console.log(`Admin ready: ${adminEmail}`);

    process.exit(0);
  } catch (e) {
    console.error('Seed failed:', e);
    process.exit(1);
  }
})();
