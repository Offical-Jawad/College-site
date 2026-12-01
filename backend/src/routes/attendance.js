const express = require('express');
const { query } = require('../db/pool');
const { authRequired, requireRoles } = require('../middleware/auth');
const { asyncH } = require('../utils/helpers');
const router = express.Router();

// List attendance with full student, class, semester, section & marker details
router.get('/', authRequired, asyncH(async (req, res) => {
  const { class_id, section_id, semester, status, date, search, student_id, from, to } = req.query;
  const conds = [];
  const params = [];

  if (req.user.role === 'student') {
    const s = await query('SELECT id FROM students WHERE user_id=$1', [req.user.id]);
    if (!s.rows.length) return res.json([]);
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
  if (semester) {
    params.push(semester);
    conds.push(`(s.semester=$${params.length} OR c.semester=$${params.length})`);
  }
  if (status) {
    params.push(status);
    conds.push(`a.status=$${params.length}`);
  }
  if (date) {
    params.push(date);
    conds.push(`a.date=$${params.length}`);
  }
  if (from) {
    params.push(from);
    conds.push(`a.date>=$${params.length}`);
  }
  if (to) {
    params.push(to);
    conds.push(`a.date<=$${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conds.push(`(LOWER(u.full_name) LIKE LOWER($${params.length}) OR LOWER(s.roll_number) LIKE LOWER($${params.length}))`);
  }

  const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
  const r = await query(`
    SELECT a.id, a.student_id, a.class_id, a.section_id, a.date, a.status, a.remarks, a.marked_by, a.created_at,
           u.full_name AS student_name,
           s.roll_number,
           COALESCE(s.semester, c.semester) AS semester,
           c.name AS class_name,
           sec.name AS section_name,
           marker.full_name AS marked_by_name
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    JOIN users u ON u.id = s.user_id
    LEFT JOIN classes c ON c.id = COALESCE(a.class_id, s.class_id)
    LEFT JOIN sections sec ON sec.id = COALESCE(a.section_id, s.section_id)
    LEFT JOIN users marker ON marker.id = a.marked_by
    ${where}
    ORDER BY a.date DESC, c.name, s.roll_number LIMIT 3000`, params);

  res.json(r.rows);
}));

// Bulk mark attendance: { date, records: [{student_id, status, remarks}], class_id, section_id }
router.post('/mark', authRequired, requireRoles('admin', 'teacher', 'staff'), asyncH(async (req, res) => {
  const { date, records, class_id, section_id } = req.body;
  if (!date || !Array.isArray(records)) return res.status(400).json({ error: 'date and records[] required' });
  const results = [];
  for (const rec of records) {
    if (!rec.student_id || !rec.status) continue;
    await query(`
      INSERT INTO attendance (student_id, class_id, section_id, date, status, remarks, marked_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON DUPLICATE KEY UPDATE
        status=VALUES(status),
        remarks=VALUES(remarks),
        marked_by=VALUES(marked_by),
        class_id=COALESCE(VALUES(class_id), class_id),
        section_id=COALESCE(VALUES(section_id), section_id)`,
      [rec.student_id, class_id || null, section_id || null, date, rec.status, rec.remarks || null, req.user.id]);
    const row = await query('SELECT * FROM attendance WHERE student_id=$1 AND date=$2', [rec.student_id, date]);
    if (row.rows[0]) results.push(row.rows[0]);
  }
  res.json({ count: results.length, records: results });
}));

// Update an attendance record
router.put('/:id', authRequired, requireRoles('admin', 'teacher', 'staff'), asyncH(async (req, res) => {
  const { status, remarks, date } = req.body;
  const updates = [];
  const params = [];
  if (status) {
    params.push(status);
    updates.push(`status=$${params.length}`);
  }
  if (remarks !== undefined) {
    params.push(remarks);
    updates.push(`remarks=$${params.length}`);
  }
  if (date) {
    params.push(date);
    updates.push(`date=$${params.length}`);
  }
  if (!updates.length) return res.status(400).json({ error: 'No fields to update' });
  params.push(req.params.id);
  const up = await query(`UPDATE attendance SET ${updates.join(', ')} WHERE id=$${params.length}`, params);
  if (!up.rowCount) return res.status(404).json({ error: 'Attendance record not found' });
  const r = await query('SELECT * FROM attendance WHERE id=$1', [req.params.id]);
  res.json(r.rows[0]);
}));

// Delete an attendance record
router.delete('/:id', authRequired, requireRoles('admin', 'staff'), asyncH(async (req, res) => {
  const del = await query('DELETE FROM attendance WHERE id=$1', [req.params.id]);
  if (!del.rowCount) return res.status(404).json({ error: 'Attendance record not found' });
  res.json({ success: true, id: req.params.id });
}));

// Attendance stats for a student
router.get('/stats/:student_id', authRequired, asyncH(async (req, res) => {
  const sid = req.params.student_id;
  if (req.user.role === 'student') {
    const s = await query('SELECT id FROM students WHERE user_id=$1', [req.user.id]);
    if (!s.rows.length || s.rows[0].id != sid) return res.status(403).json({ error: 'Forbidden' });
  }
  const r = await query(`
    SELECT
      COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN status='present' THEN 1 ELSE 0 END), 0) AS present,
      COALESCE(SUM(CASE WHEN status='absent' THEN 1 ELSE 0 END), 0) AS absent,
      COALESCE(SUM(CASE WHEN status='late' THEN 1 ELSE 0 END), 0) AS late,
      COALESCE(SUM(CASE WHEN status='leave' THEN 1 ELSE 0 END), 0) AS \`leave\`
    FROM attendance WHERE student_id=$1`, [sid]);
  const raw = r.rows[0] || {};
  const stat = {
    total: Number(raw.total) || 0,
    present: Number(raw.present) || 0,
    absent: Number(raw.absent) || 0,
    late: Number(raw.late) || 0,
    leave: Number(raw.leave) || 0,
  };
  stat.percentage = stat.total ? Math.round(((stat.present + stat.late * 0.5) / stat.total) * 100) : 0;
  res.json(stat);
}));

module.exports = router;
