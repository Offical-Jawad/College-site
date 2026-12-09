const express = require('express');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { getTeacherAuthorizedScope } = require('../utils/rbac');

const router = express.Router();

const REPORT_DEFINITIONS = [
  { key: 'students', label: 'Student Enrollment Report', category: 'Academic', roles: ['admin', 'staff', 'teacher'] },
  { key: 'teachers', label: 'Faculty & Teachers Report', category: 'HR & Faculty', roles: ['admin', 'staff'] },
  { key: 'attendance', label: 'Attendance Summary Report', category: 'Academic', roles: ['admin', 'staff', 'teacher'] },
  { key: 'examinations', label: 'Examinations & Schedules Report', category: 'Examinations', roles: ['admin', 'staff', 'teacher'] },
  { key: 'results', label: 'Result Sheets & Merit Report', category: 'Examinations', roles: ['admin', 'staff', 'teacher'] },
  { key: 'admissions', label: 'Admissions & Merit Report', category: 'Admissions', roles: ['admin', 'staff'] },
  { key: 'fee_collections', label: 'Fee Collection Report', category: 'Accounts & Finance', roles: ['admin', 'staff'] },
  { key: 'pending_fees', label: 'Pending & Overdue Fee Report', category: 'Accounts & Finance', roles: ['admin', 'staff'] },
  { key: 'assignments', label: 'Assignments & Submissions Report', category: 'Academic', roles: ['admin', 'staff', 'teacher'] },
];

const REPORT_MAP = Object.fromEntries(REPORT_DEFINITIONS.map((r) => [r.key, r]));

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function parseIntOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function isValidDateStr(d) {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return false;
  const dt = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === String(d);
}

function csvEscape(val) {
  if (val === undefined || val === null) return '';
  let s = String(val);
  // Prevent CSV formula injection in Excel
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function buildCsv(columns, rows) {
  const header = columns.map((c) => csvEscape(c.label)).join(',');
  const lines = rows.map((r) => columns.map((c) => csvEscape(r[c.key])).join(','));
  return `\uFEFF${[header, ...lines].join('\r\n')}`;
}

function gradeFromPct(pct, isPass) {
  if (!isPass) return 'F';
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B';
  if (pct >= 60) return 'C';
  if (pct >= 50) return 'D';
  return 'E';
}

function applyAllowedClassScope(conds, params, expr, allowedClassIds) {
  if (!Array.isArray(allowedClassIds)) return;
  if (allowedClassIds.length === 0) {
    conds.push('1=0');
    return;
  }
  const ph = allowedClassIds.map((id) => {
    params.push(id);
    return `$${params.length}`;
  }).join(',');
  conds.push(`${expr} IN (${ph})`);
}

async function generateReportData(type, filters, allowedClassIds = null) {
  const classId = parseIntOrNull(filters.class_id);
  const examId = parseIntOrNull(filters.exam_id);
  const academicYear = filters.academic_year ? String(filters.academic_year).trim() : '';
  const from = isValidDateStr(filters.from) ? filters.from : '';
  const to = isValidDateStr(filters.to) ? filters.to : '';
  const status = filters.status ? String(filters.status).trim() : '';
  const search = filters.search ? String(filters.search).trim().toLowerCase() : '';

  if (type === 'students') {
    const conds = [];
    const params = [];
    applyAllowedClassScope(conds, params, 's.class_id', allowedClassIds);
    if (classId) { params.push(classId); conds.push(`s.class_id = $${params.length}`); }
    if (academicYear) { params.push(academicYear); conds.push(`c.academic_year = $${params.length}`); }
    if (from) { params.push(from); conds.push(`s.admission_date >= $${params.length}`); }
    if (to) { params.push(to); conds.push(`s.admission_date <= $${params.length}`); }
    if (status) { params.push(status); conds.push(`s.student_status = $${params.length}`); }
    if (search) {
      const q = `%${search}%`;
      params.push(q, q, q);
      conds.push(`(LOWER(u.full_name) LIKE $${params.length - 2} OR LOWER(COALESCE(s.roll_number,'')) LIKE $${params.length - 1} OR LOWER(COALESCE(s.admission_number,'')) LIKE $${params.length})`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await query(
      `SELECT s.id, s.roll_number, s.admission_number, u.full_name AS student_name, s.father_name,
              c.name AS class_name, COALESCE(s.semester, c.semester) AS semester,
              c.academic_year, sec.name AS section_name, s.shift, u.phone,
              s.admission_date, s.scholarship, COALESCE(s.student_status, CASE WHEN u.is_active=1 THEN 'active' ELSE 'inactive' END) AS student_status
       FROM students s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN sections sec ON sec.id = s.section_id
       ${where}
       ORDER BY c.name, s.roll_number, u.full_name`,
      params
    );
    const rows = r.rows;
    return {
      columns: [
        { key: 'roll_number', label: 'Roll No.' },
        { key: 'admission_number', label: 'Admission No.' },
        { key: 'student_name', label: 'Student Name' },
        { key: 'father_name', label: 'Father Name' },
        { key: 'class_name', label: 'Program / Class' },
        { key: 'semester', label: 'Semester' },
        { key: 'section_name', label: 'Section' },
        { key: 'shift', label: 'Shift' },
        { key: 'phone', label: 'Phone' },
        { key: 'admission_date', label: 'Admission Date' },
        { key: 'student_status', label: 'Status' },
      ],
      summary: {
        total_students: rows.length,
        active_students: rows.filter((x) => x.student_status === 'active').length,
        inactive_students: rows.filter((x) => x.student_status !== 'active').length,
        scholarship_holders: rows.filter((x) => Boolean(x.scholarship)).length,
      },
      rows,
    };
  }

  if (type === 'teachers') {
    const conds = [];
    const params = [];
    if (from) { params.push(from); conds.push(`t.joining_date >= $${params.length}`); }
    if (to) { params.push(to); conds.push(`t.joining_date <= $${params.length}`); }
    if (status) { params.push(status); conds.push(`t.employment_status = $${params.length}`); }
    if (search) {
      const q = `%${search}%`;
      params.push(q, q, q);
      conds.push(`(LOWER(u.full_name) LIKE $${params.length - 2} OR LOWER(COALESCE(t.employee_id,'')) LIKE $${params.length - 1} OR LOWER(COALESCE(t.department,'')) LIKE $${params.length})`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await query(
      `SELECT t.id, t.employee_id, u.full_name, t.designation, t.department, t.qualification,
              t.specialization, t.employment_type, t.joining_date, u.phone, u.email,
              COALESCE(t.employment_status, CASE WHEN u.is_active=1 THEN 'active' ELSE 'inactive' END) AS employment_status,
              (SELECT COUNT(*) FROM timetable tt WHERE tt.teacher_id = u.id) AS weekly_lectures
       FROM teachers t
       JOIN users u ON u.id = t.user_id
       ${where}
       ORDER BY u.full_name`,
      params
    );
    const rows = r.rows.map((x) => ({ ...x, weekly_lectures: Number(x.weekly_lectures) || 0 }));
    return {
      columns: [
        { key: 'employee_id', label: 'Employee ID' },
        { key: 'full_name', label: 'Teacher Name' },
        { key: 'designation', label: 'Designation' },
        { key: 'department', label: 'Department' },
        { key: 'qualification', label: 'Qualification' },
        { key: 'specialization', label: 'Specialization' },
        { key: 'employment_type', label: 'Type' },
        { key: 'joining_date', label: 'Joining Date' },
        { key: 'weekly_lectures', label: 'Weekly Lectures' },
        { key: 'employment_status', label: 'Status' },
      ],
      summary: {
        total_teachers: rows.length,
        active_teachers: rows.filter((x) => x.employment_status === 'active').length,
        departments: new Set(rows.map((x) => x.department).filter(Boolean)).size,
        total_weekly_lectures: rows.reduce((s, x) => s + x.weekly_lectures, 0),
      },
      rows,
    };
  }

  if (type === 'attendance') {
    const conds = [];
    const params = [];
    applyAllowedClassScope(conds, params, 'COALESCE(a.class_id, s.class_id)', allowedClassIds);
    if (classId) { params.push(classId); conds.push(`COALESCE(a.class_id, s.class_id) = $${params.length}`); }
    if (academicYear) { params.push(academicYear); conds.push(`c.academic_year = $${params.length}`); }
    if (from) { params.push(from); conds.push(`a.date >= $${params.length}`); }
    if (to) { params.push(to); conds.push(`a.date <= $${params.length}`); }
    if (search) {
      const q = `%${search}%`;
      params.push(q, q);
      conds.push(`(LOWER(u.full_name) LIKE $${params.length - 1} OR LOWER(COALESCE(s.roll_number,'')) LIKE $${params.length})`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await query(
      `SELECT s.id AS student_id, s.roll_number, u.full_name AS student_name,
              c.name AS class_name, c.semester,
              COUNT(*) AS total_sessions,
              SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) AS present_count,
              SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END) AS absent_count,
              SUM(CASE WHEN a.status='late' THEN 1 ELSE 0 END) AS late_count,
              SUM(CASE WHEN a.status='leave' THEN 1 ELSE 0 END) AS leave_count
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN classes c ON c.id = COALESCE(a.class_id, s.class_id)
       ${where}
       GROUP BY s.id, s.roll_number, u.full_name, c.name, c.semester
       ORDER BY c.name, s.roll_number`,
      params
    );
    const rows = r.rows.map((x) => {
      const tot = Number(x.total_sessions) || 0;
      const pres = Number(x.present_count) || 0;
      return {
        ...x,
        total_sessions: tot,
        present_count: pres,
        absent_count: Number(x.absent_count) || 0,
        late_count: Number(x.late_count) || 0,
        leave_count: Number(x.leave_count) || 0,
        attendance_pct: tot ? round2((pres / tot) * 100) : 0,
      };
    });
    const totAll = rows.reduce((s, x) => s + x.total_sessions, 0);
    const presAll = rows.reduce((s, x) => s + x.present_count, 0);
    return {
      columns: [
        { key: 'roll_number', label: 'Roll No.' },
        { key: 'student_name', label: 'Student Name' },
        { key: 'class_name', label: 'Class' },
        { key: 'semester', label: 'Semester' },
        { key: 'total_sessions', label: 'Sessions' },
        { key: 'present_count', label: 'Present' },
        { key: 'absent_count', label: 'Absent' },
        { key: 'late_count', label: 'Late' },
        { key: 'leave_count', label: 'Leave' },
        { key: 'attendance_pct', label: 'Attendance %' },
      ],
      summary: {
        students_evaluated: rows.length,
        total_records: totAll,
        overall_rate_pct: totAll ? round2((presAll / totAll) * 100) : 0,
        below_75_pct_students: rows.filter((x) => x.attendance_pct < 75).length,
      },
      rows,
    };
  }

  if (type === 'examinations') {
    const conds = [];
    const params = [];
    if (Array.isArray(allowedClassIds)) {
      if (allowedClassIds.length === 0) {
        conds.push('1=0');
      } else {
        const ph1 = allowedClassIds.map((id) => { params.push(id); return `$${params.length}`; }).join(',');
        const ph2 = allowedClassIds.map((id) => { params.push(id); return `$${params.length}`; }).join(',');
        conds.push(`(e.class_id IN (${ph1}) OR EXISTS (SELECT 1 FROM exam_schedules es_c WHERE es_c.exam_id = e.id AND es_c.class_id IN (${ph2})))`);
      }
    }
    if (classId) {
      params.push(classId, classId);
      conds.push(`(e.class_id = $${params.length - 1} OR EXISTS (SELECT 1 FROM exam_schedules es_c WHERE es_c.exam_id = e.id AND es_c.class_id = $${params.length}))`);
    }
    if (academicYear) { params.push(academicYear); conds.push(`e.academic_year = $${params.length}`); }
    if (from) { params.push(from); conds.push(`e.start_date >= $${params.length}`); }
    if (to) { params.push(to); conds.push(`e.start_date <= $${params.length}`); }
    if (status) { params.push(status); conds.push(`e.status = $${params.length}`); }
    if (search) { params.push(`%${search}%`); conds.push(`LOWER(e.title) LIKE $${params.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await query(
      `SELECT e.id, e.title, e.exam_type, e.academic_year,
              COALESCE(c.name, 'All / Multiple') AS class_scope,
              COALESCE(e.semester, c.semester, 'All') AS semester,
              e.start_date, e.end_date, e.status,
              COUNT(es.id) AS papers_count,
              COALESCE(SUM(es.max_marks), 0) AS total_max_marks
       FROM exams e
       LEFT JOIN classes c ON c.id = e.class_id
       LEFT JOIN exam_schedules es ON es.exam_id = e.id
       ${where}
       GROUP BY e.id, c.name, c.semester
       ORDER BY e.start_date DESC`,
      params
    );
    const rows = r.rows.map((x) => ({
      ...x,
      papers_count: Number(x.papers_count) || 0,
      total_max_marks: round2(x.total_max_marks),
    }));
    return {
      columns: [
        { key: 'title', label: 'Examination Title' },
        { key: 'exam_type', label: 'Type' },
        { key: 'academic_year', label: 'Session' },
        { key: 'class_scope', label: 'Class Scope' },
        { key: 'semester', label: 'Semester' },
        { key: 'start_date', label: 'Start Date' },
        { key: 'end_date', label: 'End Date' },
        { key: 'papers_count', label: 'Papers' },
        { key: 'total_max_marks', label: 'Total Marks' },
        { key: 'status', label: 'Status' },
      ],
      summary: {
        total_exams: rows.length,
        upcoming: rows.filter((x) => x.status === 'upcoming').length,
        published: rows.filter((x) => x.status === 'published').length,
        total_papers_scheduled: rows.reduce((s, x) => s + x.papers_count, 0),
      },
      rows,
    };
  }

  if (type === 'results') {
    const conds = [];
    const params = [];
    applyAllowedClassScope(conds, params, 'em.class_id', allowedClassIds);
    if (examId) { params.push(examId); conds.push(`em.exam_id = $${params.length}`); }
    if (classId) { params.push(classId); conds.push(`em.class_id = $${params.length}`); }
    if (academicYear) { params.push(academicYear); conds.push(`e.academic_year = $${params.length}`); }
    if (from) { params.push(from); conds.push(`e.start_date >= $${params.length}`); }
    if (to) { params.push(to); conds.push(`e.start_date <= $${params.length}`); }
    if (search) {
      const q = `%${search}%`;
      params.push(q, q, q);
      conds.push(`(LOWER(u.full_name) LIKE $${params.length - 2} OR LOWER(COALESCE(s.roll_number,'')) LIKE $${params.length - 1} OR LOWER(e.title) LIKE $${params.length})`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await query(
      `SELECT em.exam_id, e.title AS exam_title, e.academic_year,
              em.student_id, s.roll_number, u.full_name AS student_name,
              c.name AS class_name, c.semester,
              COUNT(em.id) AS subjects_count,
              SUM(em.total_marks) AS total_marks,
              SUM(CASE WHEN em.is_absent = 1 THEN 0 ELSE COALESCE(em.obtained_marks, 0) END) AS obtained_marks,
              SUM(CASE WHEN em.pass_status = 'pass' THEN 1 ELSE 0 END) AS passed_subjects,
              MIN(CASE WHEN em.is_published = 1 OR e.status = 'published' THEN 1 ELSE 0 END) AS all_published
       FROM exam_marks em
       JOIN exams e ON e.id = em.exam_id
       JOIN students s ON s.id = em.student_id
       JOIN users u ON u.id = s.user_id
       JOIN classes c ON c.id = em.class_id
       ${where}
       GROUP BY em.exam_id, e.title, e.academic_year, em.student_id, s.roll_number, u.full_name, c.name, c.semester
       ORDER BY e.start_date DESC, (SUM(CASE WHEN em.is_absent=1 THEN 0 ELSE COALESCE(em.obtained_marks,0) END) / NULLIF(SUM(em.total_marks), 0)) DESC`,
      params
    );
    const rows = r.rows.map((x) => {
      const subCnt = Number(x.subjects_count) || 0;
      const passedSub = Number(x.passed_subjects) || 0;
      const tot = round2(x.total_marks);
      const obt = round2(x.obtained_marks);
      const pct = tot > 0 ? round2((obt / tot) * 100) : 0;
      const isPass = subCnt > 0 && passedSub === subCnt;
      return {
        exam_title: x.exam_title,
        academic_year: x.academic_year,
        roll_number: x.roll_number,
        student_name: x.student_name,
        class_name: x.class_name,
        semester: x.semester,
        subjects_count: subCnt,
        total_marks: tot,
        obtained_marks: obt,
        percentage: pct,
        grade: gradeFromPct(pct, isPass),
        result_status: isPass ? 'PASS' : 'FAIL',
        published_state: Number(x.all_published) === 1 ? 'Published' : 'Draft',
      };
    });
    const passedCount = rows.filter((x) => x.result_status === 'PASS').length;
    return {
      columns: [
        { key: 'exam_title', label: 'Examination' },
        { key: 'academic_year', label: 'Session' },
        { key: 'roll_number', label: 'Roll No.' },
        { key: 'student_name', label: 'Student Name' },
        { key: 'class_name', label: 'Class' },
        { key: 'subjects_count', label: 'Subjects' },
        { key: 'total_marks', label: 'Total Marks' },
        { key: 'obtained_marks', label: 'Obtained' },
        { key: 'percentage', label: '%' },
        { key: 'grade', label: 'Grade' },
        { key: 'result_status', label: 'Result' },
        { key: 'published_state', label: 'Visibility' },
      ],
      summary: {
        evaluated_records: rows.length,
        passed: passedCount,
        failed: rows.length - passedCount,
        pass_rate_pct: rows.length ? round2((passedCount / rows.length) * 100) : 0,
      },
      rows,
    };
  }

  if (type === 'admissions') {
    const conds = [];
    const params = [];
    if (from) { params.push(from); conds.push(`DATE(ad.created_at) >= $${params.length}`); }
    if (to) { params.push(to); conds.push(`DATE(ad.created_at) <= $${params.length}`); }
    if (status) { params.push(status); conds.push(`ad.status = $${params.length}`); }
    if (search) {
      const q = `%${search}%`;
      params.push(q, q, q);
      conds.push(`(LOWER(COALESCE(ad.application_number,'')) LIKE $${params.length - 2} OR LOWER(ad.applicant_name) LIKE $${params.length - 1} OR LOWER(ad.program_applied) LIKE $${params.length})`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await query(
      `SELECT ad.application_number, ad.applicant_name, ad.father_name, ad.program_applied,
              ad.semester_applied, ad.shift, ad.previous_qualification, ad.percentage,
              ad.merit_rank, ad.status, DATE(ad.created_at) AS applied_date,
              CASE WHEN ad.enrolled_student_id IS NOT NULL THEN 'Yes' ELSE 'No' END AS enrolled
       FROM admissions ad
       ${where}
       ORDER BY ad.created_at DESC`,
      params
    );
    const rows = r.rows.map((x) => ({ ...x, percentage: x.percentage !== null ? round2(x.percentage) : '—' }));
    return {
      columns: [
        { key: 'application_number', label: 'App No.' },
        { key: 'applicant_name', label: 'Applicant Name' },
        { key: 'father_name', label: 'Father Name' },
        { key: 'program_applied', label: 'Program' },
        { key: 'semester_applied', label: 'Semester' },
        { key: 'previous_qualification', label: 'Prev. Qualification' },
        { key: 'percentage', label: 'Score %' },
        { key: 'merit_rank', label: 'Merit Rank' },
        { key: 'status', label: 'Status' },
        { key: 'enrolled', label: 'Enrolled' },
        { key: 'applied_date', label: 'Applied On' },
      ],
      summary: {
        total_applications: rows.length,
        approved: rows.filter((x) => x.status === 'approved').length,
        pending_review: rows.filter((x) => x.status === 'pending' || x.status === 'under_review').length,
        enrolled_students: rows.filter((x) => x.enrolled === 'Yes').length,
      },
      rows,
    };
  }

  if (type === 'fee_collections') {
    const conds = [];
    const params = [];
    if (classId) { params.push(classId); conds.push(`fi.class_id = $${params.length}`); }
    if (academicYear) { params.push(academicYear); conds.push(`c.academic_year = $${params.length}`); }
    if (from) { params.push(from); conds.push(`fp.payment_date >= $${params.length}`); }
    if (to) { params.push(to); conds.push(`fp.payment_date <= $${params.length}`); }
    if (status) { params.push(status); conds.push(`fp.payment_method = $${params.length}`); }
    if (search) {
      const q = `%${search}%`;
      params.push(q, q, q, q);
      conds.push(`(LOWER(fp.receipt_no) LIKE $${params.length - 3} OR LOWER(fi.invoice_no) LIKE $${params.length - 2} OR LOWER(u.full_name) LIKE $${params.length - 1} OR LOWER(COALESCE(s.roll_number,'')) LIKE $${params.length})`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await query(
      `SELECT fp.receipt_no, fp.payment_date, fi.invoice_no, u.full_name AS student_name, s.roll_number,
              c.name AS class_name, c.semester, fp.payment_method, fp.reference_no,
              cu.full_name AS collected_by, fp.amount
       FROM fee_payments fp
       JOIN fee_invoices fi ON fi.id = fp.invoice_id
       JOIN students s ON s.id = fp.student_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN classes c ON c.id = fi.class_id
       LEFT JOIN users cu ON cu.id = fp.collected_by
       ${where}
       ORDER BY fp.payment_date DESC, fp.id DESC`,
      params
    );
    const rows = r.rows.map((x) => ({ ...x, amount: round2(x.amount) }));
    return {
      columns: [
        { key: 'receipt_no', label: 'Receipt No.' },
        { key: 'payment_date', label: 'Payment Date' },
        { key: 'invoice_no', label: 'Voucher No.' },
        { key: 'roll_number', label: 'Roll No.' },
        { key: 'student_name', label: 'Student Name' },
        { key: 'class_name', label: 'Class' },
        { key: 'payment_method', label: 'Method' },
        { key: 'reference_no', label: 'Ref No.' },
        { key: 'collected_by', label: 'Collected By' },
        { key: 'amount', label: 'Amount (Rs.)' },
      ],
      summary: {
        payments_count: rows.length,
        total_collected_rs: round2(rows.reduce((s, x) => s + x.amount, 0)),
        cash_rs: round2(rows.filter((x) => x.payment_method === 'cash').reduce((s, x) => s + x.amount, 0)),
        bank_challan_rs: round2(rows.filter((x) => x.payment_method === 'bank_challan').reduce((s, x) => s + x.amount, 0)),
      },
      rows,
    };
  }

  if (type === 'pending_fees') {
    const conds = [`GREATEST((fi.total_amount - fi.discount_amount) - fi.paid_amount, 0) > 0.005`];
    const params = [];
    if (classId) { params.push(classId); conds.push(`fi.class_id = $${params.length}`); }
    if (academicYear) { params.push(academicYear); conds.push(`c.academic_year = $${params.length}`); }
    if (from) { params.push(from); conds.push(`fi.due_date >= $${params.length}`); }
    if (to) { params.push(to); conds.push(`fi.due_date <= $${params.length}`); }
    if (status) { params.push(status); conds.push(`fi.status = $${params.length}`); }
    if (search) {
      const q = `%${search}%`;
      params.push(q, q, q, q);
      conds.push(`(LOWER(fi.invoice_no) LIKE $${params.length - 3} OR LOWER(fi.title) LIKE $${params.length - 2} OR LOWER(u.full_name) LIKE $${params.length - 1} OR LOWER(COALESCE(s.roll_number,'')) LIKE $${params.length})`);
    }
    const where = `WHERE ${conds.join(' AND ')}`;
    const r = await query(
      `SELECT fi.invoice_no, u.full_name AS student_name, s.roll_number, u.phone,
              c.name AS class_name, c.semester, fi.title, fi.due_date,
              (fi.total_amount - fi.discount_amount) AS net_payable,
              fi.paid_amount,
              GREATEST((fi.total_amount - fi.discount_amount) - fi.paid_amount, 0) AS balance_due,
              fi.status
       FROM fee_invoices fi
       JOIN students s ON s.id = fi.student_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN classes c ON c.id = fi.class_id
       ${where}
       ORDER BY CASE fi.status WHEN 'overdue' THEN 1 ELSE 2 END, fi.due_date ASC`,
      params
    );
    const rows = r.rows.map((x) => ({
      ...x,
      net_payable: round2(x.net_payable),
      paid_amount: round2(x.paid_amount),
      balance_due: round2(x.balance_due),
    }));
    const overdueRows = rows.filter((x) => x.status === 'overdue');
    return {
      columns: [
        { key: 'invoice_no', label: 'Voucher No.' },
        { key: 'roll_number', label: 'Roll No.' },
        { key: 'student_name', label: 'Student Name' },
        { key: 'phone', label: 'Phone' },
        { key: 'class_name', label: 'Class' },
        { key: 'title', label: 'Fee Title' },
        { key: 'due_date', label: 'Due Date' },
        { key: 'net_payable', label: 'Net Fee (Rs.)' },
        { key: 'paid_amount', label: 'Paid (Rs.)' },
        { key: 'balance_due', label: 'Balance Due (Rs.)' },
        { key: 'status', label: 'Status' },
      ],
      summary: {
        pending_vouchers: rows.length,
        total_outstanding_rs: round2(rows.reduce((s, x) => s + x.balance_due, 0)),
        overdue_vouchers: overdueRows.length,
        overdue_amount_rs: round2(overdueRows.reduce((s, x) => s + x.balance_due, 0)),
      },
      rows,
    };
  }

  if (type === 'assignments') {
    const conds = [];
    const params = [];
    applyAllowedClassScope(conds, params, 'a.class_id', allowedClassIds);
    if (classId) { params.push(classId); conds.push(`a.class_id = $${params.length}`); }
    if (academicYear) { params.push(academicYear); conds.push(`c.academic_year = $${params.length}`); }
    if (from) { params.push(from); conds.push(`DATE(a.due_date) >= $${params.length}`); }
    if (to) { params.push(to); conds.push(`DATE(a.due_date) <= $${params.length}`); }
    if (status) { params.push(status); conds.push(`a.status = $${params.length}`); }
    if (search) {
      const q = `%${search}%`;
      params.push(q, q, q);
      conds.push(`(LOWER(a.title) LIKE $${params.length - 2} OR LOWER(sub.name) LIKE $${params.length - 1} OR LOWER(c.name) LIKE $${params.length})`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const r = await query(
      `SELECT a.id, a.title, c.name AS class_name, c.semester, sub.name AS subject_name,
              u.full_name AS teacher_name, DATE(a.due_date) AS due_date, a.max_marks, a.status,
              (SELECT COUNT(*) FROM assignment_submissions s1 WHERE s1.assignment_id = a.id) AS submissions_count,
              (SELECT COUNT(*) FROM assignment_submissions s2 WHERE s2.assignment_id = a.id AND s2.status = 'reviewed') AS reviewed_count,
              (SELECT COUNT(*) FROM assignment_submissions s3 WHERE s3.assignment_id = a.id AND s3.is_late = 1) AS late_count
       FROM assignments a
       JOIN classes c ON c.id = a.class_id
       JOIN subjects sub ON sub.id = a.subject_id
       LEFT JOIN users u ON u.id = a.teacher_id
       ${where}
       ORDER BY a.due_date DESC`,
      params
    );
    const rows = r.rows.map((x) => ({
      ...x,
      max_marks: round2(x.max_marks),
      submissions_count: Number(x.submissions_count) || 0,
      reviewed_count: Number(x.reviewed_count) || 0,
      late_count: Number(x.late_count) || 0,
    }));
    return {
      columns: [
        { key: 'title', label: 'Assignment Title' },
        { key: 'class_name', label: 'Class' },
        { key: 'semester', label: 'Semester' },
        { key: 'subject_name', label: 'Subject' },
        { key: 'teacher_name', label: 'Teacher' },
        { key: 'due_date', label: 'Due Date' },
        { key: 'max_marks', label: 'Max Marks' },
        { key: 'submissions_count', label: 'Submitted' },
        { key: 'reviewed_count', label: 'Reviewed' },
        { key: 'late_count', label: 'Late' },
        { key: 'status', label: 'Status' },
      ],
      summary: {
        total_assignments: rows.length,
        total_submissions: rows.reduce((s, x) => s + x.submissions_count, 0),
        total_reviewed: rows.reduce((s, x) => s + x.reviewed_count, 0),
        total_late: rows.reduce((s, x) => s + x.late_count, 0),
      },
      rows,
    };
  }

  return null;
}

// GET /api/reports/meta
router.get('/meta', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('reports', 'view'), asyncH(async (req, res) => {
  const allowed = REPORT_DEFINITIONS.filter((r) => r.roles.includes(req.user.role));

  let classesQuery = `SELECT id, name, semester, academic_year FROM classes ORDER BY name, semester`;
  let classesParams = [];
  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (scope.classIds.size > 0) {
      const cIds = Array.from(scope.classIds);
      classesQuery = `SELECT id, name, semester, academic_year FROM classes WHERE id IN (${cIds.map((_, i) => `$${i + 1}`).join(',')}) ORDER BY name, semester`;
      classesParams = cIds;
    } else {
      classesQuery = `SELECT id, name, semester, academic_year FROM classes WHERE 1=0`;
    }
  }

  const [classesRes, yearsRes, examsRes] = await Promise.all([
    query(classesQuery, classesParams),
    query(`
      SELECT DISTINCT academic_year FROM classes WHERE academic_year IS NOT NULL AND TRIM(academic_year) != ''
      UNION
      SELECT DISTINCT academic_year FROM exams WHERE academic_year IS NOT NULL AND TRIM(academic_year) != ''
      ORDER BY academic_year DESC
    `),
    query(`SELECT id, title, exam_type, academic_year, start_date FROM exams ORDER BY start_date DESC LIMIT 100`),
  ]);

  res.json({
    allowed_reports: allowed.map(({ key, label, category }) => ({ key, label, category })),
    classes: classesRes.rows,
    academic_years: yearsRes.rows.map((y) => y.academic_year),
    exams: examsRes.rows,
  });
}));

// GET /api/reports/:type/export?format=csv
router.get('/:type/export', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('reports', 'export'), asyncH(async (req, res) => {
  const def = REPORT_MAP[req.params.type];
  if (!def) return res.status(404).json({ error: 'Unknown report type' });
  if (!def.roles.includes(req.user.role)) {
    return res.status(403).json({ error: `Forbidden: ${req.user.role} role cannot export ${def.label}` });
  }

  let allowedClassIds = null;
  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (req.query.class_id && !scope.classIds.has(Number(req.query.class_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected class.' });
    }
    allowedClassIds = Array.from(scope.classIds);
  }

  const format = String(req.query.format || 'csv').toLowerCase();
  if (format !== 'csv') return res.status(400).json({ error: 'Supported download format on API is csv' });

  const data = await generateReportData(def.key, req.query, allowedClassIds);
  const csv = buildCsv(data.columns, data.rows);
  const stamp = new Date().toISOString().slice(0, 10);

  await logAudit(req, {
    action: 'export_report',
    module: 'reports',
    entityType: def.key,
    entityId: def.key,
    description: `Exported ${def.label} (${data.rows.length} rows) as CSV`,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ggcc-${def.key}-${stamp}.csv"`);
  res.send(csv);
}));

// GET /api/reports/:type
router.get('/:type', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('reports', 'view'), asyncH(async (req, res) => {
  const def = REPORT_MAP[req.params.type];
  if (!def) return res.status(404).json({ error: 'Unknown report type' });
  if (!def.roles.includes(req.user.role)) {
    return res.status(403).json({ error: `Forbidden: ${req.user.role} role cannot access ${def.label}` });
  }

  let allowedClassIds = null;
  if (req.user.role === 'teacher') {
    const scope = await getTeacherAuthorizedScope(req.user.id);
    if (req.query.class_id && !scope.classIds.has(Number(req.query.class_id))) {
      return res.status(403).json({ error: 'Access denied: you are not assigned to the selected class.' });
    }
    allowedClassIds = Array.from(scope.classIds);
  }

  const data = await generateReportData(def.key, req.query, allowedClassIds);
  res.json({
    report_type: def.key,
    title: def.label,
    category: def.category,
    ...data,
  });
}));

module.exports = router;
