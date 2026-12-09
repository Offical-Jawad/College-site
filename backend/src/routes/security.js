const express = require('express');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { getCorsConfig } = require('../utils/security');

const router = express.Router();

function parseIntOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function csvSafe(val) {
  let s = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

// GET /api/security/overview
router.get('/overview', authRequired, requireRoles('admin'), requirePermission('users_roles', 'view'), asyncH(async (_req, res) => {
  const [
    userStatsRes,
    plaintextColsRes,
    loginStatsRes,
    auditStatsRes,
    lockedRes,
  ] = await Promise.all([
    query(`SELECT COUNT(*) AS total_users, COALESCE(SUM(CASE WHEN is_active=1 THEN 1 ELSE 0 END), 0) AS active_users FROM users`),
    query(`
      SELECT COUNT(*) AS cnt
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'login_password'
    `),
    query(`
      SELECT
        COALESCE(SUM(CASE WHEN success=1 THEN 1 ELSE 0 END), 0) AS successful_24h,
        COALESCE(SUM(CASE WHEN success=0 THEN 1 ELSE 0 END), 0) AS failed_24h,
        COALESCE(SUM(CASE WHEN failure_reason='account_locked' THEN 1 ELSE 0 END), 0) AS locked_24h
      FROM login_attempts
      WHERE attempted_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
    `),
    query(`
      SELECT
        COUNT(*) AS total_logs,
        COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 ELSE 0 END), 0) AS logs_24h,
        COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 ELSE 0 END), 0) AS logs_7d
      FROM audit_logs
    `),
    query(`
      SELECT la.email, COUNT(*) AS failed_attempts, MAX(la.attempted_at) AS last_attempt_at
      FROM login_attempts la
      WHERE la.success = 0
        AND la.attempted_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
        AND la.id > COALESCE(
          (SELECT MAX(s.id) FROM login_attempts s WHERE s.email = la.email AND s.success = 1),
          0
        )
      GROUP BY la.email
      HAVING COUNT(*) >= 5
      ORDER BY last_attempt_at DESC
    `),
  ]);

  const uRow = userStatsRes.rows[0] || {};
  const lRow = loginStatsRes.rows[0] || {};
  const aRow = auditStatsRes.rows[0] || {};
  const plaintextCols = Number(plaintextColsRes.rows[0]?.cnt) || 0;
  const corsCfg = getCorsConfig();
  const jwtLen = String(process.env.JWT_SECRET || '').trim().length;

  res.json({
    users: {
      total: Number(uRow.total_users) || 0,
      active: Number(uRow.active_users) || 0,
    },
    logins_24h: {
      successful: Number(lRow.successful_24h) || 0,
      failed: Number(lRow.failed_24h) || 0,
      locked_blocks: Number(lRow.locked_24h) || 0,
    },
    audit: {
      total: Number(aRow.total_logs) || 0,
      last_24h: Number(aRow.logs_24h) || 0,
      last_7d: Number(aRow.logs_7d) || 0,
    },
    locked_accounts: lockedRes.rows.map((r) => ({
      email: r.email,
      failed_attempts: Number(r.failed_attempts) || 0,
      last_attempt_at: r.last_attempt_at,
    })),
    posture: {
      plaintext_columns_count: plaintextCols,
      plaintext_removed: plaintextCols === 0,
      bcrypt_hashing: true,
      jwt_secret_strong: jwtLen >= 32,
      jwt_algorithm: 'HS256',
      token_revocation_enabled: true,
      rate_limiting_enabled: true,
      account_lockout_enabled: true,
      magic_byte_upload_validation: true,
      helmet_security_headers: true,
      cors_restricted: !corsCfg.allowAll,
      cors_origins_count: corsCfg.allowedOrigins.size,
      node_env: process.env.NODE_ENV || 'development',
    },
  });
}));

// GET /api/security/audit-logs
router.get('/audit-logs', authRequired, requireRoles('admin'), requirePermission('users_roles', 'view'), asyncH(async (req, res) => {
  const { module: modFilter, action, user_role, from, to, search, format } = req.query;
  const page = Math.max(1, parseIntOrNull(req.query.page) || 1);
  const limit = Math.min(100, Math.max(10, parseIntOrNull(req.query.limit) || 25));
  const offset = (page - 1) * limit;

  const conds = [];
  const params = [];

  if (modFilter) {
    params.push(String(modFilter).trim());
    conds.push(`module = $${params.length}`);
  }
  if (action) {
    params.push(String(action).trim());
    conds.push(`action = $${params.length}`);
  }
  if (user_role) {
    params.push(String(user_role).trim());
    conds.push(`user_role = $${params.length}`);
  }
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(String(from))) {
    params.push(`${from} 00:00:00`);
    conds.push(`created_at >= $${params.length}`);
  }
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(String(to))) {
    params.push(`${to} 23:59:59`);
    conds.push(`created_at <= $${params.length}`);
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    params.push(q, q, q, q);
    conds.push(
      `(LOWER(COALESCE(user_name,'')) LIKE $${params.length - 3}
        OR LOWER(COALESCE(description,'')) LIKE $${params.length - 2}
        OR LOWER(COALESCE(module,'')) LIKE $${params.length - 1}
        OR LOWER(COALESCE(ip_address,'')) LIKE $${params.length})`
    );
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

  if (format === 'csv') {
    const exportRes = await query(
      `SELECT id, created_at, user_name, user_role, module, action, entity_type, entity_id, description, ip_address
       FROM audit_logs ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT 3000`,
      params
    );
    const headers = ['ID', 'Timestamp', 'Actor', 'Role', 'Module', 'Action', 'Entity Type', 'Entity ID', 'Description', 'IP Address'];
    const lines = [headers.map(csvSafe).join(',')];
    for (const r of exportRes.rows) {
      lines.push([
        r.id, r.created_at, r.user_name, r.user_role, r.module,
        r.action, r.entity_type, r.entity_id, r.description, r.ip_address,
      ].map(csvSafe).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ggcc-audit-logs.csv"');
    return res.send(`\uFEFF${lines.join('\r\n')}`);
  }

  const [countRes, rowsRes, modulesRes] = await Promise.all([
    query(`SELECT COUNT(*) AS total FROM audit_logs ${where}`, params),
    query(
      `SELECT id, user_id, user_name, user_role, action, module, entity_type, entity_id, description, ip_address, created_at
       FROM audit_logs ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
    query(`SELECT DISTINCT module FROM audit_logs WHERE module IS NOT NULL ORDER BY module`),
  ]);

  const total = Number(countRes.rows[0]?.total) || 0;
  res.json({
    rows: rowsRes.rows,
    modules: modulesRes.rows.map((m) => m.module),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}));

// GET /api/security/login-attempts
router.get('/login-attempts', authRequired, requireRoles('admin'), requirePermission('users_roles', 'view'), asyncH(async (req, res) => {
  const { status, search } = req.query;
  const page = Math.max(1, parseIntOrNull(req.query.page) || 1);
  const limit = Math.min(100, Math.max(10, parseIntOrNull(req.query.limit) || 25));
  const offset = (page - 1) * limit;

  const conds = [];
  const params = [];

  if (status === 'success') conds.push('la.success = 1');
  else if (status === 'failed') conds.push('la.success = 0');
  else if (status === 'locked') conds.push("la.failure_reason = 'account_locked'");

  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    params.push(q, q, q);
    conds.push(
      `(LOWER(la.email) LIKE $${params.length - 2}
        OR LOWER(COALESCE(la.ip_address,'')) LIKE $${params.length - 1}
        OR LOWER(COALESCE(la.failure_reason,'')) LIKE $${params.length})`
    );
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [countRes, rowsRes] = await Promise.all([
    query(`SELECT COUNT(*) AS total FROM login_attempts la ${where}`, params),
    query(
      `SELECT la.id, la.email, la.user_id, la.ip_address, la.user_agent,
              la.success, la.failure_reason, la.attempted_at,
              u.full_name, u.role
       FROM login_attempts la
       LEFT JOIN users u ON u.id = la.user_id
       ${where}
       ORDER BY la.attempted_at DESC, la.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total) || 0;
  res.json({
    rows: rowsRes.rows.map((r) => ({ ...r, success: Boolean(r.success) })),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}));

// POST /api/security/unlock
router.post('/unlock', authRequired, requireRoles('admin'), requirePermission('users_roles', 'edit'), asyncH(async (req, res) => {
  const cleanEmail = String(req.body?.email || '').toLowerCase().trim();
  if (!cleanEmail) return res.status(400).json({ error: 'Email is required' });

  const del = await query(
    `DELETE FROM login_attempts
     WHERE email = $1 AND success = 0 AND attempted_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)`,
    [cleanEmail]
  );

  await logAudit(req, {
    action: 'account_unlocked',
    module: 'security',
    entityType: 'user',
    description: `Administrator unlocked login lockout for ${cleanEmail} (cleared ${del.rowCount || 0} recent failed attempt(s))`,
  });

  res.json({ ok: true, email: cleanEmail, cleared_attempts: del.rowCount || 0 });
}));

module.exports = router;
