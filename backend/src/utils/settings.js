const { query } = require('../db/pool');

const SETTINGS_CATEGORIES = [
  'college_profile',
  'academic_year',
  'semester',
  'grading',
  'attendance',
  'fees',
  'notifications',
  'backup',
];

const SENSITIVE_CATEGORIES = new Set([
  'grading',
  'attendance',
  'fees',
  'notifications',
  'backup',
]);

const VALID_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const VALID_TERMS = ['Fall', 'Spring', 'Summer', 'Annual'];
const VALID_BACKUP_FREQ = ['daily', 'weekly', 'monthly'];

const DEFAULT_SYSTEM_SETTINGS = {
  college_profile: {
    college_name: 'Govt. Graduate College of Commerce, Kamoke',
    short_name: 'GGCC Kamoke',
    principal_name: 'Rana Sarfraz Nawaz',
    tagline: 'Excellence in Commerce, IT & Higher Education',
    email: 'ranasarfraznawaz@gmail.com',
    phone: '0301-6625414',
    whatsapp: '923016625414',
    facebook_url: 'https://www.facebook.com/share/1A8FPFh3dp/',
    address: 'G.T. Road, Kamoke, District Gujranwala, Punjab, Pakistan',
    city: 'Kamoke',
    logo_url: '/images/ggcc-logo.jpg',
  },
  academic_year: {
    current_session: '2025-2026',
    session_start_date: '2025-09-01',
    session_end_date: '2026-06-30',
    admissions_open: true,
    allow_mid_session_enrollment: true,
  },
  semester: {
    active_term: 'Spring',
    default_semester: 'Semester 1',
    max_semesters_bs: 8,
    max_semesters_adp: 4,
    promotion_min_percentage: 40,
    semester_duration_weeks: 18,
  },
  grading: {
    default_passing_percentage: 40,
    default_total_marks: 100,
    absent_counts_as_fail: true,
    late_submission_penalty_pct: 10,
    scale: [
      { grade: 'A+', min_pct: 90, gpa: 4.0, remark: 'Outstanding' },
      { grade: 'A', min_pct: 80, gpa: 3.7, remark: 'Excellent' },
      { grade: 'B', min_pct: 70, gpa: 3.0, remark: 'Very Good' },
      { grade: 'C', min_pct: 60, gpa: 2.3, remark: 'Good' },
      { grade: 'D', min_pct: 50, gpa: 1.7, remark: 'Fair' },
      { grade: 'E', min_pct: 40, gpa: 1.0, remark: 'Satisfactory' },
      { grade: 'F', min_pct: 0, gpa: 0.0, remark: 'Needs Improvement' },
    ],
  },
  attendance: {
    minimum_required_pct: 75,
    low_attendance_alert_pct: 75,
    late_weight_factor: 0.5,
    prevent_duplicate_daily: true,
    allow_teacher_backdate_days: 7,
    working_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  },
  fees: {
    currency_symbol: 'Rs.',
    default_due_days: 15,
    auto_mark_overdue: true,
    late_fee_fine_per_day: 50,
    late_fee_max_cap: 1500,
    allow_partial_payments: true,
    challan_footer_note: 'Payable at designated bank branch on or before due date. Keep student copy safe.',
  },
  notifications: {
    enable_in_app_notifications: true,
    auto_notify_new_notices: true,
    exam_reminder_days_before: 3,
    fee_due_reminder_days_before: 5,
    assignment_deadline_hours_before: 24,
    default_notice_expiry_days: 30,
  },
  backup: {
    auto_backup_enabled: true,
    frequency: 'daily',
    backup_time: '02:00',
    retention_days: 30,
    include_uploaded_files: false,
    last_backup_at: null,
    last_backup_by: null,
  },
};

const DEFAULT_USER_PREFERENCES = {
  notification_prefs: {
    in_app_notices: true,
    exam_reminders: true,
    fee_due_alerts: true,
    assignment_deadlines: true,
    attendance_alerts: true,
    email_digest: 'daily',
  },
  profile_prefs: {
    theme: 'light',
    density: 'comfortable',
    default_landing_page: '/app',
    date_format: 'DD/MM/YYYY',
    timezone: 'Asia/Karachi',
  },
};

let cache = null;

function invalidateSettingsCache() {
  cache = null;
}

function cloneDefault(val) {
  return JSON.parse(JSON.stringify(val));
}

function isValidEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim());
}

function isValidDateStr(d) {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return false;
  const dt = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === String(d);
}

function isValidHttpUrl(u) {
  if (!u) return true;
  try {
    const parsed = new URL(String(u));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function validateCategoryPayload(category, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'Settings payload must be a JSON object' };
  }
  const base = cloneDefault(DEFAULT_SYSTEM_SETTINGS[category]);

  if (category === 'college_profile') {
    const college_name = String(raw.college_name ?? base.college_name).trim();
    const short_name = String(raw.short_name ?? base.short_name).trim();
    const principal_name = String(raw.principal_name ?? base.principal_name).trim();
    const tagline = String(raw.tagline ?? base.tagline).trim();
    const email = String(raw.email ?? base.email).trim();
    const phone = String(raw.phone ?? base.phone).trim();
    const whatsapp = String(raw.whatsapp ?? base.whatsapp).trim();
    const facebook_url = String(raw.facebook_url ?? base.facebook_url ?? '').trim();
    const address = String(raw.address ?? base.address).trim();
    const city = String(raw.city ?? base.city).trim();
    const logo_url = String(raw.logo_url ?? base.logo_url).trim();

    if (college_name.length < 3 || college_name.length > 180) return { error: 'College name must be 3-180 characters' };
    if (short_name.length < 2 || short_name.length > 50) return { error: 'Short name must be 2-50 characters' };
    if (principal_name.length < 2 || principal_name.length > 120) return { error: 'Principal name must be 2-120 characters' };
    if (!isValidEmail(email)) return { error: 'Valid college contact email is required' };
    if (phone.length < 5 || phone.length > 30) return { error: 'Contact phone must be 5-30 characters' };
    if (!isValidHttpUrl(facebook_url)) return { error: 'Facebook URL must be a valid http/https link' };
    if (!logo_url.startsWith('/')) return { error: 'Logo path must be a relative asset URL' };

    return {
      data: {
        college_name,
        short_name,
        principal_name,
        tagline: tagline.slice(0, 180),
        email,
        phone,
        whatsapp: whatsapp.slice(0, 30),
        facebook_url,
        address: address.slice(0, 300),
        city: city.slice(0, 80),
        logo_url: logo_url.slice(0, 300),
      },
    };
  }

  if (category === 'academic_year') {
    const current_session = String(raw.current_session ?? base.current_session).trim();
    const session_start_date = String(raw.session_start_date ?? base.session_start_date).slice(0, 10);
    const session_end_date = String(raw.session_end_date ?? base.session_end_date).slice(0, 10);
    if (!/^\d{4}-\d{4}$/.test(current_session)) {
      return { error: 'Academic session must follow YYYY-YYYY format (e.g. 2025-2026)' };
    }
    if (!isValidDateStr(session_start_date) || !isValidDateStr(session_end_date)) {
      return { error: 'Valid session_start_date and session_end_date (YYYY-MM-DD) are required' };
    }
    if (session_end_date <= session_start_date) {
      return { error: 'Session end date must be after session start date' };
    }
    return {
      data: {
        current_session,
        session_start_date,
        session_end_date,
        admissions_open: Boolean(raw.admissions_open ?? base.admissions_open),
        allow_mid_session_enrollment: Boolean(raw.allow_mid_session_enrollment ?? base.allow_mid_session_enrollment),
      },
    };
  }

  if (category === 'semester') {
    const active_term = String(raw.active_term ?? base.active_term).trim();
    const default_semester = String(raw.default_semester ?? base.default_semester).trim();
    const max_semesters_bs = Number(raw.max_semesters_bs ?? base.max_semesters_bs);
    const max_semesters_adp = Number(raw.max_semesters_adp ?? base.max_semesters_adp);
    const promotion_min_percentage = Number(raw.promotion_min_percentage ?? base.promotion_min_percentage);
    const semester_duration_weeks = Number(raw.semester_duration_weeks ?? base.semester_duration_weeks);

    if (!VALID_TERMS.includes(active_term)) return { error: `active_term must be one of: ${VALID_TERMS.join(', ')}` };
    if (!default_semester || default_semester.length > 50) return { error: 'Valid default_semester is required' };
    if (!Number.isInteger(max_semesters_bs) || max_semesters_bs < 1 || max_semesters_bs > 12) return { error: 'BS max semesters must be between 1 and 12' };
    if (!Number.isInteger(max_semesters_adp) || max_semesters_adp < 1 || max_semesters_adp > 8) return { error: 'ADP max semesters must be between 1 and 8' };
    if (!Number.isFinite(promotion_min_percentage) || promotion_min_percentage < 0 || promotion_min_percentage > 100) return { error: 'Promotion minimum percentage must be between 0 and 100' };
    if (!Number.isInteger(semester_duration_weeks) || semester_duration_weeks < 8 || semester_duration_weeks > 52) return { error: 'Semester duration weeks must be between 8 and 52' };

    return {
      data: {
        active_term,
        default_semester,
        max_semesters_bs,
        max_semesters_adp,
        promotion_min_percentage,
        semester_duration_weeks,
      },
    };
  }

  if (category === 'grading') {
    const default_passing_percentage = Number(raw.default_passing_percentage ?? base.default_passing_percentage);
    const default_total_marks = Number(raw.default_total_marks ?? base.default_total_marks);
    const late_submission_penalty_pct = Number(raw.late_submission_penalty_pct ?? base.late_submission_penalty_pct);
    const rawScale = Array.isArray(raw.scale) ? raw.scale : base.scale;

    if (!Number.isFinite(default_passing_percentage) || default_passing_percentage < 1 || default_passing_percentage > 90) {
      return { error: 'Passing percentage must be between 1 and 90' };
    }
    if (!Number.isFinite(default_total_marks) || default_total_marks < 10 || default_total_marks > 1000) {
      return { error: 'Default total marks must be between 10 and 1000' };
    }
    if (!Number.isFinite(late_submission_penalty_pct) || late_submission_penalty_pct < 0 || late_submission_penalty_pct > 100) {
      return { error: 'Late submission penalty must be between 0 and 100%' };
    }
    if (!rawScale.length || rawScale.length > 12) {
      return { error: 'Grading scale must contain 1 to 12 grade bands' };
    }

    const scale = [];
    const seenMin = new Set();
    for (const band of rawScale) {
      const grade = String(band?.grade || '').trim().slice(0, 10);
      const min_pct = Number(band?.min_pct);
      const gpa = Number(band?.gpa ?? 0);
      const remark = String(band?.remark || '').trim().slice(0, 60);
      if (!grade) return { error: 'Each grade band must have a grade label' };
      if (!Number.isFinite(min_pct) || min_pct < 0 || min_pct > 100) {
        return { error: `Grade "${grade}" min_pct must be between 0 and 100` };
      }
      if (seenMin.has(min_pct)) return { error: `Duplicate min_pct threshold (${min_pct}%) in grading scale` };
      seenMin.add(min_pct);
      if (!Number.isFinite(gpa) || gpa < 0 || gpa > 5) return { error: `Grade "${grade}" GPA must be between 0.0 and 5.0` };
      scale.push({ grade, min_pct, gpa: Math.round(gpa * 100) / 100, remark });
    }
    scale.sort((a, b) => b.min_pct - a.min_pct);

    return {
      data: {
        default_passing_percentage,
        default_total_marks,
        absent_counts_as_fail: Boolean(raw.absent_counts_as_fail ?? base.absent_counts_as_fail),
        late_submission_penalty_pct,
        scale,
      },
    };
  }

  if (category === 'attendance') {
    const minimum_required_pct = Number(raw.minimum_required_pct ?? base.minimum_required_pct);
    const low_attendance_alert_pct = Number(raw.low_attendance_alert_pct ?? base.low_attendance_alert_pct);
    const late_weight_factor = Number(raw.late_weight_factor ?? base.late_weight_factor);
    const allow_teacher_backdate_days = Number(raw.allow_teacher_backdate_days ?? base.allow_teacher_backdate_days);
    const rawDays = Array.isArray(raw.working_days) ? raw.working_days : base.working_days;
    const working_days = [...new Set(rawDays.filter((d) => VALID_DAYS.includes(d)))];

    if (!Number.isFinite(minimum_required_pct) || minimum_required_pct < 1 || minimum_required_pct > 100) {
      return { error: 'Minimum required attendance % must be between 1 and 100' };
    }
    if (!Number.isFinite(low_attendance_alert_pct) || low_attendance_alert_pct < 1 || low_attendance_alert_pct > 100) {
      return { error: 'Low attendance alert % must be between 1 and 100' };
    }
    if (!Number.isFinite(late_weight_factor) || late_weight_factor < 0 || late_weight_factor > 1) {
      return { error: 'Late weight factor must be between 0 and 1' };
    }
    if (!Number.isInteger(allow_teacher_backdate_days) || allow_teacher_backdate_days < 0 || allow_teacher_backdate_days > 365) {
      return { error: 'Backdate window must be 0 to 365 days' };
    }
    if (!working_days.length) return { error: 'Select at least one working day' };

    return {
      data: {
        minimum_required_pct,
        low_attendance_alert_pct,
        late_weight_factor,
        prevent_duplicate_daily: Boolean(raw.prevent_duplicate_daily ?? base.prevent_duplicate_daily),
        allow_teacher_backdate_days,
        working_days,
      },
    };
  }

  if (category === 'fees') {
    const currency_symbol = String(raw.currency_symbol ?? base.currency_symbol).trim();
    const default_due_days = Number(raw.default_due_days ?? base.default_due_days);
    const late_fee_fine_per_day = Number(raw.late_fee_fine_per_day ?? base.late_fee_fine_per_day);
    const late_fee_max_cap = Number(raw.late_fee_max_cap ?? base.late_fee_max_cap);
    const challan_footer_note = String(raw.challan_footer_note ?? base.challan_footer_note).trim();

    if (!currency_symbol || currency_symbol.length > 10) return { error: 'Currency symbol must be 1-10 characters' };
    if (!Number.isInteger(default_due_days) || default_due_days < 1 || default_due_days > 90) return { error: 'Default due days must be 1 to 90' };
    if (!Number.isFinite(late_fee_fine_per_day) || late_fee_fine_per_day < 0 || late_fee_fine_per_day > 10000) return { error: 'Daily fine must be 0 to 10,000' };
    if (!Number.isFinite(late_fee_max_cap) || late_fee_max_cap < 0 || late_fee_max_cap > 100000) return { error: 'Max fine cap must be 0 to 100,000' };

    return {
      data: {
        currency_symbol,
        default_due_days,
        auto_mark_overdue: Boolean(raw.auto_mark_overdue ?? base.auto_mark_overdue),
        late_fee_fine_per_day,
        late_fee_max_cap,
        allow_partial_payments: Boolean(raw.allow_partial_payments ?? base.allow_partial_payments),
        challan_footer_note: challan_footer_note.slice(0, 300),
      },
    };
  }

  if (category === 'notifications') {
    const exam_reminder_days_before = Number(raw.exam_reminder_days_before ?? base.exam_reminder_days_before);
    const fee_due_reminder_days_before = Number(raw.fee_due_reminder_days_before ?? base.fee_due_reminder_days_before);
    const assignment_deadline_hours_before = Number(raw.assignment_deadline_hours_before ?? base.assignment_deadline_hours_before);
    const default_notice_expiry_days = Number(raw.default_notice_expiry_days ?? base.default_notice_expiry_days);

    if (!Number.isInteger(exam_reminder_days_before) || exam_reminder_days_before < 0 || exam_reminder_days_before > 30) return { error: 'Exam reminder window must be 0-30 days' };
    if (!Number.isInteger(fee_due_reminder_days_before) || fee_due_reminder_days_before < 0 || fee_due_reminder_days_before > 30) return { error: 'Fee reminder window must be 0-30 days' };
    if (!Number.isInteger(assignment_deadline_hours_before) || assignment_deadline_hours_before < 1 || assignment_deadline_hours_before > 168) return { error: 'Assignment reminder window must be 1-168 hours' };
    if (!Number.isInteger(default_notice_expiry_days) || default_notice_expiry_days < 1 || default_notice_expiry_days > 365) return { error: 'Default notice expiry must be 1-365 days' };

    return {
      data: {
        enable_in_app_notifications: Boolean(raw.enable_in_app_notifications ?? base.enable_in_app_notifications),
        auto_notify_new_notices: Boolean(raw.auto_notify_new_notices ?? base.auto_notify_new_notices),
        exam_reminder_days_before,
        fee_due_reminder_days_before,
        assignment_deadline_hours_before,
        default_notice_expiry_days,
      },
    };
  }

  if (category === 'backup') {
    const frequency = String(raw.frequency ?? base.frequency).trim();
    const backup_time = String(raw.backup_time ?? base.backup_time).trim();
    const retention_days = Number(raw.retention_days ?? base.retention_days);

    if (!VALID_BACKUP_FREQ.includes(frequency)) return { error: `frequency must be one of: ${VALID_BACKUP_FREQ.join(', ')}` };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(backup_time)) return { error: 'backup_time must be in HH:MM (24h) format' };
    if (!Number.isInteger(retention_days) || retention_days < 1 || retention_days > 365) return { error: 'retention_days must be between 1 and 365' };

    return {
      data: {
        auto_backup_enabled: Boolean(raw.auto_backup_enabled ?? base.auto_backup_enabled),
        frequency,
        backup_time,
        retention_days,
        include_uploaded_files: Boolean(raw.include_uploaded_files ?? base.include_uploaded_files),
        last_backup_at: raw.last_backup_at ?? base.last_backup_at ?? null,
        last_backup_by: raw.last_backup_by ?? base.last_backup_by ?? null,
      },
    };
  }

  return { error: `Unsupported settings category "${category}"` };
}

async function seedDefaultSettings(connOrQuery) {
  const exec = connOrQuery
    ? (sql, params) => connOrQuery.query(sql, params)
    : (sql, params) => query(sql, params);

  for (const key of SETTINGS_CATEGORIES) {
    const isSens = SENSITIVE_CATEGORIES.has(key) ? 1 : 0;
    const jsonVal = JSON.stringify(DEFAULT_SYSTEM_SETTINGS[key]);
    if (connOrQuery) {
      await exec(
        `INSERT IGNORE INTO system_settings (setting_key, category, setting_value, is_sensitive)
         VALUES (?, ?, ?, ?)`,
        [key, key, jsonVal, isSens]
      );
    } else {
      await exec(
        `INSERT IGNORE INTO system_settings (setting_key, category, setting_value, is_sensitive)
         VALUES ($1, $2, $3, $4)`,
        [key, key, jsonVal, isSens]
      );
    }
  }
  invalidateSettingsCache();
}

async function loadAllSystemSettings() {
  if (cache) return cloneDefault(cache);
  const res = await query('SELECT setting_key, setting_value, updated_at FROM system_settings');
  const out = cloneDefault(DEFAULT_SYSTEM_SETTINGS);
  for (const row of res.rows) {
    if (!SETTINGS_CATEGORIES.includes(row.setting_key)) continue;
    try {
      const parsed = typeof row.setting_value === 'string' ? JSON.parse(row.setting_value) : row.setting_value;
      if (parsed && typeof parsed === 'object') {
        out[row.setting_key] = { ...out[row.setting_key], ...parsed };
      }
    } catch {
      // fallback to defaults
    }
  }
  cache = out;
  return cloneDefault(out);
}

async function saveCategorySetting(category, data, userId) {
  const isSens = SENSITIVE_CATEGORIES.has(category) ? 1 : 0;
  await query(
    `INSERT INTO system_settings (setting_key, category, setting_value, is_sensitive, updated_by)
     VALUES ($1,$2,$3,$4,$5)
     ON DUPLICATE KEY UPDATE
       setting_value=VALUES(setting_value),
       is_sensitive=VALUES(is_sensitive),
       updated_by=VALUES(updated_by)`,
    [category, category, JSON.stringify(data), isSens, userId || null]
  );
  invalidateSettingsCache();
}

async function getUserPreferences(userId) {
  const r = await query('SELECT notification_prefs, profile_prefs FROM user_preferences WHERE user_id=$1', [userId]);
  const out = cloneDefault(DEFAULT_USER_PREFERENCES);
  if (r.rows.length) {
    try {
      const np = JSON.parse(r.rows[0].notification_prefs || '{}');
      out.notification_prefs = { ...out.notification_prefs, ...np };
    } catch {}
    try {
      const pp = JSON.parse(r.rows[0].profile_prefs || '{}');
      out.profile_prefs = { ...out.profile_prefs, ...pp };
    } catch {}
  }
  return out;
}

module.exports = {
  SETTINGS_CATEGORIES,
  SENSITIVE_CATEGORIES,
  DEFAULT_SYSTEM_SETTINGS,
  DEFAULT_USER_PREFERENCES,
  validateCategoryPayload,
  seedDefaultSettings,
  loadAllSystemSettings,
  saveCategorySetting,
  getUserPreferences,
  invalidateSettingsCache,
};
