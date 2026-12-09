const express = require('express');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { getTeacherAuthorizedScope, checkTeacherAuthorization } = require('../utils/rbac');

const router = express.Router();

function parseIntOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function parseNumOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function parseBool(val) {
  return val === true || val === 1 || val === '1' || val === 'true';
}

function gradeFromPercentage(pct, isPass) {
  if (!isPass) return 'F';
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B';
  if (pct >= 60) return 'C';
  if (pct >= 50) return 'D';
  return 'E';
}

function defaultRemark(grade, passStatus) {
  if (passStatus === 'absent') return 'Absent';
  if (passStatus === 'fail') return 'Needs Improvement';
  if (grade === 'A+') return 'Outstanding';
  if (grade === 'A') return 'Excellent';
  if (grade === 'B') return 'Very Good';
  if (grade === 'C') return 'Good';
  if (grade === 'D') return 'Fair';
  return 'Satisfactory';
}

function computeMarkOutcome({ obtained_marks, total_marks, passing_marks, is_absent, remarks }) {
  const total = parseNumOrNull(total_marks);
  const passing = passing_marks !== undefined && passing_marks !== '' && passing_marks !== null
    ? parseNumOrNull(passing_marks)
    : Math.round((total || 100) * 0.4 * 100) / 100;

  if (total === null || total <= 0 || total > 1000) {
    return { error: 'total_marks must be greater than 0 and at most 1000' };
  }
  if (passing === null || passing < 0 || passing > total) {
    return { error: `passing_marks must be between 0 and total_marks (${total})` };
  }

  const absent = parseBool(is_absent);
  const customRemark = remarks !== undefined && remarks !== null && String(remarks).trim()
    ? String(remarks).trim().slice(0, 255)
    : null;

  if (absent) {
    return {
      data: {
        total_marks: total,
        passing_marks: passing,
        obtained_marks: null,
        is_absent: 1,
        percentage: 0,
        grade: 'AB',
        pass_status: 'absent',
        remarks: customRemark || 'Absent',
      },
    };
  }

  const obtained = parseNumOrNull(obtained_marks);
  if (obtained === null) {
    return { error: 'obtained_marks is required unless student is marked absent' };
  }
  if (obtained < 0) {
    return { error: 'obtained_marks cannot be negative' };
  }
  if (obtained > total) {
    return { error: `obtained_marks (${obtained}) cannot exceed maximum total_marks (${total})` };
  }

  const percentage = Math.round((obtained / total) * 10000) / 100;
  const pass_status = obtained >= passing ? 'pass' : 'fail';
  const grade = gradeFromPercentage(percentage, pass_status === 'pass');

  return {
    data: {
      total_marks: total,
      passing_marks: passing,
      obtained_marks: obtained,
      is_absent: 0,
      percentage,
      grade,
      pass_status,
      remarks: customRemark || defaultRemark(grade, pass_status),
    },
  };
}

/**
 * Computes a complete class result sheet with subject breakdowns, automatic totals,
 * pass/fail status, overall grades, and standard competition merit positions.
 */
async function buildClassResultSheet(examId, classId, { publishedOnly = false } = {}) {
  const params = [examId, classId];
  const pubFilter = publishedOnly ? `AND (em.is_published = 1 OR e.status = 'published')` : '';

  const marksRes = await query(
    `SELECT em.*,
            e.title AS exam_title,
            e.exam_type,
            e.academic_year,
            e.start_date AS exam_start_date,
            e.end_date AS exam_end_date,
            e.status AS exam_status,
            s.roll_number,
            s.father_name,
            u.full_name AS student_name,
            u.email AS student_email,
            c.name AS class_name,
            c.semester AS class_semester,
            sec.name AS section_name,
            sub.name AS subject_name,
            sub.code AS subject_code
     FROM exam_marks em
     JOIN exams e ON e.id = em.exam_id
     JOIN students s ON s.id = em.student_id
     JOIN users u ON u.id = s.user_id
     JOIN classes c ON c.id = em.class_id
     LEFT JOIN sections sec ON sec.id = COALESCE(em.section_id, s.section_id)
     JOIN subjects sub ON sub.id = em.subject_id
     WHERE em.exam_id = $1 AND em.class_id = $2 ${pubFilter}
     ORDER BY s.roll_number ASC, u.full_name ASC, sub.name ASC`,
    params
  );

  const studentMap = new Map();
  const subjectMap = new Map();

  for (const r of marksRes.rows) {
    if (!subjectMap.has(r.subject_id)) {
      subjectMap.set(r.subject_id, {
        subject_id: r.subject_id,
        subject_name: r.subject_name,
        subject_code: r.subject_code,
        total_marks: Number(r.total_marks),
        passing_marks: Number(r.passing_marks),
      });
    }

    if (!studentMap.has(r.student_id)) {
      studentMap.set(r.student_id, {
        student_id: r.student_id,
        roll_number: r.roll_number,
        student_name: r.student_name,
        father_name: r.father_name,
        student_email: r.student_email,
        class_id: r.class_id,
        class_name: r.class_name,
        class_semester: r.class_semester,
        section_id: r.section_id,
        section_name: r.section_name,
        subjects: [],
        total_marks: 0,
        obtained_marks: 0,
        subjects_passed: 0,
        subjects_failed: 0,
        subjects_absent: 0,
        published_subjects: 0,
      });
    }

    const stu = studentMap.get(r.student_id);
    const tot = Number(r.total_marks) || 0;
    const obt = r.is_absent ? 0 : (Number(r.obtained_marks) || 0);
    stu.total_marks += tot;
    stu.obtained_marks += obt;
    if (r.pass_status === 'pass') stu.subjects_passed += 1;
    else if (r.pass_status === 'absent') stu.subjects_absent += 1;
    else stu.subjects_failed += 1;
    if (r.is_published || r.exam_status === 'published') stu.published_subjects += 1;

    stu.subjects.push({
      mark_id: r.id,
      subject_id: r.subject_id,
      subject_name: r.subject_name,
      subject_code: r.subject_code,
      total_marks: tot,
      passing_marks: Number(r.passing_marks) || 0,
      obtained_marks: r.is_absent ? null : Number(r.obtained_marks),
      is_absent: Boolean(r.is_absent),
      percentage: Number(r.percentage) || 0,
      grade: r.grade,
      pass_status: r.pass_status,
      remarks: r.remarks,
      is_published: Boolean(r.is_published || r.exam_status === 'published'),
    });
  }

  const students = Array.from(studentMap.values()).map((st) => {
    const pct = st.total_marks > 0 ? Math.round((st.obtained_marks / st.total_marks) * 10000) / 100 : 0;
    const overallPass = st.subjects.length > 0 && st.subjects_failed === 0 && st.subjects_absent === 0;
    return {
      ...st,
      total_marks: Math.round(st.total_marks * 100) / 100,
      obtained_marks: Math.round(st.obtained_marks * 100) / 100,
      percentage: pct,
      overall_status: overallPass ? 'pass' : 'fail',
      grade: gradeFromPercentage(pct, overallPass),
      remarks: defaultRemark(gradeFromPercentage(pct, overallPass), overallPass ? 'pass' : 'fail'),
      all_published: st.subjects.length > 0 && st.published_subjects === st.subjects.length,
      merit_position: null,
    };
  });

  // Assign standard competition merit ranking (1, 2, 2, 4) among passing students
  const passers = students
    .filter((s) => s.overall_status === 'pass')
    .sort((a, b) => b.percentage - a.percentage || b.obtained_marks - a.obtained_marks);

  let prevKey = null;
  let currentRank = 0;
  passers.forEach((s, idx) => {
    const scoreKey = `${s.percentage}|${s.obtained_marks}`;
    if (scoreKey !== prevKey) {
      currentRank = idx + 1;
      prevKey = scoreKey;
    }
    s.merit_position = currentRank;
  });

  // Sort display list: merit rank first, then roll_number
  students.sort((a, b) => {
    if (a.merit_position !== null && b.merit_position !== null) return a.merit_position - b.merit_position;
    if (a.merit_position !== null) return -1;
    if (b.merit_position !== null) return 1;
    return String(a.roll_number || '').localeCompare(String(b.roll_number || ''));
  });

  const passedCount = passers.length;
  const failedCount = students.length - passedCount;
  const avgPct = students.length
    ? Math.round((students.reduce((s, r) => s + r.percentage, 0) / students.length) * 100) / 100
    : 0;
  const highestPct = passers.length ? passers[0].percentage : (students.length ? Math.max(...students.map((s) => s.percentage)) : 0);

  return {
    subjects_list: Array.from(subjectMap.values()),
    students,
    class_stats: {
      total_students: students.length,
      passed_count: passedCount,
      failed_count: failedCount,
      pass_percentage: students.length ? Math.round((passedCount / students.length) * 10000) / 100 : 0,
      average_percentage: avgPct,
      highest_percentage: highestPct,
      published_students: students.filter((s) => s.all_published).length,
      toppers: passers.slice(0, 3).map((t) => ({
        student_id: t.student_id,
        student_name: t.student_name,
        roll_number: t.roll_number,
        percentage: t.percentage,
        obtained_marks: t.obtained_marks,
        total_marks: t.total_marks,
        grade: t.grade,
        merit_position: t.merit_position,
      })),
    },
  };
}

// GET /api/results/entry-sheet?exam_id=&class_id=&subject_id=&section_id=
router.get('/entry-sheet', authRequired, requireRoles('admin', 'teacher'), requirePermission('results', 'view'), asyncH(async (req, res) => {
  const exam_id = parseIntOrNull(req.query.exam_id);
  const class_id = parseIntOrNull(req.query.class_id);
  const subject_id = parseIntOrNull(req.query.subject_id);
  const section_id = parseIntOrNull(req.query.section_id);

  if (!exam_id || !class_id || !subject_id) {
    return res.status(400).json({ error: 'exam_id, class_id, and subject_id are required' });
  }

  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: class_id, subjectId: subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const [examRes, clsRes, subRes, schedRes] = await Promise.all([
    query(`SELECT * FROM exams WHERE id=$1`, [exam_id]),
    query(`SELECT id, name, semester FROM classes WHERE id=$1`, [class_id]),
    query(`SELECT id, name, code FROM subjects WHERE id=$1`, [subject_id]),
    query(`SELECT * FROM exam_schedules WHERE exam_id=$1 AND class_id=$2 AND subject_id=$3 LIMIT 1`, [exam_id, class_id, subject_id]),
  ]);

  if (!examRes.rows.length) return res.status(404).json({ error: 'Examination not found' });
  if (!clsRes.rows.length) return res.status(404).json({ error: 'Class not found' });
  if (!subRes.rows.length) return res.status(404).json({ error: 'Subject not found' });

  const params = [exam_id, subject_id, class_id];
  let secFilter = '';
  if (section_id) {
    params.push(section_id);
    secFilter = `AND s.section_id = $${params.length}`;
  }

  const studentsRes = await query(
    `SELECT s.id AS student_id, s.roll_number, s.section_id, sec.name AS section_name,
            u.full_name, u.email,
            em.id AS mark_id, em.total_marks, em.passing_marks, em.obtained_marks,
            em.is_absent, em.percentage, em.grade, em.pass_status, em.remarks,
            em.is_published, em.updated_at
     FROM students s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN sections sec ON sec.id = s.section_id
     LEFT JOIN exam_marks em
       ON em.student_id = s.id AND em.exam_id = $1 AND em.subject_id = $2
     WHERE s.class_id = $3 AND u.is_active = TRUE ${secFilter}
     ORDER BY s.roll_number ASC, u.full_name ASC`,
    params
  );

  const sched = schedRes.rows[0] || null;
  const defaultTotal = sched ? Number(sched.max_marks) : 100;
  const defaultPassing = sched ? Number(sched.passing_marks) : 40;

  res.json({
    exam: examRes.rows[0],
    class: clsRes.rows[0],
    subject: subRes.rows[0],
    schedule: sched,
    defaults: { total_marks: defaultTotal, passing_marks: defaultPassing },
    students: studentsRes.rows.map((r) => ({
      ...r,
      is_absent: Boolean(r.is_absent),
      is_published: Boolean(r.is_published),
      total_marks: r.total_marks !== null ? Number(r.total_marks) : defaultTotal,
      passing_marks: r.passing_marks !== null ? Number(r.passing_marks) : defaultPassing,
      obtained_marks: r.obtained_marks !== null ? Number(r.obtained_marks) : null,
      percentage: r.percentage !== null ? Number(r.percentage) : null,
    })),
  });
}));

// POST /api/results/marks/bulk
router.post('/marks/bulk', authRequired, requireRoles('admin', 'teacher'), requirePermission('results', 'create'), asyncH(async (req, res) => {
  const exam_id = parseIntOrNull(req.body.exam_id);
  const class_id = parseIntOrNull(req.body.class_id);
  const section_id = parseIntOrNull(req.body.section_id);
  const subject_id = parseIntOrNull(req.body.subject_id);
  const total_marks = req.body.total_marks ?? 100;
  const passing_marks = req.body.passing_marks ?? 40;
  const reason = req.body.reason && String(req.body.reason).trim() ? String(req.body.reason).trim().slice(0, 255) : null;
  const entries = Array.isArray(req.body.entries) ? req.body.entries : [];

  if (!exam_id || !class_id || !subject_id) {
    return res.status(400).json({ error: 'exam_id, class_id, and subject_id are required' });
  }
  if (!entries.length) {
    return res.status(400).json({ error: 'At least one student mark entry is required' });
  }

  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: class_id, subjectId: subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const [examRes, clsRes, subRes, schedRes] = await Promise.all([
    query(`SELECT id, title, status FROM exams WHERE id=$1`, [exam_id]),
    query(`SELECT id FROM classes WHERE id=$1`, [class_id]),
    query(`SELECT id, name FROM subjects WHERE id=$1`, [subject_id]),
    query(`SELECT id FROM exam_schedules WHERE exam_id=$1 AND class_id=$2 AND subject_id=$3 LIMIT 1`, [exam_id, class_id, subject_id]),
  ]);

  if (!examRes.rows.length) return res.status(404).json({ error: 'Examination not found' });
  if (examRes.rows[0].status === 'cancelled') return res.status(400).json({ error: 'Cannot enter marks for a cancelled examination' });
  if (!clsRes.rows.length) return res.status(404).json({ error: 'Class not found' });
  if (!subRes.rows.length) return res.status(404).json({ error: 'Subject not found' });

  const examScheduleId = schedRes.rows[0]?.id || null;

  // Validate ALL entries up front before mutating
  const normalizedEntries = [];
  for (const raw of entries) {
    const student_id = parseIntOrNull(raw.student_id);
    if (!student_id) return res.status(400).json({ error: 'Every entry requires a valid student_id' });

    const entryTotal = raw.total_marks !== undefined && raw.total_marks !== '' ? raw.total_marks : total_marks;
    const entryPassing = raw.passing_marks !== undefined && raw.passing_marks !== '' ? raw.passing_marks : passing_marks;
    const computed = computeMarkOutcome({
      obtained_marks: raw.obtained_marks,
      total_marks: entryTotal,
      passing_marks: entryPassing,
      is_absent: raw.is_absent,
      remarks: raw.remarks,
    });
    if (computed.error) {
      return res.status(400).json({ error: `Student #${student_id}: ${computed.error}`, student_id });
    }
    normalizedEntries.push({ student_id, ...computed.data });
  }

  // Verify student existence in class
  const stuIds = [...new Set(normalizedEntries.map((e) => e.student_id))];
  const stuCheck = await query(
    `SELECT id, class_id, section_id FROM students WHERE id IN (${stuIds.map((_, i) => `$${i + 1}`).join(',')})`,
    stuIds
  );
  const stuMap = new Map(stuCheck.rows.map((s) => [Number(s.id), s]));
  for (const e of normalizedEntries) {
    const st = stuMap.get(Number(e.student_id));
    if (!st) return res.status(400).json({ error: `Student #${e.student_id} not found` });
    if (Number(st.class_id) !== Number(class_id)) {
      return res.status(400).json({ error: `Student #${e.student_id} is not enrolled in class #${class_id}` });
    }
  }

  let savedCount = 0;
  let updatedCount = 0;

  for (const item of normalizedEntries) {
    const stuRow = stuMap.get(Number(item.student_id));
    const effSectionId = section_id || stuRow.section_id || null;

    const existingRes = await query(
      `SELECT * FROM exam_marks WHERE exam_id=$1 AND student_id=$2 AND subject_id=$3`,
      [exam_id, item.student_id, subject_id]
    );

    if (existingRes.rows.length) {
      const prev = existingRes.rows[0];
      if (prev.is_published && req.user.role !== 'admin') {
        return res.status(403).json({
          error: `Marks for student #${item.student_id} are already published. Administrator access is required for corrections.`,
        });
      }

      const changed =
        Number(prev.obtained_marks) !== Number(item.obtained_marks) ||
        Number(prev.total_marks) !== Number(item.total_marks) ||
        Number(prev.passing_marks) !== Number(item.passing_marks) ||
        Number(prev.is_absent) !== Number(item.is_absent) ||
        (prev.remarks || '') !== (item.remarks || '');

      await query(
        `UPDATE exam_marks
         SET exam_schedule_id=$1, class_id=$2, section_id=$3, total_marks=$4, passing_marks=$5,
             obtained_marks=$6, is_absent=$7, percentage=$8, grade=$9, pass_status=$10,
             remarks=$11, updated_by=$12
         WHERE id=$13`,
        [
          examScheduleId,
          class_id,
          effSectionId,
          item.total_marks,
          item.passing_marks,
          item.obtained_marks,
          item.is_absent,
          item.percentage,
          item.grade,
          item.pass_status,
          item.remarks,
          req.user.id,
          prev.id,
        ]
      );

      if (changed) {
        await query(
          `INSERT INTO marks_audit_logs
           (mark_id, exam_id, student_id, subject_id, action, old_obtained_marks, new_obtained_marks,
            old_total_marks, new_total_marks, old_grade, new_grade, old_pass_status, new_pass_status, reason, changed_by)
           VALUES ($1,$2,$3,$4,'correction',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
            prev.id,
            exam_id,
            item.student_id,
            subject_id,
            prev.obtained_marks,
            item.obtained_marks,
            prev.total_marks,
            item.total_marks,
            prev.grade,
            item.grade,
            prev.pass_status,
            item.pass_status,
            reason || 'Updated via bulk mark sheet',
            req.user.id,
          ]
        );
        updatedCount += 1;
      }
    } else {
      const ins = await query(
        `INSERT INTO exam_marks
         (exam_id, exam_schedule_id, class_id, section_id, subject_id, student_id, total_marks, passing_marks,
          obtained_marks, is_absent, percentage, grade, pass_status, remarks, entered_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          exam_id,
          examScheduleId,
          class_id,
          effSectionId,
          subject_id,
          item.student_id,
          item.total_marks,
          item.passing_marks,
          item.obtained_marks,
          item.is_absent,
          item.percentage,
          item.grade,
          item.pass_status,
          item.remarks,
          req.user.id,
          req.user.id,
        ]
      );
      const markId = ins.insertId || ins.rows[0].id;
      await query(
        `INSERT INTO marks_audit_logs
         (mark_id, exam_id, student_id, subject_id, action, old_obtained_marks, new_obtained_marks,
          old_total_marks, new_total_marks, old_grade, new_grade, old_pass_status, new_pass_status, reason, changed_by)
         VALUES ($1,$2,$3,$4,'enter',NULL,$5,NULL,$6,NULL,$7,NULL,$8,$9,$10)`,
        [
          markId,
          exam_id,
          item.student_id,
          subject_id,
          item.obtained_marks,
          item.total_marks,
          item.grade,
          item.pass_status,
          reason || 'Initial marks entry',
          req.user.id,
        ]
      );
      savedCount += 1;
    }
  }

  await logAudit(req, {
    action: 'marks_bulk_save',
    module: 'results',
    entityType: 'exam',
    entityId: `${exam_id}:${class_id}:${subject_id}`,
    description: `Saved ${savedCount} new and ${updatedCount} corrected mark entries for "${examRes.rows[0].title}" (${subRes.rows[0].name})`,
  });

  res.status(201).json({
    ok: true,
    saved_count: savedCount,
    updated_count: updatedCount,
    total_processed: normalizedEntries.length,
  });
}));

// PUT /api/results/marks/:id (individual result correction with mandatory audit reason)
router.put('/marks/:id', authRequired, requireRoles('admin', 'teacher'), requirePermission('results', 'edit'), asyncH(async (req, res) => {
  const markId = parseIntOrNull(req.params.id);
  if (!markId) return res.status(400).json({ error: 'Invalid mark ID' });

  const curRes = await query(`SELECT * FROM exam_marks WHERE id=$1`, [markId]);
  if (!curRes.rows.length) return res.status(404).json({ error: 'Mark record not found' });
  const prev = curRes.rows[0];

  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: prev.class_id, subjectId: prev.subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  if (prev.is_published && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only Administrators can correct already published marks' });
  }

  const reason = req.body.reason ? String(req.body.reason).trim().slice(0, 255) : '';
  if (!reason) {
    return res.status(400).json({ error: 'Correction reason is required for the audit trail' });
  }

  const has = (k) => Object.prototype.hasOwnProperty.call(req.body, k);
  const computed = computeMarkOutcome({
    obtained_marks: has('obtained_marks') ? req.body.obtained_marks : prev.obtained_marks,
    total_marks: has('total_marks') ? req.body.total_marks : prev.total_marks,
    passing_marks: has('passing_marks') ? req.body.passing_marks : prev.passing_marks,
    is_absent: has('is_absent') ? req.body.is_absent : prev.is_absent,
    remarks: has('remarks') ? req.body.remarks : prev.remarks,
  });
  if (computed.error) return res.status(400).json({ error: computed.error });
  const d = computed.data;

  await query(
    `UPDATE exam_marks
     SET total_marks=$1, passing_marks=$2, obtained_marks=$3, is_absent=$4,
         percentage=$5, grade=$6, pass_status=$7, remarks=$8, updated_by=$9
     WHERE id=$10`,
    [d.total_marks, d.passing_marks, d.obtained_marks, d.is_absent, d.percentage, d.grade, d.pass_status, d.remarks, req.user.id, prev.id]
  );

  await query(
    `INSERT INTO marks_audit_logs
     (mark_id, exam_id, student_id, subject_id, action, old_obtained_marks, new_obtained_marks,
      old_total_marks, new_total_marks, old_grade, new_grade, old_pass_status, new_pass_status, reason, changed_by)
     VALUES ($1,$2,$3,$4,'correction',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      prev.id,
      prev.exam_id,
      prev.student_id,
      prev.subject_id,
      prev.obtained_marks,
      d.obtained_marks,
      prev.total_marks,
      d.total_marks,
      prev.grade,
      d.grade,
      prev.pass_status,
      d.pass_status,
      reason,
      req.user.id,
    ]
  );

  await logAudit(req, {
    action: 'correction',
    module: 'results',
    entityType: 'exam_mark',
    entityId: prev.id,
    description: `Corrected mark #${prev.id}: ${prev.is_absent ? 'AB' : prev.obtained_marks}/${prev.total_marks} -> ${d.is_absent ? 'AB' : d.obtained_marks}/${d.total_marks} (${reason})`,
  });

  const updated = await query(
    `SELECT em.*, s.roll_number, u.full_name AS student_name, sub.name AS subject_name
     FROM exam_marks em
     JOIN students s ON s.id = em.student_id
     JOIN users u ON u.id = s.user_id
     JOIN subjects sub ON sub.id = em.subject_id
     WHERE em.id=$1`,
    [prev.id]
  );
  res.json(updated.rows[0]);
}));

// GET /api/results/marks/:id/history
router.get('/marks/:id/history', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('results', 'view'), asyncH(async (req, res) => {
  const markId = parseIntOrNull(req.params.id);
  if (!markId) return res.status(400).json({ error: 'Invalid mark ID' });

  if (req.user.role === 'teacher') {
    const mRes = await query(`SELECT class_id, subject_id FROM exam_marks WHERE id=$1`, [markId]);
    if (mRes.rows.length) {
      const authz = await checkTeacherAuthorization(req.user.id, {
        classId: mRes.rows[0].class_id,
        subjectId: mRes.rows[0].subject_id,
      });
      if (!authz.allowed) return res.status(403).json({ error: authz.reason });
    }
  }

  const r = await query(
    `SELECT mal.*, u.full_name AS changed_by_name, u.role AS changed_by_role
     FROM marks_audit_logs mal
     LEFT JOIN users u ON u.id = mal.changed_by
     WHERE mal.mark_id = $1
     ORDER BY mal.changed_at DESC, mal.id DESC`,
    [markId]
  );
  res.json(r.rows);
}));

// GET /api/results/audit
router.get('/audit', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('results', 'view'), asyncH(async (req, res) => {
  const exam_id = parseIntOrNull(req.query.exam_id);
  const student_id = parseIntOrNull(req.query.student_id);
  const action = req.query.action && ['enter', 'correction', 'publish', 'unpublish'].includes(req.query.action)
    ? req.query.action
    : null;
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit || '50', 10) || 50));

  const conds = [];
  const params = [];
  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (!scope.classIds.size) return res.json([]);
    const inPh = Array.from(scope.classIds).map((id) => { params.push(id); return `$${params.length}`; }).join(',');
    conds.push(`st.class_id IN (${inPh})`);
  }
  if (exam_id) { params.push(exam_id); conds.push(`mal.exam_id = $${params.length}`); }
  if (student_id) { params.push(student_id); conds.push(`mal.student_id = $${params.length}`); }
  if (action) { params.push(action); conds.push(`mal.action = $${params.length}`); }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  params.push(limit);

  const r = await query(
    `SELECT mal.*,
            u.full_name AS changed_by_name,
            u.role AS changed_by_role,
            st.roll_number,
            su.full_name AS student_name,
            sub.name AS subject_name,
            e.title AS exam_title
     FROM marks_audit_logs mal
     LEFT JOIN users u ON u.id = mal.changed_by
     LEFT JOIN students st ON st.id = mal.student_id
     LEFT JOIN users su ON su.id = st.user_id
     LEFT JOIN subjects sub ON sub.id = mal.subject_id
     LEFT JOIN exams e ON e.id = mal.exam_id
     ${where}
     ORDER BY mal.changed_at DESC, mal.id DESC
     LIMIT $${params.length}`,
    params
  );
  res.json(r.rows);
}));

// POST /api/results/publish (publish or unpublish results for an exam/class)
router.post('/publish', authRequired, requireRoles('admin', 'teacher'), requirePermission('results', 'publish'), asyncH(async (req, res) => {
  const exam_id = parseIntOrNull(req.body.exam_id);
  const class_id = parseIntOrNull(req.body.class_id);
  const publish = req.body.publish === undefined ? true : parseBool(req.body.publish);
  const reason = req.body.reason ? String(req.body.reason).trim().slice(0, 255) : null;

  if (!exam_id) return res.status(400).json({ error: 'exam_id is required' });
  if (!publish && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only Administrators can unpublish results' });
  }

  const examRes = await query(`SELECT id, title, status FROM exams WHERE id=$1`, [exam_id]);
  if (!examRes.rows.length) return res.status(404).json({ error: 'Examination not found' });

  const conds = [`exam_id = $1`];
  const params = [exam_id];
  if (req.user.role === 'teacher') {
    if (class_id) {
      const authz = await checkTeacherAuthorization(req.user.id, { classId: class_id });
      if (!authz.allowed) return res.status(403).json({ error: authz.reason });
    } else {
      const scope = await getTeacherAuthorizedScope(req.user.id);
      if (!scope.classIds.size) {
        return res.status(403).json({ error: 'Access denied: you have no assigned classes to publish results for.' });
      }
      const inPh = Array.from(scope.classIds).map((id) => { params.push(id); return `$${params.length}`; }).join(',');
      conds.push(`class_id IN (${inPh})`);
    }
  }
  if (class_id) {
    params.push(class_id);
    conds.push(`class_id = $${params.length}`);
  }
  const where = conds.join(' AND ');

  const targetMarks = await query(`SELECT id, student_id, subject_id, obtained_marks, total_marks, grade, pass_status FROM exam_marks WHERE ${where}`, params);
  if (!targetMarks.rows.length) {
    return res.status(400).json({ error: 'No entered marks found to publish for the selected exam/class' });
  }

  if (publish) {
    await query(
      `UPDATE exam_marks SET is_published=1, published_at=NOW(), published_by=$${params.length + 1} WHERE ${where}`,
      [...params, req.user.id]
    );
    // Update exam status to published if all marks in this exam are now published
    const unpub = await query(`SELECT COUNT(*) AS cnt FROM exam_marks WHERE exam_id=$1 AND is_published=0`, [exam_id]);
    if (Number(unpub.rows[0].cnt) === 0) {
      await query(`UPDATE exams SET status='published' WHERE id=$1`, [exam_id]);
    }
  } else {
    await query(
      `UPDATE exam_marks SET is_published=0, published_at=NULL, published_by=NULL WHERE ${where}`,
      params
    );
    if (examRes.rows[0].status === 'published') {
      await query(`UPDATE exams SET status='completed' WHERE id=$1`, [exam_id]);
    }
  }

  // Record audit trail for sample/affected batch (avoid giant single-loop overhead for hundreds of marks, log first 50 or per mark cleanly)
  const actionType = publish ? 'publish' : 'unpublish';
  for (const m of targetMarks.rows) {
    await query(
      `INSERT INTO marks_audit_logs
       (mark_id, exam_id, student_id, subject_id, action, old_obtained_marks, new_obtained_marks,
        old_total_marks, new_total_marks, old_grade, new_grade, old_pass_status, new_pass_status, reason, changed_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        m.id,
        exam_id,
        m.student_id,
        m.subject_id,
        actionType,
        m.obtained_marks,
        m.obtained_marks,
        m.total_marks,
        m.total_marks,
        m.grade,
        m.grade,
        m.pass_status,
        m.pass_status,
        reason || (publish ? 'Published exam results' : 'Unpublished exam results'),
        req.user.id,
      ]
    );
  }

  await logAudit(req, {
    action: actionType,
    module: 'results',
    entityType: 'exam',
    entityId: class_id ? `${exam_id}:${class_id}` : String(exam_id),
    description: `${publish ? 'Published' : 'Unpublished'} ${targetMarks.rows.length} mark entries for "${examRes.rows[0].title}"`,
  });

  res.json({
    ok: true,
    published: publish,
    affected_marks: targetMarks.rows.length,
  });
}));

// GET /api/results/summary?exam_id=&class_id=&section_id=&search=&pass_status=
router.get('/summary', authRequired, requirePermission('results', 'view'), asyncH(async (req, res) => {
  const exam_id = parseIntOrNull(req.query.exam_id);
  let class_id = parseIntOrNull(req.query.class_id);
  const section_id = parseIntOrNull(req.query.section_id);
  const search = String(req.query.search || '').trim().toLowerCase();
  const passFilter = req.query.pass_status;
  const isStudent = req.user.role === 'student';

  if (!exam_id) return res.status(400).json({ error: 'exam_id is required' });

  let myStudentId = null;
  if (isStudent) {
    const s = await query(`SELECT id, class_id FROM students WHERE user_id=$1`, [req.user.id]);
    if (!s.rows.length || !s.rows[0].class_id) {
      return res.json({ exam: null, class: null, subjects_list: [], students: [], class_stats: null });
    }
    myStudentId = s.rows[0].id;
    class_id = s.rows[0].class_id;
  }

  if (!class_id) return res.status(400).json({ error: 'class_id is required' });
  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: class_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const [examRes, clsRes] = await Promise.all([
    query(`SELECT * FROM exams WHERE id=$1`, [exam_id]),
    query(`SELECT id, name, semester, academic_year FROM classes WHERE id=$1`, [class_id]),
  ]);
  if (!examRes.rows.length) return res.status(404).json({ error: 'Examination not found' });
  if (!clsRes.rows.length) return res.status(404).json({ error: 'Class not found' });

  const sheet = await buildClassResultSheet(exam_id, class_id, { publishedOnly: isStudent });

  let filteredStudents = sheet.students;
  if (isStudent) {
    filteredStudents = filteredStudents.filter((st) => Number(st.student_id) === Number(myStudentId));
  } else {
    if (section_id) {
      filteredStudents = filteredStudents.filter((st) => Number(st.section_id) === Number(section_id));
    }
    if (passFilter === 'pass' || passFilter === 'fail') {
      filteredStudents = filteredStudents.filter((st) => st.overall_status === passFilter);
    }
    if (search) {
      filteredStudents = filteredStudents.filter((st) =>
        String(st.student_name || '').toLowerCase().includes(search) ||
        String(st.roll_number || '').toLowerCase().includes(search)
      );
    }
  }

  res.json({
    exam: examRes.rows[0],
    class: clsRes.rows[0],
    subjects_list: sheet.subjects_list,
    students: filteredStudents,
    class_stats: isStudent
      ? {
          total_students: sheet.class_stats.total_students,
          pass_percentage: sheet.class_stats.pass_percentage,
          highest_percentage: sheet.class_stats.highest_percentage,
        }
      : sheet.class_stats,
  });
}));

// GET /api/results/student/:studentId (individual student result card)
router.get('/student/:studentId', authRequired, requirePermission('results', 'view'), asyncH(async (req, res) => {
  let targetStudentId = null;
  if (req.params.studentId === 'me') {
    const s = await query(`SELECT id FROM students WHERE user_id=$1`, [req.user.id]);
    if (!s.rows.length) return res.status(404).json({ error: 'Student profile not found' });
    targetStudentId = s.rows[0].id;
  } else {
    targetStudentId = parseIntOrNull(req.params.studentId);
    if (!targetStudentId) return res.status(400).json({ error: 'Invalid student ID' });
  }

  const stuRes = await query(
    `SELECT s.*, u.full_name, u.email, u.phone,
            c.name AS class_name, c.semester AS class_semester, c.academic_year,
            sec.name AS section_name
     FROM students s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN classes c ON c.id = s.class_id
     LEFT JOIN sections sec ON sec.id = s.section_id
     WHERE s.id = $1`,
    [targetStudentId]
  );
  if (!stuRes.rows.length) return res.status(404).json({ error: 'Student not found' });
  const student = stuRes.rows[0];

  const isStudentUser = req.user.role === 'student';
  if (isStudentUser && Number(student.user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'Forbidden: you can only view your own result card' });
  }
  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: student.class_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const examFilterId = parseIntOrNull(req.query.exam_id);
  const params = [student.id];
  let examCond = '';
  if (examFilterId) {
    params.push(examFilterId);
    examCond = `AND em.exam_id = $${params.length}`;
  }
  const pubCond = isStudentUser ? `AND (em.is_published = 1 OR e.status = 'published')` : '';

  const examIdsRes = await query(
    `SELECT DISTINCT em.exam_id, em.class_id, e.start_date
     FROM exam_marks em
     JOIN exams e ON e.id = em.exam_id
     WHERE em.student_id = $1 ${examCond} ${pubCond}
     ORDER BY e.start_date DESC, em.exam_id DESC`,
    params
  );

  const cards = [];
  for (const row of examIdsRes.rows) {
    const [examInfo, sheet] = await Promise.all([
      query(`SELECT * FROM exams WHERE id=$1`, [row.exam_id]),
      buildClassResultSheet(row.exam_id, row.class_id, { publishedOnly: isStudentUser }),
    ]);
    const myResult = sheet.students.find((st) => Number(st.student_id) === Number(student.id));
    if (myResult && examInfo.rows.length) {
      cards.push({
        exam: examInfo.rows[0],
        result: myResult,
        class_size: sheet.class_stats.total_students,
        class_highest_percentage: sheet.class_stats.highest_percentage,
      });
    }
  }

  res.json({ student, cards });
}));

// GET /api/results (paginated subject-wise marks browser)
router.get('/', authRequired, requirePermission('results', 'view'), asyncH(async (req, res) => {
  const { exam_id, class_id, subject_id, pass_status, is_published, search } = req.query;
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10) || 20));
  const offset = (page - 1) * limit;

  const conds = [];
  const params = [];

  if (req.user.role === 'student') {
    const s = await query(`SELECT id FROM students WHERE user_id=$1`, [req.user.id]);
    if (!s.rows.length) {
      return res.json({ rows: [], pagination: { page, limit, total: 0, total_pages: 1 } });
    }
    params.push(s.rows[0].id);
    conds.push(`em.student_id = $${params.length}`);
    conds.push(`(em.is_published = 1 OR e.status = 'published')`);
  } else if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (class_id && !scope.classIds.has(Number(class_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected class.' });
    }
    if (subject_id && !scope.subjectIds.has(Number(subject_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected subject.' });
    }
    if (!scope.classIds.size) {
      return res.json({ rows: [], pagination: { page, limit, total: 0, total_pages: 1 } });
    }
    const inPh = Array.from(scope.classIds).map((id) => { params.push(id); return `$${params.length}`; }).join(',');
    conds.push(`em.class_id IN (${inPh})`);
  }

  if (exam_id) { params.push(exam_id); conds.push(`em.exam_id = $${params.length}`); }
  if (class_id) { params.push(class_id); conds.push(`em.class_id = $${params.length}`); }
  if (subject_id) { params.push(subject_id); conds.push(`em.subject_id = $${params.length}`); }
  if (pass_status && ['pass', 'fail', 'absent'].includes(pass_status)) {
    params.push(pass_status);
    conds.push(`em.pass_status = $${params.length}`);
  }
  if (is_published === '1' || is_published === 'true' || is_published === '0' || is_published === 'false') {
    params.push(parseBool(is_published) ? 1 : 0);
    conds.push(`em.is_published = $${params.length}`);
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    params.push(q);
    const p1 = params.length;
    params.push(q);
    const p2 = params.length;
    params.push(q);
    const p3 = params.length;
    conds.push(`(LOWER(u.full_name) LIKE $${p1} OR LOWER(s.roll_number) LIKE $${p2} OR LOWER(sub.name) LIKE $${p3})`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const cntRes = await query(
    `SELECT COUNT(*) AS cnt
     FROM exam_marks em
     JOIN exams e ON e.id = em.exam_id
     JOIN students s ON s.id = em.student_id
     JOIN users u ON u.id = s.user_id
     JOIN subjects sub ON sub.id = em.subject_id
     ${where}`,
    params
  );
  const total = Number(cntRes.rows[0].cnt) || 0;

  const pagedParams = [...params, limit, offset];
  const r = await query(
    `SELECT em.*,
            e.title AS exam_title, e.exam_type, e.academic_year, e.status AS exam_status,
            s.roll_number, u.full_name AS student_name,
            c.name AS class_name, c.semester AS class_semester,
            sec.name AS section_name,
            sub.name AS subject_name, sub.code AS subject_code,
            eu.full_name AS entered_by_name, uu.full_name AS updated_by_name
     FROM exam_marks em
     JOIN exams e ON e.id = em.exam_id
     JOIN students s ON s.id = em.student_id
     JOIN users u ON u.id = s.user_id
     JOIN classes c ON c.id = em.class_id
     LEFT JOIN sections sec ON sec.id = COALESCE(em.section_id, s.section_id)
     JOIN subjects sub ON sub.id = em.subject_id
     LEFT JOIN users eu ON eu.id = em.entered_by
     LEFT JOIN users uu ON uu.id = em.updated_by
     ${where}
     ORDER BY e.start_date DESC, c.name ASC, s.roll_number ASC, sub.name ASC
     LIMIT $${pagedParams.length - 1} OFFSET $${pagedParams.length}`,
    pagedParams
  );

  res.json({
    rows: r.rows.map((x) => ({
      ...x,
      total_marks: Number(x.total_marks),
      passing_marks: Number(x.passing_marks),
      obtained_marks: x.obtained_marks !== null ? Number(x.obtained_marks) : null,
      percentage: Number(x.percentage),
      is_absent: Boolean(x.is_absent),
      is_published: Boolean(x.is_published || x.exam_status === 'published'),
    })),
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}));

module.exports = router;
