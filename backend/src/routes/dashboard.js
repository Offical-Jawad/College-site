const express = require('express');
const { query } = require('../db/pool');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../utils/helpers');
const router = express.Router();

router.get('/stats', authRequired, asyncH(async (req, res) => {
  const role = req.user.role;
  if (role === 'admin' || role === 'staff') {
    const [students, teachers, classes, sections, todayAttendance, notices] = await Promise.all([
      query(`SELECT COUNT(*) AS n FROM students`),
      query(`SELECT COUNT(*) AS n FROM teachers`),
      query(`SELECT COUNT(*) AS n FROM classes`),
      query(`SELECT COUNT(*) AS n FROM sections`),
      query(`SELECT COUNT(*) AS n FROM attendance WHERE date = CURDATE()`),
      query(`SELECT COUNT(*) AS n FROM notices`),
    ]);
    // Attendance trend last 7 days
    const trend = await query(`
      SELECT date,
             COALESCE(SUM(CASE WHEN status='present' THEN 1 ELSE 0 END), 0) AS present,
             COALESCE(SUM(CASE WHEN status='absent' THEN 1 ELSE 0 END), 0) AS absent,
             COALESCE(SUM(CASE WHEN status='late' THEN 1 ELSE 0 END), 0) AS late
      FROM attendance
      WHERE date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
      GROUP BY date
      ORDER BY date`);
    const recentNotices = await query(`SELECT id, title, priority, created_at FROM notices ORDER BY created_at DESC LIMIT 5`);
    res.json({
      college_name: 'Govt. Graduate College of Commerce Kamoke',
      total_students: Number(students.rows[0].n) || 0,
      total_teachers: Number(teachers.rows[0].n) || 0,
      total_classes: Number(classes.rows[0].n) || 0,
      total_sections: Number(sections.rows[0].n) || 0,
      today_attendance: Number(todayAttendance.rows[0].n) || 0,
      total_notices: Number(notices.rows[0].n) || 0,
      attendance_trend: trend.rows.map((t) => ({
        date: t.date,
        present: Number(t.present) || 0,
        absent: Number(t.absent) || 0,
        late: Number(t.late) || 0,
      })),
      recent_notices: recentNotices.rows,
    });
  } else if (role === 'teacher') {
    const [classes, students, notices] = await Promise.all([
      query(`SELECT COUNT(*) AS n FROM classes WHERE class_teacher_id=$1`, [req.user.id]),
      query(`SELECT COUNT(*) AS n FROM students s WHERE s.class_id IN (SELECT id FROM classes WHERE class_teacher_id=$1)`, [req.user.id]),
      query(`SELECT COUNT(*) AS n FROM notices WHERE created_by=$1`, [req.user.id]),
    ]);
    res.json({
      college_name: 'Govt. Graduate College of Commerce Kamoke',
      my_classes: Number(classes.rows[0].n) || 0,
      my_students: Number(students.rows[0].n) || 0,
      my_notices: Number(notices.rows[0].n) || 0,
    });
  } else {
    // student
    const s = await query('SELECT id FROM students WHERE user_id=$1', [req.user.id]);
    if (!s.rows.length) return res.json({ college_name: 'Govt. Graduate College of Commerce Kamoke' });
    const sid = s.rows[0].id;
    const [att, notices] = await Promise.all([
      query(`SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status='present' THEN 1 ELSE 0 END), 0) AS present FROM attendance WHERE student_id=$1`, [sid]),
      query(`SELECT COUNT(*) AS n FROM notices`),
    ]);
    const total = Number(att.rows[0].total) || 0;
    const present = Number(att.rows[0].present) || 0;
    res.json({
      college_name: 'Govt. Graduate College of Commerce Kamoke',
      attendance_percentage: total ? Math.round((present / total) * 100) : 0,
      attendance_total: total,
      total_notices: Number(notices.rows[0].n) || 0,
    });
  }
}));

module.exports = router;
