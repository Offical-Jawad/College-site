const express = require('express');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { body, validationResult } = require('express-validator');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { getTeacherAuthorizedScope, hasPermission } = require('../utils/rbac');
const { verifyFileMagicBytes, safeRemoveFile } = require('../utils/fileSecurity');

const router = express.Router();

const VALID_STATUSES = ['active', 'inactive', 'graduated', 'suspended', 'transferred'];
const VALID_SHIFTS = ['Morning', 'Evening'];

const avatarDir = path.resolve(process.env.UPLOAD_DIR || './uploads', 'avatars');
if (!fs.existsSync(avatarDir)) fs.mkdirSync(avatarDir, { recursive: true });

const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, avatarDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
      cb(null, `student-${req.params.id}-${Date.now()}${safeExt}`);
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

function buildStudentFilters(reqQuery) {
  const { class_id, section_id, semester, status, shift, gender, search } = reqQuery;
  const conds = [];
  const params = [];

  if (class_id) {
    params.push(class_id);
    conds.push(`s.class_id=$${params.length}`);
  }
  if (section_id) {
    params.push(section_id);
    conds.push(`s.section_id=$${params.length}`);
  }
  if (semester) {
    params.push(semester);
    conds.push(`(s.semester=$${params.length} OR c.semester=$${params.length})`);
  }
  if (status && VALID_STATUSES.includes(status)) {
    params.push(status);
    conds.push(`s.student_status=$${params.length}`);
  }
  if (shift && VALID_SHIFTS.includes(shift)) {
    params.push(shift);
    conds.push(`s.shift=$${params.length}`);
  }
  if (gender) {
    params.push(gender.toLowerCase());
    conds.push(`LOWER(s.gender)=$${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conds.push(
      `(LOWER(u.full_name) LIKE LOWER(${p}) OR LOWER(s.roll_number) LIKE LOWER(${p}) OR LOWER(COALESCE(s.admission_number,'')) LIKE LOWER(${p}) OR LOWER(u.email) LIKE LOWER(${p}) OR LOWER(COALESCE(u.phone,'')) LIKE LOWER(${p}) OR LOWER(COALESCE(s.guardian_name,'')) LIKE LOWER(${p}) OR LOWER(COALESCE(s.father_name,'')) LIKE LOWER(${p}))`
    );
  }

  return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
}

function csvSafe(val) {
  let s = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function removeLocalAvatar(photoUrl) {
  if (!photoUrl || !photoUrl.startsWith('/uploads/avatars/')) return;
  const filename = path.basename(photoUrl);
  const full = path.join(avatarDir, filename);
  if (fs.existsSync(full)) {
    fs.unlink(full, () => {});
  }
}

const SORT_COLUMNS = {
  id: 's.id',
  roll_number: 's.roll_number',
  admission_number: 's.admission_number',
  full_name: 'u.full_name',
  class_name: 'c.name',
  semester: 'semester',
  admission_date: 's.admission_date',
  student_status: 's.student_status',
};

// List students (paginated when ?page or ?limit is supplied, plain array otherwise for backward compatibility)
router.get('/', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('students', 'view'), asyncH(async (req, res) => {
  const { where, params } = buildStudentFilters(req.query);
  const sortCol = SORT_COLUMNS[req.query.sort_by] || 's.id';
  const sortDir = String(req.query.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
  let finalWhere = where;
  const finalParams = [...params];
  let summaryWhere = '';
  const summaryParams = [];

  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (req.query.class_id && !scope.classIds.has(Number(req.query.class_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected class.' });
    }
    if (!scope.classIds.size) {
      return res.json(hasPagination
        ? { data: [], pagination: { total: 0, page: 1, limit: 20, totalPages: 1 }, summary: { total: 0, active: 0, inactive: 0 } }
        : []);
    }
    const cIds = Array.from(scope.classIds);
    const inPh = cIds.map((id) => {
      finalParams.push(id);
      return `$${finalParams.length}`;
    }).join(',');
    finalWhere = finalWhere ? `${finalWhere} AND s.class_id IN (${inPh})` : `WHERE s.class_id IN (${inPh})`;

    const sumPh = cIds.map((id) => {
      summaryParams.push(id);
      return `$${summaryParams.length}`;
    }).join(',');
    summaryWhere = `WHERE class_id IN (${sumPh})`;
  }

  const baseSelect = `
    SELECT s.id, s.user_id, s.admission_number, s.roll_number, s.class_id, s.section_id,
           COALESCE(s.semester, c.semester) AS semester,
           s.father_name, s.cnic, s.photo_url, s.shift, s.scholarship,
           s.dob, s.gender, s.blood_group, s.address, s.city,
           s.guardian_name, s.guardian_relation, s.guardian_phone, s.guardian_email,
           s.previous_school, s.previous_qualification, s.previous_marks,
           s.admission_date, s.student_status,
           u.email, u.full_name, u.phone, u.is_active, u.created_at,
           c.name AS class_name, c.semester AS class_semester, sec.name AS section_name
    FROM students s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN sections sec ON sec.id = s.section_id
    ${finalWhere}
  `;

  if (!hasPagination) {
    const r = await query(`${baseSelect} ORDER BY ${sortCol} ${sortDir} LIMIT 1000`, finalParams);
    return res.json(r.rows);
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 20));
  const offset = (page - 1) * limit;

  const [countRes, summaryRes, rowsRes] = await Promise.all([
    query(`
      SELECT COUNT(*) AS total
      FROM students s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN classes c ON c.id = s.class_id
      ${finalWhere}
    `, finalParams),
    query(`
      SELECT COUNT(*) AS total_all,
             COALESCE(SUM(CASE WHEN student_status='active' THEN 1 ELSE 0 END), 0) AS active_all,
             COALESCE(SUM(CASE WHEN student_status!='active' THEN 1 ELSE 0 END), 0) AS inactive_all
      FROM students
      ${summaryWhere}
    `, summaryParams),
    query(`${baseSelect} ORDER BY ${sortCol} ${sortDir} LIMIT $${finalParams.length + 1} OFFSET $${finalParams.length + 2}`, [...finalParams, limit, offset]),
  ]);

  const total = Number(countRes.rows[0]?.total) || 0;
  const sumRow = summaryRes.rows[0] || {};
  res.json({
    data: rowsRes.rows,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      total: Number(sumRow.total_all) || 0,
      active: Number(sumRow.active_all) || 0,
      inactive: Number(sumRow.inactive_all) || 0,
    },
  });
}));

// Export filtered student records as CSV
router.get('/export', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('students', 'export'), asyncH(async (req, res) => {
  const { where, params } = buildStudentFilters(req.query);
  let finalWhere = where;
  const finalParams = [...params];
  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (req.query.class_id && !scope.classIds.has(Number(req.query.class_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected class.' });
    }
    if (!scope.classIds.size) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="ggcc-students-export.csv"');
      return res.send('\uFEFFAdmission No,Roll No,Full Name\r\n');
    }
    const inPh = Array.from(scope.classIds).map((id) => {
      finalParams.push(id);
      return `$${finalParams.length}`;
    }).join(',');
    finalWhere = finalWhere ? `${finalWhere} AND s.class_id IN (${inPh})` : `WHERE s.class_id IN (${inPh})`;
  }
  const r = await query(`
    SELECT s.admission_number, s.roll_number, u.full_name, s.father_name, u.email, u.phone,
           c.name AS program, COALESCE(s.semester, c.semester) AS semester, sec.name AS section,
           s.shift, s.gender, s.dob, s.cnic, s.blood_group, s.city, s.address,
           s.guardian_name, s.guardian_relation, s.guardian_phone, s.guardian_email,
           s.previous_school, s.previous_qualification, s.previous_marks, s.scholarship,
           s.admission_date, s.student_status
    FROM students s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN sections sec ON sec.id = s.section_id
    ${finalWhere}
    ORDER BY s.id DESC
    LIMIT 5000
  `, finalParams);

  const headers = [
    'Admission No', 'Roll No', 'Full Name', 'Father Name', 'Email', 'Phone',
    'Program', 'Semester', 'Section', 'Shift', 'Gender', 'DOB', 'CNIC', 'Blood Group',
    'City', 'Address', 'Guardian Name', 'Guardian Relation', 'Guardian Phone', 'Guardian Email',
    'Previous School', 'Previous Qualification', 'Previous Marks', 'Scholarship',
    'Admission Date', 'Status',
  ];
  const lines = [headers.map(csvSafe).join(',')];
  for (const row of r.rows) {
    lines.push([
      row.admission_number, row.roll_number, row.full_name, row.father_name, row.email, row.phone,
      row.program, row.semester, row.section, row.shift, row.gender, row.dob, row.cnic, row.blood_group,
      row.city, row.address, row.guardian_name, row.guardian_relation, row.guardian_phone, row.guardian_email,
      row.previous_school, row.previous_qualification, row.previous_marks, row.scholarship,
      row.admission_date, row.student_status,
    ].map(csvSafe).join(','));
  }

  await logAudit(req, {
    action: 'export',
    module: 'students',
    entityType: 'student',
    description: `Exported ${r.rows.length} student records to CSV`,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ggcc-students-export.csv"');
  res.send('\uFEFF' + lines.join('\r\n'));
}));

// Full student profile with attendance summary & academic history
router.get('/:id', authRequired, requirePermission('students', 'view'), asyncH(async (req, res) => {
  const r = await query(`
    SELECT s.*, COALESCE(s.semester, c.semester) AS semester,
           u.email, u.full_name, u.phone, u.is_active, u.created_at,
           c.name AS class_name, c.semester AS class_semester, c.academic_year,
           sec.name AS section_name
    FROM students s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN sections sec ON sec.id = s.section_id
    WHERE s.id=$1`, [req.params.id]);
  if (!r.rows.length) return res.status(404).json({ error: 'Student not found' });
  const student = r.rows[0];
  if (req.user.role === 'student' && req.user.id !== student.user_id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (!student.class_id || !scope.classIds.has(Number(student.class_id))) {
      return res.status(403).json({ error: 'Access denied: this student is not in your assigned classes.' });
    }
  }
  delete student.login_password;

  const [attSumRes, recentAttRes, historyRes] = await Promise.all([
    query(`
      SELECT COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN status='present' THEN 1 ELSE 0 END), 0) AS present,
             COALESCE(SUM(CASE WHEN status='absent' THEN 1 ELSE 0 END), 0) AS absent,
             COALESCE(SUM(CASE WHEN status='late' THEN 1 ELSE 0 END), 0) AS late,
             COALESCE(SUM(CASE WHEN status='leave' THEN 1 ELSE 0 END), 0) AS \`leave\`
      FROM attendance WHERE student_id=$1
    `, [student.id]),
    query(`
      SELECT a.id, a.date, a.status, a.remarks, c.name AS class_name
      FROM attendance a
      LEFT JOIN classes c ON c.id = a.class_id
      WHERE a.student_id=$1
      ORDER BY a.date DESC LIMIT 10
    `, [student.id]),
    query(`
      SELECT h.*, u.full_name AS recorded_by_name
      FROM student_academic_history h
      LEFT JOIN users u ON u.id = h.recorded_by
      WHERE h.student_id=$1
      ORDER BY h.created_at DESC, h.id DESC
    `, [student.id]),
  ]);

  const a = attSumRes.rows[0] || {};
  const total = Number(a.total) || 0;
  const present = Number(a.present) || 0;
  const late = Number(a.late) || 0;

  res.json({
    ...student,
    attendance_summary: {
      total,
      present,
      absent: Number(a.absent) || 0,
      late,
      leave: Number(a.leave) || 0,
      percentage: total ? Math.round(((present + late * 0.5) / total) * 100) : 0,
    },
    recent_attendance: recentAttRes.rows,
    academic_history: historyRes.rows,
  });
}));

// Enroll / create a student
router.post('/',
  authRequired,
  requireRoles('admin', 'staff'),
  requirePermission('students', 'create'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('full_name').trim().isLength({ min: 2 }).withMessage('Full name is required (min 2 chars)'),
  body('guardian_email').optional({ checkFalsy: true }).isEmail().withMessage('Guardian email must be valid'),
  body('shift').optional({ checkFalsy: true }).isIn(VALID_SHIFTS).withMessage('Shift must be Morning or Evening'),
  body('student_status').optional({ checkFalsy: true }).isIn(VALID_STATUSES).withMessage('Invalid student status'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) {
      return res.status(400).json({ error: errs.array()[0].msg, details: errs.array() });
    }

    const {
      email, password, full_name, father_name, phone, roll_number, admission_number,
      class_id, section_id, semester, shift, scholarship, dob, gender, blood_group,
      cnic, address, city, guardian_name, guardian_relation, guardian_phone, guardian_email,
      previous_school, previous_qualification, previous_marks, admission_date, student_status,
    } = req.body;

    const cleanEmail = email.toLowerCase().trim();
    const existsEmail = await query('SELECT id FROM users WHERE email=$1', [cleanEmail]);
    if (existsEmail.rows.length) return res.status(409).json({ error: 'Email is already registered' });

    const cleanRoll = roll_number ? String(roll_number).trim() : null;
    if (cleanRoll) {
      const existsRoll = await query('SELECT id FROM students WHERE roll_number=$1', [cleanRoll]);
      if (existsRoll.rows.length) return res.status(409).json({ error: 'Roll number already exists' });
    }

    const cleanAdm = admission_number ? String(admission_number).trim() : null;
    if (cleanAdm) {
      const existsAdm = await query('SELECT id FROM students WHERE admission_number=$1', [cleanAdm]);
      if (existsAdm.rows.length) return res.status(409).json({ error: 'Admission number already exists' });
    }

    let programName = null;
    let classAcademicYear = `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`;
    let classSem = semester || null;
    if (class_id) {
      const cr = await query('SELECT name, semester, academic_year FROM classes WHERE id=$1', [class_id]);
      if (!cr.rows.length) return res.status(400).json({ error: 'Selected class does not exist' });
      programName = cr.rows[0].name;
      classAcademicYear = cr.rows[0].academic_year || classAcademicYear;
      if (!classSem) classSem = cr.rows[0].semester;
    }

    const finalStatus = VALID_STATUSES.includes(student_status) ? student_status : 'active';
    const isActive = finalStatus === 'active' ? 1 : 0;
    const hash = await bcrypt.hash(password, 10);
    const admDate = admission_date || new Date().toISOString().slice(0, 10);

    const ur = await query(
      'INSERT INTO users (email,password_hash,role,full_name,phone,is_active) VALUES ($1,$2,$3,$4,$5,$6)',
      [cleanEmail, hash, 'student', full_name.trim(), phone || null, isActive]
    );
    const uid = ur.insertId || ur.rows[0].id;
    const finalRoll = cleanRoll || `STU-${String(uid).padStart(4, '0')}`;
    const finalAdm = cleanAdm || `ADM-${new Date(admDate).getFullYear() || new Date().getFullYear()}-${String(uid).padStart(4, '0')}`;

    let sid;
    try {
      const sr = await query(
        `INSERT INTO students (
          user_id, admission_number, roll_number, full_name, father_name, program, email,
          cnic, class_id, section_id, semester, shift, scholarship, dob, gender, blood_group,
          address, city, guardian_name, guardian_relation, guardian_phone, guardian_email,
          previous_school, previous_qualification, previous_marks, admission_date, student_status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)`,
        [
          uid, finalAdm, finalRoll, full_name.trim(), father_name || null, programName, cleanEmail,
          cnic || null, class_id || null, section_id || null, classSem, shift || 'Morning', scholarship || null,
          dob || null, gender || null, blood_group || null, address || null, city || null,
          guardian_name || null, guardian_relation || null, guardian_phone || null, guardian_email || null,
          previous_school || null, previous_qualification || null, previous_marks || null,
          admDate, finalStatus,
        ]
      );
      sid = sr.insertId || sr.rows[0].id;
    } catch (insertErr) {
      await query('DELETE FROM users WHERE id=$1', [uid]).catch(() => {});
      throw insertErr;
    }

    // Record initial academic history entry if assigned to a program/class
    if (programName || classSem) {
      let sectionName = null;
      if (section_id) {
        const secR = await query('SELECT name FROM sections WHERE id=$1', [section_id]);
        sectionName = secR.rows[0]?.name || null;
      }
      await query(
        `INSERT INTO student_academic_history (student_id, academic_year, program_name, semester, section_name, status, remarks, recorded_by)
         VALUES ($1,$2,$3,$4,$5,'enrolled',$6,$7)`,
        [sid, classAcademicYear, programName || 'General', classSem || 'Semester 1', sectionName, 'Initial enrollment', req.user.id]
      );
    }

    await logAudit(req, {
      action: 'create',
      module: 'students',
      entityType: 'student',
      entityId: sid,
      description: `Enrolled student ${full_name.trim()} (${finalRoll} / ${finalAdm})`,
    });

    res.status(201).json({ id: sid, user_id: uid, roll_number: finalRoll, admission_number: finalAdm });
  })
);

// Update student record
router.put('/:id',
  authRequired,
  requireRoles('admin', 'staff', 'teacher', 'student'),
  asyncH(async (req, res) => {
    const sid = req.params.id;
    const currentRes = await query(
      'SELECT s.*, u.is_active FROM students s JOIN users u ON u.id = s.user_id WHERE s.id=$1',
      [sid]
    );
    if (!currentRes.rows.length) return res.status(404).json({ error: 'Student not found' });
    const current = currentRes.rows[0];

    if (req.user.role === 'teacher') return res.status(403).json({ error: 'Teachers cannot edit student records' });
    if (req.user.role === 'student' && req.user.id !== current.user_id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (req.user.role !== 'student') {
      const canEdit = await hasPermission(req.user.role, 'students', 'edit');
      if (!canEdit) return res.status(403).json({ error: 'Permission denied: students:edit required' });
    }

    const isAdminOrStaff = ['admin', 'staff'].includes(req.user.role);
    const b = req.body || {};

    if (!isAdminOrStaff) {
      // Students may update personal contact details only
      await query(
        'UPDATE users SET phone=COALESCE($1, phone), updated_at=NOW() WHERE id=$2',
        [b.phone || null, current.user_id]
      );
      await query(
        `UPDATE students SET
           address=COALESCE($1, address), city=COALESCE($2, city), blood_group=COALESCE($3, blood_group),
           guardian_phone=COALESCE($4, guardian_phone), guardian_email=COALESCE($5, guardian_email)
         WHERE id=$6`,
        [b.address || null, b.city || null, b.blood_group || null, b.guardian_phone || null, b.guardian_email || null, sid]
      );
      return res.json({ ok: true });
    }

    if (b.roll_number && String(b.roll_number).trim() !== current.roll_number) {
      const dupR = await query('SELECT id FROM students WHERE roll_number=$1 AND id!=$2', [String(b.roll_number).trim(), sid]);
      if (dupR.rows.length) return res.status(409).json({ error: 'Roll number already in use' });
    }
    if (b.admission_number && String(b.admission_number).trim() !== current.admission_number) {
      const dupA = await query('SELECT id FROM students WHERE admission_number=$1 AND id!=$2', [String(b.admission_number).trim(), sid]);
      if (dupA.rows.length) return res.status(409).json({ error: 'Admission number already in use' });
    }

    const nextStatus = b.student_status && VALID_STATUSES.includes(b.student_status)
      ? b.student_status
      : current.student_status;
    const nextIsActive = nextStatus === 'active' ? 1 : 0;

    if (b.full_name || b.phone !== undefined || b.student_status) {
      await query(
        'UPDATE users SET full_name=COALESCE($1, full_name), phone=COALESCE($2, phone), is_active=$3, updated_at=NOW() WHERE id=$4',
        [b.full_name ? b.full_name.trim() : null, b.phone !== undefined ? (b.phone || null) : null, nextIsActive, current.user_id]
      );
    }

    let programName = current.program;
    let classAcademicYear = `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`;
    const targetClassId = b.class_id !== undefined ? (b.class_id || null) : current.class_id;
    if (targetClassId) {
      const cr = await query('SELECT name, academic_year FROM classes WHERE id=$1', [targetClassId]);
      if (!cr.rows.length) return res.status(400).json({ error: 'Selected class does not exist' });
      programName = cr.rows[0].name;
      classAcademicYear = cr.rows[0].academic_year || classAcademicYear;
    }

    await query(
      `UPDATE students SET
         admission_number=COALESCE($1, admission_number),
         roll_number=COALESCE($2, roll_number),
         full_name=COALESCE($3, full_name),
         father_name=COALESCE($4, father_name),
         program=$5,
         cnic=COALESCE($6, cnic),
         class_id=$7,
         section_id=$8,
         semester=COALESCE($9, semester),
         shift=COALESCE($10, shift),
         scholarship=COALESCE($11, scholarship),
         dob=COALESCE($12, dob),
         gender=COALESCE($13, gender),
         blood_group=COALESCE($14, blood_group),
         address=COALESCE($15, address),
         city=COALESCE($16, city),
         guardian_name=COALESCE($17, guardian_name),
         guardian_relation=COALESCE($18, guardian_relation),
         guardian_phone=COALESCE($19, guardian_phone),
         guardian_email=COALESCE($20, guardian_email),
         previous_school=COALESCE($21, previous_school),
         previous_qualification=COALESCE($22, previous_qualification),
         previous_marks=COALESCE($23, previous_marks),
         admission_date=COALESCE($24, admission_date),
         student_status=$25
       WHERE id=$26`,
      [
        b.admission_number ? String(b.admission_number).trim() : null,
        b.roll_number ? String(b.roll_number).trim() : null,
        b.full_name ? b.full_name.trim() : null,
        b.father_name !== undefined ? (b.father_name || null) : null,
        programName,
        b.cnic !== undefined ? (b.cnic || null) : null,
        targetClassId,
        b.section_id !== undefined ? (b.section_id || null) : current.section_id,
        b.semester || null,
        b.shift && VALID_SHIFTS.includes(b.shift) ? b.shift : null,
        b.scholarship !== undefined ? (b.scholarship || null) : null,
        b.dob || null,
        b.gender || null,
        b.blood_group !== undefined ? (b.blood_group || null) : null,
        b.address !== undefined ? (b.address || null) : null,
        b.city !== undefined ? (b.city || null) : null,
        b.guardian_name !== undefined ? (b.guardian_name || null) : null,
        b.guardian_relation !== undefined ? (b.guardian_relation || null) : null,
        b.guardian_phone !== undefined ? (b.guardian_phone || null) : null,
        b.guardian_email !== undefined ? (b.guardian_email || null) : null,
        b.previous_school !== undefined ? (b.previous_school || null) : null,
        b.previous_qualification !== undefined ? (b.previous_qualification || null) : null,
        b.previous_marks !== undefined ? (b.previous_marks || null) : null,
        b.admission_date || null,
        nextStatus,
        sid,
      ]
    );

    // Log academic progression if class or semester changed
    const classChanged = targetClassId && String(targetClassId) !== String(current.class_id || '');
    const semChanged = b.semester && b.semester !== current.semester;
    if (classChanged || semChanged) {
      let sectionName = null;
      const targetSecId = b.section_id !== undefined ? b.section_id : current.section_id;
      if (targetSecId) {
        const secR = await query('SELECT name FROM sections WHERE id=$1', [targetSecId]);
        sectionName = secR.rows[0]?.name || null;
      }
      await query(
        `INSERT INTO student_academic_history (student_id, academic_year, program_name, semester, section_name, status, remarks, recorded_by)
         VALUES ($1,$2,$3,$4,$5,'promoted',$6,$7)`,
        [sid, classAcademicYear, programName || 'General', b.semester || current.semester || 'Semester 1', sectionName, 'Class / semester updated', req.user.id]
      );
    }

    await logAudit(req, {
      action: 'update',
      module: 'students',
      entityType: 'student',
      entityId: sid,
      description: `Updated student record #${sid} (${b.full_name || current.full_name})`,
    });

    res.json({ ok: true });
  })
);

// Update student status & sync users.is_active
router.patch('/:id/status', authRequired, requireRoles('admin', 'staff'), requirePermission('students', 'edit'), asyncH(async (req, res) => {
  const { student_status } = req.body || {};
  if (!VALID_STATUSES.includes(student_status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
  }
  const r = await query('SELECT id, user_id, full_name, roll_number FROM students WHERE id=$1', [req.params.id]);
  if (!r.rows.length) return res.status(404).json({ error: 'Student not found' });
  const st = r.rows[0];
  const isActive = student_status === 'active' ? 1 : 0;

  await Promise.all([
    query('UPDATE students SET student_status=$1 WHERE id=$2', [student_status, st.id]),
    query('UPDATE users SET is_active=$1, updated_at=NOW() WHERE id=$2', [isActive, st.user_id]),
  ]);

  await logAudit(req, {
    action: 'status_change',
    module: 'students',
    entityType: 'student',
    entityId: st.id,
    description: `Changed status of ${st.full_name} (${st.roll_number}) to ${student_status}`,
  });

  res.json({ id: st.id, student_status, is_active: Boolean(isActive) });
}));

// Upload / update student profile photo
router.post('/:id/photo',
  authRequired,
  requireRoles('admin', 'staff', 'student'),
  asyncH(async (req, res, next) => {
    const r = await query('SELECT id, user_id, photo_url FROM students WHERE id=$1', [req.params.id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Student not found' });
    if (req.user.role === 'student' && req.user.id !== r.rows[0].user_id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (req.user.role !== 'student') {
      const canEdit = await hasPermission(req.user.role, 'students', 'edit');
      if (!canEdit) return res.status(403).json({ error: 'Permission denied: students:edit required' });
    }
    req._studentRow = r.rows[0];
    next();
  }),
  avatarUpload.single('photo'),
  asyncH(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Photo file is required' });
    const ext = path.extname(req.file.originalname || '').toLowerCase() || '.jpg';
    if (!verifyFileMagicBytes(req.file.path, ext)) {
      safeRemoveFile(req.file.path, avatarDir);
      return res.status(400).json({ error: 'Uploaded photo failed security magic-byte verification' });
    }
    const photoUrl = `/uploads/avatars/${req.file.filename}`;
    removeLocalAvatar(req._studentRow.photo_url);
    await query('UPDATE students SET photo_url=$1 WHERE id=$2', [photoUrl, req._studentRow.id]);
    await logAudit(req, {
      action: 'photo_upload',
      module: 'students',
      entityType: 'student',
      entityId: req._studentRow.id,
      description: `Updated profile photo for student #${req._studentRow.id}`,
    });
    res.json({ photo_url: photoUrl });
  })
);

// Add academic history record
router.post('/:id/academic-history',
  authRequired,
  requireRoles('admin', 'staff'),
  requirePermission('students', 'edit'),
  body('academic_year').trim().notEmpty().withMessage('Academic year is required'),
  body('program_name').trim().notEmpty().withMessage('Program name is required'),
  body('semester').trim().notEmpty().withMessage('Semester is required'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) return res.status(400).json({ error: errs.array()[0].msg });
    const exists = await query('SELECT id FROM students WHERE id=$1', [req.params.id]);
    if (!exists.rows.length) return res.status(404).json({ error: 'Student not found' });

    const { academic_year, program_name, semester, section_name, institution, gpa_or_percentage, status, remarks } = req.body;
    const validHistStatus = ['enrolled', 'promoted', 'completed', 'withdrawn'].includes(status) ? status : 'enrolled';
    const ins = await query(
      `INSERT INTO student_academic_history (student_id, academic_year, program_name, semester, section_name, institution, gpa_or_percentage, status, remarks, recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        req.params.id, academic_year.trim(), program_name.trim(), semester.trim(),
        section_name || null, institution || 'Govt. Graduate College of Commerce, Kamoke',
        gpa_or_percentage || null, validHistStatus, remarks || null, req.user.id,
      ]
    );
    const hid = ins.insertId || ins.rows[0].id;
    const created = await query('SELECT * FROM student_academic_history WHERE id=$1', [hid]);
    res.status(201).json(created.rows[0]);
  })
);

// Delete academic history record
router.delete('/:id/academic-history/:hid', authRequired, requireRoles('admin'), requirePermission('students', 'delete'), asyncH(async (req, res) => {
  const del = await query('DELETE FROM student_academic_history WHERE id=$1 AND student_id=$2', [req.params.hid, req.params.id]);
  if (!del.rowCount) return res.status(404).json({ error: 'Academic history record not found' });
  res.json({ ok: true });
}));

// Delete student (Admin only)
router.delete('/:id', authRequired, requireRoles('admin'), requirePermission('students', 'delete'), asyncH(async (req, res) => {
  const r = await query('SELECT id, user_id, full_name, roll_number, photo_url FROM students WHERE id=$1', [req.params.id]);
  if (!r.rows.length) return res.status(404).json({ error: 'Student not found' });
  const st = r.rows[0];
  removeLocalAvatar(st.photo_url);
  await query('DELETE FROM users WHERE id=$1', [st.user_id]);
  await logAudit(req, {
    action: 'delete',
    module: 'students',
    entityType: 'student',
    entityId: st.id,
    description: `Deleted student ${st.full_name} (${st.roll_number})`,
  });
  res.json({ ok: true });
}));

module.exports = router;
