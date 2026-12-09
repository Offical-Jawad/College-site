const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { getTeacherAuthorizedScope, checkTeacherAuthorization } = require('../utils/rbac');
const { verifyFileMagicBytes, safeRemoveFile } = require('../utils/fileSecurity');

const router = express.Router();

const ASSIGNMENT_STATUSES = ['draft', 'published', 'closed'];
const storageDir = path.resolve(__dirname, '../../storage/assignments');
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

const SUBMISSION_EXTS = new Set(['.pdf', '.docx']);
const SUBMISSION_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream', // some clients send generic octet-stream for .docx; magic bytes verify PK header
]);

function parseIntOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function parseBool(val) {
  return val === true || val === 1 || val === '1' || val === 'true';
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

function normalizeDueDate(val) {
  if (!val) return null;
  const s = String(val).trim().replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s} 23:59:59`;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s)) return `${s}:00`;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) return s;
  return null;
}

function removeStoredFile(filePath) {
  safeRemoveFile(filePath, storageDir);
}

const assignmentUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, storageDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ATTACHMENT_EXTS.has(ext) ? ext : '.bin';
      cb(null, `asgn-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ATTACHMENT_EXTS.has(ext) && ATTACHMENT_MIMES.has(file.mimetype)) {
      return cb(null, true);
    }
    const err = new Error('Allowed attachment formats: PDF, DOCX, DOC, PPTX, TXT, PNG, JPG (max 10 MB)');
    err.status = 400;
    return cb(err);
  },
});

const submissionUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, storageDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = SUBMISSION_EXTS.has(ext) ? ext : '.bin';
      cb(null, `sub-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!SUBMISSION_EXTS.has(ext) || !SUBMISSION_MIMES.has(file.mimetype)) {
      const err = new Error('Only PDF (.pdf) or Word (.docx) files (max 10 MB) are accepted for submissions');
      err.status = 400;
      return cb(err);
    }
    if (ext === '.pdf' && file.mimetype !== 'application/pdf') {
      const err = new Error('PDF file must have application/pdf content type');
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

function handleMulter(mw) {
  return (req, res, next) => {
    mw(req, res, (err) => {
      if (!err) return next();
      const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 400 : 400);
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds 10 MB limit' : err.message;
      return res.status(status).json({ error: msg });
    });
  };
}

async function getStudentScope(userId) {
  const r = await query(`SELECT id, class_id, section_id, roll_number FROM students WHERE user_id=$1`, [userId]);
  return r.rows[0] || null;
}

// GET /api/assignments/meta
router.get('/meta', authRequired, asyncH(async (req, res) => {
  const isStudent = req.user.role === 'student';
  const [classesRes, sectionsRes] = await Promise.all([
    isStudent ? Promise.resolve({ rows: [] }) : query(`SELECT id, name, semester, academic_year FROM classes ORDER BY name, semester`),
    isStudent ? Promise.resolve({ rows: [] }) : query(`SELECT id, class_id, name FROM sections ORDER BY name`),
  ]);

  const secMap = new Map();
  for (const s of sectionsRes.rows) {
    if (!secMap.has(s.class_id)) secMap.set(s.class_id, []);
    secMap.get(s.class_id).push(s);
  }

  res.json({
    statuses: ASSIGNMENT_STATUSES,
    classes: classesRes.rows.map((c) => ({ ...c, sections: secMap.get(c.id) || [] })),
  });
}));

// GET /api/assignments
router.get('/', authRequired, requirePermission('assignments', 'view'), asyncH(async (req, res) => {
  const { class_id, subject_id, status, search, mine } = req.query;
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '15', 10) || 15));
  const offset = (page - 1) * limit;

  const isStudent = req.user.role === 'student';
  let student = null;
  if (isStudent) {
    student = await getStudentScope(req.user.id);
    if (!student || !student.class_id) {
      return res.json({ rows: [], pagination: { page, limit, total: 0, total_pages: 1 } });
    }
  }

  const conds = [];
  const params = [];

  if (isStudent) {
    params.push(student.class_id);
    conds.push(`a.class_id = $${params.length}`);
    conds.push(`a.status != 'draft'`);
    if (student.section_id) {
      params.push(student.section_id);
      conds.push(`(a.section_id IS NULL OR a.section_id = $${params.length})`);
    } else {
      conds.push(`a.section_id IS NULL`);
    }
  } else {
    if (req.user.role === 'teacher') {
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
      conds.push(`a.class_id IN (${inPh})`);
    }
    if (class_id) { params.push(class_id); conds.push(`a.class_id = $${params.length}`); }
    if (status && ASSIGNMENT_STATUSES.includes(status)) { params.push(status); conds.push(`a.status = $${params.length}`); }
    if (mine === '1' || mine === 'true') { params.push(req.user.id); conds.push(`a.teacher_id = $${params.length}`); }
  }

  if (subject_id) { params.push(subject_id); conds.push(`a.subject_id = $${params.length}`); }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    params.push(q); const p1 = params.length;
    params.push(q); const p2 = params.length;
    params.push(q); const p3 = params.length;
    conds.push(`(LOWER(a.title) LIKE $${p1} OR LOWER(sub.name) LIKE $${p2} OR LOWER(c.name) LIKE $${p3})`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const cntRes = await query(
    `SELECT COUNT(*) AS cnt
     FROM assignments a
     JOIN classes c ON c.id = a.class_id
     JOIN subjects sub ON sub.id = a.subject_id
     ${where}`,
    params
  );
  const total = Number(cntRes.rows[0].cnt) || 0;

  const nowStr = getKarachiNowStr();
  let extraCols = '';
  let extraJoin = '';
  const queryParams = [...params];

  if (isStudent) {
    queryParams.push(student.id);
    const stuIdx = queryParams.length;
    extraCols = `,
      mysub.id AS my_submission_id,
      mysub.status AS my_submission_status,
      mysub.is_late AS my_is_late,
      mysub.marks_obtained AS my_marks_obtained,
      mysub.feedback AS my_feedback,
      mysub.submitted_at AS my_submitted_at,
      mysub.file_original_name AS my_file_name,
      mysub.attempt_count AS my_attempt_count`;
    extraJoin = `LEFT JOIN assignment_submissions mysub ON mysub.assignment_id = a.id AND mysub.student_id = $${stuIdx}`;
  }

  queryParams.push(limit, offset);
  const rowsRes = await query(
    `SELECT a.*,
            c.name AS class_name, c.semester AS class_semester,
            sec.name AS section_name,
            sub.name AS subject_name, sub.code AS subject_code,
            u.full_name AS teacher_name,
            (SELECT COUNT(*) FROM assignment_submissions s1 WHERE s1.assignment_id = a.id) AS submissions_count,
            (SELECT COUNT(*) FROM assignment_submissions s2 WHERE s2.assignment_id = a.id AND s2.status = 'reviewed') AS reviewed_count,
            (SELECT COUNT(*) FROM assignment_submissions s3 WHERE s3.assignment_id = a.id AND s3.is_late = 1) AS late_count,
            (SELECT COUNT(*) FROM students st JOIN users su ON su.id = st.user_id
             WHERE st.class_id = a.class_id AND su.is_active = TRUE
               AND (a.section_id IS NULL OR st.section_id = a.section_id)) AS total_students
            ${extraCols}
     FROM assignments a
     JOIN classes c ON c.id = a.class_id
     LEFT JOIN sections sec ON sec.id = a.section_id
     JOIN subjects sub ON sub.id = a.subject_id
     LEFT JOIN users u ON u.id = a.teacher_id
     ${extraJoin}
     ${where}
     ORDER BY a.due_date DESC, a.id DESC
     LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}`,
    queryParams
  );

  res.json({
    rows: rowsRes.rows.map((r) => ({
      ...r,
      max_marks: Number(r.max_marks),
      allow_late_submission: Boolean(r.allow_late_submission),
      has_attachment: Boolean(r.attachment_file_path),
      is_past_due: String(r.due_date) < nowStr,
      submissions_count: Number(r.submissions_count) || 0,
      reviewed_count: Number(r.reviewed_count) || 0,
      late_count: Number(r.late_count) || 0,
      total_students: Number(r.total_students) || 0,
      ...(isStudent
        ? {
            my_submission: r.my_submission_id
              ? {
                  id: r.my_submission_id,
                  status: r.my_submission_status,
                  is_late: Boolean(r.my_is_late),
                  marks_obtained: r.my_marks_obtained !== null ? Number(r.my_marks_obtained) : null,
                  feedback: r.my_feedback,
                  submitted_at: r.my_submitted_at,
                  file_original_name: r.my_file_name,
                  attempt_count: Number(r.my_attempt_count) || 1,
                }
              : null,
          }
        : {}),
    })),
    pagination: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
  });
}));

// GET /api/assignments/:id (detail + roster/submissions for teacher/admin, or own submission for student)
router.get('/:id', authRequired, requirePermission('assignments', 'view'), asyncH(async (req, res) => {
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid assignment ID' });

  const r = await query(
    `SELECT a.*,
            c.name AS class_name, c.semester AS class_semester,
            sec.name AS section_name,
            sub.name AS subject_name, sub.code AS subject_code,
            u.full_name AS teacher_name
     FROM assignments a
     JOIN classes c ON c.id = a.class_id
     LEFT JOIN sections sec ON sec.id = a.section_id
     JOIN subjects sub ON sub.id = a.subject_id
     LEFT JOIN users u ON u.id = a.teacher_id
     WHERE a.id = $1`,
    [id]
  );
  if (!r.rows.length) return res.status(404).json({ error: 'Assignment not found' });
  const a = r.rows[0];
  const nowStr = getKarachiNowStr();

  if (req.user.role === 'teacher' && Number(a.teacher_id) !== Number(req.user.id)) {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: a.class_id, subjectId: a.subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  if (req.user.role === 'student') {
    const student = await getStudentScope(req.user.id);
    if (
      !student ||
      a.status === 'draft' ||
      Number(student.class_id) !== Number(a.class_id) ||
      (a.section_id && Number(student.section_id) !== Number(a.section_id))
    ) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const mySub = await query(
      `SELECT asub.*, ru.full_name AS reviewer_name
       FROM assignment_submissions asub
       LEFT JOIN users ru ON ru.id = asub.reviewed_by
       WHERE asub.assignment_id = $1 AND asub.student_id = $2`,
      [a.id, student.id]
    );
    const sub = mySub.rows[0] || null;
    return res.json({
      assignment: {
        ...a,
        max_marks: Number(a.max_marks),
        allow_late_submission: Boolean(a.allow_late_submission),
        has_attachment: Boolean(a.attachment_file_path),
        is_past_due: String(a.due_date) < nowStr,
      },
      my_submission: sub
        ? {
            ...sub,
            is_late: Boolean(sub.is_late),
            marks_obtained: sub.marks_obtained !== null ? Number(sub.marks_obtained) : null,
          }
        : null,
    });
  }

  // Admin / Teacher / Staff: return class roster merged with submissions
  const params = [a.id, a.class_id];
  let secClause = '';
  if (a.section_id) {
    params.push(a.section_id);
    secClause = `AND s.section_id = $${params.length}`;
  }
  const rosterRes = await query(
    `SELECT s.id AS student_id, s.roll_number, u.full_name AS student_name, u.email,
            sec.name AS section_name,
            asub.id AS submission_id, asub.submission_notes, asub.file_original_name,
            asub.file_size, asub.mime_type, asub.submitted_at, asub.is_late,
            asub.status AS submission_status, asub.marks_obtained, asub.feedback,
            asub.reviewed_at, asub.attempt_count, ru.full_name AS reviewer_name
     FROM students s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN sections sec ON sec.id = s.section_id
     LEFT JOIN assignment_submissions asub ON asub.assignment_id = $1 AND asub.student_id = s.id
     LEFT JOIN users ru ON ru.id = asub.reviewed_by
     WHERE s.class_id = $2 AND u.is_active = TRUE ${secClause}
     ORDER BY CASE WHEN asub.id IS NOT NULL THEN 0 ELSE 1 END, s.roll_number ASC, u.full_name ASC`,
    params
  );

  res.json({
    assignment: {
      ...a,
      max_marks: Number(a.max_marks),
      allow_late_submission: Boolean(a.allow_late_submission),
      has_attachment: Boolean(a.attachment_file_path),
      is_past_due: String(a.due_date) < nowStr,
    },
    roster: rosterRes.rows.map((row) => ({
      ...row,
      is_late: Boolean(row.is_late),
      marks_obtained: row.marks_obtained !== null ? Number(row.marks_obtained) : null,
      submission_status: row.submission_id ? row.submission_status : 'not_submitted',
    })),
  });
}));

// POST /api/assignments
router.post(
  '/',
  authRequired,
  requireRoles('admin', 'teacher'),
  requirePermission('assignments', 'create'),
  handleMulter(assignmentUpload.single('attachment')),
  asyncH(async (req, res) => {
    const file = req.file;
    try {
      if (file) {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!verifyFileMagicBytes(file.path, ext)) {
          removeStoredFile(file.path);
          return res.status(400).json({ error: 'Attachment file signature failed security verification' });
        }
      }

      const title = String(req.body.title || '').trim();
      const description = req.body.description ? String(req.body.description).trim() : null;
      const class_id = parseIntOrNull(req.body.class_id);
      const section_id = parseIntOrNull(req.body.section_id);
      const subject_id = parseIntOrNull(req.body.subject_id);
      const due_date = normalizeDueDate(req.body.due_date);
      const max_marks = req.body.max_marks !== undefined && req.body.max_marks !== '' ? Number(req.body.max_marks) : 100;
      const allow_late = req.body.allow_late_submission === undefined ? 1 : (parseBool(req.body.allow_late_submission) ? 1 : 0);
      const status = ASSIGNMENT_STATUSES.includes(req.body.status) ? req.body.status : 'published';

      if (!title) { removeStoredFile(file?.path); return res.status(400).json({ error: 'Assignment title is required' }); }
      if (!class_id || !subject_id) { removeStoredFile(file?.path); return res.status(400).json({ error: 'class_id and subject_id are required' }); }
      if (!due_date) { removeStoredFile(file?.path); return res.status(400).json({ error: 'Valid due_date (YYYY-MM-DD HH:MM) is required' }); }
      if (!Number.isFinite(max_marks) || max_marks <= 0 || max_marks > 1000) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'max_marks must be between 1 and 1000' });
      }

      const [cls, sub] = await Promise.all([
        query(`SELECT id FROM classes WHERE id=$1`, [class_id]),
        query(`SELECT id FROM subjects WHERE id=$1`, [subject_id]),
      ]);
      if (!cls.rows.length || !sub.rows.length) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'Selected class or subject not found' });
      }
      if (req.user.role === 'teacher') {
        const authz = await checkTeacherAuthorization(req.user.id, { classId: class_id, subjectId: subject_id });
        if (!authz.allowed) {
          removeStoredFile(file?.path);
          return res.status(403).json({ error: authz.reason });
        }
      }
      if (section_id) {
        const sec = await query(`SELECT id, class_id FROM sections WHERE id=$1`, [section_id]);
        if (!sec.rows.length || Number(sec.rows[0].class_id) !== Number(class_id)) {
          removeStoredFile(file?.path);
          return res.status(400).json({ error: 'Selected section does not belong to this class' });
        }
      }

      const ins = await query(
        `INSERT INTO assignments
         (title, description, class_id, section_id, subject_id, teacher_id, due_date, max_marks,
          allow_late_submission, status, attachment_original_name, attachment_stored_name,
          attachment_file_path, attachment_mime_type, attachment_file_size)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          title.slice(0, 200),
          description,
          class_id,
          section_id,
          subject_id,
          req.user.id,
          due_date,
          max_marks,
          allow_late,
          status,
          file ? file.originalname.slice(0, 250) : null,
          file ? file.filename : null,
          file ? file.path : null,
          file ? file.mimetype : null,
          file ? file.size : null,
        ]
      );

      const id = ins.insertId || ins.rows[0].id;
      const created = await query(
        `SELECT a.*, c.name AS class_name, c.semester AS class_semester, sub.name AS subject_name, u.full_name AS teacher_name
         FROM assignments a
         JOIN classes c ON c.id = a.class_id
         JOIN subjects sub ON sub.id = a.subject_id
         LEFT JOIN users u ON u.id = a.teacher_id
         WHERE a.id=$1`,
        [id]
      );

      await logAudit(req, {
        action: 'create',
        module: 'assignments',
        entityType: 'assignment',
        entityId: id,
        description: `Created assignment "${title}" for class #${class_id} (due ${due_date})`,
      });

      res.status(201).json({
        ...created.rows[0],
        max_marks: Number(created.rows[0].max_marks),
        allow_late_submission: Boolean(created.rows[0].allow_late_submission),
        has_attachment: Boolean(created.rows[0].attachment_file_path),
      });
    } catch (err) {
      removeStoredFile(file?.path);
      throw err;
    }
  })
);

// PUT /api/assignments/:id
router.put(
  '/:id',
  authRequired,
  requireRoles('admin', 'teacher'),
  requirePermission('assignments', 'edit'),
  handleMulter(assignmentUpload.single('attachment')),
  asyncH(async (req, res) => {
    const file = req.file;
    try {
      const id = parseIntOrNull(req.params.id);
      if (!id) { removeStoredFile(file?.path); return res.status(400).json({ error: 'Invalid assignment ID' }); }

      const curRes = await query(`SELECT * FROM assignments WHERE id=$1`, [id]);
      if (!curRes.rows.length) { removeStoredFile(file?.path); return res.status(404).json({ error: 'Assignment not found' }); }
      const cur = curRes.rows[0];

      if (req.user.role === 'teacher' && Number(cur.teacher_id) !== Number(req.user.id)) {
        const authzCur = await checkTeacherAuthorization(req.user.id, { classId: cur.class_id, subjectId: cur.subject_id });
        if (!authzCur.allowed) {
          removeStoredFile(file?.path);
          return res.status(403).json({ error: authzCur.reason });
        }
      }

      if (file) {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!verifyFileMagicBytes(file.path, ext)) {
          removeStoredFile(file.path);
          return res.status(400).json({ error: 'Attachment file signature failed security verification' });
        }
      }

      const has = (k) => Object.prototype.hasOwnProperty.call(req.body, k);
      const title = has('title') ? String(req.body.title || '').trim() : cur.title;
      const description = has('description') ? (req.body.description ? String(req.body.description).trim() : null) : cur.description;
      const class_id = has('class_id') ? parseIntOrNull(req.body.class_id) : cur.class_id;
      const section_id = has('section_id') ? parseIntOrNull(req.body.section_id) : cur.section_id;
      const subject_id = has('subject_id') ? parseIntOrNull(req.body.subject_id) : cur.subject_id;
      const due_date = has('due_date') ? normalizeDueDate(req.body.due_date) : cur.due_date;
      const max_marks = has('max_marks') ? Number(req.body.max_marks) : Number(cur.max_marks);
      const allow_late = has('allow_late_submission') ? (parseBool(req.body.allow_late_submission) ? 1 : 0) : cur.allow_late_submission;
      const status = has('status') ? req.body.status : cur.status;

      if (!title || !class_id || !subject_id || !due_date || !ASSIGNMENT_STATUSES.includes(status) || !Number.isFinite(max_marks) || max_marks <= 0) {
        removeStoredFile(file?.path);
        return res.status(400).json({ error: 'Invalid assignment update parameters' });
      }
      if (req.user.role === 'teacher') {
        const authzTarget = await checkTeacherAuthorization(req.user.id, { classId: class_id, subjectId: subject_id });
        if (!authzTarget.allowed) {
          removeStoredFile(file?.path);
          return res.status(403).json({ error: authzTarget.reason });
        }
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
        `UPDATE assignments
         SET title=$1, description=$2, class_id=$3, section_id=$4, subject_id=$5,
             due_date=$6, max_marks=$7, allow_late_submission=$8, status=$9,
             attachment_original_name=$10, attachment_stored_name=$11, attachment_file_path=$12,
             attachment_mime_type=$13, attachment_file_size=$14
         WHERE id=$15`,
        [
          title.slice(0, 200),
          description,
          class_id,
          section_id,
          subject_id,
          due_date,
          max_marks,
          allow_late,
          status,
          attOrig,
          attStored,
          attPath,
          attMime,
          attSize,
          id,
        ]
      );

      const updated = await query(`SELECT * FROM assignments WHERE id=$1`, [id]);
      res.json({
        ...updated.rows[0],
        max_marks: Number(updated.rows[0].max_marks),
        allow_late_submission: Boolean(updated.rows[0].allow_late_submission),
        has_attachment: Boolean(updated.rows[0].attachment_file_path),
      });
    } catch (err) {
      removeStoredFile(file?.path);
      throw err;
    }
  })
);

// DELETE /api/assignments/:id
router.delete('/:id', authRequired, requireRoles('admin', 'teacher'), requirePermission('assignments', 'delete'), asyncH(async (req, res) => {
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid assignment ID' });

  const curRes = await query(`SELECT * FROM assignments WHERE id=$1`, [id]);
  if (!curRes.rows.length) return res.status(404).json({ error: 'Assignment not found' });
  const a = curRes.rows[0];

  if (req.user.role === 'teacher' && Number(a.teacher_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'Teachers can only delete assignments they created' });
  }

  const subs = await query(`SELECT file_path FROM assignment_submissions WHERE assignment_id=$1`, [id]);
  await query(`DELETE FROM assignments WHERE id=$1`, [id]);

  removeStoredFile(a.attachment_file_path);
  for (const s of subs.rows) removeStoredFile(s.file_path);

  await logAudit(req, {
    action: 'delete',
    module: 'assignments',
    entityType: 'assignment',
    entityId: id,
    description: `Deleted assignment "${a.title}" (#${id})`,
  });
  res.json({ ok: true, id });
}));

// GET /api/assignments/:id/attachment (protected download)
router.get('/:id/attachment', authRequired, requirePermission('assignments', 'view'), asyncH(async (req, res) => {
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid assignment ID' });

  const r = await query(`SELECT * FROM assignments WHERE id=$1`, [id]);
  if (!r.rows.length) return res.status(404).json({ error: 'Assignment not found' });
  const a = r.rows[0];

  if (req.user.role === 'student') {
    const student = await getStudentScope(req.user.id);
    if (!student || a.status === 'draft' || Number(student.class_id) !== Number(a.class_id) || (a.section_id && Number(student.section_id) !== Number(a.section_id))) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  } else if (req.user.role === 'teacher' && Number(a.teacher_id) !== Number(req.user.id)) {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: a.class_id, subjectId: a.subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  if (!a.attachment_file_path) return res.status(404).json({ error: 'No attachment uploaded for this assignment' });
  const resolved = path.resolve(a.attachment_file_path);
  if (!resolved.startsWith(storageDir) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Attachment file missing on server' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.download(resolved, a.attachment_original_name || 'attachment');
}));

// POST /api/assignments/:id/submit (student PDF or DOCX submission)
router.post(
  '/:id/submit',
  authRequired,
  requireRoles('student'),
  requirePermission('assignments', 'create'),
  handleMulter(submissionUpload.single('file')),
  asyncH(async (req, res) => {
    const file = req.file;
    try {
      if (!file) return res.status(400).json({ error: 'Submission file (PDF or DOCX) is required' });

      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!verifyFileMagicBytes(file.path, ext)) {
        removeStoredFile(file.path);
        return res.status(400).json({ error: 'Invalid file signature: file contents do not match PDF or DOCX format' });
      }

      const id = parseIntOrNull(req.params.id);
      if (!id) { removeStoredFile(file.path); return res.status(400).json({ error: 'Invalid assignment ID' }); }

      const [assignRes, student] = await Promise.all([
        query(`SELECT * FROM assignments WHERE id=$1`, [id]),
        getStudentScope(req.user.id),
      ]);
      if (!assignRes.rows.length) { removeStoredFile(file.path); return res.status(404).json({ error: 'Assignment not found' }); }
      const a = assignRes.rows[0];

      if (!student || Number(student.class_id) !== Number(a.class_id) || (a.section_id && Number(student.section_id) !== Number(a.section_id))) {
        removeStoredFile(file.path);
        return res.status(403).json({ error: 'You are not enrolled in the class for this assignment' });
      }
      if (a.status !== 'published') {
        removeStoredFile(file.path);
        return res.status(400).json({ error: a.status === 'closed' ? 'This assignment is closed for submissions' : 'Assignment is not published yet' });
      }

      const nowStr = getKarachiNowStr();
      const isLate = nowStr > String(a.due_date) ? 1 : 0;
      if (isLate && !a.allow_late_submission) {
        removeStoredFile(file.path);
        return res.status(400).json({ error: 'Submission deadline has passed and late submissions are disabled' });
      }

      const notes = req.body.submission_notes ? String(req.body.submission_notes).trim().slice(0, 1000) : null;
      const nextStatus = isLate ? 'late' : 'submitted';

      const existingRes = await query(
        `SELECT * FROM assignment_submissions WHERE assignment_id=$1 AND student_id=$2`,
        [a.id, student.id]
      );

      let subId;
      if (existingRes.rows.length) {
        const cur = existingRes.rows[0];
        if (cur.status === 'reviewed') {
          removeStoredFile(file.path);
          return res.status(400).json({ error: 'This submission has already been graded. Resubmission is only allowed if requested by the teacher.' });
        }

        removeStoredFile(cur.file_path);
        await query(
          `UPDATE assignment_submissions
           SET submission_notes=$1, file_original_name=$2, file_stored_name=$3, file_path=$4,
               mime_type=$5, file_size=$6, submitted_at=NOW(), is_late=$7, status=$8,
               marks_obtained=NULL, attempt_count=attempt_count + 1
           WHERE id=$9`,
          [notes, file.originalname.slice(0, 250), file.filename, file.path, file.mimetype, file.size, isLate, nextStatus, cur.id]
        );
        subId = cur.id;
      } else {
        const ins = await query(
          `INSERT INTO assignment_submissions
           (assignment_id, student_id, submission_notes, file_original_name, file_stored_name,
            file_path, mime_type, file_size, is_late, status, attempt_count)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,1)`,
          [a.id, student.id, notes, file.originalname.slice(0, 250), file.filename, file.path, file.mimetype, file.size, isLate, nextStatus]
        );
        subId = ins.insertId || ins.rows[0].id;
      }

      const saved = await query(`SELECT * FROM assignment_submissions WHERE id=$1`, [subId]);
      await logAudit(req, {
        action: existingRes.rows.length ? 'resubmit' : 'submit',
        module: 'assignments',
        entityType: 'assignment_submission',
        entityId: subId,
        description: `Student #${student.id} submitted assignment #${a.id} (${isLate ? 'LATE' : 'ON TIME'})`,
      });

      res.status(201).json({
        ...saved.rows[0],
        is_late: Boolean(saved.rows[0].is_late),
      });
    } catch (err) {
      removeStoredFile(file?.path);
      throw err;
    }
  })
);

// PATCH /api/assignments/submissions/:subId/review (grade or request resubmission)
router.patch('/submissions/:subId/review', authRequired, requireRoles('admin', 'teacher'), requirePermission('assignments', 'edit'), asyncH(async (req, res) => {
  const subId = parseIntOrNull(req.params.subId);
  if (!subId) return res.status(400).json({ error: 'Invalid submission ID' });

  const subRes = await query(
    `SELECT asub.*, a.max_marks, a.title AS assignment_title, a.class_id, a.subject_id, a.teacher_id
     FROM assignment_submissions asub
     JOIN assignments a ON a.id = asub.assignment_id
     WHERE asub.id=$1`,
    [subId]
  );
  if (!subRes.rows.length) return res.status(404).json({ error: 'Submission not found' });
  const sub = subRes.rows[0];

  if (req.user.role === 'teacher' && Number(sub.teacher_id) !== Number(req.user.id)) {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: sub.class_id, subjectId: sub.subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const action = req.body.action === 'resubmit_requested' ? 'resubmit_requested' : 'grade';
  const feedback = req.body.feedback ? String(req.body.feedback).trim().slice(0, 1500) : null;

  if (action === 'resubmit_requested') {
    if (!feedback) {
      return res.status(400).json({ error: 'Feedback is required when requesting a resubmission' });
    }
    await query(
      `UPDATE assignment_submissions
       SET status='resubmit_requested', marks_obtained=NULL, feedback=$1, reviewed_by=$2, reviewed_at=NOW()
       WHERE id=$3`,
      [feedback, req.user.id, subId]
    );
  } else {
    const marks = req.body.marks_obtained !== undefined && req.body.marks_obtained !== '' ? Number(req.body.marks_obtained) : NaN;
    const maxMarks = Number(sub.max_marks);
    if (!Number.isFinite(marks) || marks < 0 || marks > maxMarks) {
      return res.status(400).json({ error: `marks_obtained must be between 0 and ${maxMarks}` });
    }
    await query(
      `UPDATE assignment_submissions
       SET status='reviewed', marks_obtained=$1, feedback=$2, reviewed_by=$3, reviewed_at=NOW()
       WHERE id=$4`,
      [marks, feedback, req.user.id, subId]
    );
  }

  const updated = await query(
    `SELECT asub.*, ru.full_name AS reviewer_name
     FROM assignment_submissions asub
     LEFT JOIN users ru ON ru.id = asub.reviewed_by
     WHERE asub.id=$1`,
    [subId]
  );

  await logAudit(req, {
    action: action === 'resubmit_requested' ? 'request_resubmit' : 'grade_submission',
    module: 'assignments',
    entityType: 'assignment_submission',
    entityId: subId,
    description: `${action === 'resubmit_requested' ? 'Requested resubmission' : `Awarded ${updated.rows[0].marks_obtained}/${sub.max_marks}`} for submission #${subId} ("${sub.assignment_title}")`,
  });

  res.json({
    ...updated.rows[0],
    is_late: Boolean(updated.rows[0].is_late),
    marks_obtained: updated.rows[0].marks_obtained !== null ? Number(updated.rows[0].marks_obtained) : null,
  });
}));

// GET /api/assignments/submissions/:subId/download (protected download)
router.get('/submissions/:subId/download', authRequired, requirePermission('assignments', 'view'), asyncH(async (req, res) => {
  const subId = parseIntOrNull(req.params.subId);
  if (!subId) return res.status(400).json({ error: 'Invalid submission ID' });

  const r = await query(
    `SELECT asub.*, s.user_id AS student_user_id, a.class_id, a.subject_id, a.teacher_id
     FROM assignment_submissions asub
     JOIN students s ON s.id = asub.student_id
     JOIN assignments a ON a.id = asub.assignment_id
     WHERE asub.id=$1`,
    [subId]
  );
  if (!r.rows.length) return res.status(404).json({ error: 'Submission not found' });
  const sub = r.rows[0];

  if (req.user.role === 'student' && Number(sub.student_user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (req.user.role === 'teacher' && Number(sub.teacher_id) !== Number(req.user.id)) {
    const authz = await checkTeacherAuthorization(req.user.id, { classId: sub.class_id, subjectId: sub.subject_id });
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  const resolved = path.resolve(sub.file_path);
  if (!resolved.startsWith(storageDir) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Submitted file not found on server' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.download(resolved, sub.file_original_name || 'submission');
}));

module.exports = router;
