const express = require('express');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { body, validationResult } = require('express-validator');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { hasPermission } = require('../utils/rbac');
const { verifyFileMagicBytes, safeRemoveFile } = require('../utils/fileSecurity');

const router = express.Router();

const EMP_ROLES = ['admin', 'teacher', 'staff'];
const EMP_STATUSES = ['active', 'on_leave', 'resigned', 'retired', 'inactive'];
const EMP_TYPES = ['regular', 'visiting', 'contract'];

const avatarDir = path.resolve(process.env.UPLOAD_DIR || './uploads', 'avatars');
if (!fs.existsSync(avatarDir)) fs.mkdirSync(avatarDir, { recursive: true });

const empPhotoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, avatarDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
      cb(null, `emp-${req.params.id}-${Date.now()}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      return cb(null, true);
    }
    const err = new Error('Only JPG, PNG, or WebP images are allowed');
    err.status = 400;
    return cb(err);
  },
});

function removeLocalAvatar(photoUrl) {
  if (!photoUrl || !photoUrl.startsWith('/uploads/avatars/')) return;
  const full = path.join(avatarDir, path.basename(photoUrl));
  if (fs.existsSync(full)) fs.unlink(full, () => {});
}

function csvSafe(val) {
  let s = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function buildEmployeeFilters(reqQuery) {
  const { role, search, status, department } = reqQuery;
  const conds = [];
  const params = [];

  if (role && role !== 'all') {
    params.push(role);
    conds.push(`u.role=$${params.length}`);
  } else {
    conds.push(`u.role IN ('admin','teacher','staff')`);
  }

  if (status && EMP_STATUSES.includes(status)) {
    params.push(status);
    conds.push(`COALESCE(t.employment_status, sp.employment_status, CASE WHEN u.is_active=1 THEN 'active' ELSE 'inactive' END)=$${params.length}`);
  }

  if (department && department.trim()) {
    params.push(`%${department.trim()}%`);
    conds.push(`LOWER(COALESCE(t.department, sp.department, '')) LIKE LOWER($${params.length})`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conds.push(
      `(LOWER(u.full_name) LIKE LOWER(${p}) OR LOWER(u.email) LIKE LOWER(${p}) OR LOWER(COALESCE(u.phone,'')) LIKE LOWER(${p}) OR LOWER(COALESCE(t.employee_id, sp.employee_id, '')) LIKE LOWER(${p}) OR LOWER(COALESCE(t.designation, sp.designation, '')) LIKE LOWER(${p}) OR LOWER(COALESCE(t.department, sp.department, '')) LIKE LOWER(${p}) OR LOWER(COALESCE(t.qualification, sp.qualification, '')) LIKE LOWER(${p}) OR LOWER(COALESCE(t.specialization, sp.specialization, '')) LIKE LOWER(${p}))`
    );
  }

  return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
}

const SORT_COLS = {
  id: 'u.id',
  full_name: 'u.full_name',
  employee_id: 'employee_id',
  designation: 'designation',
  department: 'department',
  joining_date: 'joining_date',
  employment_status: 'employment_status',
};

async function enrichWithTimetable(rows) {
  if (!rows.length) return rows;
  const [ttRes, clsRes] = await Promise.all([
    query(`
      SELECT t.teacher_id, t.class_id, sub.name AS subject_name, c.name AS class_name, c.semester AS class_semester
      FROM timetable t
      LEFT JOIN subjects sub ON sub.id = t.subject_id
      LEFT JOIN classes c ON c.id = t.class_id
      WHERE t.teacher_id IS NOT NULL
    `),
    query(`SELECT id, name, semester, class_teacher_id FROM classes WHERE class_teacher_id IS NOT NULL`),
  ]);

  const metaByTeacher = {};
  for (const row of ttRes.rows) {
    if (!metaByTeacher[row.teacher_id]) {
      metaByTeacher[row.teacher_id] = { lecture_count: 0, subjects: new Set(), classes: new Set(), class_teacher_of: [] };
    }
    const m = metaByTeacher[row.teacher_id];
    m.lecture_count++;
    if (row.subject_name) m.subjects.add(row.subject_name);
    if (row.class_name) m.classes.add(row.class_semester ? `${row.class_name} (${row.class_semester})` : row.class_name);
  }
  for (const c of clsRes.rows) {
    if (!metaByTeacher[c.class_teacher_id]) {
      metaByTeacher[c.class_teacher_id] = { lecture_count: 0, subjects: new Set(), classes: new Set(), class_teacher_of: [] };
    }
    metaByTeacher[c.class_teacher_id].class_teacher_of.push(c.semester ? `${c.name} (${c.semester})` : c.name);
  }

  return rows.map((u) => {
    const m = metaByTeacher[u.id];
    return {
      ...u,
      lecture_count: m ? m.lecture_count : 0,
      subjects_list: m ? Array.from(m.subjects) : [],
      classes_list: m ? Array.from(m.classes) : [],
      class_teacher_of: m ? m.class_teacher_of : [],
    };
  });
}

// List employees (Teachers, Staff, Admins)
router.get('/', authRequired, requireRoles('admin', 'staff'), requirePermission('teachers', 'view'), asyncH(async (req, res) => {
  const { where, params } = buildEmployeeFilters(req.query);
  const sortCol = SORT_COLS[req.query.sort_by] || 'u.id';
  const sortDir = String(req.query.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const salarySelect = req.user.role === 'admin' ? ', COALESCE(t.salary, sp.salary) AS salary' : '';

  const baseSelect = `
    SELECT u.id, u.email, u.role, u.full_name, u.phone, u.is_active, u.created_at,
           COALESCE(t.employee_id, sp.employee_id) AS employee_id,
           COALESCE(t.photo_url, sp.photo_url) AS photo_url,
           COALESCE(t.designation, sp.designation) AS designation,
           COALESCE(t.department, sp.department) AS department,
           COALESCE(t.qualification, sp.qualification) AS qualification,
           COALESCE(t.specialization, sp.specialization) AS specialization,
           COALESCE(t.cnic, sp.cnic) AS cnic,
           COALESCE(t.dob, sp.dob) AS dob,
           COALESCE(t.gender, sp.gender) AS gender,
           COALESCE(t.address, sp.address) AS address,
           COALESCE(t.city, sp.city) AS city,
           COALESCE(t.joining_date, sp.joining_date) AS joining_date,
           COALESCE(t.employment_type, sp.employment_type, 'regular') AS employment_type,
           COALESCE(t.employment_status, sp.employment_status, CASE WHEN u.is_active=1 THEN 'active' ELSE 'inactive' END) AS employment_status
           ${salarySelect}
    FROM users u
    LEFT JOIN teachers t ON t.user_id = u.id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    ${where}
  `;

  const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
  if (!hasPagination) {
    const r = await query(`${baseSelect} ORDER BY ${sortCol} ${sortDir} LIMIT 500`, params);
    const enriched = await enrichWithTimetable(r.rows);
    return res.json(enriched);
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 20));
  const offset = (page - 1) * limit;

  const [countRes, summaryRes, rowsRes] = await Promise.all([
    query(`
      SELECT COUNT(*) AS total
      FROM users u
      LEFT JOIN teachers t ON t.user_id = u.id
      LEFT JOIN staff_profiles sp ON sp.user_id = u.id
      ${where}
    `, params),
    query(`
      SELECT
        COALESCE(SUM(CASE WHEN role='teacher' THEN 1 ELSE 0 END), 0) AS teachers,
        COALESCE(SUM(CASE WHEN role='staff' THEN 1 ELSE 0 END), 0) AS staff,
        COALESCE(SUM(CASE WHEN role='admin' THEN 1 ELSE 0 END), 0) AS admins,
        COALESCE(SUM(CASE WHEN role IN ('teacher','staff','admin') AND is_active=1 THEN 1 ELSE 0 END), 0) AS active
      FROM users
    `),
    query(`${baseSelect} ORDER BY ${sortCol} ${sortDir} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]),
  ]);

  const enriched = await enrichWithTimetable(rowsRes.rows);
  const total = Number(countRes.rows[0]?.total) || 0;
  const s = summaryRes.rows[0] || {};
  res.json({
    data: enriched,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      teachers: Number(s.teachers) || 0,
      staff: Number(s.staff) || 0,
      admins: Number(s.admins) || 0,
      active: Number(s.active) || 0,
    },
  });
}));

// Export Teachers & Staff directory CSV (Admin only)
router.get('/export', authRequired, requireRoles('admin'), requirePermission('teachers', 'export'), asyncH(async (req, res) => {
  const { where, params } = buildEmployeeFilters(req.query);
  const r = await query(`
    SELECT COALESCE(t.employee_id, sp.employee_id) AS employee_id,
           u.full_name, u.role, u.email, u.phone,
           COALESCE(t.designation, sp.designation) AS designation,
           COALESCE(t.department, sp.department) AS department,
           COALESCE(t.qualification, sp.qualification) AS qualification,
           COALESCE(t.specialization, sp.specialization) AS specialization,
           COALESCE(t.employment_type, sp.employment_type, 'regular') AS employment_type,
           COALESCE(t.employment_status, sp.employment_status, 'active') AS employment_status,
           COALESCE(t.joining_date, sp.joining_date) AS joining_date,
           COALESCE(t.salary, sp.salary) AS salary,
           COALESCE(t.cnic, sp.cnic) AS cnic,
           COALESCE(t.city, sp.city) AS city
    FROM users u
    LEFT JOIN teachers t ON t.user_id = u.id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    ${where}
    ORDER BY u.role, u.full_name
  `, params);

  const enriched = await enrichWithTimetable(r.rows.map((x, idx) => ({ ...x, id: x.id || idx })));
  const headers = [
    'Employee ID', 'Full Name', 'Role', 'Designation', 'Department', 'Email', 'Phone',
    'Qualification', 'Specialization', 'Employment Type', 'Status', 'Joining Date', 'Salary', 'CNIC', 'City',
  ];
  const lines = [headers.map(csvSafe).join(',')];
  for (const row of enriched) {
    lines.push([
      row.employee_id, row.full_name, row.role, row.designation, row.department, row.email, row.phone,
      row.qualification, row.specialization, row.employment_type, row.employment_status, row.joining_date,
      row.salary, row.cnic, row.city,
    ].map(csvSafe).join(','));
  }

  await logAudit(req, {
    action: 'export',
    module: 'users',
    entityType: 'employee',
    description: `Exported ${enriched.length} faculty/staff records to CSV`,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ggcc-faculty-staff-export.csv"');
  res.send('\uFEFF' + lines.join('\r\n'));
}));

// Complete employee profile with assigned subjects, classes & timetable
router.get('/:id', authRequired, requireRoles('admin', 'staff', 'teacher'), asyncH(async (req, res) => {
  const targetId = parseInt(req.params.id, 10);
  if (req.user.role === 'teacher' && req.user.id !== targetId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (req.user.id !== targetId) {
    const canView = await hasPermission(req.user.role, 'teachers', 'view');
    if (!canView) return res.status(403).json({ error: 'Permission denied: teachers:view required' });
  }
  const salarySelect = req.user.role === 'admin' ? ', COALESCE(t.salary, sp.salary) AS salary' : '';
  const r = await query(`
    SELECT u.id, u.email, u.role, u.full_name, u.phone, u.is_active, u.created_at,
           COALESCE(t.employee_id, sp.employee_id) AS employee_id,
           COALESCE(t.photo_url, sp.photo_url) AS photo_url,
           COALESCE(t.designation, sp.designation) AS designation,
           COALESCE(t.department, sp.department) AS department,
           COALESCE(t.qualification, sp.qualification) AS qualification,
           COALESCE(t.specialization, sp.specialization) AS specialization,
           COALESCE(t.cnic, sp.cnic) AS cnic,
           COALESCE(t.dob, sp.dob) AS dob,
           COALESCE(t.gender, sp.gender) AS gender,
           COALESCE(t.address, sp.address) AS address,
           COALESCE(t.city, sp.city) AS city,
           COALESCE(t.joining_date, sp.joining_date) AS joining_date,
           COALESCE(t.employment_type, sp.employment_type, 'regular') AS employment_type,
           COALESCE(t.employment_status, sp.employment_status, CASE WHEN u.is_active=1 THEN 'active' ELSE 'inactive' END) AS employment_status
           ${salarySelect}
    FROM users u
    LEFT JOIN teachers t ON t.user_id = u.id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    WHERE u.id=$1 AND u.role IN ('admin','teacher','staff')
  `, [targetId]);
  if (!r.rows.length) return res.status(404).json({ error: 'Employee not found' });

  const [ttRes, clsTeacherRes] = await Promise.all([
    query(`
      SELECT t.id, t.class_id, t.day_of_week, t.period, t.start_time, t.end_time, t.room,
             sub.name AS subject_name, sub.code AS subject_code,
             c.name AS class_name, c.semester AS class_semester, sec.name AS section_name
      FROM timetable t
      LEFT JOIN subjects sub ON sub.id = t.subject_id
      LEFT JOIN classes c ON c.id = t.class_id
      LEFT JOIN sections sec ON sec.id = t.section_id
      WHERE t.teacher_id=$1
      ORDER BY CASE t.day_of_week WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7 END, t.period
    `, [targetId]),
    query(`SELECT id, name, semester, academic_year FROM classes WHERE class_teacher_id=$1`, [targetId]),
  ]);

  const subjectsSet = new Set();
  const classesMap = new Map();
  for (const c of clsTeacherRes.rows) {
    classesMap.set(c.id, { id: c.id, name: c.name, semester: c.semester, role: 'Class Teacher' });
  }
  for (const l of ttRes.rows) {
    if (l.subject_name) subjectsSet.add(l.subject_name);
    if (l.class_id && !classesMap.has(l.class_id)) {
      classesMap.set(l.class_id, { id: l.class_id, name: l.class_name, semester: l.class_semester, role: 'Subject Lecturer' });
    }
  }

  res.json({
    ...r.rows[0],
    lecture_count: ttRes.rows.length,
    assigned_subjects: Array.from(subjectsSet),
    assigned_classes: Array.from(classesMap.values()),
    timetable_schedule: ttRes.rows,
  });
}));

// Register new Teacher / Staff / Admin employee
router.post('/',
  authRequired,
  requireRoles('admin'),
  requirePermission('teachers', 'create'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('full_name').trim().isLength({ min: 2 }).withMessage('Full name is required'),
  body('role').isIn(EMP_ROLES).withMessage('Role must be admin, teacher, or staff'),
  body('employment_type').optional({ checkFalsy: true }).isIn(EMP_TYPES).withMessage('Invalid employment type'),
  body('employment_status').optional({ checkFalsy: true }).isIn(EMP_STATUSES).withMessage('Invalid employment status'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) return res.status(400).json({ error: errs.array()[0].msg, details: errs.array() });

    const b = req.body;
    const cleanEmail = b.email.toLowerCase().trim();
    const existsEmail = await query('SELECT id FROM users WHERE email=$1', [cleanEmail]);
    if (existsEmail.rows.length) return res.status(409).json({ error: 'Email is already registered' });

    const cleanEmpId = b.employee_id ? String(b.employee_id).trim() : null;
    if (cleanEmpId) {
      const [dupT, dupS] = await Promise.all([
        query('SELECT id FROM teachers WHERE employee_id=$1', [cleanEmpId]),
        query('SELECT id FROM staff_profiles WHERE employee_id=$1', [cleanEmpId]),
      ]);
      if (dupT.rows.length || dupS.rows.length) {
        return res.status(409).json({ error: 'Employee ID is already in use' });
      }
    }

    const empStatus = EMP_STATUSES.includes(b.employment_status) ? b.employment_status : 'active';
    const empType = EMP_TYPES.includes(b.employment_type) ? b.employment_type : 'regular';
    const isActive = empStatus === 'active' ? 1 : 0;
    const hash = await bcrypt.hash(b.password, 10);

    const ins = await query(
      'INSERT INTO users (email,password_hash,role,full_name,phone,is_active) VALUES ($1,$2,$3,$4,$5,$6)',
      [cleanEmail, hash, b.role, b.full_name.trim(), b.phone || null, isActive]
    );
    const newId = ins.insertId || ins.rows[0].id;
    const finalEmpId = cleanEmpId || `EMP${String(newId).padStart(4, '0')}`;

    try {
      if (b.role === 'teacher') {
        await query(
          `INSERT INTO teachers (
             user_id, employee_id, full_name, email, designation, department,
             qualification, specialization, cnic, dob, gender, address, city,
             joining_date, salary, employment_type, employment_status
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
          [
            newId, finalEmpId, b.full_name.trim(), cleanEmail,
            b.designation || 'Lecturer', b.department || 'Commerce & IT',
            b.qualification || null, b.specialization || null,
            b.cnic || null, b.dob || null, b.gender || null,
            b.address || null, b.city || null,
            b.joining_date || null, b.salary !== '' && b.salary !== undefined ? b.salary : null,
            empType, empStatus,
          ]
        );
      } else {
        await query(
          `INSERT INTO staff_profiles (
             user_id, employee_id, designation, department, qualification, specialization,
             cnic, dob, gender, address, city, joining_date, salary, employment_type, employment_status
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            newId, finalEmpId,
            b.designation || (b.role === 'admin' ? 'Administrator' : 'Office Staff'),
            b.department || 'Administration',
            b.qualification || null, b.specialization || null,
            b.cnic || null, b.dob || null, b.gender || null,
            b.address || null, b.city || null,
            b.joining_date || null, b.salary !== '' && b.salary !== undefined ? b.salary : null,
            empType, empStatus,
          ]
        );
      }
    } catch (profErr) {
      await query('DELETE FROM users WHERE id=$1', [newId]).catch(() => {});
      throw profErr;
    }

    await logAudit(req, {
      action: 'create',
      module: 'users',
      entityType: b.role,
      entityId: newId,
      description: `Created ${b.role} account: ${b.full_name.trim()} (${finalEmpId})`,
    });

    const created = await query('SELECT id, email, role, full_name, phone, is_active FROM users WHERE id=$1', [newId]);
    res.status(201).json({ ...created.rows[0], employee_id: finalEmpId });
  })
);

// Update employee account and profile
router.put('/:id', authRequired, requireRoles('admin'), requirePermission('teachers', 'edit'), asyncH(async (req, res) => {
  const uid = parseInt(req.params.id, 10);
  const existing = await query('SELECT id, role, full_name, is_active FROM users WHERE id=$1 AND role IN (\'admin\',\'teacher\',\'staff\')', [uid]);
  if (!existing.rows.length) return res.status(404).json({ error: 'Employee not found' });
  const current = existing.rows[0];

  const b = req.body || {};
  if (b.password) {
    if (String(b.password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    const hash = await bcrypt.hash(b.password, 12);
    await query('UPDATE users SET password_hash=$1, token_version=token_version+1, updated_at=NOW() WHERE id=$2', [hash, uid]);
  }

  let nextActive = current.is_active;
  let nextStatus = b.employment_status;
  if (nextStatus && EMP_STATUSES.includes(nextStatus)) {
    nextActive = nextStatus === 'active' ? 1 : 0;
  } else if (b.is_active !== undefined) {
    nextActive = b.is_active ? 1 : 0;
    nextStatus = nextActive ? 'active' : 'inactive';
  }

  await query(
    'UPDATE users SET full_name=COALESCE($1, full_name), phone=COALESCE($2, phone), is_active=$3, updated_at=NOW() WHERE id=$4',
    [b.full_name ? b.full_name.trim() : null, b.phone !== undefined ? (b.phone || null) : null, nextActive, uid]
  );

  if (b.employee_id) {
    const cleanEmp = String(b.employee_id).trim();
    const [dupT, dupS] = await Promise.all([
      query('SELECT id FROM teachers WHERE employee_id=$1 AND user_id!=$2', [cleanEmp, uid]),
      query('SELECT id FROM staff_profiles WHERE employee_id=$1 AND user_id!=$2', [cleanEmp, uid]),
    ]);
    if (dupT.rows.length || dupS.rows.length) {
      return res.status(409).json({ error: 'Employee ID already assigned to another user' });
    }
  }

  const empType = b.employment_type && EMP_TYPES.includes(b.employment_type) ? b.employment_type : null;
  const validStatus = nextStatus && EMP_STATUSES.includes(nextStatus) ? nextStatus : null;
  const salaryVal = b.salary === '' ? null : b.salary;

  if (current.role === 'teacher') {
    const hasRow = await query('SELECT id FROM teachers WHERE user_id=$1', [uid]);
    if (hasRow.rows.length) {
      await query(
        `UPDATE teachers SET
           employee_id=COALESCE($1, employee_id),
           full_name=COALESCE($2, full_name),
           designation=COALESCE($3, designation),
           department=COALESCE($4, department),
           qualification=$5,
           specialization=$6,
           cnic=$7,
           dob=$8,
           gender=$9,
           address=$10,
           city=$11,
           joining_date=$12,
           salary=$13,
           employment_type=COALESCE($14, employment_type),
           employment_status=COALESCE($15, employment_status)
         WHERE user_id=$16`,
        [
          b.employee_id ? String(b.employee_id).trim() : null,
          b.full_name ? b.full_name.trim() : null,
          b.designation || null,
          b.department || null,
          b.qualification !== undefined ? (b.qualification || null) : null,
          b.specialization !== undefined ? (b.specialization || null) : null,
          b.cnic !== undefined ? (b.cnic || null) : null,
          b.dob || null,
          b.gender || null,
          b.address !== undefined ? (b.address || null) : null,
          b.city !== undefined ? (b.city || null) : null,
          b.joining_date || null,
          salaryVal !== undefined ? salaryVal : null,
          empType,
          validStatus,
          uid,
        ]
      );
    } else {
      await query(
        `INSERT INTO teachers (user_id, employee_id, full_name, designation, department, qualification, specialization, joining_date, salary, employment_type, employment_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [uid, b.employee_id || `EMP${String(uid).padStart(4, '0')}`, b.full_name || current.full_name, b.designation || 'Lecturer', b.department || 'Commerce & IT', b.qualification || null, b.specialization || null, b.joining_date || null, salaryVal ?? null, empType || 'regular', validStatus || 'active']
      );
    }
  } else {
    const hasRow = await query('SELECT id FROM staff_profiles WHERE user_id=$1', [uid]);
    if (hasRow.rows.length) {
      await query(
        `UPDATE staff_profiles SET
           employee_id=COALESCE($1, employee_id),
           designation=COALESCE($2, designation),
           department=COALESCE($3, department),
           qualification=$4,
           specialization=$5,
           cnic=$6,
           dob=$7,
           gender=$8,
           address=$9,
           city=$10,
           joining_date=$11,
           salary=$12,
           employment_type=COALESCE($13, employment_type),
           employment_status=COALESCE($14, employment_status)
         WHERE user_id=$15`,
        [
          b.employee_id ? String(b.employee_id).trim() : null,
          b.designation || null,
          b.department || null,
          b.qualification !== undefined ? (b.qualification || null) : null,
          b.specialization !== undefined ? (b.specialization || null) : null,
          b.cnic !== undefined ? (b.cnic || null) : null,
          b.dob || null,
          b.gender || null,
          b.address !== undefined ? (b.address || null) : null,
          b.city !== undefined ? (b.city || null) : null,
          b.joining_date || null,
          salaryVal !== undefined ? salaryVal : null,
          empType,
          validStatus,
          uid,
        ]
      );
    } else {
      await query(
        `INSERT INTO staff_profiles (user_id, employee_id, designation, department, qualification, specialization, joining_date, salary, employment_type, employment_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [uid, b.employee_id || `EMP${String(uid).padStart(4, '0')}`, b.designation || 'Office Staff', b.department || 'Administration', b.qualification || null, b.specialization || null, b.joining_date || null, salaryVal ?? null, empType || 'regular', validStatus || 'active']
      );
    }
  }

  await logAudit(req, {
    action: 'update',
    module: 'users',
    entityType: current.role,
    entityId: uid,
    description: `Updated ${current.role} record: ${b.full_name || current.full_name}`,
  });

  res.json({ ok: true });
}));

// Update employment status & sync users.is_active
router.patch('/:id/status', authRequired, requireRoles('admin'), requirePermission('teachers', 'edit'), asyncH(async (req, res) => {
  const uid = parseInt(req.params.id, 10);
  const { employment_status } = req.body || {};
  if (!EMP_STATUSES.includes(employment_status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${EMP_STATUSES.join(', ')}` });
  }
  if (uid === req.user.id && employment_status !== 'active') {
    return res.status(400).json({ error: 'Cannot deactivate your own active admin account' });
  }

  const r = await query('SELECT id, role, full_name FROM users WHERE id=$1 AND role IN (\'admin\',\'teacher\',\'staff\')', [uid]);
  if (!r.rows.length) return res.status(404).json({ error: 'Employee not found' });
  const emp = r.rows[0];
  const isActive = employment_status === 'active' ? 1 : 0;

  await query('UPDATE users SET is_active=$1, token_version=CASE WHEN $1=0 THEN token_version+1 ELSE token_version END, updated_at=NOW() WHERE id=$2', [isActive, uid]);
  if (emp.role === 'teacher') {
    await query('UPDATE teachers SET employment_status=$1 WHERE user_id=$2', [employment_status, uid]);
  } else {
    await query('UPDATE staff_profiles SET employment_status=$1 WHERE user_id=$2', [employment_status, uid]);
  }

  await logAudit(req, {
    action: 'status_change',
    module: 'users',
    entityType: emp.role,
    entityId: uid,
    description: `Changed employment status of ${emp.full_name} to ${employment_status}`,
  });

  res.json({ id: uid, employment_status, is_active: Boolean(isActive) });
}));

// Upload / update teacher or staff profile photo
router.post('/:id/photo',
  authRequired,
  requireRoles('admin', 'teacher', 'staff'),
  asyncH(async (req, res, next) => {
    const uid = parseInt(req.params.id, 10);
    if (req.user.role !== 'admin' && req.user.id !== uid) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (req.user.id !== uid) {
      const canEdit = await hasPermission(req.user.role, 'teachers', 'edit');
      if (!canEdit) return res.status(403).json({ error: 'Permission denied: teachers:edit required' });
    }
    const r = await query(
      `SELECT u.id, u.role, COALESCE(t.photo_url, sp.photo_url) AS photo_url
       FROM users u
       LEFT JOIN teachers t ON t.user_id = u.id
       LEFT JOIN staff_profiles sp ON sp.user_id = u.id
       WHERE u.id=$1 AND u.role IN ('admin','teacher','staff')`,
      [uid]
    );
    if (!r.rows.length) return res.status(404).json({ error: 'Employee not found' });
    req._empRow = r.rows[0];
    next();
  }),
  empPhotoUpload.single('photo'),
  asyncH(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Photo file is required' });
    const ext = path.extname(req.file.originalname || '').toLowerCase() || '.jpg';
    if (!verifyFileMagicBytes(req.file.path, ext)) {
      safeRemoveFile(req.file.path, avatarDir);
      return res.status(400).json({ error: 'Uploaded image failed security magic-byte validation' });
    }
    const photoUrl = `/uploads/avatars/${req.file.filename}`;
    removeLocalAvatar(req._empRow.photo_url);

    if (req._empRow.role === 'teacher') {
      await query('UPDATE teachers SET photo_url=$1 WHERE user_id=$2', [photoUrl, req._empRow.id]);
    } else {
      await query('UPDATE staff_profiles SET photo_url=$1 WHERE user_id=$2', [photoUrl, req._empRow.id]);
    }

    await logAudit(req, {
      action: 'photo_upload',
      module: 'users',
      entityType: req._empRow.role,
      entityId: req._empRow.id,
      description: `Updated photo for employee #${req._empRow.id}`,
    });

    res.json({ photo_url: photoUrl });
  })
);

// Delete employee account
router.delete('/:id', authRequired, requireRoles('admin'), requirePermission('teachers', 'delete'), asyncH(async (req, res) => {
  const uid = parseInt(req.params.id, 10);
  if (uid === req.user.id) {
    return res.status(400).json({ error: 'Cannot delete your own active admin account' });
  }
  const r = await query(
    `SELECT u.id, u.role, u.full_name, COALESCE(t.photo_url, sp.photo_url) AS photo_url
     FROM users u
     LEFT JOIN teachers t ON t.user_id = u.id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     WHERE u.id=$1 AND u.role IN ('admin','teacher','staff')`,
    [uid]
  );
  if (!r.rows.length) return res.status(404).json({ error: 'Employee not found' });
  removeLocalAvatar(r.rows[0].photo_url);
  await query('DELETE FROM users WHERE id=$1', [uid]);

  await logAudit(req, {
    action: 'delete',
    module: 'users',
    entityType: r.rows[0].role,
    entityId: uid,
    description: `Deleted ${r.rows[0].role} account: ${r.rows[0].full_name}`,
  });

  res.json({ ok: true });
}));

module.exports = router;
