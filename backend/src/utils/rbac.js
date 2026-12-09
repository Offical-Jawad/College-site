const { query } = require('../db/pool');

const ROLES = ['admin', 'teacher', 'staff', 'student'];
const ACTIONS = ['view', 'create', 'edit', 'delete', 'publish', 'export'];

const RBAC_MODULES = [
  { key: 'students', label: 'Student Management' },
  { key: 'teachers', label: 'Teacher & Staff Management' },
  { key: 'admissions', label: 'Admissions Management' },
  { key: 'classes', label: 'Classes & Semesters' },
  { key: 'attendance', label: 'Attendance Management' },
  { key: 'timetable', label: 'Timetable Management' },
  { key: 'exams', label: 'Examination Management' },
  { key: 'results', label: 'Results & Marks' },
  { key: 'fees', label: 'Fee Management' },
  { key: 'assignments', label: 'Assignments Management' },
  { key: 'notices', label: 'Notices & Notifications' },
  { key: 'reports', label: 'Reports & PDF Generation' },
  { key: 'users_roles', label: 'User Roles & Permissions' },
];

// [view, create, edit, delete, publish, export]
const DEFAULT_PERMISSIONS = {
  admin: {
    students:    [1, 1, 1, 1, 1, 1],
    teachers:    [1, 1, 1, 1, 1, 1],
    admissions:  [1, 1, 1, 1, 1, 1],
    classes:     [1, 1, 1, 1, 1, 1],
    attendance:  [1, 1, 1, 1, 1, 1],
    timetable:   [1, 1, 1, 1, 1, 1],
    exams:       [1, 1, 1, 1, 1, 1],
    results:     [1, 1, 1, 1, 1, 1],
    fees:        [1, 1, 1, 1, 1, 1],
    assignments: [1, 1, 1, 1, 1, 1],
    notices:     [1, 1, 1, 1, 1, 1],
    reports:     [1, 1, 1, 1, 1, 1],
    users_roles: [1, 1, 1, 1, 1, 1],
  },
  teacher: {
    students:    [1, 0, 0, 0, 0, 1], // scoped to teacher's authorized classes
    teachers:    [0, 0, 0, 0, 0, 0],
    admissions:  [0, 0, 0, 0, 0, 0],
    classes:     [1, 0, 0, 0, 0, 0], // read classes & subjects
    attendance:  [1, 1, 1, 0, 0, 1], // scoped to teacher's authorized classes/subjects
    timetable:   [1, 1, 1, 1, 0, 0], // scoped to teacher's authorized classes/subjects
    exams:       [1, 1, 1, 0, 1, 1], // date sheets scoped to authorized classes/subjects
    results:     [1, 1, 1, 0, 1, 1], // marks entry & publishing scoped to authorized classes/subjects
    fees:        [0, 0, 0, 0, 0, 0],
    assignments: [1, 1, 1, 1, 1, 0], // scoped to teacher's authorized classes/subjects
    notices:     [1, 1, 1, 1, 1, 0],
    reports:     [1, 0, 0, 0, 0, 1], // academic reports scoped to teacher's classes
    users_roles: [0, 0, 0, 0, 0, 0],
  },
  staff: {
    students:    [1, 1, 1, 0, 0, 1],
    teachers:    [1, 0, 0, 0, 0, 0],
    admissions:  [1, 1, 1, 0, 1, 1],
    classes:     [1, 0, 0, 0, 0, 0],
    attendance:  [1, 1, 1, 0, 0, 1],
    timetable:   [1, 0, 0, 0, 0, 0],
    exams:       [1, 0, 0, 0, 0, 1],
    results:     [1, 0, 0, 0, 0, 1],
    fees:        [1, 1, 1, 0, 0, 1],
    assignments: [1, 0, 0, 0, 0, 0],
    notices:     [1, 1, 1, 1, 1, 0],
    reports:     [1, 0, 0, 0, 0, 1],
    users_roles: [0, 0, 0, 0, 0, 0],
  },
  student: {
    students:    [1, 0, 0, 0, 0, 0], // own student record only
    teachers:    [0, 0, 0, 0, 0, 0],
    admissions:  [0, 0, 0, 0, 0, 0],
    classes:     [1, 0, 0, 0, 0, 0], // own class/timetable lookup
    attendance:  [1, 0, 0, 0, 0, 0], // own attendance only
    timetable:   [1, 0, 0, 0, 0, 0], // own class timetable only
    exams:       [1, 0, 0, 0, 0, 0], // own class exams only
    results:     [1, 0, 0, 0, 0, 0], // own published result cards only
    fees:        [1, 0, 0, 0, 0, 0], // own fee vouchers & receipts only
    assignments: [1, 1, 0, 0, 0, 0], // view & submit PDF/DOCX for own class
    notices:     [1, 0, 0, 0, 0, 0], // visible campus/class/personal notices
    reports:     [0, 0, 0, 0, 0, 0],
    users_roles: [0, 0, 0, 0, 0, 0],
  },
};

function defaultPermsForRole(role) {
  const src = DEFAULT_PERMISSIONS[role] || {};
  const out = {};
  for (const m of RBAC_MODULES) {
    const arr = src[m.key] || [0, 0, 0, 0, 0, 0];
    out[m.key] = {
      view: Boolean(arr[0]),
      create: Boolean(arr[1]),
      edit: Boolean(arr[2]),
      delete: Boolean(arr[3]),
      publish: Boolean(arr[4]),
      export: Boolean(arr[5]),
    };
  }
  return out;
}

let cachedMatrix = null;
let cacheExpiresAt = 0;

function invalidatePermissionsCache() {
  cachedMatrix = null;
  cacheExpiresAt = 0;
}

async function loadPermissionsMatrix() {
  const now = Date.now();
  if (cachedMatrix && now < cacheExpiresAt) return cachedMatrix;

  const matrix = {};
  for (const r of ROLES) {
    matrix[r] = defaultPermsForRole(r);
  }

  try {
    const res = await query(`SELECT * FROM role_permissions`);
    for (const row of res.rows) {
      if (!matrix[row.role]) continue;
      matrix[row.role][row.module] = {
        view: Boolean(row.can_view),
        create: Boolean(row.can_create),
        edit: Boolean(row.can_edit),
        delete: Boolean(row.can_delete),
        publish: Boolean(row.can_publish),
        export: Boolean(row.can_export),
      };
    }
    // Admin failsafe: always keep full access to users_roles
    matrix.admin.users_roles = { view: true, create: true, edit: true, delete: true, publish: true, export: true };
    cachedMatrix = matrix;
    cacheExpiresAt = now + 30000;
  } catch {
    // Fallback gracefully before migration runs
    return matrix;
  }
  return matrix;
}

async function getPermissionsForRole(role) {
  const m = await loadPermissionsMatrix();
  return m[role] || defaultPermsForRole('student');
}

async function hasPermission(role, moduleKey, action) {
  if (role === 'admin') return true;
  const perms = await getPermissionsForRole(role);
  return Boolean(perms[moduleKey]?.[action]);
}

async function seedDefaultRolePermissions(connOrQueryFn) {
  const exec = typeof connOrQueryFn === 'function' ? connOrQueryFn : (sql, params) => connOrQueryFn.query(sql, params);
  for (const role of ROLES) {
    const modMap = DEFAULT_PERMISSIONS[role];
    for (const [mod, flags] of Object.entries(modMap)) {
      await exec(
        `INSERT IGNORE INTO role_permissions
         (role, module, can_view, can_create, can_edit, can_delete, can_publish, can_export)
         VALUES (?,?,?,?,?,?,?,?)`,
        [role, mod, flags[0], flags[1], flags[2], flags[3], flags[4], flags[5]]
      );
    }
  }
}

/**
 * Computes a teacher's authorized classes and subjects across:
 *  - classes.class_teacher_id
 *  - subjects.teacher_id
 *  - timetable.teacher_id
 */
async function getTeacherAuthorizedScope(teacherUserId) {
  const [clsRes, subRes, ttRes] = await Promise.all([
    query(`SELECT id FROM classes WHERE class_teacher_id = $1`, [teacherUserId]),
    query(`SELECT id, class_id FROM subjects WHERE teacher_id = $1`, [teacherUserId]),
    query(`SELECT DISTINCT class_id, subject_id FROM timetable WHERE teacher_id = $1 AND is_break = 0`, [teacherUserId]),
  ]);

  const classTeacherIds = new Set(clsRes.rows.map((r) => Number(r.id)));
  const classIds = new Set(classTeacherIds);
  const subjectIds = new Set();
  const pairs = new Set();

  for (const r of subRes.rows) {
    const sid = Number(r.id);
    const cid = r.class_id ? Number(r.class_id) : null;
    subjectIds.add(sid);
    if (cid) {
      classIds.add(cid);
      pairs.add(`${cid}:${sid}`);
    }
  }

  for (const r of ttRes.rows) {
    const cid = r.class_id ? Number(r.class_id) : null;
    const sid = r.subject_id ? Number(r.subject_id) : null;
    if (cid) classIds.add(cid);
    if (sid) subjectIds.add(sid);
    if (cid && sid) pairs.add(`${cid}:${sid}`);
  }

  // If teacher is class_teacher_id for a class, include all subjects of that class
  if (classTeacherIds.size > 0) {
    const cArr = [...classTeacherIds];
    const subsInCls = await query(
      `SELECT id, class_id FROM subjects WHERE class_id IN (${cArr.map((_, i) => `$${i + 1}`).join(',')})`,
      cArr
    );
    for (const s of subsInCls.rows) {
      subjectIds.add(Number(s.id));
      pairs.add(`${Number(s.class_id)}:${Number(s.id)}`);
    }
  }

  return {
    classIds,
    subjectIds,
    classTeacherIds,
    pairs,
    hasAnyAssignment: classIds.size > 0 || subjectIds.size > 0,
  };
}

async function checkTeacherAuthorization(teacherUserId, { classId = null, subjectId = null } = {}) {
  const scope = await getTeacherAuthorizedScope(teacherUserId);
  const cid = classId ? Number(classId) : null;
  const sid = subjectId ? Number(subjectId) : null;

  if (cid && sid) {
    if (scope.pairs.has(`${cid}:${sid}`) || scope.classTeacherIds.has(cid)) {
      return { allowed: true, scope };
    }
    return { allowed: false, scope, reason: 'You are not assigned to teach this subject in the selected class' };
  }
  if (cid) {
    if (scope.classIds.has(cid)) return { allowed: true, scope };
    return { allowed: false, scope, reason: 'You are not authorized for the selected class' };
  }
  if (sid) {
    if (scope.subjectIds.has(sid)) return { allowed: true, scope };
    return { allowed: false, scope, reason: 'You are not authorized for the selected subject' };
  }
  return { allowed: true, scope };
}

module.exports = {
  ROLES,
  ACTIONS,
  RBAC_MODULES,
  DEFAULT_PERMISSIONS,
  defaultPermsForRole,
  invalidatePermissionsCache,
  loadPermissionsMatrix,
  getPermissionsForRole,
  hasPermission,
  seedDefaultRolePermissions,
  getTeacherAuthorizedScope,
  checkTeacherAuthorization,
};
