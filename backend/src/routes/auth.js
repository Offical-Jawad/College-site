const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { query } = require('../db/pool');
const { authRequired } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { getPermissionsForRole } = require('../utils/rbac');
const {
  signJwt,
  isStrongPassword,
  stripSensitiveFields,
  getClientIp,
  getUserAgent,
} = require('../utils/security');

const router = express.Router();

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_WINDOW_MINUTES = 15;
const BCRYPT_ROUNDS = 12;

async function recordLoginAttempt({ email, userId = null, req, success = false, failureReason = null }) {
  try {
    await query(
      `INSERT INTO login_attempts (email, user_id, ip_address, user_agent, success, failure_reason)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        String(email || '').toLowerCase().slice(0, 255),
        userId || null,
        getClientIp(req),
        getUserAgent(req),
        success ? 1 : 0,
        failureReason ? String(failureReason).slice(0, 120) : null,
      ]
    );
  } catch (err) {
    console.error('Login attempt logging failed:', err.message);
  }
}

async function isEmailTemporarilyLocked(cleanEmail) {
  const r = await query(
    `SELECT COUNT(*) AS fail_count
     FROM login_attempts
     WHERE email = $1
       AND success = 0
       AND attempted_at >= DATE_SUB(NOW(), INTERVAL ${LOCK_WINDOW_MINUTES} MINUTE)
       AND id > COALESCE(
         (SELECT MAX(id) FROM login_attempts WHERE email = $1 AND success = 1),
         0
       )`,
    [cleanEmail]
  );
  const fails = Number(r.rows[0]?.fail_count) || 0;
  return fails >= MAX_FAILED_ATTEMPTS;
}

router.post('/login',
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isString().isLength({ min: 1 }).withMessage('Password is required'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) return res.status(400).json({ error: 'Invalid input', details: errs.array() });

    const cleanEmail = String(req.body.email || '').toLowerCase().trim();
    const password = String(req.body.password || '');

    if (await isEmailTemporarilyLocked(cleanEmail)) {
      await recordLoginAttempt({ email: cleanEmail, req, success: false, failureReason: 'account_locked' });
      await logAudit(req, {
        action: 'login_locked',
        module: 'security',
        entityType: 'user',
        description: `Blocked login attempt for locked account (${cleanEmail})`,
        user: { id: null, name: cleanEmail, role: 'anonymous' },
      });
      return res.status(429).json({
        error: `Too many failed login attempts. Please wait ${LOCK_WINDOW_MINUTES} minutes or contact Administrator.`,
      });
    }

    const r = await query('SELECT * FROM users WHERE email=$1 LIMIT 1', [cleanEmail]);
    if (!r.rows.length) {
      await recordLoginAttempt({ email: cleanEmail, req, success: false, failureReason: 'invalid_credentials' });
      await logAudit(req, {
        action: 'login_failed',
        module: 'security',
        entityType: 'user',
        description: `Failed login for unknown email (${cleanEmail})`,
        user: { id: null, name: cleanEmail, role: 'anonymous' },
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const u = r.rows[0];
    if (!u.is_active) {
      await recordLoginAttempt({ email: cleanEmail, userId: u.id, req, success: false, failureReason: 'account_inactive' });
      await logAudit(req, {
        action: 'login_blocked_inactive',
        module: 'security',
        entityType: 'user',
        entityId: u.id,
        description: `Blocked sign-in on inactive account (${cleanEmail})`,
        user: { id: u.id, name: u.full_name, role: u.role },
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const ok = await bcrypt.compare(password, u.password_hash);
    if (!ok) {
      await recordLoginAttempt({ email: cleanEmail, userId: u.id, req, success: false, failureReason: 'invalid_credentials' });
      await logAudit(req, {
        action: 'login_failed',
        module: 'security',
        entityType: 'user',
        entityId: u.id,
        description: `Invalid password attempt for ${cleanEmail}`,
        user: { id: u.id, name: u.full_name, role: u.role },
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    await Promise.all([
      recordLoginAttempt({ email: cleanEmail, userId: u.id, req, success: true }),
      query('UPDATE users SET last_login_at=NOW() WHERE id=$1', [u.id]),
    ]);

    const token = signJwt(u);
    const permissions = await getPermissionsForRole(u.role);
    await logAudit(req, {
      action: 'login',
      module: 'auth',
      entityType: 'user',
      entityId: u.id,
      description: `${u.full_name} (${u.role}) signed in`,
      user: { id: u.id, name: u.full_name, role: u.role },
    });
    res.json({ token, user: { id: u.id, email: u.email, role: u.role, name: u.full_name }, permissions });
  })
);

// Student self registration
router.post('/register',
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isString().isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('full_name').trim().isLength({ min: 2, max: 150 }).withMessage('Full name is required'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) return res.status(400).json({ error: errs.array()[0]?.msg || 'Invalid input', details: errs.array() });

    const { email, password, full_name, phone, roll_number, dob, gender, address, guardian_name, guardian_phone, guardian_email, semester, program } = req.body;
    const pwCheck = isStrongPassword(password);
    if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });

    const cleanEmail = String(email).toLowerCase().trim();
    const exists = await query('SELECT id FROM users WHERE email=$1', [cleanEmail]);
    if (exists.rows.length) return res.status(409).json({ error: 'Email already registered' });

    let matchedClassId = null;
    if (program) {
      if (semester) {
        const exact = await query(
          'SELECT id FROM classes WHERE LOWER(name) LIKE LOWER($1) AND LOWER(semester)=LOWER($2) LIMIT 1',
          [`%${program}%`, semester]
        );
        if (exact.rows.length) matchedClassId = exact.rows[0].id;
      }
      if (!matchedClassId) {
        const cls = await query('SELECT id FROM classes WHERE LOWER(name) LIKE LOWER($1) LIMIT 1', [`%${program}%`]);
        if (cls.rows.length) matchedClassId = cls.rows[0].id;
      }
    }

    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const ur = await query(
      'INSERT INTO users (email,password_hash,role,full_name,phone) VALUES ($1,$2,$3,$4,$5)',
      [cleanEmail, hash, 'student', full_name.trim(), phone || null]
    );
    const uid = ur.insertId || ur.rows[0].id;

    const roll = roll_number ? String(roll_number).trim().slice(0, 50) : ('STU' + String(uid).padStart(4, '0'));
    await query(
      'INSERT INTO students (user_id, roll_number, full_name, program, email, class_id, semester, dob, gender, address, guardian_name, guardian_phone, guardian_email) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
      [uid, roll, full_name.trim(), program || null, cleanEmail, matchedClassId, semester || null, dob || null, gender || null, address || null, guardian_name || null, guardian_phone || null, guardian_email || null]
    );

    const u = (await query('SELECT id, email, role, full_name, token_version FROM users WHERE id=$1', [uid])).rows[0];
    const token = signJwt(u);
    const permissions = await getPermissionsForRole(u.role);
    await logAudit(req, {
      action: 'register',
      module: 'auth',
      entityType: 'user',
      entityId: u.id,
      description: `Student self-registered: ${u.full_name} (${u.email})`,
      user: { id: u.id, name: u.full_name, role: u.role },
    });
    res.status(201).json({ token, user: { id: u.id, email: u.email, role: u.role, name: u.full_name }, permissions });
  })
);

router.get('/me', authRequired, asyncH(async (req, res) => {
  const r = await query('SELECT id,email,role,full_name,phone,last_login_at FROM users WHERE id=$1', [req.user.id]);
  if (!r.rows.length) return res.status(404).json({ error: 'User not found' });
  const u = r.rows[0];
  let extra = {};
  if (u.role === 'student') {
    const s = await query(`SELECT s.*, c.name AS class_name, sec.name AS section_name
      FROM students s
      LEFT JOIN classes c ON c.id = s.class_id
      LEFT JOIN sections sec ON sec.id = s.section_id
      WHERE s.user_id=$1`, [u.id]);
    extra = { student: s.rows[0] ? stripSensitiveFields({ ...s.rows[0] }) : null };
  } else if (u.role === 'teacher') {
    const t = await query('SELECT * FROM teachers WHERE user_id=$1', [u.id]);
    extra = { teacher: t.rows[0] ? stripSensitiveFields({ ...t.rows[0] }) : null };
  }
  const permissions = await getPermissionsForRole(u.role);
  res.json({ user: u, permissions, ...extra });
}));

router.put('/me',
  authRequired,
  body('full_name').optional().trim().isLength({ min: 2, max: 150 }).withMessage('Full name must be 2-150 characters'),
  body('phone').optional({ nullable: true }).trim().isLength({ max: 30 }).withMessage('Phone too long'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) return res.status(400).json({ error: errs.array()[0]?.msg || 'Invalid input' });
    const { full_name, phone } = req.body;
    await query('UPDATE users SET full_name=COALESCE($1, full_name), phone=COALESCE($2, phone), updated_at=NOW() WHERE id=$3', [full_name || null, phone !== undefined ? (phone || null) : null, req.user.id]);
    if (full_name) {
      await query('UPDATE teachers SET full_name=$1 WHERE user_id=$2', [full_name, req.user.id]);
      await query('UPDATE students SET full_name=$1 WHERE user_id=$2', [full_name, req.user.id]);
    }
    res.json({ ok: true });
  })
);

router.post('/change-password', authRequired, asyncH(async (req, res) => {
  const { current_password, new_password } = req.body;
  const pwCheck = isStrongPassword(new_password);
  if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });

  const r = await query('SELECT id, email, role, full_name, password_hash FROM users WHERE id=$1', [req.user.id]);
  if (!r.rows.length) return res.status(404).json({ error: 'User not found' });
  const u = r.rows[0];

  const ok = await bcrypt.compare(current_password || '', u.password_hash);
  if (!ok) {
    await logAudit(req, {
      action: 'change_password_failed',
      module: 'security',
      entityType: 'user',
      entityId: u.id,
      description: `Failed password change (incorrect current password) for ${u.email}`,
    });
    return res.status(401).json({ error: 'Current password incorrect' });
  }

  const hash = await bcrypt.hash(new_password, BCRYPT_ROUNDS);
  await query('UPDATE users SET password_hash=$1, token_version=token_version+1, updated_at=NOW() WHERE id=$2', [hash, req.user.id]);
  const updated = (await query('SELECT id, email, role, full_name, token_version FROM users WHERE id=$1', [req.user.id])).rows[0];
  const freshToken = signJwt(updated);

  await logAudit(req, {
    action: 'change_password',
    module: 'security',
    entityType: 'user',
    entityId: u.id,
    description: `${u.full_name} changed password (previous tokens invalidated)`,
  });

  res.json({ ok: true, token: freshToken });
}));

module.exports = router;
