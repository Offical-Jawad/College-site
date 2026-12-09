const { query } = require('../db/pool');

function asyncH(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function buildSearch(req, fields) {
  const q = (req.query.search || '').trim();
  if (!q) return { clause: '', params: [] };
  const params = [];
  const ors = fields.map((f) => {
    params.push(`%${q}%`);
    return `LOWER(${f}) LIKE LOWER($${params.length})`;
  });
  return { clause: `(${ors.join(' OR ')})`, params };
}

/**
 * Records an activity / security event into audit_logs without blocking the main request.
 */
async function logAudit(req, { action, module, entityType = null, entityId = null, description, user = null }) {
  try {
    const actor = user || req?.user || null;
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || null;
    await query(
      `INSERT INTO audit_logs (user_id, user_name, user_role, action, module, entity_type, entity_id, description, ip_address)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        actor?.id || null,
        actor?.name || actor?.full_name || 'System',
        actor?.role || 'system',
        action,
        module,
        entityType,
        entityId ? String(entityId) : null,
        description,
        ip ? String(ip).slice(0, 64) : null,
      ]
    );
  } catch (err) {
    console.error('Audit log insert failed:', err.message);
  }
}

module.exports = { asyncH, buildSearch, logAudit };
