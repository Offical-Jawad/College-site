const express = require('express');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { checkTeacherAuthorization } = require('../utils/rbac');

const router = express.Router();

const EXAM_TYPES = ['midterm', 'final', 'quiz', 'practical', 'annual', 'supplementary'];
const EXAM_STATUSES = ['upcoming', 'ongoing', 'completed', 'published', 'cancelled'];

function parseIntOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function parseNumOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
}

function isValidDateStr(d) {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return false;
  const dt = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === String(d);
}

function normalizeTime(val) {
  if (val === undefined || val === null || String(val).trim() === '') return null;
  const str = String(val).trim();
  const match = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return { invalid: true };
  const hh = parseInt(match[1], 10);
  const mm = parseInt(match[2], 10);
  const ss = match[3] !== undefined ? parseInt(match[3], 10) : 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return { invalid: true };
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function timeToSeconds(t) {
  if (!t || typeof t !== 'string') return null;
  const parts = t.split(':').map((x) => parseInt(x, 10));
  if (parts.length < 2 || parts.some(Number.isNaN)) return null;
  return parts[0] * 3600 + parts[1] * 60 + (parts[2] || 0);
}

function examTimesOverlap(aStart, aEnd, bStart, bEnd) {
  const s1 = timeToSeconds(aStart);
  const e1 = timeToSeconds(aEnd);
  const s2 = timeToSeconds(bStart);
  const e2 = timeToSeconds(bEnd);
  if (s1 === null || e1 === null || s2 === null || e2 === null) return true;
  return s1 < e2 && e1 > s2;
}

function formatTimeRange(start, end) {
  if (start && end) return `${String(start).slice(0, 5)}–${String(end).slice(0, 5)}`;
  return 'Full Day / Unspecified Time';
}

const SELECT_SCHEDULE_BASE = `
  SELECT es.*,
         COALESCE(
           es.duration_minutes,
           CASE WHEN es.start_time IS NOT NULL AND es.end_time IS NOT NULL
             THEN TIMESTAMPDIFF(MINUTE, es.start_time, es.end_time)
             ELSE NULL
           END
         ) AS duration_minutes,
         e.title AS exam_title,
         e.exam_type,
         e.academic_year,
         e.semester AS exam_semester,
         e.status AS exam_status,
         e.instructions AS exam_instructions,
         c.name AS class_name,
         c.semester AS class_semester,
         c.program_type AS class_program,
         sec.name AS section_name,
         sub.name AS subject_name,
         sub.code AS subject_code,
         u.full_name AS invigilator_name
  FROM exam_schedules es
  JOIN exams e ON e.id = es.exam_id
  JOIN classes c ON c.id = es.class_id
  LEFT JOIN sections sec ON sec.id = es.section_id
  JOIN subjects sub ON sub.id = es.subject_id
  LEFT JOIN users u ON u.id = es.invigilator_id
`;

async function validateSchedulePayload(raw, exam) {
  const class_id = parseIntOrNull(raw.class_id);
  const subject_id = parseIntOrNull(raw.subject_id);
  const section_id = parseIntOrNull(raw.section_id);
  const invigilator_id = parseIntOrNull(raw.invigilator_id);
  const exam_date = String(raw.exam_date || '').slice(0, 10);

  if (!class_id) return { error: 'class_id is required' };
  if (!subject_id) return { error: 'subject_id is required' };
  if (!isValidDateStr(exam_date)) return { error: 'Valid exam_date (YYYY-MM-DD) is required' };

  const startDate = String(exam.start_date).slice(0, 10);
  const endDate = exam.end_date ? String(exam.end_date).slice(0, 10) : null;
  if (exam_date < startDate || (endDate && exam_date > endDate)) {
    return {
      error: endDate
        ? `exam_date must fall within exam window (${startDate} to ${endDate})`
        : `exam_date cannot be earlier than exam start_date (${startDate})`,
    };
  }

  const start_time = normalizeTime(raw.start_time);
  if (start_time && start_time.invalid) return { error: 'Invalid start_time format (HH:MM)' };
  const end_time = normalizeTime(raw.end_time);
  if (end_time && end_time.invalid) return { error: 'Invalid end_time format (HH:MM)' };
  if ((start_time && !end_time) || (!start_time && end_time)) {
    return { error: 'Both start_time and end_time must be provided together' };
  }

  let duration_minutes = parseIntOrNull(raw.duration_minutes);
  if (start_time && end_time) {
    const diff = Math.round((timeToSeconds(end_time) - timeToSeconds(start_time)) / 60);
    if (diff <= 0) return { error: 'end_time must be strictly after start_time' };
    if (!duration_minutes) duration_minutes = diff;
  } else if (duration_minutes !== null && (duration_minutes < 10 || duration_minutes > 600)) {
    return { error: 'duration_minutes must be between 10 and 600 minutes' };
  }

  const max_marks = raw.max_marks !== undefined && raw.max_marks !== '' ? parseNumOrNull(raw.max_marks) : 100;
  const passing_marks = raw.passing_marks !== undefined && raw.passing_marks !== '' ? parseNumOrNull(raw.passing_marks) : 40;
  if (max_marks === null || max_marks <= 0 || max_marks > 1000) {
    return { error: 'max_marks must be between 1 and 1000' };
  }
  if (passing_marks === null || passing_marks < 0 || passing_marks > max_marks) {
    return { error: 'passing_marks must be between 0 and max_marks' };
  }

  const room = raw.room && String(raw.room).trim() ? String(raw.room).trim().slice(0, 50) : null;
  const instructions = raw.instructions && String(raw.instructions).trim()
    ? String(raw.instructions).trim().slice(0, 500)
    : null;

  return {
    data: {
      exam_id: Number(exam.id),
      class_id,
      section_id,
      subject_id,
      exam_date,
      start_time,
      end_time,
      duration_minutes,
      room,
      max_marks,
      passing_marks,
      invigilator_id,
      instructions,
    },
  };
}

async function verifyScheduleReferences(d) {
  const cls = await query('SELECT id FROM classes WHERE id=$1', [d.class_id]);
  if (!cls.rows.length) return `Class #${d.class_id} not found`;

  if (d.section_id) {
    const sec = await query('SELECT id, class_id FROM sections WHERE id=$1', [d.section_id]);
    if (!sec.rows.length) return `Section #${d.section_id} not found`;
    if (Number(sec.rows[0].class_id) !== Number(d.class_id)) {
      return 'Selected section does not belong to the selected class';
    }
  }

  const sub = await query('SELECT id FROM subjects WHERE id=$1', [d.subject_id]);
  if (!sub.rows.length) return `Subject #${d.subject_id} not found`;

  if (d.invigilator_id) {
    const inv = await query(`SELECT id, role, is_active FROM users WHERE id=$1`, [d.invigilator_id]);
    if (!inv.rows.length || !['teacher', 'staff', 'admin'].includes(inv.rows[0].role) || !inv.rows[0].is_active) {
      return 'Selected invigilator is invalid or inactive';
    }
  }
  return null;
}

async function detectExamConflicts(candidate, excludeScheduleId = null) {
  const params = [candidate.exam_date];
  let excludeClause = '';
  if (excludeScheduleId) {
    params.push(excludeScheduleId);
    excludeClause = `AND es.id != $${params.length}`;
  }

  const sameDateRows = await query(
    `${SELECT_SCHEDULE_BASE}
     WHERE es.exam_date = $1 AND e.status != 'cancelled' ${excludeClause}
     ORDER BY es.start_time`,
    params
  );

  // Also check duplicate subject paper inside same exam on ANY date
  const dupParams = [candidate.exam_id, candidate.class_id, candidate.subject_id];
  let dupExclude = '';
  if (excludeScheduleId) {
    dupParams.push(excludeScheduleId);
    dupExclude = `AND es.id != $${dupParams.length}`;
  }
  const dupPaper = await query(
    `${SELECT_SCHEDULE_BASE}
     WHERE es.exam_id = $1 AND es.class_id = $2 AND es.subject_id = $3 ${dupExclude}`,
    dupParams
  );

  const conflicts = [];
  for (const row of dupPaper.rows) {
    conflicts.push({
      type: 'duplicate',
      message: `Subject "${row.subject_name}" is already scheduled for ${row.class_name} (${row.class_semester}) in this exam on ${String(row.exam_date).slice(0, 10)}`,
      slot: row,
    });
  }

  const candRoom = candidate.room ? candidate.room.trim().toLowerCase() : null;

  for (const row of sameDateRows.rows) {
    const overlap = examTimesOverlap(row.start_time, row.end_time, candidate.start_time, candidate.end_time);
    if (!overlap) continue;

    // Class + Section collision
    if (Number(row.class_id) === Number(candidate.class_id)) {
      const sameSection =
        !row.section_id ||
        !candidate.section_id ||
        Number(row.section_id) === Number(candidate.section_id);
      if (sameSection) {
        conflicts.push({
          type: 'class',
          message: `Class conflict: ${row.class_name} (${row.class_semester}) already has "${row.subject_name}" on ${candidate.exam_date} (${formatTimeRange(row.start_time, row.end_time)})`,
          slot: row,
        });
      }
    }

    // Room collision
    if (candRoom && row.room && row.room.trim().toLowerCase() === candRoom) {
      conflicts.push({
        type: 'room',
        message: `Room conflict: "${row.room}" is already assigned to ${row.class_name} (${row.subject_name}) on ${candidate.exam_date} at ${formatTimeRange(row.start_time, row.end_time)}`,
        slot: row,
      });
    }

    // Invigilator collision
    if (candidate.invigilator_id && row.invigilator_id && Number(row.invigilator_id) === Number(candidate.invigilator_id)) {
      conflicts.push({
        type: 'invigilator',
        message: `Invigilator conflict: ${row.invigilator_name || 'Faculty'} is already supervising ${row.class_name} (${row.subject_name}) on ${candidate.exam_date} at ${formatTimeRange(row.start_time, row.end_time)}`,
        slot: row,
      });
    }
  }

  return conflicts;
}

async function getStudentClassScope(user) {
  if (user.role !== 'student') return null;
  const s = await query('SELECT id, class_id, section_id FROM students WHERE user_id=$1', [user.id]);
  if (!s.rows.length || !s.rows[0].class_id) return { hasClass: false };
  return { hasClass: true, class_id: s.rows[0].class_id, section_id: s.rows[0].section_id };
}

async function fetchExamById(id) {
  const res = await query(
    `SELECT e.*,
            c.name AS target_class_name,
            c.semester AS target_class_semester,
            u.full_name AS creator_name,
            COUNT(es.id) AS papers_count,
            COUNT(DISTINCT es.class_id) AS classes_count,
            COALESCE(SUM(es.max_marks), 0) AS total_max_marks
     FROM exams e
     LEFT JOIN classes c ON c.id = e.class_id
     LEFT JOIN users u ON u.id = e.created_by
     LEFT JOIN exam_schedules es ON es.exam_id = e.id
     WHERE e.id = $1
     GROUP BY e.id, c.name, c.semester, u.full_name`,
    [id]
  );
  if (!res.rows.length) return null;
  const row = res.rows[0];
  return {
    ...row,
    papers_count: Number(row.papers_count) || 0,
    classes_count: Number(row.classes_count) || 0,
    total_max_marks: Number(row.total_max_marks) || 0,
  };
}

// GET /api/exams/meta
router.get('/meta', authRequired, asyncH(async (_req, res) => {
  const [classesRes, sectionsRes, teachersRes, roomsRes, yearsRes] = await Promise.all([
    query(`SELECT id, name, semester, academic_year, program_type, shift, status FROM classes ORDER BY name, semester`),
    query(`SELECT id, class_id, name, room FROM sections ORDER BY name`),
    query(`
      SELECT u.id, u.full_name, u.email, u.role, t.designation, t.department
      FROM users u
      LEFT JOIN teachers t ON t.user_id = u.id
      WHERE u.is_active = TRUE AND u.role IN ('teacher', 'admin', 'staff')
      ORDER BY CASE u.role WHEN 'teacher' THEN 1 WHEN 'staff' THEN 2 ELSE 3 END, u.full_name
    `),
    query(`
      SELECT DISTINCT TRIM(room_name) AS room
      FROM (
        SELECT room AS room_name FROM sections WHERE room IS NOT NULL AND TRIM(room) != ''
        UNION
        SELECT room AS room_name FROM exam_schedules WHERE room IS NOT NULL AND TRIM(room) != ''
        UNION
        SELECT room AS room_name FROM timetable WHERE room IS NOT NULL AND TRIM(room) != ''
      ) r
      ORDER BY room
    `),
    query(`
      SELECT DISTINCT academic_year FROM exams WHERE academic_year IS NOT NULL AND TRIM(academic_year) != ''
      UNION
      SELECT DISTINCT academic_year FROM classes WHERE academic_year IS NOT NULL AND TRIM(academic_year) != ''
      ORDER BY academic_year DESC
    `),
  ]);

  const secByClass = new Map();
  for (const s of sectionsRes.rows) {
    if (!secByClass.has(s.class_id)) secByClass.set(s.class_id, []);
    secByClass.get(s.class_id).push(s);
  }

  const classes = classesRes.rows.map((c) => ({
    ...c,
    sections: secByClass.get(c.id) || [],
  }));

  res.json({
    exam_types: EXAM_TYPES,
    statuses: EXAM_STATUSES,
    classes,
    teachers: teachersRes.rows,
    rooms: roomsRes.rows.map((r) => r.room),
    academic_years: yearsRes.rows.map((y) => y.academic_year),
  });
}));

// GET /api/exams/timetable (unified chronological exam schedule / date sheet)
router.get('/timetable', authRequired, requirePermission('exams', 'view'), asyncH(async (req, res) => {
  const { exam_id, class_id, exam_date, academic_year, status } = req.query;
  const studentScope = await getStudentClassScope(req.user);
  if (studentScope && !studentScope.hasClass) {
    return res.json([]);
  }

  const conds = [];
  const params = [];

  if (studentScope) {
    params.push(studentScope.class_id);
    conds.push(`es.class_id = $${params.length}`);
    if (studentScope.section_id) {
      params.push(studentScope.section_id);
      conds.push(`(es.section_id = $${params.length} OR es.section_id IS NULL)`);
    }
    conds.push(`e.status != 'cancelled'`);
  } else if (class_id) {
    params.push(class_id);
    conds.push(`es.class_id = $${params.length}`);
  }

  if (exam_id) {
    params.push(exam_id);
    conds.push(`es.exam_id = $${params.length}`);
  }
  if (exam_date && isValidDateStr(exam_date)) {
    params.push(exam_date);
    conds.push(`es.exam_date = $${params.length}`);
  }
  if (academic_year) {
    params.push(academic_year);
    conds.push(`e.academic_year = $${params.length}`);
  }
  if (status && EXAM_STATUSES.includes(status)) {
    params.push(status);
    conds.push(`e.status = $${params.length}`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const r = await query(
    `${SELECT_SCHEDULE_BASE}
     ${where}
     ORDER BY es.exam_date ASC, es.start_time ASC, c.name ASC, sub.name ASC`,
    params
  );
  res.json(r.rows);
}));

// GET /api/exams/reports/summary (admin / teacher / staff)
router.get('/reports/summary', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('exams', 'view'), asyncH(async (req, res) => {
  const { academic_year, exam_type } = req.query;
  const conds = [];
  const params = [];
  if (academic_year) {
    params.push(academic_year);
    conds.push(`e.academic_year = $${params.length}`);
  }
  if (exam_type && EXAM_TYPES.includes(exam_type)) {
    params.push(exam_type);
    conds.push(`e.exam_type = $${params.length}`);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

  const [byStatusRes, byTypeRes, classReportRes] = await Promise.all([
    query(`SELECT e.status, COUNT(*) AS count FROM exams e ${where} GROUP BY e.status`, params),
    query(`SELECT e.exam_type, COUNT(*) AS count FROM exams e ${where} GROUP BY e.exam_type`, params),
    query(
      `SELECT c.id AS class_id, c.name AS class_name, c.semester,
              COUNT(DISTINCT es.exam_id) AS exams_count,
              COUNT(es.id) AS papers_count,
              COALESCE(SUM(es.max_marks), 0) AS total_marks,
              (SELECT COUNT(*) FROM students s JOIN users u ON u.id = s.user_id WHERE s.class_id = c.id AND u.is_active = TRUE) AS enrolled_students
       FROM classes c
       LEFT JOIN exam_schedules es ON es.class_id = c.id
       LEFT JOIN exams e ON e.id = es.exam_id
       ${conds.length ? `WHERE (e.id IS NULL OR (${conds.join(' AND ')}))` : ''}
       GROUP BY c.id, c.name, c.semester
       ORDER BY c.name, c.semester`,
      params
    ),
  ]);

  res.json({
    by_status: byStatusRes.rows.map((r) => ({ status: r.status, count: Number(r.count) || 0 })),
    by_type: byTypeRes.rows.map((r) => ({ exam_type: r.exam_type, count: Number(r.count) || 0 })),
    by_class: classReportRes.rows.map((r) => ({
      ...r,
      exams_count: Number(r.exams_count) || 0,
      papers_count: Number(r.papers_count) || 0,
      total_marks: Number(r.total_marks) || 0,
      enrolled_students: Number(r.enrolled_students) || 0,
    })),
  });
}));

// GET /api/exams (with search, filters & server-side pagination)
router.get('/', authRequired, requirePermission('exams', 'view'), asyncH(async (req, res) => {
  const { search, exam_type, academic_year, semester, class_id, status, from, to } = req.query;
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '10', 10) || 10));
  const offset = (page - 1) * limit;

  const studentScope = await getStudentClassScope(req.user);

  if (studentScope && !studentScope.hasClass) {
    return res.json({
      exams: [],
      summary: { total: 0, upcoming: 0, ongoing: 0, completed: 0, published: 0, cancelled: 0, total_papers: 0 },
      pagination: { page, limit, total: 0, total_pages: 1 },
    });
  }

  const conds = [];
  const params = [];

  if (studentScope) {
    params.push(studentScope.class_id);
    const p1 = params.length;
    params.push(studentScope.class_id);
    const p2 = params.length;
    conds.push(`(e.class_id = $${p1} OR EXISTS (SELECT 1 FROM exam_schedules es_st WHERE es_st.exam_id = e.id AND es_st.class_id = $${p2}))`);
    conds.push(`e.status != 'cancelled'`);
  } else if (class_id) {
    params.push(class_id);
    const p1 = params.length;
    params.push(class_id);
    const p2 = params.length;
    conds.push(`(e.class_id = $${p1} OR EXISTS (SELECT 1 FROM exam_schedules es_cf WHERE es_cf.exam_id = e.id AND es_cf.class_id = $${p2}))`);
  }

  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    params.push(q);
    const p1 = params.length;
    params.push(q);
    const p2 = params.length;
    params.push(q);
    const p3 = params.length;
    conds.push(`(LOWER(e.title) LIKE $${p1} OR LOWER(COALESCE(e.semester, '')) LIKE $${p2} OR LOWER(COALESCE(e.academic_year, '')) LIKE $${p3})`);
  }
  if (exam_type && EXAM_TYPES.includes(exam_type)) {
    params.push(exam_type);
    conds.push(`e.exam_type = $${params.length}`);
  }
  if (academic_year && String(academic_year).trim()) {
    params.push(String(academic_year).trim());
    conds.push(`e.academic_year = $${params.length}`);
  }
  if (semester && String(semester).trim()) {
    params.push(String(semester).trim());
    conds.push(`e.semester = $${params.length}`);
  }
  if (status && EXAM_STATUSES.includes(status)) {
    params.push(status);
    conds.push(`e.status = $${params.length}`);
  }
  if (from && isValidDateStr(from)) {
    params.push(from);
    conds.push(`e.start_date >= $${params.length}`);
  }
  if (to && isValidDateStr(to)) {
    params.push(to);
    conds.push(`e.start_date <= $${params.length}`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const summaryRes = await query(
    `SELECT e.id, e.status, COUNT(es.id) AS papers_count
     FROM exams e
     LEFT JOIN exam_schedules es ON es.exam_id = e.id
     ${where}
     GROUP BY e.id, e.status`,
    params
  );

  const summary = {
    total: summaryRes.rows.length,
    upcoming: summaryRes.rows.filter((e) => e.status === 'upcoming').length,
    ongoing: summaryRes.rows.filter((e) => e.status === 'ongoing').length,
    completed: summaryRes.rows.filter((e) => e.status === 'completed').length,
    published: summaryRes.rows.filter((e) => e.status === 'published').length,
    cancelled: summaryRes.rows.filter((e) => e.status === 'cancelled').length,
    total_papers: summaryRes.rows.reduce((s, e) => s + (Number(e.papers_count) || 0), 0),
  };

  const pagedParams = [...params, limit, offset];
  const rowsRes = await query(
    `SELECT e.*,
            c.name AS target_class_name,
            c.semester AS target_class_semester,
            u.full_name AS creator_name,
            COUNT(es.id) AS papers_count,
            COUNT(DISTINCT es.class_id) AS classes_count,
            COALESCE(SUM(es.max_marks), 0) AS total_max_marks
     FROM exams e
     LEFT JOIN classes c ON c.id = e.class_id
     LEFT JOIN users u ON u.id = e.created_by
     LEFT JOIN exam_schedules es ON es.exam_id = e.id
     ${where}
     GROUP BY e.id, c.name, c.semester, u.full_name
     ORDER BY e.start_date DESC, e.id DESC
     LIMIT $${pagedParams.length - 1} OFFSET $${pagedParams.length}`,
    pagedParams
  );

  const exams = rowsRes.rows.map((r) => ({
    ...r,
    papers_count: Number(r.papers_count) || 0,
    classes_count: Number(r.classes_count) || 0,
    total_max_marks: Number(r.total_max_marks) || 0,
  }));

  res.json({
    exams,
    summary,
    pagination: {
      page,
      limit,
      total: summary.total,
      total_pages: Math.max(1, Math.ceil(summary.total / limit)),
    },
  });
}));

// POST /api/exams
router.post('/', authRequired, requireRoles('admin', 'teacher'), requirePermission('exams', 'create'), asyncH(async (req, res) => {
  const {
    title,
    exam_type = 'midterm',
    academic_year,
    class_id,
    semester,
    start_date,
    end_date,
    status = 'upcoming',
    instructions,
  } = req.body;

  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Exam title is required' });
  }
  if (!EXAM_TYPES.includes(exam_type)) {
    return res.status(400).json({ error: `exam_type must be one of: ${EXAM_TYPES.join(', ')}` });
  }
  if (!EXAM_STATUSES.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${EXAM_STATUSES.join(', ')}` });
  }
  if (!academic_year || !String(academic_year).trim()) {
    return res.status(400).json({ error: 'academic_year is required (e.g. 2025-2026)' });
  }
  const sDate = String(start_date || '').slice(0, 10);
  if (!isValidDateStr(sDate)) {
    return res.status(400).json({ error: 'Valid start_date (YYYY-MM-DD) is required' });
  }
  const eDate = end_date ? String(end_date).slice(0, 10) : null;
  if (eDate && (!isValidDateStr(eDate) || eDate < sDate)) {
    return res.status(400).json({ error: 'end_date must be valid and on or after start_date' });
  }

  const targetClassId = parseIntOrNull(class_id);
  let resolvedSemester = semester && String(semester).trim() ? String(semester).trim().slice(0, 50) : null;
  if (targetClassId) {
    const cls = await query('SELECT id, semester FROM classes WHERE id=$1', [targetClassId]);
    if (!cls.rows.length) return res.status(400).json({ error: `Class #${targetClassId} not found` });
    if (!resolvedSemester) resolvedSemester = cls.rows[0].semester;
    if (req.user.role === 'teacher') {
      const authz = await checkTeacherAuthorization(req.user.id, { classId: targetClassId });
      if (!authz.allowed) return res.status(403).json({ error: authz.reason });
    }
  }

  const ins = await query(
    `INSERT INTO exams (title, exam_type, academic_year, class_id, semester, start_date, end_date, status, instructions, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      String(title).trim().slice(0, 180),
      exam_type,
      String(academic_year).trim().slice(0, 20),
      targetClassId,
      resolvedSemester,
      sDate,
      eDate,
      status,
      instructions && String(instructions).trim() ? String(instructions).trim() : null,
      req.user.id,
    ]
  );

  const id = ins.insertId || ins.rows[0].id;
  const created = await fetchExamById(id);

  await logAudit(req, {
    action: 'create',
    module: 'exams',
    entityType: 'exam',
    entityId: id,
    description: `Created examination "${created.title}" (${created.exam_type}, ${created.academic_year})`,
  });

  res.status(201).json(created);
}));

// PUT /api/exams/schedules/:scheduleId (must stay above /:id routes)
router.put('/schedules/:scheduleId', authRequired, requireRoles('admin', 'teacher'), requirePermission('exams', 'edit'), asyncH(async (req, res) => {
  const existingRes = await query('SELECT * FROM exam_schedules WHERE id=$1', [req.params.scheduleId]);
  if (!existingRes.rows.length) {
    return res.status(404).json({ error: 'Exam schedule entry not found' });
  }
  const cur = existingRes.rows[0];
  if (req.user.role === 'teacher') {
    const authzCur = await checkTeacherAuthorization(req.user.id, { classId: cur.class_id, subjectId: cur.subject_id });
    if (!authzCur.allowed) return res.status(403).json({ error: authzCur.reason });
  }

  const examRes = await query('SELECT * FROM exams WHERE id=$1', [cur.exam_id]);
  if (!examRes.rows.length) return res.status(404).json({ error: 'Parent exam not found' });
  const exam = examRes.rows[0];
  if (exam.status === 'cancelled') {
    return res.status(400).json({ error: 'Cannot edit papers for a cancelled examination' });
  }

  const has = (k) => Object.prototype.hasOwnProperty.call(req.body, k);
  const merged = {
    class_id: has('class_id') ? req.body.class_id : cur.class_id,
    section_id: has('section_id') ? req.body.section_id : cur.section_id,
    subject_id: has('subject_id') ? req.body.subject_id : cur.subject_id,
    exam_date: has('exam_date') ? req.body.exam_date : cur.exam_date,
    start_time: has('start_time') ? req.body.start_time : cur.start_time,
    end_time: has('end_time') ? req.body.end_time : cur.end_time,
    duration_minutes: has('duration_minutes')
      ? req.body.duration_minutes
      : (has('start_time') || has('end_time') ? null : cur.duration_minutes),
    room: has('room') ? req.body.room : cur.room,
    max_marks: has('max_marks') ? req.body.max_marks : cur.max_marks,
    passing_marks: has('passing_marks') ? req.body.passing_marks : cur.passing_marks,
    invigilator_id: has('invigilator_id') ? req.body.invigilator_id : cur.invigilator_id,
    instructions: has('instructions') ? req.body.instructions : cur.instructions,
  };

  const validated = await validateSchedulePayload(merged, exam);
  if (validated.error) return res.status(400).json({ error: validated.error });
  const d = validated.data;

  if (req.user.role === 'teacher') {
    const authzNext = await checkTeacherAuthorization(req.user.id, { classId: d.class_id, subjectId: d.subject_id });
    if (!authzNext.allowed) return res.status(403).json({ error: authzNext.reason });
  }

  const refErr = await verifyScheduleReferences(d);
  if (refErr) return res.status(400).json({ error: refErr });

  const conflicts = await detectExamConflicts(d, cur.id);
  if (conflicts.length) {
    return res.status(409).json({ error: conflicts[0].message, conflicts });
  }

  await query(
    `UPDATE exam_schedules
     SET class_id=$1, section_id=$2, subject_id=$3, exam_date=$4, start_time=$5, end_time=$6,
         duration_minutes=$7, room=$8, max_marks=$9, passing_marks=$10, invigilator_id=$11, instructions=$12
     WHERE id=$13`,
    [
      d.class_id,
      d.section_id,
      d.subject_id,
      d.exam_date,
      d.start_time,
      d.end_time,
      d.duration_minutes,
      d.room,
      d.max_marks,
      d.passing_marks,
      d.invigilator_id,
      d.instructions,
      cur.id,
    ]
  );

  const updated = await query(`${SELECT_SCHEDULE_BASE} WHERE es.id=$1`, [cur.id]);
  await logAudit(req, {
    action: 'update_schedule',
    module: 'exams',
    entityType: 'exam_schedule',
    entityId: cur.id,
    description: `Updated exam paper #${cur.id} in exam #${exam.id} (${d.exam_date})`,
  });

  res.json(updated.rows[0]);
}));

// DELETE /api/exams/schedules/:scheduleId
router.delete('/schedules/:scheduleId', authRequired, requireRoles('admin', 'teacher'), requirePermission('exams', 'edit'), asyncH(async (req, res) => {
  const existing = await query('SELECT id, exam_id, class_id, subject_id FROM exam_schedules WHERE id=$1', [req.params.scheduleId]);
  if (!existing.rows.length) {
    return res.status(404).json({ error: 'Exam schedule entry not found' });
  }
  const cur = existing.rows[0];
  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: cur.class_id, subjectId: cur.subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }
  await query('DELETE FROM exam_schedules WHERE id=$1', [cur.id]);

  await logAudit(req, {
    action: 'delete_schedule',
    module: 'exams',
    entityType: 'exam_schedule',
    entityId: cur.id,
    description: `Removed exam paper #${cur.id} from exam #${cur.exam_id}`,
  });

  res.json({ ok: true, id: cur.id });
}));

// GET /api/exams/:id/report
router.get('/:id/report', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('exams', 'view'), asyncH(async (req, res) => {
  const exam = await fetchExamById(req.params.id);
  if (!exam) return res.status(404).json({ error: 'Examination not found' });

  const [schedulesRes, classSummaryRes] = await Promise.all([
    query(`${SELECT_SCHEDULE_BASE} WHERE es.exam_id=$1 ORDER BY es.exam_date ASC, es.start_time ASC, c.name ASC`, [exam.id]),
    query(
      `SELECT c.id AS class_id, c.name AS class_name, c.semester,
              COUNT(es.id) AS papers_count,
              COALESCE(SUM(es.max_marks), 0) AS total_max_marks,
              COALESCE(SUM(es.passing_marks), 0) AS total_passing_marks,
              (SELECT COUNT(*) FROM students s JOIN users u ON u.id = s.user_id WHERE s.class_id = c.id AND u.is_active = TRUE) AS enrolled_students
       FROM exam_schedules es
       JOIN classes c ON c.id = es.class_id
       WHERE es.exam_id = $1
       GROUP BY c.id, c.name, c.semester
       ORDER BY c.name, c.semester`,
      [exam.id]
    ),
  ]);

  const schedules = schedulesRes.rows;
  const classBreakdown = classSummaryRes.rows.map((r) => ({
    ...r,
    papers_count: Number(r.papers_count) || 0,
    total_max_marks: Number(r.total_max_marks) || 0,
    total_passing_marks: Number(r.total_passing_marks) || 0,
    enrolled_students: Number(r.enrolled_students) || 0,
  }));

  const uniqueRooms = [...new Set(schedules.map((s) => s.room?.trim()).filter(Boolean))];
  const uniqueInvigilators = [...new Set(schedules.map((s) => s.invigilator_name).filter(Boolean))];
  const uniqueDates = [...new Set(schedules.map((s) => String(s.exam_date).slice(0, 10)))];
  const totalStudentsImpacted = classBreakdown.reduce((sum, c) => sum + c.enrolled_students, 0);

  res.json({
    exam,
    metrics: {
      papers_count: schedules.length,
      classes_count: classBreakdown.length,
      enrolled_students_impacted: totalStudentsImpacted,
      exam_days_count: uniqueDates.length,
      rooms_used: uniqueRooms,
      invigilators: uniqueInvigilators,
      total_max_marks: schedules.reduce((s, p) => s + Number(p.max_marks || 0), 0),
    },
    class_breakdown: classBreakdown,
    schedules,
  });
}));

// GET /api/exams/:id
router.get('/:id', authRequired, requirePermission('exams', 'view'), asyncH(async (req, res) => {
  const exam = await fetchExamById(req.params.id);
  if (!exam) return res.status(404).json({ error: 'Examination not found' });

  const studentScope = await getStudentClassScope(req.user);
  let schedQuery = `${SELECT_SCHEDULE_BASE} WHERE es.exam_id=$1`;
  const schedParams = [exam.id];

  if (studentScope) {
    if (exam.status === 'cancelled' || !studentScope.hasClass) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    schedParams.push(studentScope.class_id);
    schedQuery += ` AND es.class_id=$${schedParams.length}`;
    if (studentScope.section_id) {
      schedParams.push(studentScope.section_id);
      schedQuery += ` AND (es.section_id=$${schedParams.length} OR es.section_id IS NULL)`;
    }
  }

  schedQuery += ` ORDER BY es.exam_date ASC, es.start_time ASC, c.name ASC, sub.name ASC`;
  const schedulesRes = await query(schedQuery, schedParams);

  if (studentScope && exam.class_id && Number(exam.class_id) !== Number(studentScope.class_id) && schedulesRes.rows.length === 0) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  res.json({ exam, schedules: schedulesRes.rows });
}));

// PUT /api/exams/:id
router.put('/:id', authRequired, requireRoles('admin', 'teacher'), requirePermission('exams', 'edit'), asyncH(async (req, res) => {
  const curRes = await query('SELECT * FROM exams WHERE id=$1', [req.params.id]);
  if (!curRes.rows.length) return res.status(404).json({ error: 'Examination not found' });
  const cur = curRes.rows[0];
  const has = (k) => Object.prototype.hasOwnProperty.call(req.body, k);

  const title = has('title') ? String(req.body.title || '').trim() : cur.title;
  const exam_type = has('exam_type') ? req.body.exam_type : cur.exam_type;
  const academic_year = has('academic_year') ? String(req.body.academic_year || '').trim() : cur.academic_year;
  const class_id = has('class_id') ? parseIntOrNull(req.body.class_id) : cur.class_id;
  const semester = has('semester')
    ? (req.body.semester && String(req.body.semester).trim() ? String(req.body.semester).trim().slice(0, 50) : null)
    : cur.semester;
  const start_date = has('start_date') ? String(req.body.start_date || '').slice(0, 10) : String(cur.start_date).slice(0, 10);
  const end_date = has('end_date')
    ? (req.body.end_date ? String(req.body.end_date).slice(0, 10) : null)
    : (cur.end_date ? String(cur.end_date).slice(0, 10) : null);
  const status = has('status') ? req.body.status : cur.status;
  const instructions = has('instructions')
    ? (req.body.instructions && String(req.body.instructions).trim() ? String(req.body.instructions).trim() : null)
    : cur.instructions;

  if (!title) return res.status(400).json({ error: 'Exam title is required' });
  if (!EXAM_TYPES.includes(exam_type)) return res.status(400).json({ error: 'Invalid exam_type' });
  if (!EXAM_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  if (!academic_year) return res.status(400).json({ error: 'academic_year is required' });
  if (!isValidDateStr(start_date)) return res.status(400).json({ error: 'Valid start_date is required' });
  if (end_date && (!isValidDateStr(end_date) || end_date < start_date)) {
    return res.status(400).json({ error: 'end_date must be on or after start_date' });
  }
  if (class_id) {
    const cls = await query('SELECT id FROM classes WHERE id=$1', [class_id]);
    if (!cls.rows.length) return res.status(400).json({ error: `Class #${class_id} not found` });
  }

  // Prevent shrinking date window below/above existing scheduled papers
  const outOfRange = await query(
    `SELECT id, exam_date FROM exam_schedules
     WHERE exam_id=$1 AND (exam_date < $2 ${end_date ? 'OR exam_date > $3' : ''})
     LIMIT 1`,
    end_date ? [cur.id, start_date, end_date] : [cur.id, start_date]
  );
  if (outOfRange.rows.length) {
    return res.status(400).json({
      error: `Cannot update exam date window: scheduled paper #${outOfRange.rows[0].id} (${String(outOfRange.rows[0].exam_date).slice(0, 10)}) falls outside the new range`,
    });
  }

  await query(
    `UPDATE exams
     SET title=$1, exam_type=$2, academic_year=$3, class_id=$4, semester=$5, start_date=$6, end_date=$7, status=$8, instructions=$9
     WHERE id=$10`,
    [title.slice(0, 180), exam_type, academic_year.slice(0, 20), class_id, semester, start_date, end_date, status, instructions, cur.id]
  );

  const updated = await fetchExamById(cur.id);
  await logAudit(req, {
    action: 'update',
    module: 'exams',
    entityType: 'exam',
    entityId: cur.id,
    description: `Updated examination "${updated.title}"`,
  });

  res.json(updated);
}));

// PATCH /api/exams/:id/status
router.patch('/:id/status', authRequired, requireRoles('admin', 'teacher'), requirePermission('exams', 'edit'), asyncH(async (req, res) => {
  const { status } = req.body;
  if (!EXAM_STATUSES.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${EXAM_STATUSES.join(', ')}` });
  }
  const curRes = await query('SELECT id, title, status FROM exams WHERE id=$1', [req.params.id]);
  if (!curRes.rows.length) return res.status(404).json({ error: 'Examination not found' });

  await query('UPDATE exams SET status=$1 WHERE id=$2', [status, curRes.rows[0].id]);
  const updated = await fetchExamById(curRes.rows[0].id);

  await logAudit(req, {
    action: 'status_change',
    module: 'exams',
    entityType: 'exam',
    entityId: curRes.rows[0].id,
    description: `Changed examination "${curRes.rows[0].title}" status from ${curRes.rows[0].status} to ${status}`,
  });

  res.json(updated);
}));

// DELETE /api/exams/:id
router.delete('/:id', authRequired, requireRoles('admin'), requirePermission('exams', 'delete'), asyncH(async (req, res) => {
  const curRes = await query('SELECT id, title FROM exams WHERE id=$1', [req.params.id]);
  if (!curRes.rows.length) return res.status(404).json({ error: 'Examination not found' });

  await query('DELETE FROM exams WHERE id=$1', [curRes.rows[0].id]);
  await logAudit(req, {
    action: 'delete',
    module: 'exams',
    entityType: 'exam',
    entityId: curRes.rows[0].id,
    description: `Deleted examination "${curRes.rows[0].title}" (#${curRes.rows[0].id})`,
  });

  res.json({ ok: true, id: curRes.rows[0].id });
}));

// POST /api/exams/:id/schedules/check-conflicts
router.post('/:id/schedules/check-conflicts', authRequired, requireRoles('admin', 'teacher'), requirePermission('exams', 'edit'), asyncH(async (req, res) => {
  const examRes = await query('SELECT * FROM exams WHERE id=$1', [req.params.id]);
  if (!examRes.rows.length) return res.status(404).json({ error: 'Examination not found' });
  const exam = examRes.rows[0];

  const exam_date = String(req.body.exam_date || '').slice(0, 10);
  if (!isValidDateStr(exam_date)) {
    return res.json({ has_conflicts: false, conflicts: [], date_warning: null });
  }

  const start_time = normalizeTime(req.body.start_time);
  const end_time = normalizeTime(req.body.end_time);
  if ((start_time && start_time.invalid) || (end_time && end_time.invalid)) {
    return res.status(400).json({ error: 'Invalid time format' });
  }

  const startDate = String(exam.start_date).slice(0, 10);
  const endDate = exam.end_date ? String(exam.end_date).slice(0, 10) : null;
  let date_warning = null;
  if (exam_date < startDate || (endDate && exam_date > endDate)) {
    date_warning = endDate
      ? `Selected exam date falls outside exam window (${startDate} to ${endDate})`
      : `Selected exam date is earlier than exam start date (${startDate})`;
  }

  const candidate = {
    exam_id: Number(exam.id),
    class_id: parseIntOrNull(req.body.class_id) || 0,
    section_id: parseIntOrNull(req.body.section_id),
    subject_id: parseIntOrNull(req.body.subject_id) || 0,
    exam_date,
    start_time,
    end_time,
    room: req.body.room ? String(req.body.room).trim() : null,
    invigilator_id: parseIntOrNull(req.body.invigilator_id),
  };

  const excludeId = parseIntOrNull(req.body.exclude_id);
  const conflicts = await detectExamConflicts(candidate, excludeId);
  res.json({
    has_conflicts: conflicts.length > 0,
    conflicts,
    date_warning,
  });
}));

// POST /api/exams/:id/schedules
router.post('/:id/schedules', authRequired, requireRoles('admin', 'teacher'), requirePermission('exams', 'edit'), asyncH(async (req, res) => {
  const examRes = await query('SELECT * FROM exams WHERE id=$1', [req.params.id]);
  if (!examRes.rows.length) return res.status(404).json({ error: 'Examination not found' });
  const exam = examRes.rows[0];
  if (exam.status === 'cancelled') {
    return res.status(400).json({ error: 'Cannot schedule papers for a cancelled examination' });
  }

  const validated = await validateSchedulePayload(req.body, exam);
  if (validated.error) return res.status(400).json({ error: validated.error });
  const d = validated.data;

  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: d.class_id, subjectId: d.subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const refErr = await verifyScheduleReferences(d);
  if (refErr) return res.status(400).json({ error: refErr });

  const conflicts = await detectExamConflicts(d);
  if (conflicts.length) {
    return res.status(409).json({ error: conflicts[0].message, conflicts });
  }

  const ins = await query(
    `INSERT INTO exam_schedules
     (exam_id, class_id, section_id, subject_id, exam_date, start_time, end_time, duration_minutes, room, max_marks, passing_marks, invigilator_id, instructions)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      d.exam_id,
      d.class_id,
      d.section_id,
      d.subject_id,
      d.exam_date,
      d.start_time,
      d.end_time,
      d.duration_minutes,
      d.room,
      d.max_marks,
      d.passing_marks,
      d.invigilator_id,
      d.instructions,
    ]
  );

  const id = ins.insertId || ins.rows[0].id;
  const created = await query(`${SELECT_SCHEDULE_BASE} WHERE es.id=$1`, [id]);

  await logAudit(req, {
    action: 'create_schedule',
    module: 'exams',
    entityType: 'exam_schedule',
    entityId: id,
    description: `Scheduled paper #${id} (${created.rows[0]?.subject_name || d.subject_id}) for exam "${exam.title}" on ${d.exam_date}`,
  });

  res.status(201).json(created.rows[0]);
}));

module.exports = router;
