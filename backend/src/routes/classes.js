const express = require('express');
const { query } = require('../db/pool');
const { authRequired, requireRoles } = require('../middleware/auth');
const { asyncH } = require('../utils/helpers');
const router = express.Router();

router.get('/', authRequired, asyncH(async (req, res) => {
  const [clsRes, secRes, countRes] = await Promise.all([
    query(`SELECT c.*, u.full_name AS class_teacher_name FROM classes c LEFT JOIN users u ON u.id = c.class_teacher_id ORDER BY c.id`),
    query(`SELECT id, class_id, name FROM sections ORDER BY id`),
    query(`SELECT class_id, COUNT(*) AS cnt FROM students WHERE class_id IS NOT NULL GROUP BY class_id`),
  ]);
  const countsByClass = Object.fromEntries(countRes.rows.map((r) => [r.class_id, Number(r.cnt)]));
  const sectionsByClass = {};
  for (const s of secRes.rows) {
    if (!sectionsByClass[s.class_id]) sectionsByClass[s.class_id] = [];
    sectionsByClass[s.class_id].push({ id: s.id, name: s.name });
  }
  const rows = clsRes.rows.map((c) => ({
    ...c,
    student_count: countsByClass[c.id] || 0,
    sections: sectionsByClass[c.id] || [],
  }));
  res.json(rows);
}));

router.post('/', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  const { name, semester, academic_year, class_teacher_id } = req.body;
  if (!name || !academic_year) return res.status(400).json({ error: 'Name and academic year required' });
  const sem = semester || 'Semester 1';
  const ins = await query('INSERT INTO classes (name, semester, academic_year, class_teacher_id) VALUES ($1,$2,$3,$4)', [name, sem, academic_year, class_teacher_id || null]);
  const id = ins.insertId || ins.rows[0].id;
  const r = await query('SELECT * FROM classes WHERE id=$1', [id]);
  res.status(201).json(r.rows[0]);
}));

router.put('/:id', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  const { name, semester, academic_year, class_teacher_id } = req.body;
  await query('UPDATE classes SET name=COALESCE($1, name), semester=COALESCE($2, semester), academic_year=COALESCE($3, academic_year), class_teacher_id=COALESCE($4, class_teacher_id) WHERE id=$5',
    [name, semester, academic_year, class_teacher_id, req.params.id]);
  res.json({ ok: true });
}));

router.delete('/:id', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  await query('DELETE FROM classes WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

router.post('/:id/sections', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  const { name } = req.body;
  const ins = await query('INSERT INTO sections (class_id, name) VALUES ($1,$2)', [req.params.id, name]);
  const id = ins.insertId || ins.rows[0].id;
  const r = await query('SELECT * FROM sections WHERE id=$1', [id]);
  res.status(201).json(r.rows[0]);
}));

router.delete('/sections/:id', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  await query('DELETE FROM sections WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

router.get('/:id/subjects', authRequired, asyncH(async (req, res) => {
  const r = await query('SELECT * FROM subjects WHERE class_id=$1 ORDER BY name', [req.params.id]);
  res.json(r.rows);
}));

router.post('/:id/subjects', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  const { name, code } = req.body;
  const ins = await query('INSERT INTO subjects (name, code, class_id) VALUES ($1,$2,$3)', [name, code || null, req.params.id]);
  const id = ins.insertId || ins.rows[0].id;
  const r = await query('SELECT * FROM subjects WHERE id=$1', [id]);
  res.status(201).json(r.rows[0]);
}));

router.delete('/subjects/:id', authRequired, requireRoles('admin'), asyncH(async (req, res) => {
  await query('DELETE FROM subjects WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
