const express = require('express');
const { body, validationResult } = require('express-validator');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { checkTeacherAuthorization } = require('../utils/rbac');

const router = express.Router();

const PROGRAM_TYPES = ['degree', 'diploma', 'intermediate', 'certificate'];
const CLASS_SHIFTS = ['Morning', 'Evening', 'Both'];
const SEC_SHIFTS = ['Morning', 'Evening'];
const CLASS_STATUSES = ['active', 'archived'];
const SUBJECT_TYPES = ['core', 'elective', 'practical'];

// List active teachers for Class Teacher & Subject Teacher assignment
router.get('/teachers', authRequired, asyncH(async (_req, res) => {
  const r = await query(`
    SELECT u.id, u.full_name, u.email, t.employee_id, t.designation, t.department
    FROM users u
    LEFT JOIN teachers t ON t.user_id = u.id
    WHERE u.role='teacher' AND u.is_active=TRUE
    ORDER BY u.full_name
  `);
  res.json(r.rows);
}));

// List all classes with sections, counts, capacity & teacher details
router.get('/', authRequired, requirePermission('classes', 'view'), asyncH(async (req, res) => {
  const { search, semester, academic_year, status, program_type } = req.query;
  const conds = [];
  const params = [];

  if (semester) {
    params.push(semester);
    conds.push(`c.semester=$${params.length}`);
  }
  if (academic_year) {
    params.push(academic_year);
    conds.push(`c.academic_year=$${params.length}`);
  }
  if (status && CLASS_STATUSES.includes(status)) {
    params.push(status);
    conds.push(`c.status=$${params.length}`);
  }
  if (program_type && PROGRAM_TYPES.includes(program_type)) {
    params.push(program_type);
    conds.push(`c.program_type=$${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conds.push(`(LOWER(c.name) LIKE LOWER(${p}) OR LOWER(c.semester) LIKE LOWER(${p}) OR LOWER(c.academic_year) LIKE LOWER(${p}) OR LOWER(COALESCE(u.full_name,'')) LIKE LOWER(${p}))`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

  const [clsRes, secRes, stuClsRes, stuSecRes, subCountRes, ttCountRes] = await Promise.all([
    query(`
      SELECT c.*, u.full_name AS class_teacher_name, u.email AS class_teacher_email
      FROM classes c
      LEFT JOIN users u ON u.id = c.class_teacher_id
      ${where}
      ORDER BY c.id
    `, params),
    query(`SELECT id, class_id, name, capacity, room, shift FROM sections ORDER BY id`),
    query(`SELECT class_id, COUNT(*) AS cnt FROM students WHERE class_id IS NOT NULL GROUP BY class_id`),
    query(`SELECT section_id, COUNT(*) AS cnt FROM students WHERE section_id IS NOT NULL GROUP BY section_id`),
    query(`SELECT class_id, COUNT(*) AS cnt FROM subjects WHERE class_id IS NOT NULL GROUP BY class_id`),
    query(`SELECT class_id, COUNT(*) AS cnt FROM timetable GROUP BY class_id`),
  ]);

  const countsByClass = Object.fromEntries(stuClsRes.rows.map((r) => [r.class_id, Number(r.cnt)]));
  const countsBySection = Object.fromEntries(stuSecRes.rows.map((r) => [r.section_id, Number(r.cnt)]));
  const subjectsByClass = Object.fromEntries(subCountRes.rows.map((r) => [r.class_id, Number(r.cnt)]));
  const lecturesByClass = Object.fromEntries(ttCountRes.rows.map((r) => [r.class_id, Number(r.cnt)]));

  const sectionsByClass = {};
  for (const s of secRes.rows) {
    if (!sectionsByClass[s.class_id]) sectionsByClass[s.class_id] = [];
    sectionsByClass[s.class_id].push({
      id: s.id,
      name: s.name,
      capacity: Number(s.capacity) || 50,
      room: s.room || null,
      shift: s.shift || 'Morning',
      student_count: countsBySection[s.id] || 0,
    });
  }

  const rows = clsRes.rows.map((c) => {
    const stuCnt = countsByClass[c.id] || 0;
    const cap = Number(c.capacity) || 60;
    return {
      ...c,
      capacity: cap,
      student_count: stuCnt,
      capacity_utilization: cap > 0 ? Math.min(100, Math.round((stuCnt / cap) * 100)) : 0,
      is_full: stuCnt >= cap,
      subject_count: subjectsByClass[c.id] || 0,
      lecture_count: lecturesByClass[c.id] || 0,
      sections: sectionsByClass[c.id] || [],
    };
  });

  res.json(rows);
}));

// Class-wise student list
router.get('/:id/students', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('classes', 'view'), asyncH(async (req, res) => {
  const { section_id, search, status } = req.query;
  const clsCheck = await query('SELECT id, name, semester, capacity FROM classes WHERE id=$1', [req.params.id]);
  if (!clsCheck.rows.length) return res.status(404).json({ error: 'Class not found' });

  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: req.params.id });
    if (!authz.allowed) {
      return res.status(403).json({ error: authz.reason });
    }
  }

  const conds = ['s.class_id=$1'];
  const params = [req.params.id];
  if (section_id) {
    params.push(section_id);
    conds.push(`s.section_id=$${params.length}`);
  }
  if (status) {
    params.push(status);
    conds.push(`s.student_status=$${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conds.push(`(LOWER(u.full_name) LIKE LOWER(${p}) OR LOWER(s.roll_number) LIKE LOWER(${p}) OR LOWER(COALESCE(s.admission_number,'')) LIKE LOWER(${p}))`);
  }

  const r = await query(`
    SELECT s.id, s.user_id, s.admission_number, s.roll_number, s.section_id, s.semester, s.shift, s.student_status,
           u.full_name, u.email, u.phone, sec.name AS section_name
    FROM students s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN sections sec ON sec.id = s.section_id
    WHERE ${conds.join(' AND ')}
    ORDER BY s.roll_number ASC, u.full_name ASC
  `, params);

  res.json(r.rows);
}));

// Get subjects for a class (enriched with assigned teacher & timetable stats)
router.get('/:id/subjects', authRequired, requirePermission('classes', 'view'), asyncH(async (req, res) => {
  const [subRes, ttRes] = await Promise.all([
    query(`
      SELECT sub.*, u.full_name AS assigned_teacher_name
      FROM subjects sub
      LEFT JOIN users u ON u.id = sub.teacher_id
      WHERE sub.class_id=$1
      ORDER BY sub.name
    `, [req.params.id]),
    query(`
      SELECT t.subject_id, u.full_name AS teacher_name
      FROM timetable t
      LEFT JOIN users u ON u.id = t.teacher_id
      WHERE t.class_id=$1 AND t.subject_id IS NOT NULL
    `, [req.params.id]),
  ]);

  const metaBySub = {};
  for (const row of ttRes.rows) {
    if (!metaBySub[row.subject_id]) {
      metaBySub[row.subject_id] = { lecture_count: 0, teachers: new Set() };
    }
    metaBySub[row.subject_id].lecture_count++;
    if (row.teacher_name) metaBySub[row.subject_id].teachers.add(row.teacher_name);
  }

  const rows = subRes.rows.map((s) => {
    const m = metaBySub[s.id];
    const teacherSet = new Set(m ? m.teachers : []);
    if (s.assigned_teacher_name) teacherSet.add(s.assigned_teacher_name);
    return {
      ...s,
      credit_hours: Number(s.credit_hours) || 3,
      lecture_count: m ? m.lecture_count : 0,
      teachers: Array.from(teacherSet),
    };
  });
  res.json(rows);
}));

// Create new class / program & semester
router.post('/',
  authRequired,
  requireRoles('admin'),
  requirePermission('classes', 'create'),
  body('name').trim().isLength({ min: 2 }).withMessage('Program/Class name is required'),
  body('academic_year').trim().notEmpty().withMessage('Academic session/year is required'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) return res.status(400).json({ error: errs.array()[0].msg });

    const {
      name, semester, academic_year, class_teacher_id,
      program_type, shift, capacity, room, status,
    } = req.body;

    const cap = capacity !== undefined && capacity !== '' ? parseInt(capacity, 10) : 60;
    if (Number.isNaN(cap) || cap < 1 || cap > 2000) {
      return res.status(400).json({ error: 'Class capacity must be between 1 and 2000' });
    }
    if (class_teacher_id) {
      const tr = await query("SELECT id FROM users WHERE id=$1 AND role IN ('teacher','admin')", [class_teacher_id]);
      if (!tr.rows.length) return res.status(400).json({ error: 'Selected class teacher does not exist' });
    }

    const sem = (semester || 'Semester 1').trim();
    try {
      const ins = await query(
        `INSERT INTO classes (name, semester, academic_year, program_type, shift, capacity, room, status, class_teacher_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          name.trim(),
          sem,
          academic_year.trim(),
          PROGRAM_TYPES.includes(program_type) ? program_type : 'degree',
          CLASS_SHIFTS.includes(shift) ? shift : 'Morning',
          cap,
          room || null,
          CLASS_STATUSES.includes(status) ? status : 'active',
          class_teacher_id || null,
        ]
      );
      const id = ins.insertId || ins.rows[0].id;
      await logAudit(req, {
        action: 'create',
        module: 'classes',
        entityType: 'class',
        entityId: id,
        description: `Created class ${name.trim()} (${sem}, ${academic_year.trim()})`,
      });
      const r = await query('SELECT * FROM classes WHERE id=$1', [id]);
      res.status(201).json(r.rows[0]);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: `${name.trim()} (${sem} — ${academic_year.trim()}) already exists` });
      }
      throw e;
    }
  })
);

// Update class / assign class teacher / update capacity
router.put('/:id', authRequired, requireRoles('admin'), requirePermission('classes', 'edit'), asyncH(async (req, res) => {
  const cid = req.params.id;
  const curRes = await query('SELECT * FROM classes WHERE id=$1', [cid]);
  if (!curRes.rows.length) return res.status(404).json({ error: 'Class not found' });

  const { name, semester, academic_year, class_teacher_id, program_type, shift, capacity, room, status } = req.body;

  if (capacity !== undefined && capacity !== '') {
    const cap = parseInt(capacity, 10);
    if (Number.isNaN(cap) || cap < 1 || cap > 2000) {
      return res.status(400).json({ error: 'Capacity must be between 1 and 2000' });
    }
    const stuCntRes = await query('SELECT COUNT(*) AS cnt FROM students WHERE class_id=$1', [cid]);
    const enrolled = Number(stuCntRes.rows[0]?.cnt) || 0;
    if (cap < enrolled) {
      return res.status(400).json({ error: `Cannot set capacity (${cap}) below currently enrolled students (${enrolled})` });
    }
  }

  if (class_teacher_id) {
    const tr = await query("SELECT id FROM users WHERE id=$1 AND role IN ('teacher','admin')", [class_teacher_id]);
    if (!tr.rows.length) return res.status(400).json({ error: 'Selected class teacher does not exist' });
  }

  try {
    await query(
      `UPDATE classes SET
         name=COALESCE($1, name),
         semester=COALESCE($2, semester),
         academic_year=COALESCE($3, academic_year),
         class_teacher_id=$4,
         program_type=COALESCE($5, program_type),
         shift=COALESCE($6, shift),
         capacity=COALESCE($7, capacity),
         room=$8,
         status=COALESCE($9, status)
       WHERE id=$10`,
      [
        name ? name.trim() : null,
        semester ? semester.trim() : null,
        academic_year ? academic_year.trim() : null,
        class_teacher_id !== undefined ? (class_teacher_id || null) : curRes.rows[0].class_teacher_id,
        program_type && PROGRAM_TYPES.includes(program_type) ? program_type : null,
        shift && CLASS_SHIFTS.includes(shift) ? shift : null,
        capacity !== undefined && capacity !== '' ? parseInt(capacity, 10) : null,
        room !== undefined ? (room || null) : curRes.rows[0].room,
        status && CLASS_STATUSES.includes(status) ? status : null,
        cid,
      ]
    );
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Another class with that program, semester, and session already exists' });
    }
    throw e;
  }

  // Sync denormalized program/semester on assigned students if name or semester changed
  if (name || semester) {
    const updatedCls = (await query('SELECT name, semester FROM classes WHERE id=$1', [cid])).rows[0];
    await query('UPDATE students SET program=$1, semester=$2 WHERE class_id=$3', [updatedCls.name, updatedCls.semester, cid]);
  }

  await logAudit(req, {
    action: 'update',
    module: 'classes',
    entityType: 'class',
    entityId: cid,
    description: `Updated class #${cid} (${name || curRes.rows[0].name})`,
  });

  res.json({ ok: true });
}));

// Delete class
router.delete('/:id', authRequired, requireRoles('admin'), requirePermission('classes', 'delete'), asyncH(async (req, res) => {
  const cur = await query('SELECT id, name, semester FROM classes WHERE id=$1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: 'Class not found' });
  await query('DELETE FROM classes WHERE id=$1', [req.params.id]);
  await logAudit(req, {
    action: 'delete',
    module: 'classes',
    entityType: 'class',
    entityId: req.params.id,
    description: `Deleted class ${cur.rows[0].name} (${cur.rows[0].semester})`,
  });
  res.json({ ok: true });
}));

// ---------------- SECTIONS CRUD ----------------

router.post('/:id/sections', authRequired, requireRoles('admin'), requirePermission('classes', 'edit'), asyncH(async (req, res) => {
  const clsRes = await query('SELECT id FROM classes WHERE id=$1', [req.params.id]);
  if (!clsRes.rows.length) return res.status(404).json({ error: 'Class not found' });

  const { name, capacity, room, shift } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Section name is required' });
  const cap = capacity !== undefined && capacity !== '' ? parseInt(capacity, 10) : 50;
  if (Number.isNaN(cap) || cap < 1 || cap > 500) return res.status(400).json({ error: 'Section capacity must be between 1 and 500' });

  try {
    const ins = await query(
      'INSERT INTO sections (class_id, name, capacity, room, shift) VALUES ($1,$2,$3,$4,$5)',
      [req.params.id, String(name).trim(), cap, room || null, SEC_SHIFTS.includes(shift) ? shift : 'Morning']
    );
    const id = ins.insertId || ins.rows[0].id;
    const r = await query('SELECT * FROM sections WHERE id=$1', [id]);
    res.status(201).json(r.rows[0]);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Section already exists in this class' });
    throw e;
  }
}));

router.put('/sections/:id', authRequired, requireRoles('admin'), requirePermission('classes', 'edit'), asyncH(async (req, res) => {
  const secRes = await query('SELECT * FROM sections WHERE id=$1', [req.params.id]);
  if (!secRes.rows.length) return res.status(404).json({ error: 'Section not found' });

  const { name, capacity, room, shift } = req.body || {};
  if (capacity !== undefined && capacity !== '') {
    const cap = parseInt(capacity, 10);
    if (Number.isNaN(cap) || cap < 1 || cap > 500) return res.status(400).json({ error: 'Section capacity must be between 1 and 500' });
    const stuCnt = Number((await query('SELECT COUNT(*) AS cnt FROM students WHERE section_id=$1', [req.params.id])).rows[0]?.cnt) || 0;
    if (cap < stuCnt) {
      return res.status(400).json({ error: `Cannot set section capacity (${cap}) below enrolled students (${stuCnt})` });
    }
  }

  try {
    await query(
      `UPDATE sections SET
         name=COALESCE($1, name),
         capacity=COALESCE($2, capacity),
         room=$3,
         shift=COALESCE($4, shift)
       WHERE id=$5`,
      [
        name ? String(name).trim() : null,
        capacity !== undefined && capacity !== '' ? parseInt(capacity, 10) : null,
        room !== undefined ? (room || null) : secRes.rows[0].room,
        shift && SEC_SHIFTS.includes(shift) ? shift : null,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Duplicate section name in this class' });
    throw e;
  }
}));

router.delete('/sections/:id', authRequired, requireRoles('admin'), requirePermission('classes', 'edit'), asyncH(async (req, res) => {
  const del = await query('DELETE FROM sections WHERE id=$1', [req.params.id]);
  if (!del.rowCount) return res.status(404).json({ error: 'Section not found' });
  res.json({ ok: true });
}));

// ---------------- SUBJECTS MAPPING CRUD ----------------

router.post('/:id/subjects', authRequired, requireRoles('admin'), requirePermission('classes', 'edit'), asyncH(async (req, res) => {
  const clsRes = await query('SELECT id FROM classes WHERE id=$1', [req.params.id]);
  if (!clsRes.rows.length) return res.status(404).json({ error: 'Class not found' });

  const { name, code, credit_hours, subject_type, teacher_id } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Subject name is required' });
  const ch = credit_hours !== undefined && credit_hours !== '' ? parseInt(credit_hours, 10) : 3;
  if (Number.isNaN(ch) || ch < 1 || ch > 12) return res.status(400).json({ error: 'Credit hours must be between 1 and 12' });

  if (teacher_id) {
    const tr = await query("SELECT id FROM users WHERE id=$1 AND role IN ('teacher','admin')", [teacher_id]);
    if (!tr.rows.length) return res.status(400).json({ error: 'Assigned subject teacher not found' });
  }

  const ins = await query(
    'INSERT INTO subjects (name, code, credit_hours, subject_type, teacher_id, class_id) VALUES ($1,$2,$3,$4,$5,$6)',
    [
      String(name).trim(),
      code ? String(code).trim() : null,
      ch,
      SUBJECT_TYPES.includes(subject_type) ? subject_type : 'core',
      teacher_id || null,
      req.params.id,
    ]
  );
  const id = ins.insertId || ins.rows[0].id;
  const r = await query('SELECT * FROM subjects WHERE id=$1', [id]);
  res.status(201).json(r.rows[0]);
}));

router.put('/subjects/:id', authRequired, requireRoles('admin'), requirePermission('classes', 'edit'), asyncH(async (req, res) => {
  const subRes = await query('SELECT * FROM subjects WHERE id=$1', [req.params.id]);
  if (!subRes.rows.length) return res.status(404).json({ error: 'Subject not found' });

  const { name, code, credit_hours, subject_type, teacher_id } = req.body || {};
  if (credit_hours !== undefined && credit_hours !== '') {
    const ch = parseInt(credit_hours, 10);
    if (Number.isNaN(ch) || ch < 1 || ch > 12) return res.status(400).json({ error: 'Credit hours must be between 1 and 12' });
  }
  if (teacher_id) {
    const tr = await query("SELECT id FROM users WHERE id=$1 AND role IN ('teacher','admin')", [teacher_id]);
    if (!tr.rows.length) return res.status(400).json({ error: 'Assigned subject teacher not found' });
  }

  await query(
    `UPDATE subjects SET
       name=COALESCE($1, name),
       code=$2,
       credit_hours=COALESCE($3, credit_hours),
       subject_type=COALESCE($4, subject_type),
       teacher_id=$5
     WHERE id=$6`,
    [
      name ? String(name).trim() : null,
      code !== undefined ? (code ? String(code).trim() : null) : subRes.rows[0].code,
      credit_hours !== undefined && credit_hours !== '' ? parseInt(credit_hours, 10) : null,
      subject_type && SUBJECT_TYPES.includes(subject_type) ? subject_type : null,
      teacher_id !== undefined ? (teacher_id || null) : subRes.rows[0].teacher_id,
      req.params.id,
    ]
  );
  res.json({ ok: true });
}));

router.delete('/subjects/:id', authRequired, requireRoles('admin'), requirePermission('classes', 'edit'), asyncH(async (req, res) => {
  const del = await query('DELETE FROM subjects WHERE id=$1', [req.params.id]);
  if (!del.rowCount) return res.status(404).json({ error: 'Subject not found' });
  res.json({ ok: true });
}));

// ---------------- STUDENT ENROLLMENT & SEMESTER PROMOTION ----------------

router.post('/:id/enroll-students', authRequired, requireRoles('admin', 'staff'), requirePermission('classes', 'edit'), asyncH(async (req, res) => {
  const targetClassId = parseInt(req.params.id, 10);
  const { student_ids, section_id } = req.body || {};
  if (!Array.isArray(student_ids) || student_ids.length === 0) {
    return res.status(400).json({ error: 'Select at least one student to enroll' });
  }

  const clsRes = await query('SELECT * FROM classes WHERE id=$1', [targetClassId]);
  if (!clsRes.rows.length) return res.status(404).json({ error: 'Target class not found' });
  const cls = clsRes.rows[0];

  let targetSec = null;
  if (section_id) {
    const secRes = await query('SELECT * FROM sections WHERE id=$1 AND class_id=$2', [section_id, targetClassId]);
    if (!secRes.rows.length) return res.status(400).json({ error: 'Selected section does not belong to this class' });
    targetSec = secRes.rows[0];
  }

  const cleanIds = [...new Set(student_ids.map((x) => parseInt(x, 10)).filter((x) => Number.isInteger(x) && x > 0))];
  if (!cleanIds.length) return res.status(400).json({ error: 'Valid student IDs are required' });

  // Check capacity strictly for incoming students not already in class/section
  const [clsCountRes, alreadyInClsRes] = await Promise.all([
    query('SELECT COUNT(*) AS cnt FROM students WHERE class_id=$1', [targetClassId]),
    query(`SELECT id FROM students WHERE class_id=$1 AND id IN (${cleanIds.map((_, i) => `$${i + 2}`).join(',')})`, [targetClassId, ...cleanIds]),
  ]);
  const clsEnrolled = Number(clsCountRes.rows[0]?.cnt) || 0;
  const newToClass = cleanIds.length - alreadyInClsRes.rows.length;
  const clsCap = Number(cls.capacity) || 60;
  if (clsEnrolled + newToClass > clsCap) {
    return res.status(400).json({
      error: `Class capacity exceeded: ${cls.name} (${cls.semester}) has ${Math.max(0, clsCap - clsEnrolled)} seat(s) remaining (requested ${newToClass})`,
    });
  }

  if (targetSec) {
    const [secCountRes, alreadyInSecRes] = await Promise.all([
      query('SELECT COUNT(*) AS cnt FROM students WHERE section_id=$1', [targetSec.id]),
      query(`SELECT id FROM students WHERE section_id=$1 AND id IN (${cleanIds.map((_, i) => `$${i + 2}`).join(',')})`, [targetSec.id, ...cleanIds]),
    ]);
    const secEnrolled = Number(secCountRes.rows[0]?.cnt) || 0;
    const newToSec = cleanIds.length - alreadyInSecRes.rows.length;
    const secCap = Number(targetSec.capacity) || 50;
    if (secEnrolled + newToSec > secCap) {
      return res.status(400).json({
        error: `Section capacity exceeded: ${targetSec.name} has ${Math.max(0, secCap - secEnrolled)} seat(s) remaining (requested ${newToSec})`,
      });
    }
  }

  let updatedCount = 0;
  for (const sid of cleanIds) {
    const up = await query(
      `UPDATE students SET class_id=$1, section_id=$2, program=$3, semester=$4 WHERE id=$5`,
      [targetClassId, targetSec ? targetSec.id : null, cls.name, cls.semester, sid]
    );
    if (up.rowCount) {
      updatedCount++;
      await query(
        `INSERT INTO student_academic_history (student_id, academic_year, program_name, semester, section_name, status, remarks, recorded_by)
         VALUES ($1,$2,$3,$4,$5,'enrolled',$6,$7)`,
        [sid, cls.academic_year, cls.name, cls.semester, targetSec?.name || null, 'Assigned via Class Management', req.user.id]
      );
    }
  }

  await logAudit(req, {
    action: 'enroll_students',
    module: 'classes',
    entityType: 'class',
    entityId: targetClassId,
    description: `Assigned ${updatedCount} student(s) to ${cls.name} (${cls.semester})${targetSec ? ` — ${targetSec.name}` : ''}`,
  });

  res.json({ ok: true, count: updatedCount });
}));

router.post('/:id/promote', authRequired, requireRoles('admin'), requirePermission('classes', 'edit'), asyncH(async (req, res) => {
  const fromClassId = parseInt(req.params.id, 10);
  const { target_class_id, target_section_id, student_ids } = req.body || {};
  const toClassId = parseInt(target_class_id, 10);

  if (!toClassId || toClassId === fromClassId) {
    return res.status(400).json({ error: 'Select a valid different target class/semester for promotion' });
  }

  const [fromRes, toRes] = await Promise.all([
    query('SELECT * FROM classes WHERE id=$1', [fromClassId]),
    query('SELECT * FROM classes WHERE id=$1', [toClassId]),
  ]);
  if (!fromRes.rows.length || !toRes.rows.length) {
    return res.status(404).json({ error: 'Source or target class not found' });
  }
  const toCls = toRes.rows[0];

  let toSec = null;
  if (target_section_id) {
    const sr = await query('SELECT * FROM sections WHERE id=$1 AND class_id=$2', [target_section_id, toClassId]);
    if (!sr.rows.length) return res.status(400).json({ error: 'Target section does not belong to target class' });
    toSec = sr.rows[0];
  }

  let promoteIds;
  if (Array.isArray(student_ids) && student_ids.length > 0) {
    promoteIds = [...new Set(student_ids.map((x) => parseInt(x, 10)).filter((x) => Number.isInteger(x) && x > 0))];
  } else {
    const activeInSrc = await query("SELECT id FROM students WHERE class_id=$1 AND student_status='active'", [fromClassId]);
    promoteIds = activeInSrc.rows.map((r) => r.id);
  }
  if (!promoteIds.length) {
    return res.status(400).json({ error: 'No students found to promote' });
  }

  const toCount = Number((await query('SELECT COUNT(*) AS cnt FROM students WHERE class_id=$1', [toClassId])).rows[0]?.cnt) || 0;
  const toCap = Number(toCls.capacity) || 60;
  if (toCount + promoteIds.length > toCap) {
    return res.status(400).json({
      error: `Target class capacity exceeded: ${toCls.name} (${toCls.semester}) has ${Math.max(0, toCap - toCount)} seat(s) left`,
    });
  }

  if (toSec) {
    const secCount = Number((await query('SELECT COUNT(*) AS cnt FROM students WHERE section_id=$1', [toSec.id])).rows[0]?.cnt) || 0;
    const secCap = Number(toSec.capacity) || 50;
    if (secCount + promoteIds.length > secCap) {
      return res.status(400).json({
        error: `Target section capacity exceeded: ${toSec.name} has ${Math.max(0, secCap - secCount)} seat(s) left`,
      });
    }
  }

  let promoted = 0;
  for (const sid of promoteIds) {
    const up = await query(
      `UPDATE students SET class_id=$1, section_id=$2, program=$3, semester=$4 WHERE id=$5 AND class_id=$6`,
      [toClassId, toSec ? toSec.id : null, toCls.name, toCls.semester, sid, fromClassId]
    );
    if (up.rowCount) {
      promoted++;
      await query(
        `INSERT INTO student_academic_history (student_id, academic_year, program_name, semester, section_name, status, remarks, recorded_by)
         VALUES ($1,$2,$3,$4,$5,'promoted',$6,$7)`,
        [sid, toCls.academic_year, toCls.name, toCls.semester, toSec?.name || null, `Promoted from ${fromRes.rows[0].name} (${fromRes.rows[0].semester})`, req.user.id]
      );
    }
  }

  await logAudit(req, {
    action: 'promote_students',
    module: 'classes',
    entityType: 'class',
    entityId: toClassId,
    description: `Promoted ${promoted} student(s) from ${fromRes.rows[0].name} (${fromRes.rows[0].semester}) to ${toCls.name} (${toCls.semester})`,
  });

  res.json({ ok: true, promoted });
}));

module.exports = router;
