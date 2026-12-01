/* =====================================================================
   GGCC Kamoke Portal — Express + MySQL API
   Run:  npm install  →  copy .env.example to .env  →  npm start
   ===================================================================== */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { JWT_SECRET, PORT = 4000 } = process.env;
if (!JWT_SECRET || JWT_SECRET.length < 16) { console.error('Set a long JWT_SECRET in .env'); process.exit(1); }

/* ---------- MySQL connection pool ---------- */
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: +(process.env.DB_PORT || 3307),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'ggcc_portal',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true
});

const app = express();
app.use(cors({ origin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',') }));
app.use(express.json({ limit: '200kb' }));

/* ---------- helpers ---------- */
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const STATUSES = ['present', 'absent', 'late', 'leave'];

function auth(...roles) {
  return (req, res, next) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return bad(res, 'Not signed in', 401);
    try { req.user = jwt.verify(token, JWT_SECRET); } catch { return bad(res, 'Session expired. Please sign in again.', 401); }
    if (roles.length && !roles.includes(req.user.role)) return bad(res, 'You are not allowed to do this', 403);
    next();
  };
}
const STAFF = ['admin', 'faculty', 'staff'];

/* =====================================================================
   AUTH
   ===================================================================== */
app.post('/api/auth/login', wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return bad(res, 'Email and password are required');
  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [String(email).toLowerCase().trim()]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash))) return bad(res, 'Invalid email or password', 401);
  if (!u.is_active) return bad(res, 'Your account is waiting for approval by the college office', 403);
  const token = jwt.sign({ id: u.id, role: u.role, name: u.name }, JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, user: { id: u.id, name: u.name, email: u.email, role: u.role } });
}));

app.post('/api/auth/register', wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.name || String(b.name).trim().length < 3) return bad(res, 'Full name is required');
  if (!/^\S+@\S+\.\S+$/.test(b.email || '')) return bad(res, 'A valid email is required');
  if (!b.password || b.password.length < 6) return bad(res, 'Password must be at least 6 characters');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const hash = await bcrypt.hash(b.password, 10);
    const [u] = await conn.query('INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?,?,?,?,0)',
      [b.name.trim(), b.email.toLowerCase().trim(), hash, 'student']);
    await conn.query(
      `INSERT INTO students (user_id, full_name, father_name, cnic, mobile, dob, gender, address, city, district,
                             guardian_name, guardian_phone, guardian_relation, class_id, shift)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [u.insertId, b.name.trim(), b.father || null, b.cnic || null, b.mobile || null, b.dob || null, b.gender || null,
       b.address || null, b.city || null, b.district || null, b.guardianName || null, b.guardianPhone || null,
       b.guardianRelation || null, b.classId || null, b.shift || null]);
    await conn.commit();
    res.status(201).json({ message: 'Registered. Your account will be activated after approval by the college office.' });
  } catch (e) {
    await conn.rollback();
    if (e.code === 'ER_DUP_ENTRY') return bad(res, 'This email is already registered', 409);
    throw e;
  } finally { conn.release(); }
}));

app.patch('/api/students/:id/approve', auth('admin', 'staff'), wrap(async (req, res) => {
  const { rollNo, section } = req.body || {};
  if (!rollNo) return bad(res, 'Roll number is required');
  const [r] = await pool.query('UPDATE students SET roll_no = ?, section = COALESCE(?, section) WHERE id = ?', [rollNo, section || null, req.params.id]);
  if (!r.affectedRows) return bad(res, 'Student not found', 404);
  await pool.query('UPDATE users u JOIN students s ON s.user_id = u.id SET u.is_active = 1 WHERE s.id = ?', [req.params.id]);
  res.json({ approved: true });
}));

/* =====================================================================
   CLASSES
   ===================================================================== */
app.get('/api/classes', auth(), wrap(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT c.id, p.name AS program, c.term AS semester, CONCAT(p.name, ' (', c.term, ')') AS label
       FROM classes c JOIN programs p ON p.id = c.program_id ORDER BY p.name, c.term`);
  res.json(rows);
}));

/* =====================================================================
   STUDENTS
   ===================================================================== */
app.get('/api/students', auth(...STAFF), wrap(async (req, res) => {
  const { classId, semester, q } = req.query, w = [], p = [];
  if (classId) { w.push('s.class_id = ?'); p.push(classId); }
  if (semester) { w.push('c.term = ?'); p.push(semester); }
  if (q) { w.push('(s.full_name LIKE ? OR s.roll_no LIKE ? OR u.email LIKE ?)'); const l = `%${q}%`; p.push(l, l, l); }
  const [rows] = await pool.query(
    `SELECT s.id, s.roll_no AS roll, s.full_name AS name, u.email, pr.name AS program, c.term AS semester,
            s.section, s.guardian_name AS guardian, s.mobile AS contact, COALESCE(u.is_active, 1) AS active
       FROM students s
       LEFT JOIN users u    ON u.id  = s.user_id
       LEFT JOIN classes c  ON c.id  = s.class_id
       LEFT JOIN programs pr ON pr.id = c.program_id
      ${w.length ? 'WHERE ' + w.join(' AND ') : ''}
      ORDER BY s.id DESC LIMIT 500`, p);
  res.json(rows);
}));

app.post('/api/students', auth('admin', 'staff'), wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.name) return bad(res, 'Student name is required');
  try {
    const [r] = await pool.query(
      `INSERT INTO students (roll_no, full_name, father_name, cnic, mobile, dob, gender, address, guardian_name,
                             guardian_phone, class_id, section, shift)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [b.roll || null, b.name, b.father || null, b.cnic || null, b.mobile || null, b.dob || null, b.gender || null,
       b.address || null, b.guardianName || null, b.guardianPhone || null, b.classId || null, b.section || null, b.shift || null]);
    res.status(201).json({ id: r.insertId });
  } catch (e) { if (e.code === 'ER_DUP_ENTRY') return bad(res, 'This roll number already exists', 409); throw e; }
}));

app.delete('/api/students/:id', auth('admin'), wrap(async (req, res) => {
  const [r] = await pool.query('DELETE FROM students WHERE id = ?', [req.params.id]);
  r.affectedRows ? res.json({ deleted: true }) : bad(res, 'Student not found', 404);
}));

/* =====================================================================
   ATTENDANCE
   ===================================================================== */
app.get('/api/attendance/roster', auth(...STAFF), wrap(async (req, res) => {
  const { classId, date } = req.query;
  if (!classId || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return bad(res, 'classId and date (YYYY-MM-DD) are required');
  const [rows] = await pool.query(
    `SELECT s.id AS studentId, s.roll_no AS roll, s.full_name AS name, s.section, a.status, a.remarks
       FROM students s
       LEFT JOIN attendance a ON a.student_id = s.id AND a.class_id = ? AND a.att_date = ?
      WHERE s.class_id = ? ORDER BY s.roll_no`, [classId, date, classId]);
  res.json(rows);
}));

app.post('/api/attendance', auth(...STAFF), wrap(async (req, res) => {
  const { classId, date, records } = req.body || {};
  if (!classId || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return bad(res, 'classId and date are required');
  if (!Array.isArray(records) || !records.length) return bad(res, 'No attendance records sent');
  if (records.some(r => !r.studentId || !STATUSES.includes(r.status))) return bad(res, 'Every student needs a valid status');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const r of records) {
      await conn.query(
        `INSERT INTO attendance (student_id, class_id, att_date, status, remarks, marked_by) VALUES (?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), remarks = VALUES(remarks), marked_by = VALUES(marked_by)`,
        [r.studentId, classId, date, r.status, String(r.remarks || '').slice(0, 255), req.user.id]);
    }
    await conn.commit();
    res.json({ saved: records.length });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

app.get('/api/attendance', auth(...STAFF), wrap(async (req, res) => {
  const { date, classId, semester, status, q } = req.query, w = [], p = [];
  if (date) { w.push('a.att_date = ?'); p.push(date); }
  if (classId) { w.push('a.class_id = ?'); p.push(classId); }
  if (semester) { w.push('c.term = ?'); p.push(semester); }
  if (status && STATUSES.includes(status)) { w.push('a.status = ?'); p.push(status); }
  if (q) { w.push('(s.full_name LIKE ? OR s.roll_no LIKE ?)'); p.push(`%${q}%`, `%${q}%`); }
  const [rows] = await pool.query(
    `SELECT a.id, a.att_date AS date, s.roll_no AS roll, s.full_name AS name, pr.name AS program, c.term AS semester,
            s.section, a.status, a.remarks, u.name AS markedBy
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       JOIN classes c  ON c.id = a.class_id
       JOIN programs pr ON pr.id = c.program_id
       LEFT JOIN users u ON u.id = a.marked_by
      ${w.length ? 'WHERE ' + w.join(' AND ') : ''}
      ORDER BY a.att_date DESC, s.roll_no LIMIT 2000`, p);
  res.json(rows);
}));

/* =====================================================================
   NOTICES
   ===================================================================== */
app.get('/api/notices', auth(), wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT id, title, body, priority, created_at AS date FROM notices ORDER BY created_at DESC LIMIT ?', [+req.query.limit || 20]);
  res.json(rows);
}));

app.post('/api/notices', auth('admin'), wrap(async (req, res) => {
  const { title, body, priority } = req.body || {};
  if (!title) return bad(res, 'Title is required');
  const [r] = await pool.query('INSERT INTO notices (title, body, priority, created_by) VALUES (?,?,?,?)',
    [title, body || null, ['normal', 'high', 'urgent'].includes(priority) ? priority : 'normal', req.user.id]);
  res.status(201).json({ id: r.insertId });
}));

/* =====================================================================
   DASHBOARD
   ===================================================================== */
app.get('/api/dashboard', auth(...STAFF), wrap(async (_req, res) => {
  const one = async (sql) => (await pool.query(sql))[0][0].n;
  const [students, faculty, classes, today, notices, [trend], [latest]] = await Promise.all([
    one('SELECT COUNT(*) n FROM students'),
    one("SELECT COUNT(*) n FROM users WHERE role = 'faculty'"),
    one('SELECT COUNT(*) n FROM classes'),
    one('SELECT COUNT(*) n FROM attendance WHERE att_date = CURDATE()'),
    one('SELECT COUNT(*) n FROM notices'),
    pool.query(`SELECT att_date AS date, SUM(status='present') AS present, SUM(status='absent') AS absent, SUM(status='late') AS late
                  FROM attendance WHERE att_date >= CURDATE() - INTERVAL 6 DAY GROUP BY att_date ORDER BY att_date`),
    pool.query('SELECT id, title, priority, created_at AS date FROM notices ORDER BY created_at DESC LIMIT 3')
  ]);
  res.json({
    stats: { students, faculty, classes, todayAttendance: today, notices },
    trend: trend.map(t => ({ date: t.date, present: +t.present, absent: +t.absent, late: +t.late })),
    notices: latest
  });
}));

app.get('/api/health', (_req, res) => res.json({ ok: true }));

/* ---------- errors ---------- */
app.use((_req, res) => bad(res, 'Not found', 404));
app.use((err, _req, res, _next) => { console.error(err); bad(res, 'Server error', 500); });

/* ---------- first admin from .env ---------- */
async function ensureAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  const [[row]] = await pool.query("SELECT COUNT(*) n FROM users WHERE role = 'admin'");
  if (row.n) return;
  await pool.query("INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?,?,?,'admin',1)",
    ['Principal / Admin GGCC Kamoke', ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)]);
  console.log('First admin created:', ADMIN_EMAIL, '(now remove ADMIN_PASSWORD from .env)');
}

(async () => {
  await pool.query('SELECT 1');
  console.log('MySQL connected');
  await ensureAdmin();
  app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
})().catch(e => { console.error('Startup failed:', e.message); process.exit(1); });

