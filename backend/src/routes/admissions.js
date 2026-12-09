const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { body, validationResult } = require('express-validator');
const { query } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { verifyFileMagicBytes, safeRemoveFile, cleanupUploadedFiles } = require('../utils/fileSecurity');

const router = express.Router();

const VALID_STATUSES = ['pending', 'under_review', 'approved', 'rejected'];
const VALID_DOC_TYPES = [
  'photo', 'cnic', 'matric_certificate', 'inter_certificate',
  'character_certificate', 'domicile', 'other',
];

// Private non-static directory for sensitive admission documents
const storageDir = path.resolve(__dirname, '../../storage/admissions');
if (!fs.existsSync(storageDir)) fs.mkdirSync(storageDir, { recursive: true });

const avatarDir = path.resolve(process.env.UPLOAD_DIR || './uploads', 'avatars');
if (!fs.existsSync(avatarDir)) fs.mkdirSync(avatarDir, { recursive: true });

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const docUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, storageDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.bin';
      cb(null, `adm-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIMES.has(file.mimetype)) return cb(null, true);
    const err = new Error('Only PDF, JPG, PNG, or WebP files (max 5MB) are allowed');
    err.status = 400;
    return cb(err);
  },
});

const uploadFields = docUpload.fields([
  { name: 'photo', maxCount: 1 },
  { name: 'cnic_doc', maxCount: 1 },
  { name: 'matric_doc', maxCount: 1 },
  { name: 'inter_doc', maxCount: 1 },
  { name: 'character_doc', maxCount: 1 },
  { name: 'other_doc', maxCount: 1 },
]);

const FIELD_TO_DOC_TYPE = {
  photo: 'photo',
  cnic_doc: 'cnic',
  matric_doc: 'matric_certificate',
  inter_doc: 'inter_certificate',
  character_doc: 'character_certificate',
  other_doc: 'other',
};

function validateMagicBytesOnUploads(filesObj) {
  if (!filesObj) return null;
  for (const arr of Object.values(filesObj)) {
    for (const f of arr || []) {
      const ext = path.extname(f.originalname || '').toLowerCase();
      if (!verifyFileMagicBytes(f.path, ext)) {
        return `File "${path.basename(f.originalname || 'upload')}" failed security signature validation`;
      }
    }
  }
  return null;
}

async function saveUploadedDocs(admissionId, filesObj) {
  if (!filesObj) return;
  for (const [field, arr] of Object.entries(filesObj)) {
    const docType = VALID_DOC_TYPES.includes(FIELD_TO_DOC_TYPE[field]) ? FIELD_TO_DOC_TYPE[field] : 'other';
    for (const f of arr || []) {
      await query(
        `INSERT INTO admission_documents (admission_id, doc_type, original_name, stored_name, file_path, mime_type, file_size)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [admissionId, docType, (f.originalname || 'document').slice(0, 250), f.filename, f.path, f.mimetype, f.size]
      );
    }
  }
}

async function checkDuplicateAdmission(email, cnic, programApplied, excludeId = null) {
  const cleanEmail = String(email || '').toLowerCase().trim();
  const cleanCnicDigits = String(cnic || '').replace(/[^0-9]/g, '');
  const cleanProg = String(programApplied || '').trim();

  const conds = [
    `(LOWER(email) = LOWER($1) AND LOWER(program_applied) = LOWER($2) AND status != 'rejected')`,
  ];
  const params = [cleanEmail, cleanProg];

  if (cleanCnicDigits.length >= 4) {
    params.push(cleanCnicDigits);
    conds.push(`(cnic IS NOT NULL AND cnic != '' AND REPLACE(REPLACE(cnic, '-', ''), ' ', '') = $${params.length} AND LOWER(program_applied) = LOWER($2) AND status != 'rejected')`);
  }

  let sql = `SELECT id, application_number, status FROM admissions WHERE (${conds.join(' OR ')})`;
  if (excludeId) {
    params.push(excludeId);
    sql += ` AND id != $${params.length}`;
  }
  const dupAdm = await query(sql + ' LIMIT 1', params);
  if (dupAdm.rows.length) {
    return `An active admission (${dupAdm.rows[0].application_number || '#' + dupAdm.rows[0].id}) already exists for this applicant in ${cleanProg}.`;
  }

  // Also prevent applying again if already enrolled as a student in the same program
  const stuDup = await query(
    `SELECT s.roll_number FROM students s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN classes c ON c.id = s.class_id
     WHERE LOWER(u.email) = LOWER($1)
       AND (LOWER(COALESCE(s.program,'')) = LOWER($2) OR LOWER(COALESCE(c.name,'')) = LOWER($2))
     LIMIT 1`,
    [cleanEmail, cleanProg]
  );
  if (stuDup.rows.length) {
    return `This email is already enrolled in ${cleanProg} (Roll No: ${stuDup.rows[0].roll_number}).`;
  }

  return null;
}

function validateMarks(obtained, total) {
  if (obtained === undefined || obtained === null || obtained === '') {
    return { obtained: null, total: total || null, percentage: null };
  }
  const ob = Number(obtained);
  const tot = Number(total);
  if (Number.isNaN(ob) || Number.isNaN(tot) || ob < 0 || tot <= 0) {
    throw Object.assign(new Error('Obtained and total marks must be valid positive numbers'), { status: 400 });
  }
  if (ob > tot) {
    throw Object.assign(new Error('Obtained marks cannot exceed total marks'), { status: 400 });
  }
  return {
    obtained: ob,
    total: tot,
    percentage: Number(((ob / tot) * 100).toFixed(2)),
  };
}

// Public: List available programs & semesters from real classes table
router.get('/programs', asyncH(async (_req, res) => {
  const r = await query(
    `SELECT id, name, semester, academic_year FROM classes ORDER BY name, semester`
  );
  res.json(r.rows);
}));

// Public: Online Admission Application Submission
router.post('/apply',
  uploadFields,
  body('applicant_name').trim().isLength({ min: 2 }).withMessage('Applicant full name is required'),
  body('father_name').trim().isLength({ min: 2 }).withMessage('Father name is required'),
  body('email').isEmail().withMessage('Valid email address is required'),
  body('phone').trim().isLength({ min: 7 }).withMessage('Valid contact phone is required'),
  body('program_applied').trim().notEmpty().withMessage('Program selection is required'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) {
      cleanupUploadedFiles(req.files);
      return res.status(400).json({ error: errs.array()[0].msg, details: errs.array() });
    }
    const magicErr = validateMagicBytesOnUploads(req.files);
    if (magicErr) {
      cleanupUploadedFiles(req.files);
      return res.status(400).json({ error: magicErr });
    }

    const b = req.body || {};
    let marks;
    try {
      marks = validateMarks(b.obtained_marks, b.total_marks);
    } catch (e) {
      cleanupUploadedFiles(req.files);
      return res.status(e.status || 400).json({ error: e.message });
    }

    const dupMsg = await checkDuplicateAdmission(b.email, b.cnic, b.program_applied);
    if (dupMsg) {
      cleanupUploadedFiles(req.files);
      return res.status(409).json({ error: dupMsg });
    }

    const cleanEmail = b.email.toLowerCase().trim();
    const shift = b.shift === 'Evening' ? 'Evening' : 'Morning';

    const ins = await query(
      `INSERT INTO admissions (
         applicant_name, father_name, cnic, email, phone, dob, gender, address, city,
         guardian_name, guardian_relation, guardian_phone,
         program_applied, semester_applied, shift,
         previous_qualification, previous_institution, board_name, passing_year,
         obtained_marks, total_marks, percentage, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,'pending')`,
      [
        b.applicant_name.trim(), b.father_name.trim(), b.cnic ? String(b.cnic).trim() : null,
        cleanEmail, b.phone.trim(), b.dob || null, b.gender || null,
        b.address || null, b.city || 'Kamoke',
        b.guardian_name || b.father_name.trim(), b.guardian_relation || 'Father', b.guardian_phone || b.phone.trim(),
        b.program_applied.trim(), b.semester_applied || 'Semester 1', shift,
        b.previous_qualification || null, b.previous_institution || null,
        b.board_name || null, b.passing_year || null,
        marks.obtained, marks.total, marks.percentage,
      ]
    );

    const admId = ins.insertId || ins.rows[0].id;
    const appNo = `GGCC-ADM-${new Date().getFullYear()}-${String(admId).padStart(4, '0')}`;
    await query('UPDATE admissions SET application_number=$1 WHERE id=$2', [appNo, admId]);
    await saveUploadedDocs(admId, req.files);

    await logAudit(req, {
      action: 'apply',
      module: 'admissions',
      entityType: 'admission',
      entityId: admId,
      description: `Online admission submitted: ${b.applicant_name.trim()} (${appNo}) for ${b.program_applied.trim()}`,
      user: { id: null, name: b.applicant_name.trim(), role: 'applicant' },
    });

    res.status(201).json({
      id: admId,
      application_number: appNo,
      applicant_name: b.applicant_name.trim(),
      program_applied: b.program_applied.trim(),
      semester_applied: b.semester_applied || 'Semester 1',
      percentage: marks.percentage,
      status: 'pending',
    });
  })
);

// Public: Track Admission Status by application_number + email or cnic
router.get('/track', asyncH(async (req, res) => {
  const appNo = String(req.query.application_number || '').trim();
  const verify = String(req.query.verify || '').trim().toLowerCase();
  if (!appNo || !verify) {
    return res.status(400).json({ error: 'Application number and verification email or CNIC are required' });
  }

  const r = await query(
    `SELECT a.id, a.application_number, a.applicant_name, a.father_name, a.email, a.cnic,
            a.program_applied, a.semester_applied, a.shift, a.previous_qualification,
            a.obtained_marks, a.total_marks, a.percentage, a.merit_rank, a.merit_list_published,
            a.status, a.remarks, a.reviewed_at, a.enrolled_student_id, a.enrolled_at, a.created_at,
            s.roll_number AS enrolled_roll_number, s.admission_number AS student_admission_number,
            (SELECT COUNT(*) FROM admission_documents d WHERE d.admission_id = a.id) AS document_count
     FROM admissions a
     LEFT JOIN students s ON s.id = a.enrolled_student_id
     WHERE UPPER(a.application_number) = UPPER($1)
     LIMIT 1`,
    [appNo]
  );
  if (!r.rows.length) {
    return res.status(404).json({ error: 'No admission record matches this application number and verification detail' });
  }

  const row = r.rows[0];
  const emailMatch = (row.email || '').toLowerCase() === verify;
  const cleanVerifyCnic = verify.replace(/[^0-9]/g, '');
  const cleanRowCnic = (row.cnic || '').replace(/[^0-9]/g, '');
  const cnicMatch = cleanVerifyCnic.length >= 4 && cleanRowCnic === cleanVerifyCnic;

  if (!emailMatch && !cnicMatch) {
    return res.status(404).json({ error: 'No admission record matches this application number and verification detail' });
  }

  res.json({
    application_number: row.application_number,
    applicant_name: row.applicant_name,
    father_name: row.father_name,
    program_applied: row.program_applied,
    semester_applied: row.semester_applied,
    shift: row.shift,
    previous_qualification: row.previous_qualification,
    obtained_marks: row.obtained_marks,
    total_marks: row.total_marks,
    percentage: row.percentage,
    merit_rank: row.merit_list_published ? row.merit_rank : null,
    merit_list_published: Boolean(row.merit_list_published),
    status: row.status,
    remarks: row.remarks,
    reviewed_at: row.reviewed_at,
    enrolled: Boolean(row.enrolled_student_id),
    enrolled_roll_number: row.enrolled_roll_number || null,
    student_admission_number: row.student_admission_number || null,
    enrolled_at: row.enrolled_at,
    document_count: Number(row.document_count) || 0,
    created_at: row.created_at,
  });
}));

// Public: Published Merit List (no sensitive contact/CNIC exposed)
router.get('/merit-list/public', asyncH(async (req, res) => {
  const { program_applied, shift } = req.query;
  const conds = [`a.merit_list_published = 1`, `a.status != 'rejected'`];
  const params = [];
  if (program_applied) {
    params.push(program_applied);
    conds.push(`LOWER(a.program_applied) = LOWER($${params.length})`);
  }
  if (shift) {
    params.push(shift);
    conds.push(`a.shift = $${params.length}`);
  }
  const r = await query(
    `SELECT a.application_number, a.applicant_name, a.father_name,
            a.program_applied, a.semester_applied, a.shift,
            a.obtained_marks, a.total_marks, a.percentage, a.merit_rank, a.status,
            CASE WHEN a.enrolled_student_id IS NOT NULL THEN 1 ELSE 0 END AS is_enrolled
     FROM admissions a
     WHERE ${conds.join(' AND ')}
     ORDER BY a.program_applied, COALESCE(a.merit_rank, 999999) ASC, a.percentage DESC
     LIMIT 500`,
    params
  );
  res.json(r.rows.map((x) => ({ ...x, is_enrolled: Boolean(x.is_enrolled) })));
}));

// Admin/Staff: Merit List view (live ranked)
router.get('/merit-list', authRequired, requireRoles('admin', 'staff'), requirePermission('admissions', 'view'), asyncH(async (req, res) => {
  const { program_applied, shift } = req.query;
  const conds = [`a.status != 'rejected'`];
  const params = [];
  if (program_applied) {
    params.push(program_applied);
    conds.push(`LOWER(a.program_applied) = LOWER($${params.length})`);
  }
  if (shift) {
    params.push(shift);
    conds.push(`a.shift = $${params.length}`);
  }
  const r = await query(
    `SELECT a.id, a.application_number, a.applicant_name, a.father_name, a.email, a.phone,
            a.program_applied, a.semester_applied, a.shift, a.previous_qualification,
            a.obtained_marks, a.total_marks, a.percentage, a.merit_rank, a.merit_list_published,
            a.status, a.enrolled_student_id, a.created_at
     FROM admissions a
     WHERE ${conds.join(' AND ')}
     ORDER BY COALESCE(a.percentage, 0) DESC, COALESCE(a.obtained_marks, 0) DESC, a.created_at ASC
     LIMIT 500`,
    params
  );
  const ranked = r.rows.map((row, idx) => ({
    ...row,
    computed_rank: idx + 1,
    merit_list_published: Boolean(row.merit_list_published),
  }));
  res.json(ranked);
}));

// Admin/Staff: Publish / Unpublish Merit List for a program
router.post('/merit-list/publish',
  authRequired,
  requireRoles('admin', 'staff'),
  requirePermission('admissions', 'publish'),
  body('program_applied').trim().notEmpty().withMessage('Program is required to publish merit list'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) return res.status(400).json({ error: errs.array()[0].msg });

    const { program_applied, shift, publish = true } = req.body;
    const conds = [`LOWER(program_applied) = LOWER($1)`, `status != 'rejected'`];
    const params = [program_applied.trim()];
    if (shift) {
      params.push(shift);
      conds.push(`shift = $${params.length}`);
    }

    const candidates = await query(
      `SELECT id FROM admissions WHERE ${conds.join(' AND ')}
       ORDER BY COALESCE(percentage, 0) DESC, COALESCE(obtained_marks, 0) DESC, created_at ASC`,
      params
    );

    if (publish) {
      for (let i = 0; i < candidates.rows.length; i++) {
        await query(
          'UPDATE admissions SET merit_rank=$1, merit_list_published=1 WHERE id=$2',
          [i + 1, candidates.rows[i].id]
        );
      }
    } else {
      await query(
        `UPDATE admissions SET merit_list_published=0 WHERE ${conds.join(' AND ')}`,
        params
      );
    }

    await logAudit(req, {
      action: publish ? 'publish_merit' : 'unpublish_merit',
      module: 'admissions',
      entityType: 'merit_list',
      description: `${publish ? 'Published' : 'Unpublished'} merit list for ${program_applied}${shift ? ` (${shift})` : ''} — ${candidates.rows.length} applicants`,
    });

    res.json({ ok: true, count: candidates.rows.length, published: Boolean(publish) });
  })
);

// Admin/Staff: List all admissions with search, filters, sorting, pagination
router.get('/', authRequired, requireRoles('admin', 'staff'), requirePermission('admissions', 'view'), asyncH(async (req, res) => {
  const { search, program_applied, status, shift, sort_by, sort_dir } = req.query;
  const conds = [];
  const params = [];

  if (program_applied) {
    params.push(program_applied);
    conds.push(`LOWER(a.program_applied)=LOWER($${params.length})`);
  }
  if (status && VALID_STATUSES.includes(status)) {
    params.push(status);
    conds.push(`a.status=$${params.length}`);
  }
  if (shift) {
    params.push(shift);
    conds.push(`a.shift=$${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conds.push(
      `(LOWER(a.applicant_name) LIKE LOWER(${p}) OR LOWER(COALESCE(a.application_number,'')) LIKE LOWER(${p}) OR LOWER(a.email) LIKE LOWER(${p}) OR LOWER(COALESCE(a.cnic,'')) LIKE LOWER(${p}) OR LOWER(COALESCE(a.phone,'')) LIKE LOWER(${p}) OR LOWER(COALESCE(a.father_name,'')) LIKE LOWER(${p}))`
    );
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const SORT_MAP = {
    id: 'a.id',
    applicant_name: 'a.applicant_name',
    application_number: 'a.application_number',
    percentage: 'a.percentage',
    status: 'a.status',
    created_at: 'a.created_at',
  };
  const sortCol = SORT_MAP[sort_by] || 'a.created_at';
  const dir = String(sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 20));
  const offset = (page - 1) * limit;

  const [countRes, summaryRes, rowsRes] = await Promise.all([
    query(`SELECT COUNT(*) AS total FROM admissions a ${where}`, params),
    query(`
      SELECT COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END), 0) AS pending,
             COALESCE(SUM(CASE WHEN status='under_review' THEN 1 ELSE 0 END), 0) AS under_review,
             COALESCE(SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END), 0) AS approved,
             COALESCE(SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END), 0) AS rejected,
             COALESCE(SUM(CASE WHEN enrolled_student_id IS NOT NULL THEN 1 ELSE 0 END), 0) AS enrolled
      FROM admissions
    `),
    query(`
      SELECT a.*,
             rev.full_name AS reviewer_name,
             s.roll_number AS enrolled_roll_number,
             (SELECT COUNT(*) FROM admission_documents d WHERE d.admission_id = a.id) AS document_count
      FROM admissions a
      LEFT JOIN users rev ON rev.id = a.reviewed_by
      LEFT JOIN students s ON s.id = a.enrolled_student_id
      ${where}
      ORDER BY ${sortCol} ${dir}, a.id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `, [...params, limit, offset]),
  ]);

  const total = Number(countRes.rows[0]?.total) || 0;
  const sum = summaryRes.rows[0] || {};
  res.json({
    data: rowsRes.rows.map((r) => ({
      ...r,
      merit_list_published: Boolean(r.merit_list_published),
      document_count: Number(r.document_count) || 0,
    })),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      total: Number(sum.total) || 0,
      pending: Number(sum.pending) || 0,
      under_review: Number(sum.under_review) || 0,
      approved: Number(sum.approved) || 0,
      rejected: Number(sum.rejected) || 0,
      enrolled: Number(sum.enrolled) || 0,
    },
  });
}));

// Admin/Staff: Get single admission with documents
router.get('/:id', authRequired, requireRoles('admin', 'staff'), requirePermission('admissions', 'view'), asyncH(async (req, res) => {
  const r = await query(
    `SELECT a.*, rev.full_name AS reviewer_name,
            s.roll_number AS enrolled_roll_number, s.admission_number AS student_admission_number
     FROM admissions a
     LEFT JOIN users rev ON rev.id = a.reviewed_by
     LEFT JOIN students s ON s.id = a.enrolled_student_id
     WHERE a.id=$1`,
    [req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: 'Admission application not found' });

  const docsRes = await query(
    `SELECT id, admission_id, doc_type, original_name, mime_type, file_size, uploaded_at
     FROM admission_documents
     WHERE admission_id=$1
     ORDER BY id ASC`,
    [req.params.id]
  );

  res.json({
    ...r.rows[0],
    merit_list_published: Boolean(r.rows[0].merit_list_published),
    documents: docsRes.rows,
  });
}));

// Admin/Staff: Manual admission creation
router.post('/',
  authRequired,
  requireRoles('admin', 'staff'),
  requirePermission('admissions', 'create'),
  uploadFields,
  body('applicant_name').trim().isLength({ min: 2 }).withMessage('Applicant name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('program_applied').trim().notEmpty().withMessage('Program is required'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) {
      cleanupUploadedFiles(req.files);
      return res.status(400).json({ error: errs.array()[0].msg });
    }
    const magicErr = validateMagicBytesOnUploads(req.files);
    if (magicErr) {
      cleanupUploadedFiles(req.files);
      return res.status(400).json({ error: magicErr });
    }
    const b = req.body || {};
    let marks;
    try {
      marks = validateMarks(b.obtained_marks, b.total_marks);
    } catch (e) {
      cleanupUploadedFiles(req.files);
      return res.status(e.status || 400).json({ error: e.message });
    }

    const dupMsg = await checkDuplicateAdmission(b.email, b.cnic, b.program_applied);
    if (dupMsg) {
      cleanupUploadedFiles(req.files);
      return res.status(409).json({ error: dupMsg });
    }

    const ins = await query(
      `INSERT INTO admissions (
         applicant_name, father_name, cnic, email, phone, dob, gender, address, city,
         guardian_name, guardian_relation, guardian_phone,
         program_applied, semester_applied, shift,
         previous_qualification, previous_institution, board_name, passing_year,
         obtained_marks, total_marks, percentage, status, remarks
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,'pending',$23)`,
      [
        b.applicant_name.trim(), b.father_name || null, b.cnic ? String(b.cnic).trim() : null,
        b.email.toLowerCase().trim(), b.phone || null, b.dob || null, b.gender || null,
        b.address || null, b.city || 'Kamoke',
        b.guardian_name || b.father_name || null, b.guardian_relation || 'Father', b.guardian_phone || b.phone || null,
        b.program_applied.trim(), b.semester_applied || 'Semester 1', b.shift === 'Evening' ? 'Evening' : 'Morning',
        b.previous_qualification || null, b.previous_institution || null,
        b.board_name || null, b.passing_year || null,
        marks.obtained, marks.total, marks.percentage, b.remarks || null,
      ]
    );
    const admId = ins.insertId || ins.rows[0].id;
    const appNo = `GGCC-ADM-${new Date().getFullYear()}-${String(admId).padStart(4, '0')}`;
    await query('UPDATE admissions SET application_number=$1 WHERE id=$2', [appNo, admId]);
    await saveUploadedDocs(admId, req.files);

    await logAudit(req, {
      action: 'create',
      module: 'admissions',
      entityType: 'admission',
      entityId: admId,
      description: `Created admission application ${appNo} for ${b.applicant_name.trim()}`,
    });

    res.status(201).json({ id: admId, application_number: appNo });
  })
);

// Admin/Staff: Update admission application details
router.put('/:id',
  authRequired,
  requireRoles('admin', 'staff'),
  requirePermission('admissions', 'edit'),
  body('applicant_name').optional().trim().isLength({ min: 2 }).withMessage('Applicant name must be at least 2 characters'),
  body('email').optional().isEmail().withMessage('Valid email is required'),
  asyncH(async (req, res) => {
    const errs = validationResult(req);
    if (!errs.isEmpty()) return res.status(400).json({ error: errs.array()[0].msg });

    const curRes = await query('SELECT * FROM admissions WHERE id=$1', [req.params.id]);
    if (!curRes.rows.length) return res.status(404).json({ error: 'Admission application not found' });
    const cur = curRes.rows[0];
    const b = req.body || {};

    const nextEmail = b.email ? b.email.toLowerCase().trim() : cur.email;
    const nextCnic = b.cnic !== undefined ? (b.cnic ? String(b.cnic).trim() : null) : cur.cnic;
    const nextProg = b.program_applied ? b.program_applied.trim() : cur.program_applied;

    if (b.email || b.cnic !== undefined || b.program_applied) {
      const dupMsg = await checkDuplicateAdmission(nextEmail, nextCnic, nextProg, cur.id);
      if (dupMsg) return res.status(409).json({ error: dupMsg });
    }

    let marks = { obtained: cur.obtained_marks, total: cur.total_marks, percentage: cur.percentage };
    if (b.obtained_marks !== undefined || b.total_marks !== undefined) {
      marks = validateMarks(
        b.obtained_marks !== undefined ? b.obtained_marks : cur.obtained_marks,
        b.total_marks !== undefined ? b.total_marks : cur.total_marks
      );
    }

    await query(
      `UPDATE admissions SET
         applicant_name=COALESCE($1, applicant_name),
         father_name=COALESCE($2, father_name),
         cnic=$3,
         email=$4,
         phone=COALESCE($5, phone),
         dob=$6,
         gender=COALESCE($7, gender),
         city=COALESCE($8, city),
         address=COALESCE($9, address),
         guardian_name=COALESCE($10, guardian_name),
         guardian_phone=COALESCE($11, guardian_phone),
         program_applied=$12,
         semester_applied=COALESCE($13, semester_applied),
         shift=COALESCE($14, shift),
         previous_qualification=COALESCE($15, previous_qualification),
         previous_institution=COALESCE($16, previous_institution),
         board_name=COALESCE($17, board_name),
         passing_year=COALESCE($18, passing_year),
         obtained_marks=$19,
         total_marks=$20,
         percentage=$21
       WHERE id=$22`,
      [
        b.applicant_name ? b.applicant_name.trim() : null,
        b.father_name !== undefined ? (b.father_name || null) : null,
        nextCnic,
        nextEmail,
        b.phone !== undefined ? (b.phone || null) : null,
        b.dob !== undefined ? (b.dob || null) : cur.dob,
        b.gender || null,
        b.city !== undefined ? (b.city || null) : null,
        b.address !== undefined ? (b.address || null) : null,
        b.guardian_name !== undefined ? (b.guardian_name || null) : null,
        b.guardian_phone !== undefined ? (b.guardian_phone || null) : null,
        nextProg,
        b.semester_applied || null,
        b.shift === 'Evening' ? 'Evening' : (b.shift === 'Morning' ? 'Morning' : null),
        b.previous_qualification !== undefined ? (b.previous_qualification || null) : null,
        b.previous_institution !== undefined ? (b.previous_institution || null) : null,
        b.board_name !== undefined ? (b.board_name || null) : null,
        b.passing_year !== undefined ? (b.passing_year || null) : null,
        marks.obtained,
        marks.total,
        marks.percentage,
        cur.id,
      ]
    );

    await logAudit(req, {
      action: 'update',
      module: 'admissions',
      entityType: 'admission',
      entityId: cur.id,
      description: `Updated admission ${cur.application_number} (${b.applicant_name || cur.applicant_name})`,
    });

    const updated = await query('SELECT * FROM admissions WHERE id=$1', [cur.id]);
    res.json(updated.rows[0]);
  })
);

// Admin/Staff: Upload additional document to an admission
router.post('/:id/documents',
  authRequired,
  requireRoles('admin', 'staff'),
  requirePermission('admissions', 'edit'),
  asyncH(async (req, res, next) => {
    const r = await query('SELECT id FROM admissions WHERE id=$1', [req.params.id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Admission application not found' });
    next();
  }),
  docUpload.single('document'),
  asyncH(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Document file is required' });
    const ext = path.extname(req.file.originalname || '').toLowerCase();
    if (!verifyFileMagicBytes(req.file.path, ext)) {
      safeRemoveFile(req.file.path, storageDir);
      return res.status(400).json({ error: 'Uploaded document failed security signature validation' });
    }
    const docType = VALID_DOC_TYPES.includes(req.body?.doc_type) ? req.body.doc_type : 'other';
    const ins = await query(
      `INSERT INTO admission_documents (admission_id, doc_type, original_name, stored_name, file_path, mime_type, file_size)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [req.params.id, docType, (req.file.originalname || 'document').slice(0, 250), req.file.filename, req.file.path, req.file.mimetype, req.file.size]
    );
    const did = ins.insertId || ins.rows[0].id;
    const created = await query('SELECT id, admission_id, doc_type, original_name, mime_type, file_size, uploaded_at FROM admission_documents WHERE id=$1', [did]);
    res.status(201).json(created.rows[0]);
  })
);

// Admin/Staff: Secure authenticated download/preview of stored document
router.get('/:id/documents/:docId', authRequired, requireRoles('admin', 'staff'), requirePermission('admissions', 'view'), asyncH(async (req, res) => {
  const r = await query(
    'SELECT * FROM admission_documents WHERE id=$1 AND admission_id=$2',
    [req.params.docId, req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: 'Document not found' });
  const doc = r.rows[0];
  const resolved = path.resolve(doc.file_path);
  if (!resolved.startsWith(storageDir) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Document file missing on server' });
  }
  const safeFilename = path.basename(doc.original_name || doc.stored_name).replace(/["\r\n]/g, '_');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
  fs.createReadStream(resolved).pipe(res);
}));

// Admin/Staff: Review application (under_review / approved / rejected)
router.patch('/:id/review', authRequired, requireRoles('admin', 'staff'), requirePermission('admissions', 'edit'), asyncH(async (req, res) => {
  const { status, remarks } = req.body || {};
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
  }
  const r = await query('SELECT id, application_number, applicant_name, enrolled_student_id FROM admissions WHERE id=$1', [req.params.id]);
  if (!r.rows.length) return res.status(404).json({ error: 'Admission application not found' });
  if (r.rows[0].enrolled_student_id && status === 'rejected') {
    return res.status(400).json({ error: 'Cannot reject an applicant who is already enrolled as a student' });
  }

  await query(
    `UPDATE admissions SET status=$1, remarks=$2, reviewed_by=$3, reviewed_at=NOW() WHERE id=$4`,
    [status, remarks !== undefined ? (remarks || null) : null, req.user.id, req.params.id]
  );

  await logAudit(req, {
    action: `review_${status}`,
    module: 'admissions',
    entityType: 'admission',
    entityId: req.params.id,
    description: `Marked admission ${r.rows[0].application_number} (${r.rows[0].applicant_name}) as ${status}`,
  });

  res.json({ id: Number(req.params.id), status, remarks: remarks || null });
}));

// Admin/Staff: Convert approved applicant into an enrolled Student record
router.post('/:id/enroll', authRequired, requireRoles('admin', 'staff'), requirePermission('admissions', 'create'), asyncH(async (req, res) => {
  const admRes = await query('SELECT * FROM admissions WHERE id=$1', [req.params.id]);
  if (!admRes.rows.length) return res.status(404).json({ error: 'Admission application not found' });
  const adm = admRes.rows[0];

  if (adm.enrolled_student_id) {
    return res.status(409).json({ error: 'This applicant has already been converted into a student record' });
  }
  if (adm.status === 'rejected') {
    return res.status(400).json({ error: 'Rejected applications cannot be enrolled' });
  }
  if (adm.status !== 'approved' && !req.body?.approve_and_enroll) {
    return res.status(400).json({ error: 'Application must be approved before enrolling as a student' });
  }

  const cleanEmail = adm.email.toLowerCase().trim();
  const existingUser = await query('SELECT id FROM users WHERE email=$1', [cleanEmail]);
  if (existingUser.rows.length) {
    return res.status(409).json({ error: 'A portal user account with this applicant email already exists' });
  }

  const customRoll = req.body?.roll_number ? String(req.body.roll_number).trim() : null;
  if (customRoll) {
    const dupRoll = await query('SELECT id FROM students WHERE roll_number=$1', [customRoll]);
    if (dupRoll.rows.length) return res.status(409).json({ error: 'Roll number is already assigned to another student' });
  }

  // Resolve target class & section
  let targetClassId = req.body?.class_id ? parseInt(req.body.class_id, 10) : null;
  let programName = adm.program_applied;
  let semesterName = adm.semester_applied || 'Semester 1';
  let academicYear = `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`;

  if (!targetClassId) {
    const clsMatch = await query(
      `SELECT id, name, semester, academic_year FROM classes
       WHERE LOWER(name)=LOWER($1) AND LOWER(semester)=LOWER($2) LIMIT 1`,
      [adm.program_applied, semesterName]
    );
    if (clsMatch.rows.length) {
      targetClassId = clsMatch.rows[0].id;
      programName = clsMatch.rows[0].name;
      semesterName = clsMatch.rows[0].semester;
      academicYear = clsMatch.rows[0].academic_year || academicYear;
    } else {
      const clsLoose = await query('SELECT id, name, semester, academic_year FROM classes WHERE LOWER(name)=LOWER($1) LIMIT 1', [adm.program_applied]);
      if (clsLoose.rows.length) {
        targetClassId = clsLoose.rows[0].id;
        programName = clsLoose.rows[0].name;
        academicYear = clsLoose.rows[0].academic_year || academicYear;
      }
    }
  } else {
    const clsR = await query('SELECT id, name, semester, academic_year FROM classes WHERE id=$1', [targetClassId]);
    if (!clsR.rows.length) return res.status(400).json({ error: 'Selected class does not exist' });
    programName = clsR.rows[0].name;
    semesterName = req.body?.semester || clsR.rows[0].semester || semesterName;
    academicYear = clsR.rows[0].academic_year || academicYear;
  }

  const targetSectionId = req.body?.section_id ? parseInt(req.body.section_id, 10) : null;
  const rawPass = req.body?.password && String(req.body.password).length >= 6
    ? String(req.body.password)
    : `GGCC@${crypto.randomBytes(3).toString('hex')}`;
  const hash = await bcrypt.hash(rawPass, 10);

  const ur = await query(
    'INSERT INTO users (email, password_hash, role, full_name, phone, is_active) VALUES ($1,$2,$3,$4,$5,1)',
    [cleanEmail, hash, 'student', adm.applicant_name, adm.phone || null]
  );
  const uid = ur.insertId || ur.rows[0].id;
  const finalRoll = customRoll || `STU-${String(uid).padStart(4, '0')}`;
  const admNumber = adm.application_number || `ADM-${new Date().getFullYear()}-${String(uid).padStart(4, '0')}`;

  // Check if applicant uploaded a photo document to reuse for student profile
  let studentPhotoUrl = null;
  const photoDoc = await query(
    `SELECT file_path, stored_name FROM admission_documents WHERE admission_id=$1 AND doc_type='photo' ORDER BY id DESC LIMIT 1`,
    [adm.id]
  );
  if (photoDoc.rows.length && fs.existsSync(photoDoc.rows[0].file_path)) {
    const ext = path.extname(photoDoc.rows[0].stored_name) || '.jpg';
    const destName = `student-adm-${adm.id}-${Date.now()}${ext}`;
    const destPath = path.join(avatarDir, destName);
    fs.copyFileSync(photoDoc.rows[0].file_path, destPath);
    studentPhotoUrl = `/uploads/avatars/${destName}`;
  }

  let sid;
  try {
    const marksLabel = adm.obtained_marks != null && adm.total_marks != null
      ? `${adm.obtained_marks}/${adm.total_marks} (${adm.percentage}%)`
      : null;

    const sr = await query(
      `INSERT INTO students (
         user_id, admission_number, roll_number, full_name, father_name, program, email,
         photo_url, cnic, class_id, section_id, semester, shift, dob, gender, address, city,
         guardian_name, guardian_relation, guardian_phone,
         previous_school, previous_qualification, previous_marks, admission_date, student_status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,'active')`,
      [
        uid, admNumber, finalRoll, adm.applicant_name, adm.father_name, programName, cleanEmail,
        studentPhotoUrl, adm.cnic, targetClassId, targetSectionId, semesterName, adm.shift || 'Morning',
        adm.dob, adm.gender, adm.address, adm.city,
        adm.guardian_name || adm.father_name, adm.guardian_relation || 'Father', adm.guardian_phone || adm.phone,
        adm.previous_institution, adm.previous_qualification, marksLabel,
        new Date().toISOString().slice(0, 10),
      ]
    );
    sid = sr.insertId || sr.rows[0].id;
  } catch (err) {
    await query('DELETE FROM users WHERE id=$1', [uid]).catch(() => {});
    if (studentPhotoUrl) {
      const f = path.join(avatarDir, path.basename(studentPhotoUrl));
      if (fs.existsSync(f)) fs.unlink(f, () => {});
    }
    throw err;
  }

  let sectionName = null;
  if (targetSectionId) {
    const secR = await query('SELECT name FROM sections WHERE id=$1', [targetSectionId]);
    sectionName = secR.rows[0]?.name || null;
  }
  await query(
    `INSERT INTO student_academic_history (student_id, academic_year, program_name, semester, section_name, status, remarks, recorded_by)
     VALUES ($1,$2,$3,$4,$5,'enrolled',$6,$7)`,
    [sid, academicYear, programName, semesterName, sectionName, `Enrolled from admission ${admNumber}`, req.user.id]
  );

  await query(
    `UPDATE admissions SET status='approved', reviewed_by=COALESCE(reviewed_by,$1), reviewed_at=COALESCE(reviewed_at,NOW()), enrolled_student_id=$2, enrolled_at=NOW() WHERE id=$3`,
    [req.user.id, sid, adm.id]
  );

  await logAudit(req, {
    action: 'enroll',
    module: 'admissions',
    entityType: 'student',
    entityId: sid,
    description: `Converted admission ${admNumber} (${adm.applicant_name}) into student ${finalRoll}`,
  });

  res.status(201).json({
    student_id: sid,
    user_id: uid,
    roll_number: finalRoll,
    admission_number: admNumber,
    temporary_password: req.body?.password ? undefined : rawPass,
  });
}));

// Admin: Delete admission & remove stored document files
router.delete('/:id', authRequired, requireRoles('admin'), requirePermission('admissions', 'delete'), asyncH(async (req, res) => {
  const admRes = await query('SELECT id, application_number, applicant_name FROM admissions WHERE id=$1', [req.params.id]);
  if (!admRes.rows.length) return res.status(404).json({ error: 'Admission application not found' });

  const docs = await query('SELECT file_path FROM admission_documents WHERE admission_id=$1', [req.params.id]);
  for (const d of docs.rows) safeRemoveFile(d.file_path, storageDir);

  await query('DELETE FROM admissions WHERE id=$1', [req.params.id]);

  await logAudit(req, {
    action: 'delete',
    module: 'admissions',
    entityType: 'admission',
    entityId: req.params.id,
    description: `Deleted admission ${admRes.rows[0].application_number} (${admRes.rows[0].applicant_name})`,
  });

  res.json({ ok: true });
}));

module.exports = router;
