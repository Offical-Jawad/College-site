const { query } = require('../db/pool');
const { hasPermission } = require('../utils/rbac');
const { verifyJwt } = require('../utils/security');

async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  let decoded;
  try {
    decoded = verifyJwt(token);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  try {
    const r = await query(
      'SELECT id, email, role, full_name, is_active, token_version FROM users WHERE id=$1',
      [decoded.id]
    );
    if (!r.rows.length || !r.rows[0].is_active) {
      return res.status(401).json({ error: 'Account inactive or no longer valid' });
    }
    const dbUser = r.rows[0];
    if (decoded.tv !== undefined && Number(decoded.tv) !== Number(dbUser.token_version || 1)) {
      return res.status(401).json({ error: 'Session expired due to password or security update' });
    }
    req.user = {
      ...decoded,
      id: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      name: dbUser.full_name,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role' });
    }
    next();
  };
}

/**
 * Enforces database-backed module-level permission (view, create, edit, delete, publish, export).
 */
function requirePermission(moduleKey, action) {
  return async (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    try {
      const ok = await hasPermission(req.user.role, moduleKey, action);
      if (!ok) {
        return res.status(403).json({
          error: `Forbidden: role "${req.user.role}" does not have "${moduleKey}:${action}" permission`,
        });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { authRequired, requireRoles, requirePermission };
