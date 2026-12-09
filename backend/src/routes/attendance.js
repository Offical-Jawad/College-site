const express = require('express');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { getTeacherAuthorizedScope, checkTeacherAuthorization, hasPermission } = require('../utils/rbac');

const router = express.Router();

const VALID_STATUSES = ['present', 'absent', 'late', 'leave'];

function csvSafe(val) {
  let s = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

// List attendance with full student, class, semester, section, subject & audit count
router.get('/', authRequired, requirePermission('attendance', 'view'), asyncH(async (req, res) => {
  const { class_id, section_id, subject_id, semester, status, date, search, student_id, from, to, month } = req.query;
  const conds = [];
  const params = [];

  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (class_id && !scope.classIds.has(Number(class_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected class.' });
    }
    if (subject_id && subject_id !== 'daily' && !scope.subjectIds.has(Number(subject_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected subject.' });
    }
    if (!scope.classIds.size) {
      return req.query.page !== undefined
        ? res.json({ data: [], pagination: { total: 0, page: 1, limit: 25, totalPages: 1 }, summary: { total: 0, present: 0, absent: 0, late: 0, leave: 0 } })
        : res.json([]);
    }
    const inPh = Array.from(scope.classIds).map((id) => {
      params.push(id);
      return `$${params.length}`;
    }).join(',');
    conds.push(`COALESCE(a.class_id, s.class_id) IN (${inPh})`);
  }

  if (req.user.role === 'student') {
    const s = await query('SELECT id FROM students WHERE user_id=$1', [req.user.id]);
    if (!s.rows.length) {
      return req.query.page !== undefined ? res.json({ data: [], pagination: { total: 0, page: 1, limit: 25, totalPages: 1 }, summary: { total: 0, present: 0, absent: 0, late: 0, leave: 0 } }) : res.json([]);
    }
    params.push(s.rows[0].id);
    conds.push(`a.student_id=$${params.length}`);
  } else if (student_id) {
    params.push(student_id);
    conds.push(`a.student_id=$${params.length}`);
  }

  if (class_id) {
    params.push(class_id);
    conds.push(`(a.class_id=$${params.length} OR (a.class_id IS NULL AND s.class_id=$${params.length}))`);
  }
  if (section_id) {
    params.push(section_id);
    conds.push(`(a.section_id=$${params.length} OR (a.section_id IS NULL AND s.section_id=$${params.length}))`);
  }
  if (subject_id === 'daily') {
    conds.push('a.subject_id IS NULL');
  } else if (subject_id) {
    params.push(subject_id);
    conds.push(`a.subject_id=$${params.length}`);
  }
  if (semester) {
    params.push(semester);
    conds.push(`(s.semester=$${params.length} OR c.semester=$${params.length})`);
  }
  if (status && VALID_STATUSES.includes(status)) {
    params.push(status);
    conds.push(`a.status=$${params.length}`);
  }
  if (date) {
    params.push(date);
    conds.push(`a.date=$${params.length}`);
  }
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    params.push(month);
    conds.push(`DATE_FORMAT(a.date, '%Y-%m')=$${params.length}`);
  }
  if (from) {
    params.push(from);
    conds.push(`a.date>=$${params.length}`);
  }
  if (to) {
    params.push(to);
    conds.push(`a.date<=$${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    conds.push(`(LOWER(u.full_name) LIKE LOWER($${params.length}) OR LOWER(s.roll_number) LIKE LOWER($${params.length}))`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const baseSql = `
    SELECT a.id, a.student_id, a.class_id, a.section_id, a.subject_id, a.subject_key,
           a.date, a.status, a.remarks, a.marked_by, a.updated_by, a.created_at, a.updated_at,
           u.full_name AS student_name,
           s.roll_number,
           COALESCE(s.semester, c.semester) AS semester,
           c.name AS class_name,
           sec.name AS section_name,
           sub.name AS subject_name,
           sub.code AS subject_code,
           marker.full_name AS marked_by_name,
           updater.full_name AS updated_by_name,
           (SELECT COUNT(*) FROM attendance_audit_logs al WHERE al.attendance_id = a.id) AS edit_count
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    JOIN users u ON u.id = s.user_id
    LEFT JOIN classes c ON c.id = COALESCE(a.class_id, s.class_id)
    LEFT JOIN sections sec ON sec.id = COALESCE(a.section_id, s.section_id)
    LEFT JOIN subjects sub ON sub.id = a.subject_id
    LEFT JOIN users marker ON marker.id = a.marked_by
    LEFT JOIN users updater ON updater.id = a.updated_by
    ${where}
  `;

  const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
  if (!hasPagination) {
    const r = await query(`${baseSql} ORDER BY a.date DESC, c.name, s.roll_number LIMIT 3000`, params);
    return res.json(r.rows.map((x) => ({ ...x, edit_count: Number(x.edit_count) || 0 })));
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(10, parseInt(req.query.limit, 10) || 25));
  const offset = (page - 1) * limit;

  const [sumRes, rowsRes] = await Promise.all([
    query(`
      SELECT COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END), 0) AS present,
             COALESCE(SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END), 0) AS absent,
             COALESCE(SUM(CASE WHEN a.status='late' THEN 1 ELSE 0 END), 0) AS late,
             COALESCE(SUM(CASE WHEN a.status='leave' THEN 1 ELSE 0 END), 0) AS \`leave\`
      FROM attendance a
      JOIN students s ON s.id = a.student_id
      JOIN users u ON u.id = s.user_id
      LEFT JOIN classes c ON c.id = COALESCE(a.class_id, s.class_id)
      ${where}
    `, params),
    query(`${baseSql} ORDER BY a.date DESC, c.name, s.roll_number LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]),
  ]);

  const sum = sumRes.rows[0] || {};
  const total = Number(sum.total) || 0;
  res.json({
    data: rowsRes.rows.map((x) => ({ ...x, edit_count: Number(x.edit_count) || 0 })),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      total,
      present: Number(sum.present) || 0,
      absent: Number(sum.absent) || 0,
      late: Number(sum.late) || 0,
      leave: Number(sum.leave) || 0,
    },
  });
}));

// Monthly Attendance Report (per-student percentages + optional CSV download)
router.get('/reports/monthly', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('attendance', 'view'), asyncH(async (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '')
    ? req.query.month
    : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()).slice(0, 7);
  const threshold = Math.min(100, Math.max(1, parseInt(req.query.threshold, 10) || 75));
  const { class_id, section_id, subject_id, format } = req.query;

  if (format === 'csv') {
    const canExport = await hasPermission(req.user.role, 'attendance', 'export');
    if (!canExport) return res.status(403).json({ error: 'Permission denied: attendance:export required' });
  }

  const conds = [`DATE_FORMAT(a.date, '%Y-%m') = $1`];
  const params = [month];
  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (class_id && !scope.classIds.has(Number(class_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected class.' });
    }
    if (subject_id && subject_id !== 'daily' && !scope.subjectIds.has(Number(subject_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected subject.' });
    }
    if (!scope.classIds.size) {
      return res.json({ month, threshold, summary: { total_students: 0, below_threshold: 0, avg_percentage: 0 }, rows: [] });
    }
    const inPh = Array.from(scope.classIds).map((id) => {
      params.push(id);
      return `$${params.length}`;
    }).join(',');
    conds.push(`COALESCE(a.class_id, s.class_id) IN (${inPh})`);
  }
  if (class_id) {
    params.push(class_id);
    conds.push(`COALESCE(a.class_id, s.class_id) = $${params.length}`);
  }
  if (section_id) {
    params.push(section_id);
    conds.push(`COALESCE(a.section_id, s.section_id) = $${params.length}`);
  }
  if (subject_id === 'daily') {
    conds.push('a.subject_id IS NULL');
  } else if (subject_id) {
    params.push(subject_id);
    conds.push(`a.subject_id = $${params.length}`);
  }

  const r = await query(`
    SELECT s.id AS student_id, s.roll_number, u.full_name AS student_name,
           c.name AS class_name, COALESCE(s.semester, c.semester) AS semester,
           sec.name AS section_name,
           COUNT(*) AS total_days,
           COALESCE(SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END), 0) AS present,
           COALESCE(SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END), 0) AS absent,
           COALESCE(SUM(CASE WHEN a.status='late' THEN 1 ELSE 0 END), 0) AS late,
           COALESCE(SUM(CASE WHEN a.status='leave' THEN 1 ELSE 0 END), 0) AS \`leave\`
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    JOIN users u ON u.id = s.user_id
    LEFT JOIN classes c ON c.id = COALESCE(a.class_id, s.class_id)
    LEFT JOIN sections sec ON sec.id = COALESCE(a.section_id, s.section_id)
    WHERE ${conds.join(' AND ')}
    GROUP BY s.id, s.roll_number, u.full_name, c.name, COALESCE(s.semester, c.semester), sec.name
    ORDER BY c.name, s.roll_number
  `, params);

  const rows = r.rows.map((row) => {
    const total = Number(row.total_days) || 0;
    const present = Number(row.present) || 0;
    const absent = Number(row.absent) || 0;
    const late = Number(row.late) || 0;
    const leave = Number(row.leave) || 0;
    const pct = total ? Math.round(((present + late * 0.5) / total) * 100) : 0;
    return {
      student_id: row.student_id,
      roll_number: row.roll_number,
      student_name: row.student_name,
      class_name: row.class_name || '—',
      semester: row.semester || '—',
      section_name: row.section_name || '—',
      total_days: total,
      present,
      absent,
      late,
      leave,
      percentage: pct,
      is_low_attendance: pct < threshold,
    };
  });

  if (format === 'csv') {
    const headers = ['Roll No', 'Student Name', 'Program', 'Semester', 'Section', 'Total Marked', 'Present', 'Absent', 'Late', 'Leave', 'Percentage %', 'Alert'];
    const lines = [headers.map(csvSafe).join(',')];
    for (const item of rows) {
      lines.push([
        item.roll_number, item.student_name, item.class_name, item.semester, item.section_name,
        item.total_days, item.present, item.absent, item.late, item.leave, item.percentage,
        item.is_low_attendance ? `Below ${threshold}%` : 'OK',
      ].map(csvSafe).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ggcc-attendance-${month}.csv"`);
    return res.send('\uFEFF' + lines.join('\r\n'));
  }

  const avgPct = rows.length ? Math.round(rows.reduce((s, x) => s + x.percentage, 0) / rows.length) : 0;
  res.json({
    month,
    threshold,
    summary: {
      total_students: rows.length,
      avg_percentage: avgPct,
      low_attendance_count: rows.filter((x) => x.is_low_attendance).length,
    },
    rows,
  });
}));

// Low-Attendance Alerts (< threshold%)
router.get('/alerts/low', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('attendance', 'view'), asyncH(async (req, res) => {
  const threshold = Math.min(100, Math.max(1, parseInt(req.query.threshold, 10) || 75));
  const { class_id, from, to } = req.query;

  const conds = [];
  const params = [];
  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (class_id && !scope.classIds.has(Number(class_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected class.' });
    }
    if (!scope.classIds.size) {
      return res.json({ threshold, count: 0, alerts: [] });
    }
    const inPh = Array.from(scope.classIds).map((id) => {
      params.push(id);
      return `$${params.length}`;
    }).join(',');
    conds.push(`COALESCE(a.class_id, s.class_id) IN (${inPh})`);
  }
  if (class_id) {
    params.push(class_id);
    conds.push(`COALESCE(a.class_id, s.class_id) = $${params.length}`);
  }
  if (from) {
    params.push(from);
    conds.push(`a.date >= $${params.length}`);
  }
  if (to) {
    params.push(to);
    conds.push(`a.date <= $${params.length}`);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

  const r = await query(`
    SELECT s.id AS student_id, s.roll_number, u.full_name AS student_name, u.phone, s.guardian_phone,
           c.name AS class_name, COALESCE(s.semester, c.semester) AS semester,
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END), 0) AS present,
           COALESCE(SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END), 0) AS absent,
           COALESCE(SUM(CASE WHEN a.status='late' THEN 1 ELSE 0 END), 0) AS late,
           COALESCE(SUM(CASE WHEN a.status='leave' THEN 1 ELSE 0 END), 0) AS \`leave\`
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    JOIN users u ON u.id = s.user_id
    LEFT JOIN classes c ON c.id = COALESCE(a.class_id, s.class_id)
    ${where}
    GROUP BY s.id, s.roll_number, u.full_name, u.phone, s.guardian_phone, c.name, COALESCE(s.semester, c.semester)
    HAVING COUNT(*) > 0
  `, params);

  const alerts = r.rows
    .map((row) => {
      const total = Number(row.total) || 0;
      const present = Number(row.present) || 0;
      const late = Number(row.late) || 0;
      const pct = total ? Math.round(((present + late * 0.5) / total) * 100) : 0;
      return {
        student_id: row.student_id,
        roll_number: row.roll_number,
        student_name: row.student_name,
        phone: row.phone,
        guardian_phone: row.guardian_phone,
        class_name: row.class_name || '—',
        semester: row.semester || '—',
        total,
        present,
        absent: Number(row.absent) || 0,
        late,
        leave: Number(row.leave) || 0,
        percentage: pct,
      };
    })
    .filter((x) => x.percentage < threshold)
    .sort((a, b) => a.percentage - b.percentage);

  res.json({ threshold, count: alerts.length, alerts });
}));

// Attendance stats for a student (overall + subject breakdown)
router.get('/stats/:student_id', authRequired, requirePermission('attendance', 'view'), asyncH(async (req, res) => {
  const sid = req.params.student_id;
  if (req.user.role === 'student') {
    const s = await query('SELECT id FROM students WHERE user_id=$1', [req.user.id]);
    if (!s.rows.length || s.rows[0].id != sid) return res.status(403).json({ error: 'Forbidden' });
  } else if (req.user.role === 'teacher') {
    const stRes = await query('SELECT class_id FROM students WHERE id=$1', [sid]);
    if (!stRes.rows.length) return res.status(404).json({ error: 'Student not found' });
    const authz = await checkTeacherAuthorization(req.user.id, { classId: stRes.rows[0].class_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }
  const [overallRes, subRes] = await Promise.all([
    query(`
      SELECT
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN status='present' THEN 1 ELSE 0 END), 0) AS present,
        COALESCE(SUM(CASE WHEN status='absent' THEN 1 ELSE 0 END), 0) AS absent,
        COALESCE(SUM(CASE WHEN status='late' THEN 1 ELSE 0 END), 0) AS late,
        COALESCE(SUM(CASE WHEN status='leave' THEN 1 ELSE 0 END), 0) AS \`leave\`
      FROM attendance WHERE student_id=$1`, [sid]),
    query(`
      SELECT a.subject_id, COALESCE(sub.name, 'Daily Class Attendance') AS subject_name,
             COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END), 0) AS present,
             COALESCE(SUM(CASE WHEN a.status='late' THEN 1 ELSE 0 END), 0) AS late
      FROM attendance a
      LEFT JOIN subjects sub ON sub.id = a.subject_id
      WHERE a.student_id=$1
      GROUP BY a.subject_id, COALESCE(sub.name, 'Daily Class Attendance')`, [sid]),
  ]);
  const raw = overallRes.rows[0] || {};
  const stat = {
    total: Number(raw.total) || 0,
    present: Number(raw.present) || 0,
    absent: Number(raw.absent) || 0,
    late: Number(raw.late) || 0,
    leave: Number(raw.leave) || 0,
  };
  stat.percentage = stat.total ? Math.round(((stat.present + stat.late * 0.5) / stat.total) * 100) : 0;
  stat.subject_breakdown = subRes.rows.map((r) => {
    const t = Number(r.total) || 0;
    const p = Number(r.present) || 0;
    const l = Number(r.late) || 0;
    return {
      subject_id: r.subject_id,
      subject_name: r.subject_name,
      total: t,
      present: p,
      percentage: t ? Math.round(((p + l * 0.5) / t) * 100) : 0,
    };
  });
  res.json(stat);
}));

// Get edit audit history for a specific attendance record
router.get('/:id/history', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('attendance', 'view'), asyncH(async (req, res) => {
  const exists = await query(
    `SELECT a.id, COALESCE(a.class_id, s.class_id) AS eff_class_id, a.subject_id
     FROM attendance a JOIN students s ON s.id = a.student_id WHERE a.id=$1`,
    [req.params.id]
  );
  if (!exists.rows.length) return res.status(404).json({ error: 'Attendance record not found' });
  if (req.user.role === 'teacher') {
    const row = exists.rows[0];
    const authz = await checkTeacherAuthorization(req.user.id, { classId: row.eff_class_id, subjectId: row.subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const r = await query(`
    SELECT al.*, u.full_name AS changed_by_name, u.role AS changed_by_role
    FROM attendance_audit_logs al
    LEFT JOIN users u ON u.id = al.changed_by
    WHERE al.attendance_id=$1
    ORDER BY al.changed_at DESC, al.id DESC
  `, [req.params.id]);
  res.json(r.rows);
}));

// Bulk mark attendance (daily OR subject-wise) with duplicate prevention & audit history
router.post('/mark', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('attendance', 'create'), asyncH(async (req, res) => {
  const { date, records, class_id, section_id, subject_id, prevent_duplicate } = req.body || {};
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ error: 'Valid date (YYYY-MM-DD) and non-empty records[] are required' });
  }

  const subjectIdVal = subject_id ? parseInt(subject_id, 10) : null;
  const subjectKey = subjectIdVal || 0;
  if (subjectIdVal) {
    const subOk = await query('SELECT id FROM subjects WHERE id=$1', [subjectIdVal]);
    if (!subOk.rows.length) return res.status(400).json({ error: 'Selected subject does not exist' });
  }

  const validRecords = [];
  for (const rec of records) {
    if (!rec.student_id || !rec.status) continue;
    if (!VALID_STATUSES.includes(rec.status)) {
      return res.status(400).json({ error: `Invalid attendance status "${rec.status}". Allowed: ${VALID_STATUSES.join(', ')}` });
    }
    validRecords.push(rec);
  }
  if (!validRecords.length) {
    return res.status(400).json({ error: 'No valid student attendance records provided' });
  }

  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: class_id || null, subjectId: subjectIdVal });
    if (!authz.allowed) {
      return res.status(403).json({ error: authz.reason });
    }
    if (!class_id && !authz.scope.classIds.size) {
      return res.status(403).json({ error: 'Access denied: you have no assigned classes.' });
    }
    const sIds = validRecords.map((r) => parseInt(r.student_id, 10)).filter((n) => Number.isInteger(n) && n > 0);
    if (sIds.length) {
      const stuClsRes = await query(
        `SELECT id, class_id FROM students WHERE id IN (${sIds.map((_, i) => `$${i + 1}`).join(',')})`,
        sIds
      );
      const unauthorized = stuClsRes.rows.find((st) => !st.class_id || !authz.scope.classIds.has(Number(st.class_id)));
      if (unauthorized) {
        return res.status(403).json({ error: 'Access denied: one or more students belong to an unassigned class.' });
      }
    }
  }

  // Strict duplicate prevention mode if requested
  if (prevent_duplicate) {
    const stuIds = validRecords.map((r) => r.student_id);
    const dupCheck = await query(
      `SELECT student_id FROM attendance WHERE date=$1 AND subject_key=$2 AND student_id IN (${stuIds.map((_, i) => `$${i + 3}`).join(',')})`,
      [date, subjectKey, ...stuIds]
    );
    if (dupCheck.rows.length) {
      return res.status(409).json({
        error: `Attendance is already marked for ${dupCheck.rows.length} student(s) on ${date}${subjectIdVal ? ' for this subject' : ''}.`,
      });
    }
  }

  const results = [];
  let inserted = 0;
  let updated = 0;

  for (const rec of validRecords) {
    const prevRes = await query(
      'SELECT id, status, remarks, date FROM attendance WHERE student_id=$1 AND date=$2 AND subject_key=$3',
      [rec.student_id, date, subjectKey]
    );
    const prev = prevRes.rows[0] || null;

    await query(`
      INSERT INTO attendance (student_id, class_id, section_id, subject_id, subject_key, date, status, remarks, marked_by, updated_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON DUPLICATE KEY UPDATE
        status=VALUES(status),
        remarks=VALUES(remarks),
        updated_by=VALUES(updated_by),
        class_id=COALESCE(VALUES(class_id), class_id),
        section_id=COALESCE(VALUES(section_id), section_id)`,
      [
        rec.student_id,
        class_id || null,
        section_id || null,
        subjectIdVal,
        subjectKey,
        date,
        rec.status,
        rec.remarks || null,
        req.user.id,
        req.user.id,
      ]
    );

    const row = (await query('SELECT * FROM attendance WHERE student_id=$1 AND date=$2 AND subject_key=$3', [rec.student_id, date, subjectKey])).rows[0];
    if (row) results.push(row);

    if (!prev) {
      inserted++;
    } else {
      updated++;
      if (prev.status !== rec.status || (prev.remarks || '') !== (rec.remarks || '')) {
        await query(
          `INSERT INTO attendance_audit_logs (attendance_id, student_id, changed_by, old_status, new_status, old_remarks, new_remarks, old_date, new_date, reason)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [row.id, rec.student_id, req.user.id, prev.status, rec.status, prev.remarks, rec.remarks || null, prev.date, date, 'Bulk attendance update']
        );
      }
    }
  }

  await logAudit(req, {
    action: 'mark_attendance',
    module: 'attendance',
    entityType: 'class',
    entityId: class_id || null,
    description: `Marked attendance (${inserted} new, ${updated} updated) for ${results.length} students on ${date}${subjectIdVal ? ` (Subject #${subjectIdVal})` : ''}`,
  });

  res.json({ count: results.length, inserted, updated, records: results });
}));

// Update single attendance record with audit trail & duplicate guard
router.put('/:id', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('attendance', 'edit'), asyncH(async (req, res) => {
  const { status, remarks, date, reason } = req.body || {};
  if (status && !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
  }
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    return res.status(400).json({ error: 'Date must be in YYYY-MM-DD format' });
  }

  const prevRes = await query(
    'SELECT a.*, s.class_id AS student_class_id FROM attendance a JOIN students s ON s.id = a.student_id WHERE a.id=$1',
    [req.params.id]
  );
  if (!prevRes.rows.length) return res.status(404).json({ error: 'Attendance record not found' });
  const prev = prevRes.rows[0];
  if (req.user.role === 'teacher') {
    const authz = await checkTeacherAuthorization(req.user.id, {
      classId: prev.class_id || prev.student_class_id,
      subjectId: prev.subject_id,
    });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const nextStatus = status || prev.status;
  const nextRemarks = remarks !== undefined ? (remarks || null) : prev.remarks;
  const nextDate = date || prev.date;

  try {
    await query(
      `UPDATE attendance SET status=$1, remarks=$2, date=$3, updated_by=$4 WHERE id=$5`,
      [nextStatus, nextRemarks, nextDate, req.user.id, req.params.id]
    );
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Another attendance record already exists for this student on that date/subject' });
    }
    throw e;
  }

  await query(
    `INSERT INTO attendance_audit_logs (attendance_id, student_id, changed_by, old_status, new_status, old_remarks, new_remarks, old_date, new_date, reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [prev.id, prev.student_id, req.user.id, prev.status, nextStatus, prev.remarks, nextRemarks, prev.date, nextDate, reason || 'Manual record edit']
  );

  await logAudit(req, {
    action: 'update',
    module: 'attendance',
    entityType: 'attendance',
    entityId: prev.id,
    description: `Edited attendance #${prev.id}: ${prev.status} -> ${nextStatus} (${nextDate})`,
  });

  const r = await query('SELECT * FROM attendance WHERE id=$1', [req.params.id]);
  res.json(r.rows[0]);
}));

// Delete an attendance record (Admin only)
router.delete('/:id', authRequired, requireRoles('admin'), requirePermission('attendance', 'delete'), asyncH(async (req, res) => {
  const del = await query('DELETE FROM attendance WHERE id=$1', [req.params.id]);
  if (!del.rowCount) return res.status(404).json({ error: 'Attendance record not found' });
  await logAudit(req, {
    action: 'delete',
    module: 'attendance',
    entityType: 'attendance',
    entityId: req.params.id,
    description: `Deleted attendance record #${req.params.id}`,
  });
  res.json({ success: true, id: req.params.id });
}));

module.exports = router;
