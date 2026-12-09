const express = require('express');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { checkTeacherAuthorization } = require('../utils/rbac');

const router = express.Router();

const VALID_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_ORDER_CASE = `CASE t.day_of_week WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7 END`;

const SELECT_SLOT_BASE = `
  SELECT t.*,
         COALESCE(
           t.duration_minutes,
           CASE WHEN t.start_time IS NOT NULL AND t.end_time IS NOT NULL
             THEN TIMESTAMPDIFF(MINUTE, t.start_time, t.end_time)
             ELSE NULL
           END
         ) AS duration_minutes,
         sub.name AS subject_name,
         sub.code AS subject_code,
         u.full_name AS teacher_name,
         c.name AS class_name,
         c.semester AS class_semester,
         c.program_type AS class_program,
         sec.name AS section_name
  FROM timetable t
  LEFT JOIN subjects sub ON sub.id = t.subject_id
  LEFT JOIN users u ON u.id = t.teacher_id
  LEFT JOIN classes c ON c.id = t.class_id
  LEFT JOIN sections sec ON sec.id = t.section_id
`;

function parseIntOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function parseBool(val) {
  return val === true || val === 1 || val === '1' || val === 'true';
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

function timesOverlap(aStart, aEnd, bStart, bEnd) {
  const s1 = timeToSeconds(aStart);
  const e1 = timeToSeconds(aEnd);
  const s2 = timeToSeconds(bStart);
  const e2 = timeToSeconds(bEnd);
  if (s1 === null || e1 === null || s2 === null || e2 === null) return null;
  return s1 < e2 && e1 > s2;
}

function slotsOverlap(existingSlot, candidateSlot) {
  if (existingSlot.day_of_week !== candidateSlot.day_of_week) return false;
  const timeMatch = timesOverlap(
    existingSlot.start_time,
    existingSlot.end_time,
    candidateSlot.start_time,
    candidateSlot.end_time
  );
  if (timeMatch !== null) return timeMatch;
  if (existingSlot.period && candidateSlot.period) {
    return Number(existingSlot.period) === Number(candidateSlot.period);
  }
  return false;
}

function formatTimeRange(slot) {
  if (slot.start_time && slot.end_time) {
    return `${String(slot.start_time).slice(0, 5)}–${String(slot.end_time).slice(0, 5)}`;
  }
  return slot.period ? `Period ${slot.period}` : 'Selected slot';
}

function formatClassLabel(slot) {
  const cls = slot.class_name || `Class #${slot.class_id}`;
  const sem = slot.class_semester ? ` (${slot.class_semester})` : '';
  const sec = slot.section_name ? ` - Sec ${slot.section_name}` : '';
  return `${cls}${sem}${sec}`;
}

function validateAndNormalizeSlot(raw, { requireSubject = true } = {}) {
  const class_id = parseIntOrNull(raw.class_id);
  if (!class_id || class_id <= 0) {
    return { error: 'Valid class_id is required' };
  }

  const day_of_week = String(raw.day_of_week || '').trim();
  if (!VALID_DAYS.includes(day_of_week)) {
    return { error: `day_of_week must be one of: ${VALID_DAYS.join(', ')}` };
  }

  const period = parseIntOrNull(raw.period);
  if (!period || period < 1 || period > 12) {
    return { error: 'period must be an integer between 1 and 12' };
  }

  const is_break = parseBool(raw.is_break) ? 1 : 0;
  const section_id = parseIntOrNull(raw.section_id);
  const subject_id = is_break ? null : parseIntOrNull(raw.subject_id);
  const teacher_id = is_break ? null : parseIntOrNull(raw.teacher_id);

  if (requireSubject && !is_break && !subject_id) {
    return { error: 'subject_id is required for lecture slots (or mark as break period)' };
  }

  const start_time = normalizeTime(raw.start_time);
  if (start_time && start_time.invalid) {
    return { error: 'Invalid start_time format (expected HH:MM or HH:MM:SS)' };
  }
  const end_time = normalizeTime(raw.end_time);
  if (end_time && end_time.invalid) {
    return { error: 'Invalid end_time format (expected HH:MM or HH:MM:SS)' };
  }
  if ((start_time && !end_time) || (!start_time && end_time)) {
    return { error: 'Both start_time and end_time are required when specifying times' };
  }

  let duration_minutes = parseIntOrNull(raw.duration_minutes);
  if (start_time && end_time) {
    const diffMin = Math.round((timeToSeconds(end_time) - timeToSeconds(start_time)) / 60);
    if (diffMin <= 0) {
      return { error: 'end_time must be strictly after start_time' };
    }
    if (!duration_minutes) duration_minutes = diffMin;
  } else if (duration_minutes !== null && (duration_minutes < 5 || duration_minutes > 480)) {
    return { error: 'duration_minutes must be between 5 and 480 minutes' };
  }

  const room = raw.room !== undefined && raw.room !== null && String(raw.room).trim() !== ''
    ? String(raw.room).trim().slice(0, 50)
    : null;

  const break_label = is_break
    ? (raw.break_label && String(raw.break_label).trim() ? String(raw.break_label).trim().slice(0, 80) : 'Break / Recess')
    : null;

  return {
    data: {
      class_id,
      section_id,
      day_of_week,
      period,
      subject_id,
      teacher_id,
      start_time,
      end_time,
      room,
      is_break,
      break_label,
      duration_minutes,
    },
  };
}

async function verifyReferences(slot) {
  const cls = await query('SELECT id, name FROM classes WHERE id=$1', [slot.class_id]);
  if (!cls.rows.length) return `Class #${slot.class_id} not found`;

  if (slot.section_id) {
    const sec = await query('SELECT id, class_id FROM sections WHERE id=$1', [slot.section_id]);
    if (!sec.rows.length) return `Section #${slot.section_id} not found`;
    if (Number(sec.rows[0].class_id) !== Number(slot.class_id)) {
      return 'Selected section does not belong to the selected class';
    }
  }

  if (slot.subject_id) {
    const sub = await query('SELECT id FROM subjects WHERE id=$1', [slot.subject_id]);
    if (!sub.rows.length) return `Subject #${slot.subject_id} not found`;
  }

  if (slot.teacher_id) {
    const tch = await query(`SELECT id, role, is_active FROM users WHERE id=$1`, [slot.teacher_id]);
    if (!tch.rows.length || tch.rows[0].role !== 'teacher' || !tch.rows[0].is_active) {
      return 'Selected teacher is invalid or inactive';
    }
  }

  return null;
}

async function detectConflicts(candidate, excludeId = null) {
  const params = [candidate.day_of_week];
  let excludeClause = '';
  if (excludeId) {
    params.push(excludeId);
    excludeClause = `AND t.id != $${params.length}`;
  }

  const res = await query(
    `${SELECT_SLOT_BASE}
     WHERE t.day_of_week = $1 ${excludeClause}
     ORDER BY t.period, t.start_time`,
    params
  );

  const conflicts = [];
  const candidateRoom = candidate.room ? candidate.room.trim().toLowerCase() : null;

  for (const row of res.rows) {
    const timeOrPeriodOverlap = slotsOverlap(row, candidate);
    const samePeriod = Number(row.period) === Number(candidate.period);

    // 1. Class + Section double-booking check (same period or overlapping times)
    if (Number(row.class_id) === Number(candidate.class_id)) {
      const sectionConflict =
        !row.section_id ||
        !candidate.section_id ||
        Number(row.section_id) === Number(candidate.section_id);

      if (sectionConflict && (timeOrPeriodOverlap || samePeriod)) {
        const label = row.is_break ? (row.break_label || 'Break') : (row.subject_name || `Period ${row.period}`);
        conflicts.push({
          type: 'class',
          message: `${formatClassLabel(row)} already has "${label}" scheduled on ${row.day_of_week} (${formatTimeRange(row)}, Period ${row.period})`,
          slot: row,
        });
      }
    }

    // 2. Teacher double-booking check (ignore break slots)
    if (
      !candidate.is_break &&
      candidate.teacher_id &&
      !row.is_break &&
      row.teacher_id &&
      Number(row.teacher_id) === Number(candidate.teacher_id) &&
      timeOrPeriodOverlap
    ) {
      conflicts.push({
        type: 'teacher',
        message: `Teacher conflict: ${row.teacher_name || 'Teacher'} is already assigned to ${formatClassLabel(row)} (${row.subject_name || 'Lecture'}) on ${row.day_of_week} at ${formatTimeRange(row)}`,
        slot: row,
      });
    }

    // 3. Room double-booking check (ignore break slots or empty room)
    if (
      !candidate.is_break &&
      candidateRoom &&
      !row.is_break &&
      row.room &&
      row.room.trim().toLowerCase() === candidateRoom &&
      timeOrPeriodOverlap
    ) {
      conflicts.push({
        type: 'room',
        message: `Room conflict: "${row.room}" is already occupied by ${formatClassLabel(row)} (${row.subject_name || 'Lecture'}) on ${row.day_of_week} at ${formatTimeRange(row)}`,
        slot: row,
      });
    }
  }

  return conflicts;
}

async function fetchSlotById(id) {
  const r = await query(`${SELECT_SLOT_BASE} WHERE t.id = $1`, [id]);
  return r.rows[0] || null;
}

// GET /api/timetable/teachers
router.get('/teachers', authRequired, asyncH(async (req, res) => {
  const r = await query(`
    SELECT u.id, u.full_name, u.email, t.designation, t.department, t.employee_id
    FROM users u
    LEFT JOIN teachers t ON t.user_id = u.id
    WHERE u.role = 'teacher' AND u.is_active = TRUE
    ORDER BY u.full_name
  `);
  res.json(r.rows);
}));

// GET /api/timetable/availability?day_of_week=Monday&period=1&start_time=08:30&end_time=09:15&exclude_id=
router.get('/availability', authRequired, asyncH(async (req, res) => {
  const day_of_week = String(req.query.day_of_week || '').trim();
  if (!VALID_DAYS.includes(day_of_week)) {
    return res.status(400).json({ error: `day_of_week must be one of: ${VALID_DAYS.join(', ')}` });
  }

  const period = parseIntOrNull(req.query.period);
  const start_time = normalizeTime(req.query.start_time);
  const end_time = normalizeTime(req.query.end_time);
  if ((start_time && start_time.invalid) || (end_time && end_time.invalid)) {
    return res.status(400).json({ error: 'Invalid start_time or end_time format' });
  }
  if (start_time && end_time && timeToSeconds(end_time) <= timeToSeconds(start_time)) {
    return res.status(400).json({ error: 'end_time must be after start_time' });
  }
  if (!period && (!start_time || !end_time)) {
    return res.status(400).json({ error: 'Provide period or both start_time and end_time' });
  }

  const excludeId = parseIntOrNull(req.query.exclude_id);
  const params = [day_of_week];
  let excludeClause = '';
  if (excludeId) {
    params.push(excludeId);
    excludeClause = `AND t.id != $${params.length}`;
  }

  const daySlotsRes = await query(
    `${SELECT_SLOT_BASE}
     WHERE t.day_of_week = $1 AND t.is_break = 0 ${excludeClause}
     ORDER BY t.period, t.start_time`,
    params
  );

  const probe = { day_of_week, period, start_time, end_time };
  const overlappingSlots = daySlotsRes.rows.filter((s) => slotsOverlap(s, probe));

  const busyTeachers = new Map();
  const busyRooms = new Map();
  for (const s of overlappingSlots) {
    if (s.teacher_id && !busyTeachers.has(Number(s.teacher_id))) {
      busyTeachers.set(Number(s.teacher_id), s);
    }
    if (s.room && s.room.trim()) {
      const rk = s.room.trim().toLowerCase();
      if (!busyRooms.has(rk)) busyRooms.set(rk, s);
    }
  }

  const [teachersRes, roomsRes] = await Promise.all([
    query(`
      SELECT u.id, u.full_name, u.email, t.designation, t.department
      FROM users u
      LEFT JOIN teachers t ON t.user_id = u.id
      WHERE u.role = 'teacher' AND u.is_active = TRUE
      ORDER BY u.full_name
    `),
    query(`
      SELECT DISTINCT TRIM(room_name) AS room
      FROM (
        SELECT room AS room_name FROM sections WHERE room IS NOT NULL AND TRIM(room) != ''
        UNION
        SELECT room AS room_name FROM timetable WHERE room IS NOT NULL AND TRIM(room) != ''
      ) all_rooms
      ORDER BY room
    `),
  ]);

  const teachers = teachersRes.rows.map((t) => {
    const conflict = busyTeachers.get(Number(t.id)) || null;
    return {
      ...t,
      available: !conflict,
      conflict: conflict
        ? {
            id: conflict.id,
            class_id: conflict.class_id,
            class_name: conflict.class_name,
            class_semester: conflict.class_semester,
            section_name: conflict.section_name,
            subject_name: conflict.subject_name,
            period: conflict.period,
            start_time: conflict.start_time,
            end_time: conflict.end_time,
            room: conflict.room,
          }
        : null,
    };
  });

  const rooms = roomsRes.rows.map((r) => {
    const conflict = busyRooms.get(r.room.toLowerCase()) || null;
    return {
      room: r.room,
      available: !conflict,
      conflict: conflict
        ? {
            id: conflict.id,
            class_name: conflict.class_name,
            class_semester: conflict.class_semester,
            section_name: conflict.section_name,
            subject_name: conflict.subject_name,
            teacher_name: conflict.teacher_name,
            period: conflict.period,
            start_time: conflict.start_time,
            end_time: conflict.end_time,
          }
        : null,
    };
  });

  res.json({
    day_of_week,
    period,
    start_time,
    end_time,
    busy_slots: overlappingSlots.length,
    teachers,
    rooms,
  });
}));

// GET /api/timetable
router.get('/', authRequired, requirePermission('timetable', 'view'), asyncH(async (req, res) => {
  let { class_id, section_id, teacher_id, day_of_week, room, semester, is_break } = req.query;
  let isStudent = false;

  if (req.user.role === 'student') {
    isStudent = true;
    const s = await query('SELECT class_id, section_id FROM students WHERE user_id=$1', [req.user.id]);
    if (!s.rows.length || !s.rows[0].class_id) {
      return res.json([]);
    }
    class_id = s.rows[0].class_id;
    section_id = s.rows[0].section_id;
    teacher_id = undefined;
  }

  const conds = [];
  const params = [];

  if (class_id) {
    params.push(class_id);
    conds.push(`t.class_id = $${params.length}`);
  }
  if (teacher_id) {
    params.push(teacher_id);
    conds.push(`t.teacher_id = $${params.length}`);
  }
  if (section_id) {
    params.push(section_id);
    conds.push(isStudent ? `(t.section_id = $${params.length} OR t.section_id IS NULL)` : `t.section_id = $${params.length}`);
  }
  if (day_of_week && VALID_DAYS.includes(day_of_week)) {
    params.push(day_of_week);
    conds.push(`t.day_of_week = $${params.length}`);
  }
  if (room && String(room).trim()) {
    params.push(String(room).trim().toLowerCase());
    conds.push(`LOWER(TRIM(t.room)) = $${params.length}`);
  }
  if (semester && String(semester).trim()) {
    params.push(String(semester).trim());
    conds.push(`c.semester = $${params.length}`);
  }
  if (is_break === '1' || is_break === 'true' || is_break === '0' || is_break === 'false') {
    params.push(parseBool(is_break) ? 1 : 0);
    conds.push(`t.is_break = $${params.length}`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const r = await query(
    `${SELECT_SLOT_BASE}
     ${where}
     ORDER BY ${DAY_ORDER_CASE}, c.id, t.period, t.start_time`,
    params
  );
  res.json(r.rows);
}));

// POST /api/timetable/check-conflicts
router.post('/check-conflicts', authRequired, requireRoles('admin', 'teacher'), requirePermission('timetable', 'create'), asyncH(async (req, res) => {
  const validated = validateAndNormalizeSlot(req.body, { requireSubject: false });
  if (validated.error) {
    return res.status(400).json({ error: validated.error });
  }
  const excludeId = parseIntOrNull(req.body.exclude_id);
  const conflicts = await detectConflicts(validated.data, excludeId);
  res.json({
    has_conflicts: conflicts.length > 0,
    conflicts,
  });
}));

// POST /api/timetable/bulk (schedule same slot across multiple days)
router.post('/bulk', authRequired, requireRoles('admin', 'teacher'), requirePermission('timetable', 'create'), asyncH(async (req, res) => {
  const daysRaw = Array.isArray(req.body.days) ? req.body.days : [];
  const days = [...new Set(daysRaw.map((d) => String(d || '').trim()).filter(Boolean))];
  if (!days.length) {
    return res.status(400).json({ error: 'At least one day in days[] is required' });
  }
  for (const d of days) {
    if (!VALID_DAYS.includes(d)) {
      return res.status(400).json({ error: `Invalid day "${d}". Valid days: ${VALID_DAYS.join(', ')}` });
    }
  }

  const normalizedPerDay = [];
  for (const day_of_week of days) {
    const resVal = validateAndNormalizeSlot({ ...req.body, day_of_week });
    if (resVal.error) return res.status(400).json({ error: resVal.error });
    normalizedPerDay.push(resVal.data);
  }

  const refErr = await verifyReferences(normalizedPerDay[0]);
  if (refErr) return res.status(400).json({ error: refErr });
  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, {
      classId: normalizedPerDay[0].class_id,
      subjectId: normalizedPerDay[0].subject_id,
    });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const allConflicts = [];
  for (const slot of normalizedPerDay) {
    const conflicts = await detectConflicts(slot);
    if (conflicts.length) allConflicts.push(...conflicts);
  }
  if (allConflicts.length) {
    return res.status(409).json({
      error: allConflicts[0].message,
      conflicts: allConflicts,
    });
  }

  const created = [];
  for (const d of normalizedPerDay) {
    const ins = await query(
      `INSERT INTO timetable
       (class_id, section_id, day_of_week, period, subject_id, teacher_id, start_time, end_time, room, is_break, break_label, duration_minutes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        d.class_id,
        d.section_id,
        d.day_of_week,
        d.period,
        d.subject_id,
        d.teacher_id,
        d.start_time,
        d.end_time,
        d.room,
        d.is_break,
        d.break_label,
        d.duration_minutes,
      ]
    );
    const id = ins.insertId || ins.rows[0].id;
    created.push(await fetchSlotById(id));
  }

  await logAudit(req, {
    action: 'create_bulk',
    module: 'timetable',
    entityType: 'timetable',
    entityId: created.map((c) => c.id).join(','),
    description: `Bulk scheduled ${created.length} timetable slot(s) for class #${normalizedPerDay[0].class_id} (${days.join(', ')}, Period ${normalizedPerDay[0].period})`,
  });

  res.status(201).json({ created_count: created.length, slots: created });
}));

// POST /api/timetable
router.post('/', authRequired, requireRoles('admin', 'teacher'), requirePermission('timetable', 'create'), asyncH(async (req, res) => {
  const validated = validateAndNormalizeSlot(req.body);
  if (validated.error) {
    return res.status(400).json({ error: validated.error });
  }
  const d = validated.data;

  const refErr = await verifyReferences(d);
  if (refErr) {
    return res.status(400).json({ error: refErr });
  }
  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, {
      classId: d.class_id,
      subjectId: d.subject_id,
    });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const conflicts = await detectConflicts(d);
  if (conflicts.length) {
    return res.status(409).json({
      error: conflicts[0].message,
      conflicts,
    });
  }

  const ins = await query(
    `INSERT INTO timetable
     (class_id, section_id, day_of_week, period, subject_id, teacher_id, start_time, end_time, room, is_break, break_label, duration_minutes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      d.class_id,
      d.section_id,
      d.day_of_week,
      d.period,
      d.subject_id,
      d.teacher_id,
      d.start_time,
      d.end_time,
      d.room,
      d.is_break,
      d.break_label,
      d.duration_minutes,
    ]
  );

  const id = ins.insertId || ins.rows[0].id;
  const created = await fetchSlotById(id);

  await logAudit(req, {
    action: 'create',
    module: 'timetable',
    entityType: 'timetable',
    entityId: id,
    description: `${d.is_break ? 'Added break' : 'Scheduled lecture'} on ${d.day_of_week} Period ${d.period} for class #${d.class_id}`,
  });

  res.status(201).json(created);
}));

// PUT /api/timetable/:id
router.put('/:id', authRequired, requireRoles('admin', 'teacher'), requirePermission('timetable', 'edit'), asyncH(async (req, res) => {
  const existing = await query('SELECT * FROM timetable WHERE id=$1', [req.params.id]);
  if (!existing.rows.length) {
    return res.status(404).json({ error: 'Timetable entry not found' });
  }
  const cur = existing.rows[0];
  if (req.user.role === 'teacher') {
    const authzCur = await checkTeacherAuthorization(req.user.id, {
      classId: cur.class_id,
      subjectId: cur.subject_id,
    });
    if (!authzCur.allowed) return res.status(403).json({ error: authzCur.reason });
  }
  const has = (k) => Object.prototype.hasOwnProperty.call(req.body, k);

  const nextIsBreak = has('is_break') ? parseBool(req.body.is_break) : Boolean(cur.is_break);
  const merged = {
    class_id: has('class_id') ? req.body.class_id : cur.class_id,
    section_id: has('section_id') ? req.body.section_id : cur.section_id,
    day_of_week: has('day_of_week') ? req.body.day_of_week : cur.day_of_week,
    period: has('period') ? req.body.period : cur.period,
    is_break: nextIsBreak,
    break_label: has('break_label') ? req.body.break_label : cur.break_label,
    subject_id: nextIsBreak ? null : (has('subject_id') ? req.body.subject_id : cur.subject_id),
    teacher_id: nextIsBreak ? null : (has('teacher_id') ? req.body.teacher_id : cur.teacher_id),
    start_time: has('start_time') ? req.body.start_time : cur.start_time,
    end_time: has('end_time') ? req.body.end_time : cur.end_time,
    room: has('room') ? req.body.room : cur.room,
    duration_minutes: has('duration_minutes')
      ? req.body.duration_minutes
      : (has('start_time') || has('end_time') ? null : cur.duration_minutes),
  };

  const validated = validateAndNormalizeSlot(merged);
  if (validated.error) {
    return res.status(400).json({ error: validated.error });
  }
  const d = validated.data;

  const refErr = await verifyReferences(d);
  if (refErr) {
    return res.status(400).json({ error: refErr });
  }
  if (req.user.role === 'teacher') {
    const authzNext = await checkTeacherAuthorization(req.user.id, {
      classId: d.class_id,
      subjectId: d.subject_id,
    });
    if (!authzNext.allowed) return res.status(403).json({ error: authzNext.reason });
  }

  const conflicts = await detectConflicts(d, cur.id);
  if (conflicts.length) {
    return res.status(409).json({
      error: conflicts[0].message,
      conflicts,
    });
  }

  await query(
    `UPDATE timetable
     SET class_id=$1, section_id=$2, day_of_week=$3, period=$4, subject_id=$5, teacher_id=$6,
         start_time=$7, end_time=$8, room=$9, is_break=$10, break_label=$11, duration_minutes=$12
     WHERE id=$13`,
    [
      d.class_id,
      d.section_id,
      d.day_of_week,
      d.period,
      d.subject_id,
      d.teacher_id,
      d.start_time,
      d.end_time,
      d.room,
      d.is_break,
      d.break_label,
      d.duration_minutes,
      cur.id,
    ]
  );

  const updated = await fetchSlotById(cur.id);

  await logAudit(req, {
    action: 'update',
    module: 'timetable',
    entityType: 'timetable',
    entityId: cur.id,
    description: `Updated timetable #${cur.id} (${d.day_of_week} Period ${d.period})`,
  });

  res.json(updated);
}));

// DELETE /api/timetable/:id
router.delete('/:id', authRequired, requireRoles('admin', 'teacher'), requirePermission('timetable', 'delete'), asyncH(async (req, res) => {
  const existing = await query('SELECT id, day_of_week, period, class_id, subject_id, teacher_id FROM timetable WHERE id=$1', [req.params.id]);
  if (!existing.rows.length) {
    return res.status(404).json({ error: 'Timetable entry not found' });
  }
  const cur = existing.rows[0];
  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, {
      classId: cur.class_id,
      subjectId: cur.subject_id,
    });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }
  await query('DELETE FROM timetable WHERE id=$1', [cur.id]);

  await logAudit(req, {
    action: 'delete',
    module: 'timetable',
    entityType: 'timetable',
    entityId: cur.id,
    description: `Deleted timetable #${cur.id} (${cur.day_of_week} Period ${cur.period}, class #${cur.class_id})`,
  });

  res.json({ ok: true, id: cur.id });
}));

module.exports = router;
