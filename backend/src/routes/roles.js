const express = require('express');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const {
  ROLES,
  ACTIONS,
  RBAC_MODULES,
  DEFAULT_PERMISSIONS,
  invalidatePermissionsCache,
  loadPermissionsMatrix,
  getPermissionsForRole,
  getTeacherAuthorizedScope,
} = require('../utils/rbac');

const router = express.Router();

// GET /api/roles/my-permissions (current logged-in user's dynamic permissions & scope)
router.get('/my-permissions', authRequired, asyncH(async (req, res) => {
  const permissions = await getPermissionsForRole(req.user.role);
  let teacher_scope = null;
  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    teacher_scope = {
      class_ids: [...scope.classIds],
      subject_ids: [...scope.subjectIds],
      class_teacher_ids: [...scope.classTeacherIds],
      pairs: [...scope.pairs],
    };
  }
  res.json({
    role: req.user.role,
    modules: permissions,
    teacher_scope,
  });
}));

// GET /api/roles/matrix (admin views full RBAC matrix, role user counts, and user list)
router.get('/matrix', authRequired, requirePermission('users_roles', 'view'), asyncH(async (_req, res) => {
  const [matrix, countsRes, usersRes, teachersRes] = await Promise.all([
    loadPermissionsMatrix(),
    query(`SELECT role, COUNT(*) AS count, COALESCE(SUM(CASE WHEN is_active=1 THEN 1 ELSE 0 END), 0) AS active_count FROM users GROUP BY role`),
    query(`SELECT id, full_name, email, role, is_active, created_at FROM users ORDER BY FIELD(role,'admin','teacher','staff','student'), full_name LIMIT 250`),
    query(`SELECT id, full_name, email FROM users WHERE role='teacher' AND is_active=TRUE ORDER BY full_name`),
  ]);

  const role_counts = {};
  for (const r of ROLES) role_counts[r] = { total: 0, active: 0 };
  for (const row of countsRes.rows) {
    role_counts[row.role] = { total: Number(row.count) || 0, active: Number(row.active_count) || 0 };
  }

  res.json({
    roles: ROLES,
    actions: ACTIONS,
    modules: RBAC_MODULES,
    matrix,
    role_counts,
    users: usersRes.rows.map((u) => ({ ...u, is_active: Boolean(u.is_active) })),
    teachers: teachersRes.rows,
  });
}));

// PUT /api/roles/permissions (batch update role_permissions matrix)
router.put('/permissions', authRequired, requireRoles('admin'), requirePermission('users_roles', 'edit'), asyncH(async (req, res) => {
  const { role, permissions } = req.body;
  if (!ROLES.includes(role)) {
    return res.status(400).json({ error: `Invalid role. Allowed: ${ROLES.join(', ')}` });
  }
  if (!permissions || typeof permissions !== 'object') {
    return res.status(400).json({ error: 'permissions map is required' });
  }

  const validMods = new Set(RBAC_MODULES.map((m) => m.key));
  let updatedCount = 0;

  for (const [mod, flags] of Object.entries(permissions)) {
    if (!validMods.has(mod)) continue;
    // Safeguard: Admin must retain full access on users_roles
    const safeFlags =
      role === 'admin' && mod === 'users_roles'
        ? { view: 1, create: 1, edit: 1, delete: 1, publish: 1, export: 1 }
        : {
            view: flags?.view ? 1 : 0,
            create: flags?.create ? 1 : 0,
            edit: flags?.edit ? 1 : 0,
            delete: flags?.delete ? 1 : 0,
            publish: flags?.publish ? 1 : 0,
            export: flags?.export ? 1 : 0,
          };

    await query(
      `INSERT INTO role_permissions
       (role, module, can_view, can_create, can_edit, can_delete, can_publish, can_export, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON DUPLICATE KEY UPDATE
         can_view=VALUES(can_view), can_create=VALUES(can_create), can_edit=VALUES(can_edit),
         can_delete=VALUES(can_delete), can_publish=VALUES(can_publish), can_export=VALUES(can_export),
         updated_by=VALUES(updated_by)`,
      [
        role,
        mod,
        safeFlags.view,
        safeFlags.create,
        safeFlags.edit,
        safeFlags.delete,
        safeFlags.publish,
        safeFlags.export,
        req.user.id,
      ]
    );
    updatedCount += 1;
  }

  invalidatePermissionsCache();
  await logAudit(req, {
    action: 'update_permissions',
    module: 'users_roles',
    entityType: 'role',
    entityId: role,
    description: `Updated ${updatedCount} module permissions for role "${role}"`,
  });

  const matrix = await loadPermissionsMatrix();
  res.json({ ok: true, role, updated_count: updatedCount, matrix });
}));

// POST /api/roles/reset (restore default permission matrix for one role or all roles)
router.post('/reset', authRequired, requireRoles('admin'), requirePermission('users_roles', 'edit'), asyncH(async (req, res) => {
  const targetRole = req.body.role && ROLES.includes(req.body.role) ? req.body.role : null;
  const rolesToReset = targetRole ? [targetRole] : ROLES;

  for (const role of rolesToReset) {
    const modMap = DEFAULT_PERMISSIONS[role];
    for (const [mod, flags] of Object.entries(modMap)) {
      await query(
        `INSERT INTO role_permissions
         (role, module, can_view, can_create, can_edit, can_delete, can_publish, can_export, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON DUPLICATE KEY UPDATE
           can_view=VALUES(can_view), can_create=VALUES(can_create), can_edit=VALUES(can_edit),
           can_delete=VALUES(can_delete), can_publish=VALUES(can_publish), can_export=VALUES(can_export),
           updated_by=VALUES(updated_by)`,
        [role, mod, flags[0], flags[1], flags[2], flags[3], flags[4], flags[5], req.user.id]
      );
    }
  }

  invalidatePermissionsCache();
  await logAudit(req, {
    action: 'reset_permissions',
    module: 'users_roles',
    entityType: 'role',
    entityId: targetRole || 'all',
    description: `Reset RBAC permissions to defaults for ${targetRole || 'all roles'}`,
  });

  const matrix = await loadPermissionsMatrix();
  res.json({ ok: true, matrix });
}));

// PUT /api/roles/users/:userId/role (change a user's assigned role safely)
router.put('/users/:userId/role', authRequired, requireRoles('admin'), requirePermission('users_roles', 'edit'), asyncH(async (req, res) => {
  const uid = parseInt(req.params.userId, 10);
  const { role } = req.body;
  if (!uid || !ROLES.includes(role)) {
    return res.status(400).json({ error: `Valid userId and role (${ROLES.join(', ')}) are required` });
  }
  if (uid === Number(req.user.id) && role !== 'admin') {
    return res.status(400).json({ error: 'Cannot change your own administrator role' });
  }

  const cur = await query(`SELECT id, full_name, email, role FROM users WHERE id=$1`, [uid]);
  if (!cur.rows.length) return res.status(404).json({ error: 'User not found' });

  await query(`UPDATE users SET role=$1, updated_at=NOW() WHERE id=$2`, [role, uid]);
  await logAudit(req, {
    action: 'change_role',
    module: 'users_roles',
    entityType: 'user',
    entityId: uid,
    description: `Changed role of ${cur.rows[0].full_name} (${cur.rows[0].email}) from ${cur.rows[0].role} to ${role}`,
  });

  res.json({ ok: true, id: uid, role });
}));

// GET /api/roles/teacher-scope/:teacherUserId
router.get('/teacher-scope/:teacherUserId', authRequired, asyncH(async (req, res) => {
  const tid = parseInt(req.params.teacherUserId, 10);
  if (!tid) return res.status(400).json({ error: 'Invalid teacher user ID' });
  if (req.user.role !== 'admin' && req.user.role !== 'staff' && Number(req.user.id) !== tid) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const scope = await getTeacherAuthorizedScope(tid);
  const cIds = [...scope.classIds];
  const sIds = [...scope.subjectIds];

  const [classesRes, subjectsRes] = await Promise.all([
    cIds.length
      ? query(`SELECT id, name, semester FROM classes WHERE id IN (${cIds.map((_, i) => `$${i + 1}`).join(',')}) ORDER BY name`, cIds)
      : Promise.resolve({ rows: [] }),
    sIds.length
      ? query(
          `SELECT s.id, s.name, s.code, s.class_id, c.name AS class_name, c.semester
           FROM subjects s LEFT JOIN classes c ON c.id = s.class_id
           WHERE s.id IN (${sIds.map((_, i) => `$${i + 1}`).join(',')}) ORDER BY c.name, s.name`,
          sIds
        )
      : Promise.resolve({ rows: [] }),
  ]);

  res.json({
    teacher_user_id: tid,
    authorized_classes: classesRes.rows,
    authorized_subjects: subjectsRes.rows,
    pairs: [...scope.pairs],
  });
}));

module.exports = router;
