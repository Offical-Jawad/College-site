const express = require('express');
const { query, pool } = require('../db/pool');
const { authRequired, requireRoles, requirePermission } = require('../middleware/auth');
const { asyncH, logAudit } = require('../utils/helpers');

const router = express.Router();

const FEE_CATEGORIES = ['admission', 'tuition', 'semester', 'fine', 'other', 'combined'];
const PAYMENT_METHODS = ['cash', 'bank_challan', 'online', 'cheque'];
const VOUCHER_STATUSES = ['unpaid', 'partial', 'paid', 'overdue'];

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function parseIntOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function parseNum(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? round2(n) : NaN;
}

function isValidDateStr(d) {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return false;
  const dt = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === String(d);
}

function getTodayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
}

async function withTransaction(fn) {
  const conn = await pool.rawPool.getConnection();
  await conn.beginTransaction();
  try {
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

function computeVoucherStatus({ totalAmount, discountAmount, paidAmount, dueDate, todayStr }) {
  const netPayable = round2(totalAmount - discountAmount);
  const balance = round2(netPayable - paidAmount);
  if (balance <= 0.005) return 'paid';
  if (dueDate && String(dueDate).slice(0, 10) < todayStr) return 'overdue';
  if (paidAmount > 0.005) return 'partial';
  return 'unpaid';
}

function normalizeFeeAmounts(raw) {
  const admission_fee = parseNum(raw.admission_fee, 0);
  const tuition_fee = parseNum(raw.tuition_fee, 0);
  let semester_fee = parseNum(raw.semester_fee, 0);
  let fine_amount = parseNum(raw.fine_amount, 0);
  let additional_charges = parseNum(raw.additional_charges, 0);
  const discount_amount = parseNum(raw.discount_amount, 0);
  const explicitTotal = raw.total_amount !== undefined && raw.total_amount !== '' ? parseNum(raw.total_amount, 0) : null;

  const parts = [admission_fee, tuition_fee, semester_fee, fine_amount, additional_charges, discount_amount];
  if (parts.some((x) => Number.isNaN(x) || x < 0) || (explicitTotal !== null && (Number.isNaN(explicitTotal) || explicitTotal < 0))) {
    return { error: 'All fee amounts and discount must be valid non-negative numbers' };
  }

  let total_amount = round2(admission_fee + tuition_fee + semester_fee + fine_amount + additional_charges);
  if (total_amount <= 0 && explicitTotal && explicitTotal > 0) {
    total_amount = explicitTotal;
    if (raw.fee_category === 'fine') fine_amount = explicitTotal;
    else if (raw.fee_category === 'other') additional_charges = explicitTotal;
    else semester_fee = explicitTotal;
  }

  if (total_amount <= 0) {
    return { error: 'Total fee amount must be greater than zero' };
  }
  if (discount_amount > total_amount) {
    return { error: 'Discount cannot exceed total fee amount' };
  }

  return {
    data: {
      admission_fee,
      tuition_fee,
      semester_fee,
      fine_amount,
      additional_charges,
      total_amount,
      discount_amount,
    },
  };
}

async function generateVoucherNo(conn) {
  const year = getTodayStr().slice(0, 4);
  const [rows] = await conn.query(`SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM fee_invoices`);
  const seq = Number(rows[0]?.next_id || 1);
  return `CH-${year}-${String(seq).padStart(5, '0')}`;
}

async function generateReceiptNo(conn) {
  const year = getTodayStr().slice(0, 4);
  const [rows] = await conn.query(`SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM fee_payments`);
  const seq = Number(rows[0]?.next_id || 1);
  return `RCP-${year}-${String(seq).padStart(5, '0')}`;
}

async function syncOverdueStatuses() {
  const todayStr = getTodayStr();
  await query(
    `UPDATE fee_invoices
     SET status = 'overdue'
     WHERE status IN ('unpaid', 'partial')
       AND due_date < $1
       AND (total_amount - discount_amount - paid_amount) > 0.005`,
    [todayStr]
  );
}

async function getStudentRecordForUser(userId) {
  const r = await query(`SELECT id, class_id, section_id, roll_number FROM students WHERE user_id=$1`, [userId]);
  return r.rows[0] || null;
}

function formatVoucherRow(v) {
  const total = round2(v.total_amount);
  const discount = round2(v.discount_amount);
  const paid = round2(v.paid_amount);
  const net = round2(Math.max(0, total - discount));
  const balance = round2(Math.max(0, net - paid));
  return {
    ...v,
    admission_fee: round2(v.admission_fee),
    tuition_fee: round2(v.tuition_fee),
    semester_fee: round2(v.semester_fee),
    fine_amount: round2(v.fine_amount),
    additional_charges: round2(v.additional_charges),
    total_amount: total,
    discount_amount: discount,
    paid_amount: paid,
    net_amount: net,
    balance_due: balance,
  };
}

// GET /api/fees/meta
router.get('/meta', authRequired, requirePermission('fees', 'view'), asyncH(async (req, res) => {
  await syncOverdueStatuses();
  const isStudent = req.user.role === 'student';

  const [classesRes, structuresRes] = await Promise.all([
    isStudent ? Promise.resolve({ rows: [] }) : query(`SELECT id, name, semester, academic_year FROM classes ORDER BY name, semester`),
    isStudent
      ? Promise.resolve({ rows: [] })
      : query(`SELECT fs.*, c.name AS class_name, c.semester AS class_semester
               FROM fee_structures fs
               LEFT JOIN classes c ON c.id = fs.class_id
               WHERE fs.is_active = 1
               ORDER BY fs.name`),
  ]);

  res.json({
    categories: FEE_CATEGORIES,
    payment_methods: PAYMENT_METHODS,
    statuses: VOUCHER_STATUSES,
    classes: classesRes.rows,
    active_structures: structuresRes.rows.map((s) => ({
      ...s,
      admission_fee: round2(s.admission_fee),
      tuition_fee: round2(s.tuition_fee),
      semester_fee: round2(s.semester_fee),
      fine_amount: round2(s.fine_amount),
      additional_charges: round2(s.additional_charges),
      total_amount: round2(s.total_amount),
    })),
  });
}));

// GET /api/fees/summary
router.get('/summary', authRequired, requirePermission('fees', 'view'), asyncH(async (req, res) => {
  await syncOverdueStatuses();
  const isStudent = req.user.role === 'student';

  const conds = [];
  const params = [];

  if (isStudent) {
    const stu = await getStudentRecordForUser(req.user.id);
    if (!stu) {
      return res.json({
        total_vouchers: 0,
        total_billed: 0,
        total_discount: 0,
        total_paid: 0,
        outstanding_balance: 0,
        overdue_amount: 0,
        unpaid_count: 0,
        partial_count: 0,
        paid_count: 0,
        overdue_count: 0,
        by_method: [],
      });
    }
    params.push(stu.id);
    conds.push(`fi.student_id = $${params.length}`);
  } else {
    const classId = parseIntOrNull(req.query.class_id);
    if (classId) {
      params.push(classId);
      conds.push(`fi.class_id = $${params.length}`);
    }
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const invRes = await query(
    `SELECT COUNT(*) AS total_vouchers,
            COALESCE(SUM(fi.total_amount), 0) AS total_billed,
            COALESCE(SUM(fi.discount_amount), 0) AS total_discount,
            COALESCE(SUM(fi.paid_amount), 0) AS total_paid,
            COALESCE(SUM(GREATEST((fi.total_amount - fi.discount_amount) - fi.paid_amount, 0)), 0) AS outstanding_balance,
            COALESCE(SUM(CASE WHEN fi.status='overdue' THEN GREATEST((fi.total_amount - fi.discount_amount) - fi.paid_amount, 0) ELSE 0 END), 0) AS overdue_amount,
            COALESCE(SUM(CASE WHEN fi.status='unpaid' THEN 1 ELSE 0 END), 0) AS unpaid_count,
            COALESCE(SUM(CASE WHEN fi.status='partial' THEN 1 ELSE 0 END), 0) AS partial_count,
            COALESCE(SUM(CASE WHEN fi.status='paid' THEN 1 ELSE 0 END), 0) AS paid_count,
            COALESCE(SUM(CASE WHEN fi.status='overdue' THEN 1 ELSE 0 END), 0) AS overdue_count
     FROM fee_invoices fi
     ${where}`,
    params
  );

  const payWhere = conds.length ? `WHERE ${conds.join(' AND ').replace(/fi\./g, 'fp.')}` : '';
  const methodRes = await query(
    `SELECT fp.payment_method, COUNT(*) AS count, COALESCE(SUM(fp.amount), 0) AS total
     FROM fee_payments fp
     ${payWhere}
     GROUP BY fp.payment_method`,
    params
  );

  const s = invRes.rows[0] || {};
  res.json({
    total_vouchers: Number(s.total_vouchers) || 0,
    total_billed: round2(s.total_billed),
    total_discount: round2(s.total_discount),
    total_paid: round2(s.total_paid),
    outstanding_balance: round2(s.outstanding_balance),
    overdue_amount: round2(s.overdue_amount),
    unpaid_count: Number(s.unpaid_count) || 0,
    partial_count: Number(s.partial_count) || 0,
    paid_count: Number(s.paid_count) || 0,
    overdue_count: Number(s.overdue_count) || 0,
    by_method: methodRes.rows.map((m) => ({
      payment_method: m.payment_method,
      count: Number(m.count) || 0,
      total: round2(m.total),
    })),
  });
}));

// ================= FEE STRUCTURES =================

// GET /api/fees/structures
router.get('/structures', authRequired, requireRoles('admin', 'staff'), requirePermission('fees', 'view'), asyncH(async (req, res) => {
  const { class_id, academic_year, fee_category, is_active } = req.query;
  const conds = [];
  const params = [];
  if (class_id) { params.push(class_id); conds.push(`fs.class_id = $${params.length}`); }
  if (academic_year) { params.push(academic_year); conds.push(`fs.academic_year = $${params.length}`); }
  if (fee_category && FEE_CATEGORIES.includes(fee_category)) {
    params.push(fee_category);
    conds.push(`fs.fee_category = $${params.length}`);
  }
  if (is_active === '1' || is_active === 'true' || is_active === '0' || is_active === 'false') {
    params.push(is_active === '1' || is_active === 'true' ? 1 : 0);
    conds.push(`fs.is_active = $${params.length}`);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const r = await query(
    `SELECT fs.*, c.name AS class_name, c.semester AS class_semester, u.full_name AS creator_name
     FROM fee_structures fs
     LEFT JOIN classes c ON c.id = fs.class_id
     LEFT JOIN users u ON u.id = fs.created_by
     ${where}
     ORDER BY fs.is_active DESC, fs.id DESC`,
    params
  );
  res.json(
    r.rows.map((x) => ({
      ...x,
      admission_fee: round2(x.admission_fee),
      tuition_fee: round2(x.tuition_fee),
      semester_fee: round2(x.semester_fee),
      fine_amount: round2(x.fine_amount),
      additional_charges: round2(x.additional_charges),
      total_amount: round2(x.total_amount),
      is_active: Boolean(x.is_active),
    }))
  );
}));

// POST /api/fees/structures
router.post('/structures', authRequired, requireRoles('admin', 'staff'), requirePermission('fees', 'create'), asyncH(async (req, res) => {
  const { name, class_id, semester, academic_year = '2025-2026', fee_category = 'combined', default_due_days = 15 } = req.body;
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Fee structure name is required' });
  if (!FEE_CATEGORIES.includes(fee_category)) return res.status(400).json({ error: 'Invalid fee_category' });

  const amt = normalizeFeeAmounts({ ...req.body, fee_category });
  if (amt.error) return res.status(400).json({ error: amt.error });

  const targetClassId = parseIntOrNull(class_id);
  let resolvedSem = semester && String(semester).trim() ? String(semester).trim().slice(0, 50) : null;
  if (targetClassId) {
    const c = await query(`SELECT id, semester FROM classes WHERE id=$1`, [targetClassId]);
    if (!c.rows.length) return res.status(400).json({ error: `Class #${targetClassId} not found` });
    if (!resolvedSem) resolvedSem = c.rows[0].semester;
  }

  const dueDays = Math.min(180, Math.max(1, parseInt(default_due_days, 10) || 15));
  const d = amt.data;
  const ins = await query(
    `INSERT INTO fee_structures
     (name, class_id, semester, academic_year, fee_category, admission_fee, tuition_fee, semester_fee, fine_amount, additional_charges, total_amount, default_due_days, is_active, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,1,$13)`,
    [
      String(name).trim().slice(0, 150),
      targetClassId,
      resolvedSem,
      String(academic_year).trim().slice(0, 20),
      fee_category,
      d.admission_fee,
      d.tuition_fee,
      d.semester_fee,
      d.fine_amount,
      d.additional_charges,
      d.total_amount,
      dueDays,
      req.user.id,
    ]
  );

  const id = ins.insertId || ins.rows[0].id;
  const created = await query(
    `SELECT fs.*, c.name AS class_name, c.semester AS class_semester
     FROM fee_structures fs LEFT JOIN classes c ON c.id = fs.class_id WHERE fs.id=$1`,
    [id]
  );
  await logAudit(req, {
    action: 'create',
    module: 'fees',
    entityType: 'fee_structure',
    entityId: id,
    description: `Created fee structure "${created.rows[0].name}" (Rs. ${d.total_amount})`,
  });
  res.status(201).json({ ...created.rows[0], is_active: Boolean(created.rows[0].is_active) });
}));

// PUT /api/fees/structures/:id
router.put('/structures/:id', authRequired, requireRoles('admin', 'staff'), requirePermission('fees', 'edit'), asyncH(async (req, res) => {
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid structure ID' });

  const curRes = await query(`SELECT * FROM fee_structures WHERE id=$1`, [id]);
  if (!curRes.rows.length) return res.status(404).json({ error: 'Fee structure not found' });
  const cur = curRes.rows[0];
  const has = (k) => Object.prototype.hasOwnProperty.call(req.body, k);

  const name = has('name') ? String(req.body.name || '').trim() : cur.name;
  if (!name) return res.status(400).json({ error: 'Fee structure name is required' });

  const fee_category = has('fee_category') ? req.body.fee_category : cur.fee_category;
  if (!FEE_CATEGORIES.includes(fee_category)) return res.status(400).json({ error: 'Invalid fee_category' });

  const amt = normalizeFeeAmounts({
    fee_category,
    admission_fee: has('admission_fee') ? req.body.admission_fee : cur.admission_fee,
    tuition_fee: has('tuition_fee') ? req.body.tuition_fee : cur.tuition_fee,
    semester_fee: has('semester_fee') ? req.body.semester_fee : cur.semester_fee,
    fine_amount: has('fine_amount') ? req.body.fine_amount : cur.fine_amount,
    additional_charges: has('additional_charges') ? req.body.additional_charges : cur.additional_charges,
    discount_amount: 0,
    total_amount: has('total_amount') ? req.body.total_amount : undefined,
  });
  if (amt.error) return res.status(400).json({ error: amt.error });

  const class_id = has('class_id') ? parseIntOrNull(req.body.class_id) : cur.class_id;
  const semester = has('semester') ? (req.body.semester ? String(req.body.semester).trim().slice(0, 50) : null) : cur.semester;
  const academic_year = has('academic_year') ? String(req.body.academic_year || cur.academic_year).trim().slice(0, 20) : cur.academic_year;
  const default_due_days = has('default_due_days') ? Math.min(180, Math.max(1, parseInt(req.body.default_due_days, 10) || 15)) : cur.default_due_days;
  const is_active = has('is_active') ? (req.body.is_active ? 1 : 0) : cur.is_active;
  const d = amt.data;

  await query(
    `UPDATE fee_structures
     SET name=$1, class_id=$2, semester=$3, academic_year=$4, fee_category=$5,
         admission_fee=$6, tuition_fee=$7, semester_fee=$8, fine_amount=$9, additional_charges=$10,
         total_amount=$11, default_due_days=$12, is_active=$13
     WHERE id=$14`,
    [
      name.slice(0, 150),
      class_id,
      semester,
      academic_year,
      fee_category,
      d.admission_fee,
      d.tuition_fee,
      d.semester_fee,
      d.fine_amount,
      d.additional_charges,
      d.total_amount,
      default_due_days,
      is_active,
      id,
    ]
  );

  const updated = await query(
    `SELECT fs.*, c.name AS class_name, c.semester AS class_semester
     FROM fee_structures fs LEFT JOIN classes c ON c.id = fs.class_id WHERE fs.id=$1`,
    [id]
  );
  res.json({ ...updated.rows[0], is_active: Boolean(updated.rows[0].is_active) });
}));

// DELETE /api/fees/structures/:id
router.delete('/structures/:id', authRequired, requireRoles('admin'), requirePermission('fees', 'delete'), asyncH(async (req, res) => {
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid structure ID' });
  const cur = await query(`SELECT id, name FROM fee_structures WHERE id=$1`, [id]);
  if (!cur.rows.length) return res.status(404).json({ error: 'Fee structure not found' });
  await query(`DELETE FROM fee_structures WHERE id=$1`, [id]);
  res.json({ ok: true, id });
}));

// ================= FEE VOUCHERS =================

// GET /api/fees/vouchers
router.get('/vouchers', authRequired, requirePermission('fees', 'view'), asyncH(async (req, res) => {
  await syncOverdueStatuses();
  const { search, status, class_id, fee_category, fee_month, overdue_only } = req.query;
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '15', 10) || 15));
  const offset = (page - 1) * limit;

  const isStudent = req.user.role === 'student';
  const conds = [];
  const params = [];

  if (isStudent) {
    const stu = await getStudentRecordForUser(req.user.id);
    if (!stu) return res.json({ rows: [], pagination: { page, limit, total: 0, total_pages: 1 } });
    params.push(stu.id);
    conds.push(`fi.student_id = $${params.length}`);
  } else if (req.query.student_id) {
    params.push(req.query.student_id);
    conds.push(`fi.student_id = $${params.length}`);
  }

  if (class_id && !isStudent) { params.push(class_id); conds.push(`fi.class_id = $${params.length}`); }
  if (status && VOUCHER_STATUSES.includes(status)) { params.push(status); conds.push(`fi.status = $${params.length}`); }
  if (overdue_only === '1' || overdue_only === 'true') { conds.push(`fi.status = 'overdue'`); }
  if (fee_category && FEE_CATEGORIES.includes(fee_category)) { params.push(fee_category); conds.push(`fi.fee_category = $${params.length}`); }
  if (fee_month && String(fee_month).trim()) { params.push(String(fee_month).trim()); conds.push(`fi.fee_month = $${params.length}`); }

  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    params.push(q); const p1 = params.length;
    params.push(q); const p2 = params.length;
    params.push(q); const p3 = params.length;
    params.push(q); const p4 = params.length;
    conds.push(`(LOWER(fi.invoice_no) LIKE $${p1} OR LOWER(fi.title) LIKE $${p2} OR LOWER(u.full_name) LIKE $${p3} OR LOWER(s.roll_number) LIKE $${p4})`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const cntRes = await query(
    `SELECT COUNT(*) AS cnt
     FROM fee_invoices fi
     JOIN students s ON s.id = fi.student_id
     JOIN users u ON u.id = s.user_id
     ${where}`,
    params
  );
  const total = Number(cntRes.rows[0].cnt) || 0;

  const pagedParams = [...params, limit, offset];
  const r = await query(
    `SELECT fi.*,
            s.roll_number, s.father_name,
            u.full_name AS student_name, u.email AS student_email, u.phone AS student_phone,
            c.name AS class_name, c.semester AS class_semester,
            sec.name AS section_name,
            cu.full_name AS creator_name
     FROM fee_invoices fi
     JOIN students s ON s.id = fi.student_id
     JOIN users u ON u.id = s.user_id
     LEFT JOIN classes c ON c.id = fi.class_id
     LEFT JOIN sections sec ON sec.id = s.section_id
     LEFT JOIN users cu ON cu.id = fi.created_by
     ${where}
     ORDER BY CASE fi.status WHEN 'overdue' THEN 1 WHEN 'unpaid' THEN 2 WHEN 'partial' THEN 3 ELSE 4 END, fi.due_date ASC, fi.id DESC
     LIMIT $${pagedParams.length - 1} OFFSET $${pagedParams.length}`,
    pagedParams
  );

  res.json({
    rows: r.rows.map(formatVoucherRow),
    pagination: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
  });
}));

// GET /api/fees/vouchers/:id
router.get('/vouchers/:id', authRequired, requirePermission('fees', 'view'), asyncH(async (req, res) => {
  await syncOverdueStatuses();
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid voucher ID' });

  const r = await query(
    `SELECT fi.*,
            s.user_id AS student_user_id, s.roll_number, s.father_name,
            u.full_name AS student_name, u.email AS student_email, u.phone AS student_phone,
            c.name AS class_name, c.semester AS class_semester,
            sec.name AS section_name
     FROM fee_invoices fi
     JOIN students s ON s.id = fi.student_id
     JOIN users u ON u.id = s.user_id
     LEFT JOIN classes c ON c.id = fi.class_id
     LEFT JOIN sections sec ON sec.id = s.section_id
     WHERE fi.id = $1`,
    [id]
  );
  if (!r.rows.length) return res.status(404).json({ error: 'Fee voucher not found' });
  const voucher = formatVoucherRow(r.rows[0]);

  if (req.user.role === 'student' && Number(voucher.student_user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const pays = await query(
    `SELECT fp.*, u.full_name AS collected_by_name
     FROM fee_payments fp
     LEFT JOIN users u ON u.id = fp.collected_by
     WHERE fp.invoice_id = $1
     ORDER BY fp.payment_date DESC, fp.id DESC`,
    [id]
  );

  res.json({
    voucher,
    payments: pays.rows.map((p) => ({ ...p, amount: round2(p.amount) })),
  });
}));

// POST /api/fees/vouchers (single student voucher generation inside safe transaction)
router.post('/vouchers', authRequired, requireRoles('admin', 'staff'), requirePermission('fees', 'create'), asyncH(async (req, res) => {
  const student_id = parseIntOrNull(req.body.student_id);
  const fee_structure_id = parseIntOrNull(req.body.fee_structure_id);
  const title = String(req.body.title || '').trim();
  const due_date = String(req.body.due_date || '').slice(0, 10);
  const fee_month = req.body.fee_month ? String(req.body.fee_month).trim().slice(0, 30) : null;
  const remarks = req.body.remarks ? String(req.body.remarks).trim() : null;

  if (!student_id) return res.status(400).json({ error: 'student_id is required' });
  if (!isValidDateStr(due_date)) return res.status(400).json({ error: 'Valid due_date (YYYY-MM-DD) is required' });

  const stuRes = await query(`SELECT id, class_id FROM students WHERE id=$1`, [student_id]);
  if (!stuRes.rows.length) return res.status(404).json({ error: 'Student not found' });
  const student = stuRes.rows[0];

  let struct = null;
  if (fee_structure_id) {
    const sr = await query(`SELECT * FROM fee_structures WHERE id=$1`, [fee_structure_id]);
    if (!sr.rows.length) return res.status(400).json({ error: 'Selected fee structure not found' });
    struct = sr.rows[0];
  }

  const fee_category = FEE_CATEGORIES.includes(req.body.fee_category)
    ? req.body.fee_category
    : (struct ? struct.fee_category : 'combined');
  const resolvedTitle = title || (struct ? struct.name : '');
  if (!resolvedTitle) return res.status(400).json({ error: 'Voucher title is required' });

  const amt = normalizeFeeAmounts({
    fee_category,
    admission_fee: req.body.admission_fee ?? (struct ? struct.admission_fee : 0),
    tuition_fee: req.body.tuition_fee ?? (struct ? struct.tuition_fee : 0),
    semester_fee: req.body.semester_fee ?? (struct ? struct.semester_fee : 0),
    fine_amount: req.body.fine_amount ?? (struct ? struct.fine_amount : 0),
    additional_charges: req.body.additional_charges ?? (struct ? struct.additional_charges : 0),
    discount_amount: req.body.discount_amount ?? 0,
    total_amount: req.body.total_amount ?? (struct ? struct.total_amount : undefined),
  });
  if (amt.error) return res.status(400).json({ error: amt.error });

  const d = amt.data;
  const todayStr = getTodayStr();
  const status = computeVoucherStatus({
    totalAmount: d.total_amount,
    discountAmount: d.discount_amount,
    paidAmount: 0,
    dueDate: due_date,
    todayStr,
  });

  const created = await withTransaction(async (conn) => {
    const invoice_no = await generateVoucherNo(conn);
    const [ins] = await conn.query(
      `INSERT INTO fee_invoices
       (invoice_no, student_id, class_id, fee_structure_id, fee_category, title, fee_month, due_date,
        admission_fee, tuition_fee, semester_fee, fine_amount, additional_charges, total_amount, discount_amount,
        paid_amount, status, remarks, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?)`,
      [
        invoice_no,
        student.id,
        parseIntOrNull(req.body.class_id) || student.class_id || null,
        struct ? struct.id : null,
        fee_category,
        resolvedTitle.slice(0, 180),
        fee_month,
        due_date,
        d.admission_fee,
        d.tuition_fee,
        d.semester_fee,
        d.fine_amount,
        d.additional_charges,
        d.total_amount,
        d.discount_amount,
        status,
        remarks,
        req.user.id,
      ]
    );
    const [rows] = await conn.query(
      `SELECT fi.*, s.roll_number, u.full_name AS student_name, c.name AS class_name, c.semester AS class_semester
       FROM fee_invoices fi
       JOIN students s ON s.id = fi.student_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN classes c ON c.id = fi.class_id
       WHERE fi.id = ?`,
      [ins.insertId]
    );
    return formatVoucherRow(rows[0]);
  });

  await logAudit(req, {
    action: 'create',
    module: 'fees',
    entityType: 'fee_invoice',
    entityId: created.id,
    description: `Generated fee voucher ${created.invoice_no} (${created.title}) for student #${student.id} — Rs. ${created.net_amount}`,
  });

  res.status(201).json(created);
}));

// POST /api/fees/vouchers/bulk (generate vouchers for all active students in a class/section)
router.post('/vouchers/bulk', authRequired, requireRoles('admin', 'staff'), requirePermission('fees', 'create'), asyncH(async (req, res) => {
  const class_id = parseIntOrNull(req.body.class_id);
  const section_id = parseIntOrNull(req.body.section_id);
  const fee_structure_id = parseIntOrNull(req.body.fee_structure_id);
  const due_date = String(req.body.due_date || '').slice(0, 10);
  const fee_month = req.body.fee_month ? String(req.body.fee_month).trim().slice(0, 30) : null;
  const remarks = req.body.remarks ? String(req.body.remarks).trim() : null;

  if (!class_id) return res.status(400).json({ error: 'class_id is required' });
  if (!isValidDateStr(due_date)) return res.status(400).json({ error: 'Valid due_date (YYYY-MM-DD) is required' });

  let struct = null;
  if (fee_structure_id) {
    const sr = await query(`SELECT * FROM fee_structures WHERE id=$1`, [fee_structure_id]);
    if (!sr.rows.length) return res.status(400).json({ error: 'Selected fee structure not found' });
    struct = sr.rows[0];
  }

  const fee_category = FEE_CATEGORIES.includes(req.body.fee_category)
    ? req.body.fee_category
    : (struct ? struct.fee_category : 'combined');
  const resolvedTitle = String(req.body.title || (struct ? struct.name : '')).trim();
  if (!resolvedTitle) return res.status(400).json({ error: 'Voucher title is required' });

  const amt = normalizeFeeAmounts({
    fee_category,
    admission_fee: req.body.admission_fee ?? (struct ? struct.admission_fee : 0),
    tuition_fee: req.body.tuition_fee ?? (struct ? struct.tuition_fee : 0),
    semester_fee: req.body.semester_fee ?? (struct ? struct.semester_fee : 0),
    fine_amount: req.body.fine_amount ?? (struct ? struct.fine_amount : 0),
    additional_charges: req.body.additional_charges ?? (struct ? struct.additional_charges : 0),
    discount_amount: req.body.discount_amount ?? 0,
    total_amount: req.body.total_amount ?? (struct ? struct.total_amount : undefined),
  });
  if (amt.error) return res.status(400).json({ error: amt.error });

  const stuParams = [class_id];
  let secClause = '';
  if (section_id) {
    stuParams.push(section_id);
    secClause = `AND s.section_id = $${stuParams.length}`;
  }
  const stuRes = await query(
    `SELECT s.id
     FROM students s
     JOIN users u ON u.id = s.user_id
     WHERE s.class_id = $1 AND u.is_active = TRUE ${secClause}
     ORDER BY s.roll_number ASC`,
    stuParams
  );
  if (!stuRes.rows.length) {
    return res.status(400).json({ error: 'No active students found in the selected class/section' });
  }

  const d = amt.data;
  const todayStr = getTodayStr();
  const status = computeVoucherStatus({
    totalAmount: d.total_amount,
    discountAmount: d.discount_amount,
    paidAmount: 0,
    dueDate: due_date,
    todayStr,
  });

  const outcome = await withTransaction(async (conn) => {
    let created_count = 0;
    let skipped_count = 0;
    const createdIds = [];

    for (const st of stuRes.rows) {
      // Avoid duplicate billing for the same student + title + fee_month
      const [dup] = await conn.query(
        `SELECT id FROM fee_invoices
         WHERE student_id = ? AND title = ? AND COALESCE(fee_month, '') = ?
         LIMIT 1`,
        [st.id, resolvedTitle.slice(0, 180), fee_month || '']
      );
      if (dup.length) {
        skipped_count += 1;
        continue;
      }

      const invoice_no = await generateVoucherNo(conn);
      const [ins] = await conn.query(
        `INSERT INTO fee_invoices
         (invoice_no, student_id, class_id, fee_structure_id, fee_category, title, fee_month, due_date,
          admission_fee, tuition_fee, semester_fee, fine_amount, additional_charges, total_amount, discount_amount,
          paid_amount, status, remarks, created_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?)`,
        [
          invoice_no,
          st.id,
          class_id,
          struct ? struct.id : null,
          fee_category,
          resolvedTitle.slice(0, 180),
          fee_month,
          due_date,
          d.admission_fee,
          d.tuition_fee,
          d.semester_fee,
          d.fine_amount,
          d.additional_charges,
          d.total_amount,
          d.discount_amount,
          status,
          remarks,
          req.user.id,
        ]
      );
      createdIds.push(ins.insertId);
      created_count += 1;
    }

    return { created_count, skipped_count, created_ids: createdIds };
  });

  await logAudit(req, {
    action: 'create_bulk',
    module: 'fees',
    entityType: 'fee_invoice',
    entityId: String(class_id),
    description: `Bulk generated ${outcome.created_count} fee vouchers (${resolvedTitle}) for class #${class_id} (${outcome.skipped_count} skipped duplicates)`,
  });

  res.status(201).json(outcome);
}));

// PATCH /api/fees/vouchers/:id/adjust (add fine, additional charges, discount, or update due_date safely in transaction)
router.patch('/vouchers/:id/adjust', authRequired, requireRoles('admin', 'staff'), requirePermission('fees', 'edit'), asyncH(async (req, res) => {
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid voucher ID' });

  const updated = await withTransaction(async (conn) => {
    const [rows] = await conn.query(`SELECT * FROM fee_invoices WHERE id = ? FOR UPDATE`, [id]);
    if (!rows.length) {
      const err = new Error('Fee voucher not found');
      err.status = 404;
      throw err;
    }
    const cur = rows[0];
    const has = (k) => Object.prototype.hasOwnProperty.call(req.body, k);

    const fine_amount = has('fine_amount') ? parseNum(req.body.fine_amount, 0) : round2(cur.fine_amount);
    const additional_charges = has('additional_charges') ? parseNum(req.body.additional_charges, 0) : round2(cur.additional_charges);
    const discount_amount = has('discount_amount') ? parseNum(req.body.discount_amount, 0) : round2(cur.discount_amount);
    const due_date = has('due_date') ? String(req.body.due_date || '').slice(0, 10) : String(cur.due_date).slice(0, 10);
    const remarks = has('remarks') ? (req.body.remarks ? String(req.body.remarks).trim() : null) : cur.remarks;

    if ([fine_amount, additional_charges, discount_amount].some((x) => Number.isNaN(x) || x < 0)) {
      const err = new Error('Fine, additional charges, and discount must be non-negative numbers');
      err.status = 400;
      throw err;
    }
    if (!isValidDateStr(due_date)) {
      const err = new Error('Valid due_date (YYYY-MM-DD) is required');
      err.status = 400;
      throw err;
    }

    const baseOther = round2(Number(cur.admission_fee) + Number(cur.tuition_fee) + Number(cur.semester_fee));
    // Preserve un-itemized legacy totals if itemized columns were all zero
    const legacyBase = baseOther > 0 ? baseOther : round2(Number(cur.total_amount) - Number(cur.fine_amount) - Number(cur.additional_charges));
    const newTotal = round2(Math.max(0, legacyBase) + fine_amount + additional_charges);

    if (discount_amount > newTotal) {
      const err = new Error('Discount cannot exceed total voucher amount');
      err.status = 400;
      throw err;
    }
    if (round2(newTotal - discount_amount) < round2(cur.paid_amount) - 0.005) {
      const err = new Error(`Net payable (Rs. ${round2(newTotal - discount_amount)}) cannot be reduced below already paid amount (Rs. ${round2(cur.paid_amount)})`);
      err.status = 400;
      throw err;
    }

    const newStatus = computeVoucherStatus({
      totalAmount: newTotal,
      discountAmount: discount_amount,
      paidAmount: round2(cur.paid_amount),
      dueDate: due_date,
      todayStr: getTodayStr(),
    });

    await conn.query(
      `UPDATE fee_invoices
       SET fine_amount=?, additional_charges=?, total_amount=?, discount_amount=?, due_date=?, status=?, remarks=?
       WHERE id=?`,
      [fine_amount, additional_charges, newTotal, discount_amount, due_date, newStatus, remarks, cur.id]
    );

    const [out] = await conn.query(
      `SELECT fi.*, s.roll_number, u.full_name AS student_name, c.name AS class_name, c.semester AS class_semester
       FROM fee_invoices fi
       JOIN students s ON s.id = fi.student_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN classes c ON c.id = fi.class_id
       WHERE fi.id = ?`,
      [cur.id]
    );
    return formatVoucherRow(out[0]);
  });

  await logAudit(req, {
    action: 'adjust',
    module: 'fees',
    entityType: 'fee_invoice',
    entityId: updated.id,
    description: `Adjusted voucher ${updated.invoice_no}: total Rs. ${updated.total_amount}, fine Rs. ${updated.fine_amount}, discount Rs. ${updated.discount_amount}`,
  });

  res.json(updated);
}));

// DELETE /api/fees/vouchers/:id (admin only, only if unpaid with zero payments)
router.delete('/vouchers/:id', authRequired, requireRoles('admin'), requirePermission('fees', 'delete'), asyncH(async (req, res) => {
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid voucher ID' });

  const vRes = await query(`SELECT id, invoice_no, paid_amount FROM fee_invoices WHERE id=$1`, [id]);
  if (!vRes.rows.length) return res.status(404).json({ error: 'Fee voucher not found' });

  const payRes = await query(`SELECT COUNT(*) AS cnt FROM fee_payments WHERE invoice_id=$1`, [id]);
  if (Number(vRes.rows[0].paid_amount) > 0 || Number(payRes.rows[0].cnt) > 0) {
    return res.status(400).json({ error: 'Cannot delete a fee voucher that already has recorded payments' });
  }

  await query(`DELETE FROM fee_invoices WHERE id=$1`, [id]);
  await logAudit(req, {
    action: 'delete',
    module: 'fees',
    entityType: 'fee_invoice',
    entityId: id,
    description: `Deleted unpaid fee voucher ${vRes.rows[0].invoice_no}`,
  });
  res.json({ ok: true, id });
}));

// ================= FEE PAYMENTS & RECEIPTS =================

// GET /api/fees/payments
router.get('/payments', authRequired, requirePermission('fees', 'view'), asyncH(async (req, res) => {
  const { invoice_id, payment_method, from, to, search } = req.query;
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '15', 10) || 15));
  const offset = (page - 1) * limit;

  const isStudent = req.user.role === 'student';
  const conds = [];
  const params = [];

  if (isStudent) {
    const stu = await getStudentRecordForUser(req.user.id);
    if (!stu) return res.json({ rows: [], pagination: { page, limit, total: 0, total_pages: 1 } });
    params.push(stu.id);
    conds.push(`fp.student_id = $${params.length}`);
  } else if (req.query.student_id) {
    params.push(req.query.student_id);
    conds.push(`fp.student_id = $${params.length}`);
  }

  if (invoice_id) { params.push(invoice_id); conds.push(`fp.invoice_id = $${params.length}`); }
  if (payment_method && PAYMENT_METHODS.includes(payment_method)) {
    params.push(payment_method);
    conds.push(`fp.payment_method = $${params.length}`);
  }
  if (from && isValidDateStr(from)) { params.push(from); conds.push(`fp.payment_date >= $${params.length}`); }
  if (to && isValidDateStr(to)) { params.push(to); conds.push(`fp.payment_date <= $${params.length}`); }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    params.push(q); const p1 = params.length;
    params.push(q); const p2 = params.length;
    params.push(q); const p3 = params.length;
    params.push(q); const p4 = params.length;
    conds.push(`(LOWER(fp.receipt_no) LIKE $${p1} OR LOWER(fi.invoice_no) LIKE $${p2} OR LOWER(u.full_name) LIKE $${p3} OR LOWER(s.roll_number) LIKE $${p4})`);
  }

  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const cntRes = await query(
    `SELECT COUNT(*) AS cnt
     FROM fee_payments fp
     JOIN fee_invoices fi ON fi.id = fp.invoice_id
     JOIN students s ON s.id = fp.student_id
     JOIN users u ON u.id = s.user_id
     ${where}`,
    params
  );
  const total = Number(cntRes.rows[0].cnt) || 0;

  const pagedParams = [...params, limit, offset];
  const r = await query(
    `SELECT fp.*,
            fi.invoice_no, fi.title AS voucher_title, fi.total_amount AS voucher_total,
            fi.discount_amount AS voucher_discount, fi.paid_amount AS voucher_paid, fi.status AS voucher_status,
            s.roll_number, s.father_name,
            u.full_name AS student_name,
            c.name AS class_name, c.semester AS class_semester,
            cu.full_name AS collected_by_name
     FROM fee_payments fp
     JOIN fee_invoices fi ON fi.id = fp.invoice_id
     JOIN students s ON s.id = fp.student_id
     JOIN users u ON u.id = s.user_id
     LEFT JOIN classes c ON c.id = fi.class_id
     LEFT JOIN users cu ON cu.id = fp.collected_by
     ${where}
     ORDER BY fp.payment_date DESC, fp.id DESC
     LIMIT $${pagedParams.length - 1} OFFSET $${pagedParams.length}`,
    pagedParams
  );

  res.json({
    rows: r.rows.map((p) => ({
      ...p,
      amount: round2(p.amount),
      voucher_total: round2(p.voucher_total),
      voucher_discount: round2(p.voucher_discount),
      voucher_paid: round2(p.voucher_paid),
      remaining_balance: round2(Math.max(0, round2(p.voucher_total) - round2(p.voucher_discount) - round2(p.voucher_paid))),
    })),
    pagination: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
  });
}));

// GET /api/fees/payments/:id (full printable receipt payload)
router.get('/payments/:id', authRequired, requirePermission('fees', 'view'), asyncH(async (req, res) => {
  const id = parseIntOrNull(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid payment ID' });

  const r = await query(
    `SELECT fp.*,
            fi.invoice_no, fi.title AS voucher_title, fi.fee_month, fi.due_date,
            fi.admission_fee, fi.tuition_fee, fi.semester_fee, fi.fine_amount, fi.additional_charges,
            fi.total_amount AS voucher_total, fi.discount_amount AS voucher_discount, fi.paid_amount AS voucher_paid, fi.status AS voucher_status,
            s.user_id AS student_user_id, s.roll_number, s.father_name,
            u.full_name AS student_name, u.email AS student_email, u.phone AS student_phone,
            c.name AS class_name, c.semester AS class_semester,
            sec.name AS section_name,
            cu.full_name AS collected_by_name
     FROM fee_payments fp
     JOIN fee_invoices fi ON fi.id = fp.invoice_id
     JOIN students s ON s.id = fp.student_id
     JOIN users u ON u.id = s.user_id
     LEFT JOIN classes c ON c.id = fi.class_id
     LEFT JOIN sections sec ON sec.id = s.section_id
     LEFT JOIN users cu ON cu.id = fp.collected_by
     WHERE fp.id = $1`,
    [id]
  );
  if (!r.rows.length) return res.status(404).json({ error: 'Fee payment receipt not found' });
  const row = r.rows[0];

  if (req.user.role === 'student' && Number(row.student_user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  res.json({
    ...row,
    amount: round2(row.amount),
    voucher_total: round2(row.voucher_total),
    voucher_discount: round2(row.voucher_discount),
    voucher_paid: round2(row.voucher_paid),
    remaining_balance: round2(Math.max(0, round2(row.voucher_total) - round2(row.voucher_discount) - round2(row.voucher_paid))),
  });
}));

// POST /api/fees/payments (transactional payment collection with row-level lock FOR UPDATE)
router.post('/payments', authRequired, requireRoles('admin', 'staff'), requirePermission('fees', 'create'), asyncH(async (req, res) => {
  const invoice_id = parseIntOrNull(req.body.invoice_id);
  const amount = parseNum(req.body.amount, NaN);
  const payment_method = req.body.payment_method || 'cash';
  const payment_date = req.body.payment_date ? String(req.body.payment_date).slice(0, 10) : getTodayStr();
  const reference_no = req.body.reference_no ? String(req.body.reference_no).trim().slice(0, 100) : null;
  const remarks = req.body.remarks ? String(req.body.remarks).trim() : null;

  if (!invoice_id) return res.status(400).json({ error: 'invoice_id is required' });
  if (Number.isNaN(amount) || amount <= 0) return res.status(400).json({ error: 'Payment amount must be greater than zero' });
  if (!PAYMENT_METHODS.includes(payment_method)) {
    return res.status(400).json({ error: `payment_method must be one of: ${PAYMENT_METHODS.join(', ')}` });
  }
  if (!isValidDateStr(payment_date)) return res.status(400).json({ error: 'Valid payment_date (YYYY-MM-DD) is required' });

  const txResult = await withTransaction(async (conn) => {
    // Lock voucher row inside transaction to prevent concurrent overpayment
    const [invRows] = await conn.query(`SELECT * FROM fee_invoices WHERE id = ? FOR UPDATE`, [invoice_id]);
    if (!invRows.length) {
      const err = new Error('Fee voucher not found');
      err.status = 404;
      throw err;
    }
    const inv = invRows[0];

    const netPayable = round2(Number(inv.total_amount) - Number(inv.discount_amount));
    const currentPaid = round2(inv.paid_amount);
    const balanceDue = round2(netPayable - currentPaid);

    if (balanceDue <= 0.005) {
      const err = new Error(`Voucher ${inv.invoice_no} is already fully paid`);
      err.status = 400;
      throw err;
    }
    if (amount > balanceDue + 0.005) {
      const err = new Error(`Payment amount (Rs. ${amount}) exceeds outstanding balance (Rs. ${balanceDue})`);
      err.status = 400;
      throw err;
    }

    const receipt_no = await generateReceiptNo(conn);
    const [payIns] = await conn.query(
      `INSERT INTO fee_payments
       (invoice_id, student_id, receipt_no, amount, payment_method, payment_date, reference_no, collected_by, remarks)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [inv.id, inv.student_id, receipt_no, amount, payment_method, payment_date, reference_no, req.user.id, remarks]
    );

    const newPaid = round2(currentPaid + amount);
    const newStatus = computeVoucherStatus({
      totalAmount: Number(inv.total_amount),
      discountAmount: Number(inv.discount_amount),
      paidAmount: newPaid,
      dueDate: inv.due_date,
      todayStr: getTodayStr(),
    });

    await conn.query(
      `UPDATE fee_invoices SET paid_amount = ?, status = ? WHERE id = ?`,
      [newPaid, newStatus, inv.id]
    );

    const [[payRows], [updatedInvRows]] = await Promise.all([
      conn.query(
        `SELECT fp.*, fi.invoice_no, fi.title AS voucher_title, fi.total_amount AS voucher_total,
                fi.discount_amount AS voucher_discount, fi.paid_amount AS voucher_paid, fi.status AS voucher_status,
                s.roll_number, s.father_name, u.full_name AS student_name,
                c.name AS class_name, c.semester AS class_semester, cu.full_name AS collected_by_name
         FROM fee_payments fp
         JOIN fee_invoices fi ON fi.id = fp.invoice_id
         JOIN students s ON s.id = fp.student_id
         JOIN users u ON u.id = s.user_id
         LEFT JOIN classes c ON c.id = fi.class_id
         LEFT JOIN users cu ON cu.id = fp.collected_by
         WHERE fp.id = ?`,
        [payIns.insertId]
      ),
      conn.query(
        `SELECT fi.*, s.roll_number, u.full_name AS student_name, c.name AS class_name, c.semester AS class_semester
         FROM fee_invoices fi
         JOIN students s ON s.id = fi.student_id
         JOIN users u ON u.id = s.user_id
         LEFT JOIN classes c ON c.id = fi.class_id
         WHERE fi.id = ?`,
        [inv.id]
      ),
    ]);

    const p = payRows[0];
    return {
      payment: {
        ...p,
        amount: round2(p.amount),
        voucher_total: round2(p.voucher_total),
        voucher_discount: round2(p.voucher_discount),
        voucher_paid: round2(p.voucher_paid),
        remaining_balance: round2(Math.max(0, round2(p.voucher_total) - round2(p.voucher_discount) - round2(p.voucher_paid))),
      },
      invoice: formatVoucherRow(updatedInvRows[0]),
    };
  });

  await logAudit(req, {
    action: 'payment',
    module: 'fees',
    entityType: 'fee_payment',
    entityId: txResult.payment.id,
    description: `Collected Rs. ${txResult.payment.amount} (${txResult.payment.payment_method}) for voucher ${txResult.invoice.invoice_no} — Receipt ${txResult.payment.receipt_no}`,
  });

  res.status(201).json(txResult);
}));

module.exports = router;
