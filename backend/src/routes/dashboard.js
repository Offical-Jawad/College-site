const express = require('express');
const { query } = require('../db/pool');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../utils/helpers');
const router = express.Router();

const COLLEGE_NAME = 'Govt. Graduate College of Commerce Kamoke';

function resolveDateRange(reqQuery, todayStr) {
  const range = (reqQuery.range || '7d').toLowerCase();
  const hasExplicitTo = /^\d{4}-\d{2}-\d{2}$/.test(reqQuery.to || '');
  let to = hasExplicitTo ? reqQuery.to : (range === 'all' ? '' : todayStr);
  let from = /^\d{4}-\d{2}-\d{2}$/.test(reqQuery.from || '') ? reqQuery.from : '';

  if (!from) {
    const base = new Date(`${(to || todayStr)}T00:00:00Z`);
    if (range === 'today') {
      from = to || todayStr;
    } else if (range === '14d') {
      base.setUTCDate(base.getUTCDate() - 13);
      from = base.toISOString().slice(0, 10);
    } else if (range === '30d') {
      base.setUTCDate(base.getUTCDate() - 29);
      from = base.toISOString().slice(0, 10);
    } else if (range === 'all') {
      from = '';
    } else {
      // default 7d
      base.setUTCDate(base.getUTCDate() - 6);
      from = base.toISOString().slice(0, 10);
    }
  }
  return { range, from, to };
}

router.get('/stats', authRequired, asyncH(async (req, res) => {
  const role = req.user.role;
  const now = new Date();
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(now);
  const todayDay = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Karachi' }).format(now);

  if (role === 'admin' || role === 'staff') {
    const { range, from, to } = resolveDateRange(req.query, todayStr);
    const parsedCid = req.query.class_id ? parseInt(req.query.class_id, 10) : null;
    const filterClassId = Number.isInteger(parsedCid) && parsedCid > 0 ? parsedCid : null;

    // Build dynamic WHERE for range attendance & trend
    const attConds = [];
    const attParams = [];
    if (from) {
      attParams.push(from);
      attConds.push(`a.date >= $${attParams.length}`);
    }
    if (to) {
      attParams.push(to);
      attConds.push(`a.date <= $${attParams.length}`);
    }
    if (filterClassId) {
      attParams.push(filterClassId);
      attConds.push(`COALESCE(a.class_id, s.class_id) = $${attParams.length}`);
    }
    const attWhere = attConds.length ? `WHERE ${attConds.join(' AND ')}` : '';

    const todayConds = [`a.date = $1`];
    const todayParams = [todayStr];
    if (filterClassId) {
      todayParams.push(filterClassId);
      todayConds.push(`COALESCE(a.class_id, s.class_id) = $${todayParams.length}`);
    }

    const [
      studentsStats,
      teachersRes,
      staffRes,
      adminsRes,
      classesRes,
      sectionsRes,
      subjectsRes,
      ttAllRes,
      todayAttRows,
      rangeAttRes,
      trendRes,
      noticesCountRes,
      recentNoticesRes,
      clsRowsRes,
      stuByClsRes,
      subByClsRes,
      ttByClsRes,
      teacherUsersRes,
      admissionsStatsRes,
      recentAdmissionsRes,
      feeInvStatsRes,
      feePayTotalRes,
      monthlyFeeRes,
      upcomingExamsRes,
      examCountsRes,
      recentStudentsRes,
      auditLogsRes,
      recentAttBatchesRes,
    ] = await Promise.all([
      query(`
        SELECT COUNT(*) AS total,
               COALESCE(SUM(CASE WHEN u.is_active = 1 THEN 1 ELSE 0 END), 0) AS active
        FROM students s
        JOIN users u ON u.id = s.user_id
      `),
      query(`SELECT COUNT(*) AS n FROM teachers`),
      query(`SELECT COUNT(*) AS n FROM users WHERE role='staff'`),
      query(`SELECT COUNT(*) AS n FROM users WHERE role='admin'`),
      query(`SELECT COUNT(*) AS n FROM classes`),
      query(`SELECT COUNT(*) AS n FROM sections`),
      query(`SELECT COUNT(*) AS n FROM subjects`),
      query(`
        SELECT t.id, t.class_id, t.day_of_week, t.period, t.start_time, t.end_time, t.teacher_id, t.room,
               sub.name AS subject_name, u.full_name AS teacher_name,
               c.name AS class_name, c.semester AS class_semester
        FROM timetable t
        LEFT JOIN subjects sub ON sub.id = t.subject_id
        LEFT JOIN users u ON u.id = t.teacher_id
        LEFT JOIN classes c ON c.id = t.class_id
        ORDER BY c.id, t.period
      `),
      query(`
        SELECT COALESCE(a.class_id, s.class_id) AS class_id, a.status
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        WHERE ${todayConds.join(' AND ')}
      `, todayParams),
      query(`
        SELECT COUNT(*) AS total,
               COALESCE(SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END), 0) AS present,
               COALESCE(SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END), 0) AS absent,
               COALESCE(SUM(CASE WHEN a.status='late' THEN 1 ELSE 0 END), 0) AS late,
               COALESCE(SUM(CASE WHEN a.status='leave' THEN 1 ELSE 0 END), 0) AS \`leave\`
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        ${attWhere}
      `, attParams),
      query(`
        SELECT DATE_FORMAT(a.date, '%Y-%m-%d') AS date,
               COALESCE(SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END), 0) AS present,
               COALESCE(SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END), 0) AS absent,
               COALESCE(SUM(CASE WHEN a.status='late' THEN 1 ELSE 0 END), 0) AS late,
               COALESCE(SUM(CASE WHEN a.status='leave' THEN 1 ELSE 0 END), 0) AS \`leave\`
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        ${attWhere}
        GROUP BY DATE_FORMAT(a.date, '%Y-%m-%d')
        ORDER BY date ASC
        LIMIT 60
      `, attParams),
      query(`SELECT COUNT(*) AS n FROM notices`),
      query(`
        SELECT n.id, n.title, n.description, n.priority, n.target_role, n.created_at,
               u.full_name AS author_name
        FROM notices n
        LEFT JOIN users u ON u.id = n.created_by
        ORDER BY n.created_at DESC
        LIMIT 5
      `),
      query(`SELECT id, name, semester, academic_year FROM classes ORDER BY id`),
      query(`SELECT class_id, COUNT(*) AS cnt FROM students WHERE class_id IS NOT NULL GROUP BY class_id`),
      query(`SELECT class_id, COUNT(*) AS cnt FROM subjects WHERE class_id IS NOT NULL GROUP BY class_id`),
      query(`SELECT class_id, COUNT(*) AS cnt FROM timetable GROUP BY class_id`),
      query(`SELECT id, full_name, email FROM users WHERE role='teacher' AND is_active=TRUE ORDER BY full_name`),
      query(`
        SELECT COUNT(*) AS total,
               COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END), 0) AS pending,
               COALESCE(SUM(CASE WHEN status='under_review' THEN 1 ELSE 0 END), 0) AS under_review,
               COALESCE(SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END), 0) AS approved,
               COALESCE(SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END), 0) AS rejected
        FROM admissions
      `),
      query(`
        SELECT id, applicant_name, email, phone, program_applied, semester_applied, status, created_at
        FROM admissions
        ORDER BY created_at DESC
        LIMIT 5
      `),
      query(`
        SELECT COUNT(*) AS total_invoices,
               COALESCE(SUM(GREATEST(total_amount - discount_amount, 0)), 0) AS total_billed,
               COALESCE(SUM(paid_amount), 0) AS total_paid_invoices,
               COALESCE(SUM(GREATEST((total_amount - discount_amount) - paid_amount, 0)), 0) AS total_pending,
               COALESCE(SUM(CASE WHEN status='overdue' THEN 1 ELSE 0 END), 0) AS overdue_count,
               COALESCE(SUM(CASE WHEN status='unpaid' THEN 1 ELSE 0 END), 0) AS unpaid_count,
               COALESCE(SUM(CASE WHEN status='partial' THEN 1 ELSE 0 END), 0) AS partial_count,
               COALESCE(SUM(CASE WHEN status='paid' THEN 1 ELSE 0 END), 0) AS paid_count
        FROM fee_invoices
      `),
      query(`SELECT COALESCE(SUM(amount), 0) AS total_collected FROM fee_payments`),
      query(`
        SELECT DATE_FORMAT(payment_date, '%Y-%m') AS month,
               COALESCE(SUM(amount), 0) AS collected,
               COUNT(*) AS payments_count
        FROM fee_payments
        GROUP BY DATE_FORMAT(payment_date, '%Y-%m')
        ORDER BY month DESC
        LIMIT 6
      `),
      query(`
        SELECT e.id, e.title, e.exam_type, e.academic_year, e.semester, e.start_date, e.end_date, e.status,
               COUNT(es.id) AS papers_count
        FROM exams e
        LEFT JOIN exam_schedules es ON es.exam_id = e.id
        WHERE e.status IN ('upcoming', 'ongoing') OR e.start_date >= $1
        GROUP BY e.id, e.title, e.exam_type, e.academic_year, e.semester, e.start_date, e.end_date, e.status
        ORDER BY e.start_date ASC
        LIMIT 6
      `, [todayStr]),
      query(`
        SELECT COUNT(*) AS total,
               COALESCE(SUM(CASE WHEN status='upcoming' OR (status!='completed' AND status!='published' AND start_date >= $1) THEN 1 ELSE 0 END), 0) AS upcoming,
               COALESCE(SUM(CASE WHEN status='ongoing' THEN 1 ELSE 0 END), 0) AS ongoing
        FROM exams
      `, [todayStr]),
      query(`
        SELECT s.id, s.roll_number, u.full_name, u.email, u.is_active, u.created_at,
               c.name AS class_name, COALESCE(s.semester, c.semester) AS semester,
               sec.name AS section_name
        FROM students s
        JOIN users u ON u.id = s.user_id
        LEFT JOIN classes c ON c.id = s.class_id
        LEFT JOIN sections sec ON sec.id = s.section_id
        ORDER BY s.id DESC
        LIMIT 6
      `),
      query(`
        SELECT id, user_name, user_role, action, module, entity_type, entity_id, description, created_at
        FROM audit_logs
        ORDER BY created_at DESC
        LIMIT 12
      `),
      query(`
        SELECT DATE_FORMAT(a.date, '%Y-%m-%d') AS att_date,
               COALESCE(c.name, 'General') AS class_name,
               COALESCE(c.semester, '') AS class_semester,
               COUNT(*) AS marked_count,
               MAX(a.created_at) AS created_at,
               MAX(m.full_name) AS marker_name
        FROM attendance a
        LEFT JOIN classes c ON c.id = a.class_id
        LEFT JOIN users m ON m.id = a.marked_by
        GROUP BY DATE_FORMAT(a.date, '%Y-%m-%d'), c.id, c.name, c.semester
        ORDER BY created_at DESC
        LIMIT 6
      `),
    ]);

    const stuMap = Object.fromEntries(stuByClsRes.rows.map((r) => [r.class_id, Number(r.cnt)]));
    const subMap = Object.fromEntries(subByClsRes.rows.map((r) => [r.class_id, Number(r.cnt)]));
    const ttMap = Object.fromEntries(ttByClsRes.rows.map((r) => [r.class_id, Number(r.cnt)]));

    const todayAttByCls = {};
    let todayPresent = 0;
    let todayAbsent = 0;
    let todayLate = 0;
    let todayLeave = 0;
    for (const a of todayAttRows.rows) {
      if (a.status === 'present') todayPresent++;
      else if (a.status === 'absent') todayAbsent++;
      else if (a.status === 'late') todayLate++;
      else if (a.status === 'leave') todayLeave++;
      if (a.class_id) {
        if (!todayAttByCls[a.class_id]) todayAttByCls[a.class_id] = { total: 0, present: 0 };
        todayAttByCls[a.class_id].total++;
        if (a.status === 'present') todayAttByCls[a.class_id].present++;
      }
    }

    const programBreakdown = clsRowsRes.rows.map((c) => ({
      id: c.id,
      name: c.name,
      semester: c.semester,
      academic_year: c.academic_year,
      student_count: stuMap[c.id] || 0,
      subject_count: subMap[c.id] || 0,
      lecture_count: ttMap[c.id] || 0,
      today_marked: todayAttByCls[c.id]?.total || 0,
      today_present: todayAttByCls[c.id]?.present || 0,
    }));

    // Program-level rollup for Recharts bar/pie visualization
    const programRollupMap = {};
    for (const c of programBreakdown) {
      if (!programRollupMap[c.name]) {
        programRollupMap[c.name] = { program: c.name, students: 0, classes: 0, subjects: 0, lectures: 0, today_present: 0, today_marked: 0 };
      }
      programRollupMap[c.name].students += c.student_count;
      programRollupMap[c.name].classes += 1;
      programRollupMap[c.name].subjects += c.subject_count;
      programRollupMap[c.name].lectures += c.lecture_count;
      programRollupMap[c.name].today_present += c.today_present;
      programRollupMap[c.name].today_marked += c.today_marked;
    }
    const programChartData = Object.values(programRollupMap);

    const todayLectures = ttAllRes.rows.filter(
      (r) => r.day_of_week === todayDay && (!filterClassId || Number(r.class_id) === filterClassId)
    );

    const workloadMap = {};
    for (const u of teacherUsersRes.rows) {
      workloadMap[u.id] = { id: u.id, full_name: u.full_name, email: u.email, lectures: 0, subjects: new Set(), classes: new Set() };
    }
    for (const r of ttAllRes.rows) {
      if (!r.teacher_id || !workloadMap[r.teacher_id]) continue;
      const w = workloadMap[r.teacher_id];
      w.lectures++;
      if (r.subject_name) w.subjects.add(r.subject_name);
      if (r.class_name) w.classes.add(r.class_semester ? `${r.class_name} (${r.class_semester})` : r.class_name);
    }
    const facultyWorkload = Object.values(workloadMap)
      .map((w) => ({
        id: w.id,
        full_name: w.full_name,
        email: w.email,
        lectures: w.lectures,
        subjects: Array.from(w.subjects),
        classes_count: w.classes.size,
      }))
      .sort((a, b) => b.lectures - a.lectures);

    const todayTotal = todayAttRows.rows.length;
    const todayRate = todayTotal ? Math.round(((todayPresent + todayLate * 0.5) / todayTotal) * 100) : 0;

    const rAtt = rangeAttRes.rows[0] || {};
    const rangeTotal = Number(rAtt.total) || 0;
    const rangePresent = Number(rAtt.present) || 0;
    const rangeAbsent = Number(rAtt.absent) || 0;
    const rangeLate = Number(rAtt.late) || 0;
    const rangeLeave = Number(rAtt.leave) || 0;
    const rangeRate = rangeTotal ? Math.round(((rangePresent + rangeLate * 0.5) / rangeTotal) * 100) : 0;

    const adm = admissionsStatsRes.rows[0] || {};
    const feeInv = feeInvStatsRes.rows[0] || {};
    const feeCollected = Number(feePayTotalRes.rows[0]?.total_collected) || Number(feeInv.total_paid_invoices) || 0;
    const examCnt = examCountsRes.rows[0] || {};

    // Build unified real MySQL recent activities timeline (deduplicated against audit_logs)
    const recentActivities = [];
    const loggedNoticeIds = new Set();
    for (const log of auditLogsRes.rows) {
      if (log.module === 'notices' && log.entity_id) loggedNoticeIds.add(String(log.entity_id));
      recentActivities.push({
        id: `audit-${log.id}`,
        type: log.module || 'system',
        action: log.action,
        title: log.description,
        actor: log.user_name || 'System',
        role: log.user_role || '',
        created_at: log.created_at,
      });
    }
    if (recentActivities.length < 10) {
      for (const b of recentAttBatchesRes.rows) {
        recentActivities.push({
          id: `att-${b.att_date}-${b.class_name}-${b.class_semester}`,
          type: 'attendance',
          action: 'marked',
          title: `Attendance marked for ${b.class_name}${b.class_semester ? ` (${b.class_semester})` : ''} — ${b.marked_count} students`,
          actor: b.marker_name || 'Faculty/Admin',
          role: 'attendance',
          created_at: b.created_at,
        });
      }
      for (const n of recentNoticesRes.rows) {
        if (loggedNoticeIds.has(String(n.id))) continue;
        recentActivities.push({
          id: `notice-${n.id}`,
          type: 'notices',
          action: 'published',
          title: `Notice published: ${n.title}`,
          actor: n.author_name || 'Admin',
          role: 'notice',
          created_at: n.created_at,
        });
      }
      for (const s of recentStudentsRes.rows.slice(0, 4)) {
        recentActivities.push({
          id: `stu-${s.id}`,
          type: 'students',
          action: 'enrolled',
          title: `Student enrolled: ${s.full_name} (${s.roll_number}) in ${s.class_name || 'Program'}`,
          actor: 'Admissions',
          role: 'student',
          created_at: s.created_at,
        });
      }
      for (const ad of recentAdmissionsRes.rows.slice(0, 3)) {
        recentActivities.push({
          id: `adm-${ad.id}`,
          type: 'admissions',
          action: ad.status,
          title: `Admission ${ad.status}: ${ad.applicant_name} (${ad.program_applied})`,
          actor: 'Admissions',
          role: 'admission',
          created_at: ad.created_at,
        });
      }
    }
    recentActivities.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    const stuRow = studentsStats.rows[0] || {};

    return res.json({
      college_name: COLLEGE_NAME,
      today_day: todayDay,
      today_date: todayStr,
      filters: { range, from, to, class_id: filterClassId },

      // Core counts
      total_students: Number(stuRow.total) || 0,
      active_students: Number(stuRow.active) || 0,
      total_teachers: Number(teachersRes.rows[0]?.n) || 0,
      total_staff: Number(staffRes.rows[0]?.n) || 0,
      total_admins: Number(adminsRes.rows[0]?.n) || 0,
      total_classes: Number(classesRes.rows[0]?.n) || 0,
      total_sections: Number(sectionsRes.rows[0]?.n) || 0,
      total_subjects: Number(subjectsRes.rows[0]?.n) || 0,
      total_lectures: ttAllRes.rows.length,
      total_notices: Number(noticesCountRes.rows[0]?.n) || 0,

      // Today attendance
      today_attendance: todayTotal,
      today_present: todayPresent,
      today_absent: todayAbsent,
      today_late: todayLate,
      today_leave: todayLeave,
      today_attendance_rate: todayRate,

      // Filtered range attendance
      range_attendance: {
        from,
        to,
        total: rangeTotal,
        present: rangePresent,
        absent: rangeAbsent,
        late: rangeLate,
        leave: rangeLeave,
        rate: rangeRate,
      },

      attendance_trend: trendRes.rows.map((t) => ({
        date: t.date,
        present: Number(t.present) || 0,
        absent: Number(t.absent) || 0,
        late: Number(t.late) || 0,
        leave: Number(t.leave) || 0,
      })),

      // Admissions
      admissions: {
        total: Number(adm.total) || 0,
        pending: Number(adm.pending) || 0,
        under_review: Number(adm.under_review) || 0,
        approved: Number(adm.approved) || 0,
        rejected: Number(adm.rejected) || 0,
      },
      recent_admissions: recentAdmissionsRes.rows,

      // Fees
      fees: {
        total_invoices: Number(feeInv.total_invoices) || 0,
        total_billed: Number(feeInv.total_billed) || 0,
        total_collected: feeCollected,
        total_pending: Number(feeInv.total_pending) || 0,
        overdue_count: Number(feeInv.overdue_count) || 0,
        unpaid_count: Number(feeInv.unpaid_count) || 0,
        partial_count: Number(feeInv.partial_count) || 0,
        paid_count: Number(feeInv.paid_count) || 0,
      },
      monthly_fee_collections: [...monthlyFeeRes.rows].reverse().map((m) => ({
        month: m.month,
        collected: Number(m.collected) || 0,
        payments_count: Number(m.payments_count) || 0,
      })),

      // Examinations
      examinations: {
        total: Number(examCnt.total) || 0,
        upcoming_count: Number(examCnt.upcoming) || 0,
        ongoing_count: Number(examCnt.ongoing) || 0,
      },
      upcoming_exams: upcomingExamsRes.rows.map((ex) => ({
        ...ex,
        papers_count: Number(ex.papers_count) || 0,
      })),

      // Lists & breakdowns
      recent_students: recentStudentsRes.rows,
      recent_notices: recentNoticesRes.rows,
      recent_activities: recentActivities.slice(0, 10),
      program_breakdown: programBreakdown,
      program_chart_data: programChartData,
      today_lectures: todayLectures,
      faculty_workload: facultyWorkload,
    });
  }

  if (role === 'teacher') {
    const [assignedCls, ttRes, notices, upcomingExamsRes, pendingAssignRes] = await Promise.all([
      query(`SELECT id, name, semester, academic_year, room FROM classes WHERE class_teacher_id=$1`, [req.user.id]),
      query(`
        SELECT t.id, t.class_id, t.day_of_week, t.period, t.start_time, t.end_time, t.room,
               sub.name AS subject_name, sub.code AS subject_code,
               c.name AS class_name, c.semester AS class_semester, c.academic_year, c.room AS class_room
        FROM timetable t
        LEFT JOIN subjects sub ON sub.id = t.subject_id
        LEFT JOIN classes c ON c.id = t.class_id
        WHERE t.teacher_id=$1
        ORDER BY CASE t.day_of_week WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7 END, t.period
      `, [req.user.id]),
      query(`SELECT COUNT(*) AS n FROM notices WHERE created_by=$1`, [req.user.id]),
      query(`
        SELECT id, title, exam_type, semester, start_date, status
        FROM exams
        WHERE status IN ('upcoming','ongoing') OR start_date >= $1
        ORDER BY start_date ASC LIMIT 5
      `, [todayStr]),
      query(`
        SELECT COUNT(*) AS pending_count,
               MAX(a.title) AS latest_title
        FROM assignment_submissions s
        JOIN assignments a ON a.id = s.assignment_id
        WHERE a.teacher_id=$1 AND (s.marks_obtained IS NULL OR s.status IN ('submitted','late'))
      `, [req.user.id]).catch(() => ({ rows: [{ pending_count: 0, latest_title: null }] })),
    ]);

    const classMap = new Map();
    for (const c of assignedCls.rows) {
      classMap.set(c.id, {
        id: c.id,
        name: c.name,
        semester: c.semester,
        academic_year: c.academic_year,
        room: c.room || '—',
        subjects: new Set(),
        codes: new Set(),
      });
    }
    for (const row of ttRes.rows) {
      if (!row.class_id) continue;
      if (!classMap.has(row.class_id)) {
        classMap.set(row.class_id, {
          id: row.class_id,
          name: row.class_name || 'Class',
          semester: row.class_semester || '',
          academic_year: row.academic_year || '',
          room: row.room || row.class_room || '—',
          subjects: new Set(),
          codes: new Set(),
        });
      }
      const entry = classMap.get(row.class_id);
      if (row.subject_name) entry.subjects.add(row.subject_name);
      if (row.subject_code) entry.codes.add(row.subject_code);
      if (row.room && entry.room === '—') entry.room = row.room;
    }

    const ids = Array.from(classMap.keys());
    let studentCount = 0;
    let classAttendanceAvg = 0;
    let myClassCards = [];
    let studentPerformance = [];

    if (ids.length > 0) {
      const placeholders = ids.map((_, idx) => `$${idx + 1}`).join(',');
      const [stByClsRes, attByClsRes, stuPerfRes] = await Promise.all([
        query(`SELECT class_id, COUNT(*) AS cnt FROM students WHERE class_id IN (${placeholders}) GROUP BY class_id`, ids),
        query(`
          SELECT COALESCE(a.class_id, s.class_id) AS class_id,
                 COUNT(*) AS total,
                 COALESCE(SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END), 0) AS attended
          FROM attendance a
          JOIN students s ON s.id = a.student_id
          WHERE COALESCE(a.class_id, s.class_id) IN (${placeholders})
          GROUP BY COALESCE(a.class_id, s.class_id)
        `, ids),
        query(`
          SELECT s.id, s.roll_number, COALESCE(s.full_name, u.full_name) AS full_name,
                 c.name AS class_name, c.semester AS class_semester,
                 (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id) AS att_total,
                 (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id AND a.status IN ('present','late')) AS att_present,
                 (SELECT AVG(asub.marks_obtained) FROM assignment_submissions asub WHERE asub.student_id = s.id AND asub.marks_obtained IS NOT NULL) AS assign_avg,
                 (SELECT AVG(em.obtained_marks) FROM exam_marks em WHERE em.student_id = s.id AND em.is_absent = 0 AND em.obtained_marks IS NOT NULL) AS exam_avg
          FROM students s
          JOIN users u ON u.id = s.user_id
          LEFT JOIN classes c ON c.id = s.class_id
          WHERE s.class_id IN (${placeholders}) AND u.is_active = 1
          ORDER BY s.roll_number ASC
          LIMIT 8
        `, ids),
      ]);

      const stuCountMap = {};
      for (const r of stByClsRes.rows) {
        const cnt = Number(r.cnt) || 0;
        stuCountMap[r.class_id] = cnt;
        studentCount += cnt;
      }

      const attMap = {};
      let grandAttTotal = 0;
      let grandAttPresent = 0;
      for (const r of attByClsRes.rows) {
        const tot = Number(r.total) || 0;
        const pres = Number(r.attended) || 0;
        grandAttTotal += tot;
        grandAttPresent += pres;
        attMap[r.class_id] = tot > 0 ? Number(((pres / tot) * 100).toFixed(1)) : 0;
      }
      classAttendanceAvg = grandAttTotal > 0 ? Number(((grandAttPresent / grandAttTotal) * 100).toFixed(1)) : 0;

      myClassCards = Array.from(classMap.values()).map((c) => ({
        id: c.id,
        name: c.name,
        semester: c.semester,
        academic_year: c.academic_year,
        room: c.room,
        code: Array.from(c.codes)[0] || `CLS-${c.id}`,
        subject_summary: Array.from(c.subjects).slice(0, 2).join(', ') || c.name,
        student_count: stuCountMap[c.id] || 0,
        attendance_rate: attMap[c.id] ?? 0,
      }));

      studentPerformance = stuPerfRes.rows.map((r) => {
        const attTot = Number(r.att_total) || 0;
        const attPres = Number(r.att_present) || 0;
        const attPct = attTot > 0 ? Number(((attPres / attTot) * 100).toFixed(1)) : 0;
        const assignAvg = r.assign_avg != null ? Number(Number(r.assign_avg).toFixed(1)) : null;
        const examAvg = r.exam_avg != null ? Number(Number(r.exam_avg).toFixed(1)) : null;
        let standing = 'On Track';
        if (attPct >= 90 && (examAvg === null || examAvg >= 75)) standing = 'Excellent';
        else if (attTot > 0 && attPct < 75) standing = 'At Risk';
        return {
          id: r.id,
          roll_number: r.roll_number,
          full_name: r.full_name,
          class_name: r.class_name,
          class_semester: r.class_semester,
          attendance_pct: attPct,
          assignment_avg: assignAvg,
          exam_avg: examAvg,
          standing,
        };
      });
    }

    const todayLectures = ttRes.rows.filter((r) => r.day_of_week === todayDay);
    const pendingRow = pendingAssignRes.rows[0] || {};

    return res.json({
      college_name: COLLEGE_NAME,
      today_day: todayDay,
      today_date: todayStr,
      my_classes: classMap.size,
      my_students: studentCount,
      my_lectures: ttRes.rows.length,
      today_lectures: todayLectures.length,
      my_notices: Number(notices.rows[0].n) || 0,
      pending_grading: Number(pendingRow.pending_count) || 0,
      pending_assignment_title: pendingRow.latest_title || null,
      class_attendance_avg: classAttendanceAvg,
      my_class_cards: myClassCards,
      my_schedule: ttRes.rows,
      student_performance: studentPerformance,
      upcoming_exams: upcomingExamsRes.rows,
    });
  }

  // student
  const s = await query(`
    SELECT s.id, s.class_id, s.roll_number, s.program, s.semester,
           c.name AS class_name, c.semester AS class_semester, c.room AS class_room
    FROM students s
    LEFT JOIN classes c ON c.id = s.class_id
    WHERE s.user_id=$1
  `, [req.user.id]);
  if (!s.rows.length) return res.json({ college_name: COLLEGE_NAME, today_day: todayDay, today_date: todayStr });
  const stu = s.rows[0];
  const sid = stu.id;
  const cid = stu.class_id;

  const [att, notices, feeRes, examsRes, ttRes, subRes, assignRes, marksRes] = await Promise.all([
    query(`SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END), 0) AS present FROM attendance WHERE student_id=$1`, [sid]),
    query(`SELECT COUNT(*) AS n FROM notices`),
    query(`SELECT COALESCE(SUM(GREATEST((total_amount - discount_amount) - paid_amount, 0)), 0) AS pending FROM fee_invoices WHERE student_id=$1`, [sid]),
    query(`SELECT id, title, exam_type, start_date, status FROM exams WHERE status IN ('upcoming','ongoing') OR start_date >= $1 ORDER BY start_date ASC LIMIT 5`, [todayStr]),
    cid
      ? query(`
          SELECT t.id, t.day_of_week, t.period, t.start_time, t.end_time, t.room,
                 sub.name AS subject_name, sub.code AS subject_code, u.full_name AS teacher_name
          FROM timetable t
          LEFT JOIN subjects sub ON sub.id = t.subject_id
          LEFT JOIN users u ON u.id = t.teacher_id
          WHERE t.class_id=$1
          ORDER BY CASE t.day_of_week WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7 END, t.period
        `, [cid])
      : Promise.resolve({ rows: [] }),
    cid
      ? query(`
          SELECT sub.id, sub.name, sub.code, sub.credit_hours, sub.subject_type, u.full_name AS teacher_name
          FROM subjects sub
          LEFT JOIN users u ON u.id = sub.teacher_id
          WHERE sub.class_id=$1
          ORDER BY sub.name ASC
        `, [cid])
      : Promise.resolve({ rows: [] }),
    cid
      ? query(`
          SELECT COUNT(*) AS total_open,
                 COALESCE(SUM(CASE WHEN asub.id IS NULL THEN 1 ELSE 0 END), 0) AS pending_count
          FROM assignments a
          LEFT JOIN assignment_submissions asub ON asub.assignment_id = a.id AND asub.student_id = $2
          WHERE a.class_id=$1 AND a.status='published'
        `, [cid, sid]).catch(() => ({ rows: [{ total_open: 0, pending_count: 0 }] }))
      : Promise.resolve({ rows: [{ total_open: 0, pending_count: 0 }] }),
    query(`
      SELECT em.id, e.title AS exam_title, sub.name AS subject_name, sub.code AS subject_code,
             em.obtained_marks, em.total_marks, em.percentage, em.grade, em.pass_status
      FROM exam_marks em
      JOIN exams e ON e.id = em.exam_id
      JOIN subjects sub ON sub.id = em.subject_id
      WHERE em.student_id=$1 AND em.is_published=1
      ORDER BY em.updated_at DESC
      LIMIT 8
    `, [sid]).catch(() => ({ rows: [] })),
  ]);

  const total = Number(att.rows[0].total) || 0;
  const present = Number(att.rows[0].present) || 0;
  const assignRow = assignRes.rows[0] || {};
  return res.json({
    college_name: COLLEGE_NAME,
    today_day: todayDay,
    today_date: todayStr,
    roll_number: stu.roll_number,
    class_name: stu.class_name || stu.program || '—',
    class_semester: stu.class_semester || stu.semester || '',
    attendance_percentage: total ? Math.round((present / total) * 100) : 0,
    attendance_total: total,
    attendance_present: present,
    total_notices: Number(notices.rows[0].n) || 0,
    pending_fees: Number(feeRes.rows[0]?.pending) || 0,
    pending_assignments: Number(assignRow.pending_count) || 0,
    total_assignments: Number(assignRow.total_open) || 0,
    upcoming_exams: examsRes.rows,
    my_schedule: ttRes.rows,
    my_subjects: subRes.rows,
    my_results: marksRes.rows,
  });
}));

module.exports = router;