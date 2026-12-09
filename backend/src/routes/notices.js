const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { verifyFileMagicBytes, safeRemoveFile } = require('../utils/fileSecurity');

const router = express.Router();

const NOTICE_CATEGORIES = ['general', 'academic', 'examination', 'fee', 'assignment', 'event', 'holiday', 'urgent'];
const NOTICE_PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const TARGET_ROLES = ['all', 'student', 'teacher', 'staff', 'class', 'individual'];

const storageDir = path.resolve(__dirname, '../../storage/notices');
if (!fs.existsSync(storageDir)) fs.mkdirSync(storageDir, { recursive: true });

const ATTACHMENT_EXTS = new Set(['.pdf', '.docx', '.doc', '.pptx', '.txt', '.png', '.jpg', '.jpeg']);
const ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'image/png',
  'image/jpeg',
]);

function parseIntOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function parseBool(val) {
  return val === true || val === 1 || val === '1' || val === 'true';
}

function isValidDateStr(d) {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return false;
  const dt = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === String(d);
}

function getTodayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
}

function addDaysStr(baseDateStr, days) {
  const dt = new Date(`${baseDateStr}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function getKarachiNowStr() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hh = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hh}:${map.minute}:${map.second}`;
}

function addHoursStr(hours) {
  const dt = new Date(Date.now() + hours * 3600 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hh = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hh}:${map.minute}:${map.second}`;
}

function removeStoredFile(filePath) {
  safeRemoveFile(filePath, storageDir);
}

const noticeUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, storageDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ATTACHMENT_EXTS.has(ext) ? ext : '.bin';
      cb(null, `not-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ATTACHMENT_EXTS.has(ext) && ATTACHMENT_MIMES.has(file.mimetype)) return cb(null, true);
    const err = new Error('Allowed attachments: PDF, DOCX, DOC, PPTX, TXT, PNG, JPG (max 10 MB)');
    err.status = 400;
    return cb(err);
  },
});

function handleMulter(mw) {
  return (req, res, next) => {
    mw(req, res, (err) => {
      if (!err) return next();
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Attachment exceeds 10 MB limit' : err.message;
      return res.status(err.status || 400).json({ error: msg });
    });
  };
}

async function buildNoticeVisibility(user, { lifecycle = 'active' } = {}) {
  const role = user.role;
  const todayStr = getTodayStr();
  const conds = [];
  const params = [];

  if (role === 'student') {
    const s = await query('SELECT class_id FROM students WHERE user_id=$1', [user.id]);
    const cid = s.rows[0]?.class_id || null;
    if (cid) {
      params.push(cid, cid, user.id);
      const p1 = params.length - 2;
      const p2 = params.length - 1;
      const p3 = params.length;
      conds.push(`(
        n.target_role = 'all'
        OR (n.target_role = 'student' AND (n.target_class_id IS NULL OR n.target_class_id = $${p1}))
        OR (n.target_role = 'class' AND n.target_class_id = $${p2})
        OR (n.target_role = 'individual' AND n.target_user_id = $${p3})
      )`);
    } else {
      params.push(user.id);
      conds.push(`(n.target_role = 'all' OR (n.target_role = 'student' AND n.target_class_id IS NULL) OR (n.target_role = 'individual' AND n.target_user_id = $${params.length}))`);
    }
    // Students only see published, non-expired notices
    params.push(todayStr, todayStr);
    const pt1 = params.length - 1;
    const pt2 = params.length;
    conds.push(`(n.publish_date IS NULL OR n.publish_date <= $${pt1}) AND (n.expiry_date IS NULL OR n.expiry_date >= $${pt2})`);
  } else {
    if (role !== 'admin') {
      params.push(role, user.id, user.id);
      const pRole = params.length - 2;
      const pUid = params.length - 1;
      const pAuth = params.length;
      conds.push(`(
        n.target_role = 'all'
        OR n.target_role = $${pRole}
        OR n.target_role = 'class'
        OR (n.target_role = 'individual' AND n.target_user_id = $${pUid})
        OR n.created_by = $${pAuth}
      )`);
    }

    if (lifecycle === 'active') {
      params.push(todayStr, todayStr);
      const pt1 = params.length - 1;
      const pt2 = params.length;
      conds.push(`(n.publish_date IS NULL OR n.publish_date <= $${pt1}) AND (n.expiry_date IS NULL OR n.expiry_date >= $${pt2})`);
    } else if (lifecycle === 'scheduled') {
      params.push(todayStr);
      conds.push(`n.publish_date > $${params.length}`);
    } else if (lifecycle === 'expired') {
      params.push(todayStr);
      conds.push(`n.expiry_date IS NOT NULL AND n.expiry_date < $${params.length}`);
    }
  }

  return { conds, params };
}

/**
 * Generates idempotent in-app notifications for a user covering:
 *  - Active visible campus notices
 *  - Upcoming examinations (within next 7 days)
 *  - Fee due dates / overdue vouchers (within next 7 days)
 *  - Pending assignment deadlines (within next 72 hours)
 */
async function syncAutoNotificationsForUser(user) {
  const todayStr = getTodayStr();
  const plus7Str = addDaysStr(todayStr, 7);
  const nowStr = getKarachiNowStr();
  const plus72hStr = addHoursStr(72);

  // 1. Sync active visible notices into notifications
  const { conds, params } = await buildNoticeVisibility(user, { lifecycle: 'active' });
  const uidIdx = params.length + 1;
  const noticeWhere = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  await query(
    `INSERT IGNORE INTO notifications
     (user_id, title, message, notification_type, priority, source_key, link_path, notice_id, is_read, read_at)
     SELECT $${uidIdx}, n.title, n.description, 'notice', n.priority,
            CONCAT('notice:', n.id), '/app/notices', n.id,
            CASE WHEN nr.id IS NOT NULL THEN 1 ELSE 0 END, nr.read_at
     FROM notices n
     LEFT JOIN notice_reads nr ON nr.notice_id = n.id AND nr.user_id = $${uidIdx + 1}
     ${noticeWhere}`,
    [...params, user.id, user.id]
  );

  // 2. Role-specific academic & financial event alerts
  if (user.role === 'student') {
    const stuRes = await query(`SELECT id, class_id, section_id FROM students WHERE user_id=$1`, [user.id]);
    const stu = stuRes.rows[0];
    if (!stu) return;

    // 2a. Upcoming Exams in next 7 days for student's class
    if (stu.class_id) {
      const examsRes = await query(
        `SELECT DISTINCT e.id, e.title, e.exam_type, e.start_date
         FROM exams e
         WHERE e.status IN ('upcoming', 'ongoing')
           AND e.start_date BETWEEN $1 AND $2
           AND (e.class_id = $3 OR EXISTS (SELECT 1 FROM exam_schedules es WHERE es.exam_id = e.id AND es.class_id = $4))`,
        [todayStr, plus7Str, stu.class_id, stu.class_id]
      );
      for (const ex of examsRes.rows) {
        const dt = String(ex.start_date).slice(0, 10);
        await query(
          `INSERT IGNORE INTO notifications (user_id, title, message, notification_type, priority, source_key, link_path)
           VALUES ($1, $2, $3, 'exam', 'high', $4, '/app/exams')`,
          [
            user.id,
            `Upcoming Exam: ${ex.title}`,
            `${ex.exam_type.toUpperCase()} examination starts on ${dt}. Check your Date Sheet and exam instructions.`,
            `exam:${ex.id}:${dt}`,
          ]
        );
      }
    }

    // 2b. Student Fee Due Dates & Overdue Vouchers (due within 7 days or past due)
    const feeRes = await query(
      `SELECT id, invoice_no, title, due_date, total_amount, discount_amount, paid_amount, status
       FROM fee_invoices
       WHERE student_id = $1
         AND status IN ('unpaid', 'partial', 'overdue')
         AND due_date <= $2
         AND (total_amount - discount_amount - paid_amount) > 0.005`,
      [stu.id, plus7Str]
    );
    for (const inv of feeRes.rows) {
      const bal = Math.round((Number(inv.total_amount) - Number(inv.discount_amount) - Number(inv.paid_amount)) * 100) / 100;
      const due = String(inv.due_date).slice(0, 10);
      const isOverdue = due < todayStr || inv.status === 'overdue';
      await query(
        `INSERT IGNORE INTO notifications (user_id, title, message, notification_type, priority, source_key, link_path)
         VALUES ($1, $2, $3, 'fee', $4, $5, '/app/fees')`,
        [
          user.id,
          `${isOverdue ? 'Overdue Fee Challan' : 'Fee Payment Due Soon'}: ${inv.invoice_no}`,
          `${inv.title} — Balance Rs. ${bal} (Due Date: ${due}). Print your challan or submit fee at the Accounts Office.`,
          isOverdue ? 'urgent' : 'high',
          `fee:${inv.id}:${isOverdue ? 'overdue' : 'due'}`,
        ]
      );
    }

    // 2c. Unsubmitted Assignment Deadlines within 72 hours
    if (stu.class_id) {
      const asgnRes = await query(
        `SELECT a.id, a.title, a.due_date, sub.name AS subject_name
         FROM assignments a
         JOIN subjects sub ON sub.id = a.subject_id
         LEFT JOIN assignment_submissions asub ON asub.assignment_id = a.id AND asub.student_id = $1
         WHERE a.status = 'published'
           AND a.class_id = $2
           AND (a.section_id IS NULL OR a.section_id = $3)
           AND a.due_date BETWEEN $4 AND $5
           AND asub.id IS NULL`,
        [stu.id, stu.class_id, stu.section_id || 0, nowStr, plus72hStr]
      );
      for (const a of asgnRes.rows) {
        await query(
          `INSERT IGNORE INTO notifications (user_id, title, message, notification_type, priority, source_key, link_path)
           VALUES ($1, $2, $3, 'assignment', 'high', $4, '/app/assignments')`,
          [
            user.id,
            `Assignment Deadline Approaching: ${a.title}`,
            `${a.subject_name} assignment is due by ${String(a.due_date).slice(0, 16)}. Submit your PDF or DOCX before the deadline.`,
            `asgn:${a.id}:${String(a.due_date).slice(0, 16)}`,
          ]
        );
      }
    }
  } else {
    // Admin / Teacher / Staff alerts
    const examsRes = await query(
      `SELECT id, title, exam_type, start_date
       FROM exams
       WHERE status IN ('upcoming', 'ongoing') AND start_date BETWEEN $1 AND $2`,
      [todayStr, plus7Str]
    );
    for (const ex of examsRes.rows) {
      const dt = String(ex.start_date).slice(0, 10);
      await query(
        `INSERT IGNORE INTO notifications (user_id, title, message, notification_type, priority, source_key, link_path)
         VALUES ($1, $2, $3, 'exam', 'normal', $4, '/app/exams')`,
        [
          user.id,
          `Upcoming Exam: ${ex.title}`,
          `${ex.exam_type.toUpperCase()} starts on ${dt}. Verify scheduled papers, rooms, and invigilators.`,
          `exam:${ex.id}:${dt}`,
        ]
      );
    }

    if (user.role === 'admin' || user.role === 'staff') {
      const overRes = await query(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(GREATEST((total_amount - discount_amount) - paid_amount, 0)), 0) AS amt
         FROM fee_invoices
         WHERE (status = 'overdue' OR (status IN ('unpaid', 'partial') AND due_date < $1))
           AND (total_amount - discount_amount - paid_amount) > 0.005`,
        [todayStr]
      );
      const overCnt = Number(overRes.rows[0]?.cnt) || 0;
      if (overCnt > 0) {
        await query(
          `INSERT IGNORE INTO notifications (user_id, title, message, notification_type, priority, source_key, link_path)
           VALUES ($1, $2, $3, 'fee', 'high', $4, '/app/fees')`,
          [
            user.id,
            `${overCnt} Overdue Fee Voucher(s)`,
            `Outstanding overdue fee balance stands at Rs. ${Number(overRes.rows[0].amt).toLocaleString()}. Review in Fee Management.`,
            `fee:overdue_digest:${todayStr}`,
          ]
        );
      }
    }

    if (user.role === 'teacher') {
      const asgnRes = await query(
        `SELECT a.id, a.title, a.due_date, c.name AS class_name
         FROM assignments a
         JOIN classes c ON c.id = a.class_id
         WHERE a.teacher_id = $1 AND a.status = 'published' AND a.due_date BETWEEN $2 AND $3`,
        [user.id, nowStr, plus72hStr]
      );
      for (const a of asgnRes.rows) {
        await query(
          `INSERT IGNORE INTO notifications (user_id, title, message, notification_type, priority, source_key, link_path)
           VALUES ($1, $2, $3, 'assignment', 'normal', $4, '/app/assignments')`,
          [
            user.id,
            `Assignment Deadline Soon: ${a.title}`,
            `${a.class_name} assignment deadline is ${String(a.due_date).slice(0, 16)}.`,
            `asgn_teacher:${a.id}:${String(a.due_date).slice(0, 16)}`,
          ]
        );
      }
    }
  }
}

async function fanOutNewNoticeNotifications(notice) {
  const todayStr = getTodayStr();
  if (notice.publish_date && String(notice.publish_date).slice(0, 10) > todayStr) return;

  let userSql = `SELECT id FROM users WHERE is_active = TRUE`;
  const params = [];

  if (notice.target_role === 'individual' && notice.target_user_id) {
    userSql = `SELECT id FROM users WHERE is_active = TRUE AND id = $1`;
    params.push(notice.target_user_id);
  } else if (notice.target_role === 'class' && notice.target_class_id) {
    userSql = `SELECT DISTINCT u.id FROM users u JOIN students s ON s.user_id = u.id WHERE u.is_active = TRUE AND s.class_id = $1`;
    params.push(notice.target_class_id);
  } else if (notice.target_role === 'student') {
    if (notice.target_class_id) {
      userSql = `SELECT DISTINCT u.id FROM users u JOIN students s ON s.user_id = u.id WHERE u.is_active = TRUE AND s.class_id = $1`;
      params.push(notice.target_class_id);
    } else {
      userSql = `SELECT id FROM users WHERE is_active = TRUE AND role = 'student'`;
    }
  } else if (notice.target_role === 'teacher' || notice.target_role === 'staff') {
    userSql = `SELECT id FROM users WHERE is_active = TRUE AND role = $1`;
    params.push(notice.target_role);
  }

  const usersRes = await query(userSql, params);
  for (const u of usersRes.rows) {
    await query(
      `INSERT IGNORE INTO notifications
       (user_id, title, message, notification_type, priority, source_key, link_path, notice_id)
       VALUES ($1, $2, $3, 'notice', $4, $5, '/app/notices', $6)`,
      [u.id, notice.title, notice.description, notice.priority || 'normal', `notice:${notice.id}`, notice.id]
    );
  }
}

// GET /api/notices/meta
router.get('/meta', authRequired, asyncH(async (req, res) => {
  const canTarget = ['admin', 'teacher', 'staff'].includes(req.user.role);
  const [classesRes, usersRes] = await Promise.all([
    canTarget ? query(`SELECT id, name, semester FROM classes ORDER BY name, semester`) : Promise.resolve({ rows: [] }),
    canTarget
      ? query(`SELECT id, full_name, email, role FROM users WHERE is_active = TRUE ORDER BY role, full_name LIMIT 300`)
      : Promise.resolve({ rows: [] }),
  ]);

  res.json({
    categories: NOTICE_CATEGORIES,
    priorities: NOTICE_PRIORITIES,
    target_roles: TARGET_ROLES,
    classes: classesRes.rows,
    users: usersRes.rows,
  });
}));

// GET /api/notices/unread-count (feeds header bell dropdown + sidebar unread badge)
router.get('/unread-count', authRequired, asyncH(async (req, res) => {
  await syncAutoNotificationsForUser(req.user);

  const [cntRes, latestRes] = await Promise.all([
    query(
      `SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = $1 AND is_read = 0`,
      [req.user.id]
    ),
    query(
      `SELECT id, title, message, message AS description, notification_type, priority, link_path, notice_id, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY is_read ASC, created_at DESC, id DESC
       LIMIT 10`,
      [req.user.id]
    ),
  ]);

  res.json({
    unread_count: Number(cntRes.rows[0]?.cnt) || 0,
    recent: latestRes.rows.map((r) => ({ ...r, is_read: Boolean(r.is_read) })),
  });
}));

// GET /api/notices/notifications (full notification history with filtering & pagination)
router.get('/notifications', authRequired, asyncH(async (req, res) => {
  await syncAutoNotificationsForUser(req.user);

  const { notification_type, is_read } = req.query;
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10) || 20));
  const offset = (page - 1) * limit;

  const conds = [`user_id = $1`];
  const params = [req.user.id];

  if (notification_type && ['notice', 'exam', 'fee', 'assignment', 'system'].includes(notification_type)) {
    params.push(notification_type);
    conds.push(`notification_type = $${params.length}`);
  }
  if (is_read === '0' || is_read === 'false' || is_read === '1' || is_read === 'true') {
    params.push(parseBool(is_read) ? 1 : 0);
    conds.push(`is_read = $${params.length}`);
  }

  const where = `WHERE ${conds.join(' AND ')}`;
  const [cntRes, unreadRes, rowsRes] = await Promise.all([
    query(`SELECT COUNT(*) AS cnt FROM notifications ${where}`, params),
    query(`SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = $1 AND is_read = 0`, [req.user.id]),
    query(
      `SELECT * FROM notifications ${where}
       ORDER BY is_read ASC, created_at DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(cntRes.rows[0]?.cnt) || 0;
  res.json({
    rows: rowsRes.rows.map((r) => ({ ...r, is_read: Boolean(r.is_read) })),
    unread_count: Number(unreadRes.rows[0]?.cnt) || 0,
    pagination: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
  });
}));

// POST /api/notices/notifications/read-all
router.post('/notifications/read-all', authRequired, asyncH(async (req, res) => {
  const { conds, params } = await buildNoticeVisibility(req.user, { lifecycle: 'active' });
  const uidIdx = params.length + 1;
  const noticeWhere = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  await Promise.all([
    query(`UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = $1 AND is_read = 0`, [req.user.id]),
    query(
      `INSERT IGNORE INTO notice_reads (notice_id, user_id)
       SELECT n.id, $${uidIdx} FROM notices n ${noticeWhere}`,
      [...params, req.user.id]
    ),
  ]);
  res.json({ ok: true });
}));

// POST /api/notices/notifications/:notifId/read
router.post('/notifications/:notifId/read', authRequired, asyncH(async (req, res) => {
  const notifId = parseIntOrNull(req.params.notifId);
  if (!notifId) return res.status(400).json({ error: 'Invalid notification ID' });

  const cur = await query(`SELECT id, notice_id FROM notifications WHERE id = $1 AND user_id = $2`, [notifId, req.user.id]);
  if (!cur.rows.length) return res.status(404).json({ error: 'Notification not found' });

  await query(`UPDATE notifications SET is_read = 1, read_at = NOW() WHERE id = $1`, [notifId]);
  if (cur.rows[0].notice_id) {
    await query(`INSERT IGNORE INTO notice_reads (notice_id, user_id) VALUES ($1, $2)`, [cur.rows[0].notice_id, req.user.id]);
  }
  res.json({ ok: true });
}));

// POST /api/notices/read-all (preserved legacy route)
router.post('/read-all', authRequired, asyncH(async (req, res) => {
  const { conds, params } = await buildNoticeVisibility(req.user, { lifecycle: 'active' });
  const uidIdx = params.length + 1;
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  await Promise.all([
    query(`INSERT IGNORE INTO notice_reads (notice_id, user_id) SELECT n.id, $${uidIdx} FROM notices n ${where}`, [...params, req.user.id]),
    query(`UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = $1 AND is_read = 0`, [req.user.id]),
  ]);
  res.json({ ok: true });
}));

// POST /api/notices/:id/read
router.post('/:id/read', authRequired, asyncH(async (req, res) => {
  const exists = await query('SELECT id FROM notices WHERE id=$1', [req.params.id]);
  if (!exists.rows.length) return res.status(404).json({ error: 'Notice not found' });
  await Promise.all([
    query('INSERT IGNORE INTO notice_reads (notice_id, user_id) VALUES ($1, $2)', [req.params.id, req.user.id]),
    query(`UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = $1 AND notice_id = $2`, [req.user.id, req.params.id]),
  ]);
  res.json({ ok: true });
}));

// GET /api/notices (preserves array response shape for backward compatibility!)
router.get('/', authRequired, requirePermission('notices', 'view'), asyncH(async (req, res) => {
  const { category, priority, target_role, lifecycle = 'active', search } = req.query;
  const { conds, params } = await buildNoticeVisibility(req.user, { lifecycle });

  if (category && NOTICE_CATEGORIES.includes(category)) {
    params.push(category);
    conds.push(`n.category = $${params.length}`);
  }
  if (priority && NOTICE_PRIORITIES.includes(priority)) {
    params.push(priority);
    conds.push(`n.priority = $${params.length}`);
  }
  if (target_role && TARGET_ROLES.includes(target_role)) {
    params.push(target_role);
    conds.push(`n.target_role = $${params.length}`);
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    params.push(q, q);
    conds.push(`(LOWER(n.title) LIKE $${params.length - 1} OR LOWER(n.description) LIKE $${params.length})`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const uidIdx = params.length + 1;

  const r = await query(
    `SELECT n.*,
            u.full_name AS author_name,
            c.name AS target_class_name,
            c.semester AS target_class_semester,
            tu.full_name AS target_user_name,
            tu.role AS target_user_role,
            CASE WHEN nr.id IS NOT NULL THEN 1 ELSE 0 END AS is_read
     FROM notices n
     LEFT JOIN users u ON u.id = n.created_by
     LEFT JOIN classes c ON c.id = n.target_class_id
     LEFT JOIN users tu ON tu.id = n.target_user_id
     LEFT JOIN notice_reads nr ON nr.notice_id = n.id AND nr.user_id = $${uidIdx}
     ${where}
     ORDER BY n.is_pinned DESC, n.created_at DESC
     LIMIT 200`,
    [...params, req.user.id]
  );

  res.json(
    r.rows.map((row) => ({
      ...row,
      is_read: Boolean(row.is_read),
      is_pinned: Boolean(row.is_pinned),
      has_attachment: Boolean(row.attachment_file_path),
    }))
  );
}));

// GET /api/notices/:id/attachment (protected download)
router.get('/:id/attachment', authRequired, requirePermission('notices', 'view'), asyncH(async (req, res) => {
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid notice ID' });

  const { conds, params } = await buildNoticeVisibility(req.user, { lifecycle: req.user.role === 'student' ? 'active' : 'all' });
  params.push(id);
  conds.push(`n.id = $${params.length}`);
  const r = await query(`SELECT n.* FROM notices n WHERE ${conds.join(' AND ')}`, params);
  if (!r.rows.length) return res.status(404).json({ error: 'Notice not found or forbidden' });

  const n = r.rows[0];
  if (!n.attachment_file_path) return res.status(404).json({ error: 'No attachment on this notice' });
  const resolved = path.resolve(n.attachment_file_path);
  if (!resolved.startsWith(storageDir) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Attachment file missing on server' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.download(resolved, n.attachment_original_name || 'notice_attachment');
}));

// POST /api/notices
router.post(
  '/',
  authRequired,
  requireRoles('admin', 'teacher', 'staff'),
  requirePermission('notices', 'create'),
  handleMulter(noticeUpload.single('attachment')),
  asyncH(async (req, res) => {
    const file = req.file;
    try {
      if (file) {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!verifyFileMagicBytes(file.path, ext)) {
          removeStoredFile(file.path);
          return res.status(400).json({ error: 'Attachment failed security file-signature validation' });
        }
      }

      const title = String(req.body.title || '').trim();
      const description = String(req.body.description || '').trim();
      const category = NOTICE_CATEGORIES.includes(req.body.category) ? req.body.category : 'general';
      const priority = NOTICE_PRIORITIES.includes(req.body.priority) ? req.body.priority : 'normal';
      const target_role = TARGET_ROLES.includes(req.body.target_role) ? req.body.target_role : 'all';
      const target_class_id = parseIntOrNull(req.body.target_class_id);
      const target_user_id = parseIntOrNull(req.body.target_user_id);
      const publish_date = req.body.publish_date ? String(req.body.publish_date).slice(0, 10) : getTodayStr();
      const expiry_date = req.body.expiry_date ? String(req.body.expiry_date).slice(0, 10) : null;
      const is_pinned = parseBool(req.body.is_pinned) ? 1 : 0;

      if (!title || !description) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'Title and description are required' });
      }
      if (!isValidDateStr(publish_date)) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'Valid publish_date (YYYY-MM-DD) is required' });
      }
      if (expiry_date && (!isValidDateStr(expiry_date) || expiry_date < publish_date)) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'expiry_date must be on or after publish_date' });
      }
      if (target_role === 'class' && !target_class_id) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'target_class_id is required when target_role is class' });
      }
      if (target_role === 'individual' && !target_user_id) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'target_user_id is required when target_role is individual' });
      }

      const ins = await query(
        `INSERT INTO notices
         (title, description, category, priority, target_role, target_class_id, target_user_id,
          publish_date, expiry_date, is_pinned, attachment_original_name, attachment_stored_name,
          attachment_file_path, attachment_mime_type, attachment_file_size, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          title.slice(0, 255),
          description,
          category,
          priority,
          target_role,
          target_class_id,
          target_user_id,
          publish_date,
          expiry_date,
          is_pinned,
          file ? file.originalname.slice(0, 250) : null,
          file ? file.filename : null,
          file ? file.path : null,
          file ? file.mimetype : null,
          file ? file.size : null,
          req.user.id,
        ]
      );

      const id = ins.insertId || ins.rows[0].id;
      const createdRes = await query(
        `SELECT n.*, u.full_name AS author_name, c.name AS target_class_name, tu.full_name AS target_user_name
         FROM notices n
         LEFT JOIN users u ON u.id = n.created_by
         LEFT JOIN classes c ON c.id = n.target_class_id
         LEFT JOIN users tu ON tu.id = n.target_user_id
         WHERE n.id=$1`,
        [id]
      );
      const created = createdRes.rows[0];

      await fanOutNewNoticeNotifications(created);

      await logAudit(req, {
        action: 'create',
        module: 'notices',
        entityType: 'notice',
        entityId: id,
        description: `Published ${category} notice "${created.title}" -> ${target_role}`,
      });

      res.status(201).json({
        ...created,
        is_pinned: Boolean(created.is_pinned),
        has_attachment: Boolean(created.attachment_file_path),
      });
    } catch (err) {
      removeStoredFile(file?.path);
      throw err;
    }
  })
);

// PUT /api/notices/:id
router.put(
  '/:id',
  authRequired,
  requireRoles('admin', 'teacher', 'staff'),
  requirePermission('notices', 'edit'),
  handleMulter(noticeUpload.single('attachment')),
  asyncH(async (req, res) => {
    const file = req.file;
    try {
      const id = parseIntOrNull(req.params.id);
      if (!id) { removeStoredFile(file?.path); return res.status(400).json({ error: 'Invalid notice ID' }); }

      const curRes = await query(`SELECT * FROM notices WHERE id=$1`, [id]);
      if (!curRes.rows.length) { removeStoredFile(file?.path); return res.status(404).json({ error: 'Notice not found' }); }
      const cur = curRes.rows[0];

      if (file) {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!verifyFileMagicBytes(file.path, ext)) {
          removeStoredFile(file.path);
          return res.status(400).json({ error: 'Attachment failed security verification' });
        }
      }

      const has = (k) => Object.prototype.hasOwnProperty.call(req.body, k);
      const title = has('title') ? String(req.body.title || '').trim() : cur.title;
      const description = has('description') ? String(req.body.description || '').trim() : cur.description;
      const category = has('category') ? req.body.category : cur.category;
      const priority = has('priority') ? req.body.priority : cur.priority;
      const target_role = has('target_role') ? req.body.target_role : cur.target_role;
      const target_class_id = has('target_class_id') ? parseIntOrNull(req.body.target_class_id) : cur.target_class_id;
      const target_user_id = has('target_user_id') ? parseIntOrNull(req.body.target_user_id) : cur.target_user_id;
      const publish_date = has('publish_date') ? (req.body.publish_date ? String(req.body.publish_date).slice(0, 10) : null) : cur.publish_date;
      const expiry_date = has('expiry_date') ? (req.body.expiry_date ? String(req.body.expiry_date).slice(0, 10) : null) : cur.expiry_date;
      const is_pinned = has('is_pinned') ? (parseBool(req.body.is_pinned) ? 1 : 0) : cur.is_pinned;

      if (!title || !description || !NOTICE_CATEGORIES.includes(category) || !NOTICE_PRIORITIES.includes(priority) || !TARGET_ROLES.includes(target_role)) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'Invalid notice fields' });
      }
      if (publish_date && expiry_date && String(expiry_date).slice(0, 10) < String(publish_date).slice(0, 10)) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'expiry_date must be on or after publish_date' });
      }

      let attOrig = cur.attachment_original_name;
      let attStored = cur.attachment_stored_name;
      let attPath = cur.attachment_file_path;
      let attMime = cur.attachment_mime_type;
      let attSize = cur.attachment_file_size;

      if (file) {
        removeStoredFile(cur.attachment_file_path);
        attOrig = file.originalname.slice(0, 250);
        attStored = file.filename;
        attPath = file.path;
        attMime = file.mimetype;
        attSize = file.size;
      } else if (parseBool(req.body.remove_attachment)) {
        removeStoredFile(cur.attachment_file_path);
        attOrig = attStored = attPath = attMime = attSize = null;
      }

      await query(
        `UPDATE notices
         SET title=$1, description=$2, category=$3, priority=$4, target_role=$5,
             target_class_id=$6, target_user_id=$7, publish_date=$8, expiry_date=$9,
             is_pinned=$10, attachment_original_name=$11, attachment_stored_name=$12,
             attachment_file_path=$13, attachment_mime_type=$14, attachment_file_size=$15
         WHERE id=$16`,
        [
          title.slice(0, 255),
          description,
          category,
          priority,
          target_role,
          target_class_id,
          target_user_id,
          publish_date,
          expiry_date,
          is_pinned,
          attOrig,
          attStored,
          attPath,
          attMime,
          attSize,
          id,
        ]
      );

      const updated = await query(`SELECT * FROM notices WHERE id=$1`, [id]);
      res.json({
        ...updated.rows[0],
        is_pinned: Boolean(updated.rows[0].is_pinned),
        has_attachment: Boolean(updated.rows[0].attachment_file_path),
      });
    } catch (err) {
      removeStoredFile(file?.path);
      throw err;
    }
  })
);

// DELETE /api/notices/:id
router.delete('/:id', authRequired, requireRoles('admin', 'teacher', 'staff'), requirePermission('notices', 'delete'), asyncH(async (req, res) => {
  const curRes = await query(`SELECT id, title, attachment_file_path FROM notices WHERE id=$1`, [req.params.id]);
  if (!curRes.rows.length) return res.status(404).json({ error: 'Notice not found' });

  const cur = curRes.rows[0];
  await query('DELETE FROM notices WHERE id=$1', [cur.id]);
  removeStoredFile(cur.attachment_file_path);

  await logAudit(req, {
    action: 'delete',
    module: 'notices',
    entityType: 'notice',
    entityId: cur.id,
    description: `Deleted notice "${cur.title}" (#${cur.id})`,
  });
  res.json({ ok: true, id: cur.id });
}));

module.exports = router;
