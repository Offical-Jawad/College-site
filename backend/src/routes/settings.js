const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { query } = require('../db/pool');
const { authRequired, requireRoles } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');
const { verifyFileMagicBytes, safeRemoveFile } = require('../utils/fileSecurity');
const { stripSensitiveFields } = require('../utils/security');
const {
  SETTINGS_CATEGORIES,
  SENSITIVE_CATEGORIES,
  DEFAULT_SYSTEM_SETTINGS,
  DEFAULT_USER_PREFERENCES,
  validateCategoryPayload,
  loadAllSystemSettings,
  saveCategorySetting,
  getUserPreferences,
} = require('../utils/settings');

const router = express.Router();

const brandingDir = path.resolve(process.env.UPLOAD_DIR || './uploads', 'branding');
if (!fs.existsSync(brandingDir)) fs.mkdirSync(brandingDir, { recursive: true });

const LOGO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const LOGO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const logoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, brandingDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
      const safeExt = LOGO_EXTS.has(ext) ? ext : '.png';
      cb(null, `college-logo-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (LOGO_MIMES.has(file.mimetype)) return cb(null, true);
    const err = new Error('Logo must be a JPG, PNG, or WebP image (max 3MB)');
    err.status = 400;
    return cb(err);
  },
});

function handleMulter(mw) {
  return (req, res, next) => {
    mw(req, res, (err) => {
      if (err) return res.status(err.status || 400).json({ error: err.message || 'File upload failed' });
      return next();
    });
  };
}

// GET /api/settings/public (non-sensitive college branding & session summary)
router.get('/public', asyncH(async (_req, res) => {
  const all = await loadAllSystemSettings();
  res.json({
    college_profile: all.college_profile,
    academic_year: all.academic_year,
    semester: all.semester,
  });
}));

// GET /api/settings (admin gets full settings; non-admin gets safe college info + own preferences)
router.get('/', authRequired, asyncH(async (req, res) => {
  const [all, myPrefs, userRes] = await Promise.all([
    loadAllSystemSettings(),
    getUserPreferences(req.user.id),
    query('SELECT id, email, role, full_name, phone FROM users WHERE id=$1', [req.user.id]),
  ]);

  const isAdmin = req.user.role === 'admin';
  const system = {};
  for (const key of SETTINGS_CATEGORIES) {
    if (isAdmin || !SENSITIVE_CATEGORIES.has(key)) {
      system[key] = all[key];
    }
  }

  res.json({
    can_manage_system: isAdmin,
    system,
    my_preferences: myPrefs,
    user_profile: userRes.rows[0] || null,
  });
}));

// GET /api/settings/my-preferences
router.get('/my-preferences', authRequired, asyncH(async (req, res) => {
  const [myPrefs, userRes] = await Promise.all([
    getUserPreferences(req.user.id),
    query('SELECT id, email, role, full_name, phone FROM users WHERE id=$1', [req.user.id]),
  ]);
  res.json({
    my_preferences: myPrefs,
    user_profile: userRes.rows[0] || null,
  });
}));

// PUT /api/settings/my-preferences (any authenticated user updates their own prefs & profile contact)
router.put('/my-preferences', authRequired, asyncH(async (req, res) => {
  const cur = await getUserPreferences(req.user.id);
  const body = req.body || {};

  const np = body.notification_prefs || {};
  const validDigests = ['instant', 'daily', 'weekly', 'off'];
  const nextNotificationPrefs = {
    in_app_notices: np.in_app_notices !== undefined ? Boolean(np.in_app_notices) : cur.notification_prefs.in_app_notices,
    exam_reminders: np.exam_reminders !== undefined ? Boolean(np.exam_reminders) : cur.notification_prefs.exam_reminders,
    fee_due_alerts: np.fee_due_alerts !== undefined ? Boolean(np.fee_due_alerts) : cur.notification_prefs.fee_due_alerts,
    assignment_deadlines: np.assignment_deadlines !== undefined ? Boolean(np.assignment_deadlines) : cur.notification_prefs.assignment_deadlines,
    attendance_alerts: np.attendance_alerts !== undefined ? Boolean(np.attendance_alerts) : cur.notification_prefs.attendance_alerts,
    email_digest: validDigests.includes(np.email_digest) ? np.email_digest : cur.notification_prefs.email_digest,
  };

  const pp = body.profile_prefs || {};
  const validThemes = ['light', 'dark', 'auto'];
  const validDensities = ['comfortable', 'compact'];
  const validDateFormats = ['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY'];
  const nextProfilePrefs = {
    theme: validThemes.includes(pp.theme) ? pp.theme : cur.profile_prefs.theme,
    density: validDensities.includes(pp.density) ? pp.density : cur.profile_prefs.density,
    default_landing_page:
      pp.default_landing_page && String(pp.default_landing_page).startsWith('/app')
        ? String(pp.default_landing_page).slice(0, 60)
        : cur.profile_prefs.default_landing_page,
    date_format: validDateFormats.includes(pp.date_format) ? pp.date_format : cur.profile_prefs.date_format,
    timezone: pp.timezone ? String(pp.timezone).trim().slice(0, 60) : cur.profile_prefs.timezone,
  };

  if (body.user_profile && typeof body.user_profile === 'object') {
    const fullName = body.user_profile.full_name !== undefined ? String(body.user_profile.full_name).trim() : null;
    const phone = body.user_profile.phone !== undefined ? String(body.user_profile.phone || '').trim() : undefined;
    if (fullName !== null && (fullName.length < 2 || fullName.length > 150)) {
      return res.status(400).json({ error: 'Full name must be between 2 and 150 characters' });
    }
    if (phone !== undefined && phone.length > 30) {
      return res.status(400).json({ error: 'Phone number must be at most 30 characters' });
    }
    if (fullName || phone !== undefined) {
      await query(
        'UPDATE users SET full_name=COALESCE($1, full_name), phone=COALESCE($2, phone), updated_at=NOW() WHERE id=$3',
        [fullName || null, phone !== undefined ? (phone || null) : null, req.user.id]
      );
      if (fullName) {
        await Promise.all([
          query('UPDATE teachers SET full_name=$1 WHERE user_id=$2', [fullName, req.user.id]),
          query('UPDATE students SET full_name=$1 WHERE user_id=$2', [fullName, req.user.id]),
        ]);
      }
    }
  }

  await query(
    `INSERT INTO user_preferences (user_id, notification_prefs, profile_prefs)
     VALUES ($1,$2,$3)
     ON DUPLICATE KEY UPDATE
       notification_prefs=VALUES(notification_prefs),
       profile_prefs=VALUES(profile_prefs)`,
    [req.user.id, JSON.stringify(nextNotificationPrefs), JSON.stringify(nextProfilePrefs)]
  );

  await logAudit(req, {
    action: 'update_preferences',
    module: 'settings',
    entityType: 'user_preferences',
    entityId: req.user.id,
    description: `${req.user.name || req.user.email} updated personal notification/profile preferences`,
  });

  const userRes = await query('SELECT id, email, role, full_name, phone FROM users WHERE id=$1', [req.user.id]);
  res.json({
    ok: true,
    my_preferences: { notification_prefs: nextNotificationPrefs, profile_prefs: nextProfilePrefs },
    user_profile: userRes.rows[0] || null,
  });
}));

// POST /api/settings/logo (admin-only custom college logo upload with magic-byte validation)
router.post(
  '/logo',
  authRequired,
  requireRoles('admin'),
  handleMulter(logoUpload.single('logo')),
  asyncH(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Logo image file is required' });
    const ext = path.extname(req.file.originalname || '').toLowerCase() || '.png';
    if (!verifyFileMagicBytes(req.file.path, ext)) {
      safeRemoveFile(req.file.path, brandingDir);
      return res.status(400).json({ error: 'Logo image failed security magic-byte validation' });
    }

    const all = await loadAllSystemSettings();
    const prevLogo = all.college_profile.logo_url;
    if (prevLogo && prevLogo.startsWith('/uploads/branding/')) {
      safeRemoveFile(path.join(brandingDir, path.basename(prevLogo)), brandingDir);
    }

    const newLogoUrl = `/uploads/branding/${req.file.filename}`;
    const updatedProfile = { ...all.college_profile, logo_url: newLogoUrl };
    await saveCategorySetting('college_profile', updatedProfile, req.user.id);

    await logAudit(req, {
      action: 'upload_logo',
      module: 'settings',
      entityType: 'college_profile',
      description: 'Updated official college logo image',
    });

    res.json({ logo_url: newLogoUrl, college_profile: updatedProfile });
  })
);

// POST /api/settings/backup/export (admin-only sanitized MySQL snapshot download)
router.post('/backup/export', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  const tables = [
    'users',
    'classes',
    'sections',
    'subjects',
    'students',
    'teachers',
    'staff_profiles',
    'admissions',
    'attendance',
    'timetable',
    'exams',
    'exam_schedules',
    'exam_marks',
    'fee_structures',
    'fee_invoices',
    'fee_payments',
    'notices',
    'role_permissions',
    'system_settings',
  ];

  const snapshotData = {};
  const counts = {};
  for (const tbl of tables) {
    const r = await query(`SELECT * FROM \`${tbl}\``);
    snapshotData[tbl] = stripSensitiveFields(r.rows);
    counts[tbl] = r.rows.length;
  }

  const all = await loadAllSystemSettings();
  const stampIso = new Date().toISOString();
  const nextBackup = {
    ...all.backup,
    last_backup_at: stampIso,
    last_backup_by: req.user.name || req.user.email,
  };
  await saveCategorySetting('backup', nextBackup, req.user.id);

  await logAudit(req, {
    action: 'backup_export',
    module: 'settings',
    entityType: 'backup',
    description: `Generated full sanitized MySQL backup (${Object.values(counts).reduce((a, b) => a + b, 0)} rows across ${tables.length} tables)`,
  });

  const payload = {
    institution: all.college_profile.college_name,
    generated_at: stampIso,
    generated_by: req.user.email,
    table_counts: counts,
    data: snapshotData,
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ggcc-scholaros-backup-${stampIso.slice(0, 10)}.json"`);
  res.send(JSON.stringify(payload, null, 2));
}));

// POST /api/settings/reset (admin-only reset of one category or all categories)
router.post('/reset', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  const target = req.body?.category;
  if (target && !SETTINGS_CATEGORIES.includes(target)) {
    return res.status(400).json({ error: `Invalid category. Allowed: ${SETTINGS_CATEGORIES.join(', ')}` });
  }
  const cats = target ? [target] : SETTINGS_CATEGORIES;
  for (const cat of cats) {
    await saveCategorySetting(cat, JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SETTINGS[cat])), req.user.id);
  }
  await logAudit(req, {
    action: 'reset_settings',
    module: 'settings',
    entityType: 'system_settings',
    entityId: target || 'all',
    description: `Reset system settings to defaults (${target || 'all categories'})`,
  });
  const all = await loadAllSystemSettings();
  res.json({ ok: true, system: all });
}));

// PUT /api/settings/:category (admin-only validated update per category)
router.put('/:category', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  const category = String(req.params.category || '').trim();
  if (!SETTINGS_CATEGORIES.includes(category)) {
    return res.status(404).json({ error: `Unknown settings category "${category}"` });
  }

  const all = await loadAllSystemSettings();
  const payload = category === 'backup'
    ? { ...req.body, last_backup_at: all.backup.last_backup_at, last_backup_by: all.backup.last_backup_by }
    : req.body;

  const validated = validateCategoryPayload(category, payload);
  if (validated.error) {
    return res.status(400).json({ error: validated.error });
  }

  await saveCategorySetting(category, validated.data, req.user.id);
  await logAudit(req, {
    action: 'update',
    module: 'settings',
    entityType: category,
    description: `Updated "${category}" system settings`,
  });

  res.json({ ok: true, category, data: validated.data });
}));

module.exports = router;
