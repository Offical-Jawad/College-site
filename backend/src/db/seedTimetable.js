const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const bcrypt = require('bcryptjs');
const { query, pool } = require('./pool');

const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_1_3 = ['Monday', 'Tuesday', 'Wednesday'];
const DAYS_4_6 = ['Thursday', 'Friday', 'Saturday'];

const BSIT_SLOTS = {
  1: ['08:30:00', '09:15:00'],
  2: ['09:15:00', '10:00:00'],
  3: ['10:00:00', '10:45:00'],
  4: ['10:45:00', '11:30:00'],
  5: ['11:30:00', '12:15:00'],
  6: ['12:15:00', '13:00:00'],
};

const INTER_FRIDAY_SLOTS = {
  1: ['08:30:00', '09:00:00'],
  2: ['09:00:00', '09:30:00'],
  3: ['09:30:00', '10:00:00'],
  4: ['10:00:00', '10:30:00'],
  5: ['10:30:00', '11:00:00'],
  6: ['11:00:00', '12:00:00'],
};

const TEACHER_DEFS = {
  'Sir Ali Hassan': { email: 'alihassan@ggcck.edu.pk', fullName: 'Sir Ali Hassan' },
  'Sir Sheraz': { email: 'msheraz@ggcck.edu.pk', fullName: 'M Sheraz' },
  'Sir Touseef': { email: 'tauseef@ggcck.edu.pk', fullName: 'Hafiz M Tauseef' },
  'Mam Muqadas': { email: 'muqadas.safqar@ggcck.edu.pk', fullName: 'Muqadas Safqar' },
  'Mam Nazish': { email: 'nazish@ggcck.edu.pk', fullName: 'Nazish' },
  'Mam Sidra': { email: 'sidra@ggcck.edu.pk', fullName: 'Sidra' },
  'Mam Saiqa': { email: 'saiqa@ggcck.edu.pk', fullName: 'Saiqa' },
  'Mam Zainab': { email: 'zainab@ggcck.edu.pk', fullName: 'Zainab' },
  'Sir Hafiz Saleem': { email: 'hafiz.saleem@ggcck.edu.pk', fullName: 'Sir Hafiz Saleem' },
  'Sir Ansar Ali': { email: 'ansar.ali@ggcck.edu.pk', fullName: 'Sir Ansar Ali' },
  'Sir Zain': { email: 'zain@ggcck.edu.pk', fullName: 'Sir Zain' },
  'Sir Amjad Ali': { email: 'amjad.ali@ggcck.edu.pk', fullName: 'Sir Amjad Ali' },
  'Sir Razzaq Hussain': { email: 'razzaq.hussain@ggcck.edu.pk', fullName: 'Sir Razzaq Hussain' },
  'Mam Saiqa Abid': { email: 'saiqa.abid@ggcck.edu.pk', fullName: 'Mam Saiqa Abid' },
};

const CLASS_DEFS = {
  'BSIT 1st': { name: 'BSIT', semester: 'Semester 1', academic_year: '2026-2030', defaultSection: 'Sem 1 - Section A', isInter: false },
  'BSIT 3rd': { name: 'BSIT', semester: 'Semester 3', academic_year: '2025-2029', defaultSection: 'Sem 3 - Section A', isInter: false },
  'BSIT 5th': { name: 'BSIT', semester: 'Semester 5', academic_year: '2024-2028', defaultSection: 'Sem 5 - Section A', isInter: false },
  'BSIT 7th': { name: 'BSIT', semester: 'Semester 7', academic_year: '2023-2027', defaultSection: 'Sem 7 - Section A', isInter: false },
  'ADP 1st': { name: 'ADP Commerce', semester: 'Semester 1', academic_year: '2026-2028', defaultSection: 'Sem 1 - Section A', isInter: false },
  'ADP 3rd': { name: 'ADP Commerce', semester: 'Semester 3', academic_year: '2025-2027', defaultSection: 'Sem 3 - Section A', isInter: false },
  'I com Part 1': { name: 'I.Com', semester: '1st Year', academic_year: '2026-2028', defaultSection: '1st Year - Section A', isInter: true },
  'DIT Sem 1': { name: 'DIT', semester: 'Semester 1', academic_year: '2026-2027', defaultSection: 'Sem 1 - Section A', isInter: true },
  'D com Part 2': { name: 'D.Com', semester: 'Part 2 (Annual)', academic_year: '2025-2027', defaultSection: 'Part 2 - Section A', isInter: true },
  'I com Part 2': { name: 'I.Com', semester: '2nd Year', academic_year: '2025-2027', defaultSection: '2nd Year - Section A', isInter: true },
};

// Each entry: [classKey, period, days, subjectName, teacherKey]
const SCHEDULE = [
  // ================= BSIT 1st =================
  ['BSIT 1st', 1, ALL_DAYS, 'Programming Fundamentals', 'Mam Nazish'],
  ['BSIT 1st', 2, ALL_DAYS, 'Functional English', 'Sir Ali Hassan'],
  ['BSIT 1st', 3, ALL_DAYS, 'ICT', 'Mam Sidra'],
  ['BSIT 1st', 4, ALL_DAYS, 'CAG Calculus', 'Sir Sheraz'],
  ['BSIT 1st', 5, DAYS_1_3, 'Applied Physics', 'Mam Sidra'],
  ['BSIT 1st', 5, DAYS_4_6, 'Ideology', 'Sir Touseef'],
  ['BSIT 1st', 6, ALL_DAYS, 'Applied Physics', 'Mam Sidra'],

  // ================= BSIT 3rd =================
  ['BSIT 3rd', 1, ALL_DAYS, 'Calculus', 'Sir Sheraz'],
  ['BSIT 3rd', 2, DAYS_1_3, 'Pak Studies', 'Sir Touseef'],
  ['BSIT 3rd', 2, DAYS_4_6, 'DLD', 'Mam Nazish'],
  ['BSIT 3rd', 3, ALL_DAYS, 'DSA', 'Mam Muqadas'],
  ['BSIT 3rd', 4, ALL_DAYS, 'Expository Writing', 'Sir Ali Hassan'],
  ['BSIT 3rd', 5, ALL_DAYS, 'Computer Network', 'Mam Nazish'],
  ['BSIT 3rd', 6, ALL_DAYS, 'DLD', 'Mam Nazish'],

  // ================= BSIT 5th =================
  ['BSIT 5th', 1, ALL_DAYS, 'Operating System', 'Mam Sidra'],
  ['BSIT 5th', 2, ALL_DAYS, 'SNA', 'Mam Muqadas'],
  ['BSIT 5th', 3, ALL_DAYS, 'Linear Algebra', 'Sir Sheraz'],
  ['BSIT 5th', 4, ALL_DAYS, 'Visual Programming', 'Mam Nazish'],
  ['BSIT 5th', 5, ALL_DAYS, 'Database Administration', 'Mam Muqadas'],
  ['BSIT 5th', 6, ALL_DAYS, 'Statistics', 'Sir Sheraz'],

  // ================= BSIT 7th =================
  ['BSIT 7th', 1, DAYS_1_3, 'Project', 'Mam Nazish'],
  ['BSIT 7th', 1, DAYS_4_6, 'Analysis of Algorithm', 'Mam Nazish'],
  ['BSIT 7th', 2, ALL_DAYS, 'Cloud Computing', 'Mam Sidra'],
  ['BSIT 7th', 3, ALL_DAYS, 'Mobile Application Development', 'Mam Nazish'],
  ['BSIT 7th', 4, ALL_DAYS, 'Project', 'Mam Muqadas'],
  ['BSIT 7th', 5, DAYS_4_6, 'Financial Accounting', 'Mam Zainab'],

  // ================= ADP 1st =================
  ['ADP 1st', 1, ALL_DAYS, 'Arts & Humanities', 'Sir Touseef'],
  ['ADP 1st', 2, DAYS_1_3, 'Quantitative Reasoning', 'Sir Sheraz'],
  ['ADP 1st', 2, DAYS_4_6, 'Functional English', 'Sir Ali Hassan'],
  ['ADP 1st', 3, DAYS_1_3, 'IT to Business', 'Mam Zainab'],
  ['ADP 1st', 3, DAYS_4_6, 'Social Science', 'Mam Saiqa'],
  ['ADP 1st', 4, ALL_DAYS, 'Financial Accounting', 'Mam Zainab'],
  ['ADP 1st', 5, DAYS_1_3, 'IT to Business', 'Mam Zainab'],
  ['ADP 1st', 5, DAYS_4_6, 'Quantitative Reasoning', 'Sir Sheraz'],
  ['ADP 1st', 6, DAYS_1_3, 'Social Science', 'Mam Saiqa'],
  ['ADP 1st', 6, DAYS_4_6, 'IT to Business', 'Mam Zainab'],

  // ================= ADP 3rd =================
  ['ADP 3rd', 1, ALL_DAYS, 'Advance Accounting', 'Mam Zainab'],
  ['ADP 3rd', 2, ALL_DAYS, 'Principles of Marketing', 'Mam Zainab'],
  ['ADP 3rd', 3, DAYS_1_3, 'Civics', 'Sir Ali Hassan'],
  ['ADP 3rd', 3, DAYS_4_6, 'Business Finance', 'Mam Zainab'],
  ['ADP 3rd', 4, DAYS_1_3, 'Islamic Studies', 'Sir Touseef'],
  ['ADP 3rd', 4, DAYS_4_6, 'Ideology', 'Sir Touseef'],
  ['ADP 3rd', 5, DAYS_1_3, 'Ideology', 'Sir Touseef'],
  ['ADP 3rd', 5, DAYS_4_6, 'Report Writing', 'Sir Ali Hassan'],
  ['ADP 3rd', 6, ALL_DAYS, 'Business Finance', 'Mam Zainab'],

  // ================= I com Part 1 =================
  ['I com Part 1', 1, ALL_DAYS, 'English', 'Sir Ali Hassan'],
  ['I com Part 1', 2, DAYS_1_3, 'TTQ/Islamiyat', 'Sir Hafiz Saleem'],
  ['I com Part 1', 2, DAYS_4_6, 'B.Math', 'Sir Sheraz'],
  ['I com Part 1', 3, DAYS_1_3, 'P Commerce', 'Sir Touseef'],
  ['I com Part 1', 3, DAYS_4_6, 'P Economics', 'Sir Touseef'],
  ['I com Part 1', 4, ALL_DAYS, 'Financial Accounting', 'Sir Ansar Ali'],
  ['I com Part 1', 5, ALL_DAYS, 'Urdu', 'Mam Saiqa Abid'],
  ['I com Part 1', 6, ALL_DAYS, 'English', 'Sir Ali Hassan'],

  // ================= DIT Sem 1 =================
  ['DIT Sem 1', 1, ALL_DAYS, 'Operating System', 'Sir Zain'],
  ['DIT Sem 1', 2, ALL_DAYS, 'Computer Network', 'Sir Zain'],
  ['DIT Sem 1', 3, ALL_DAYS, 'ICT', 'Sir Amjad Ali'],
  ['DIT Sem 1', 4, ALL_DAYS, 'Introduction to Programming', 'Mam Sidra'],
  ['DIT Sem 1', 5, ALL_DAYS, 'Intro to MS-Office', 'Sir Amjad Ali'],
  ['DIT Sem 1', 6, ALL_DAYS, 'Continue Lab Work', 'Sir Amjad Ali'],

  // ================= D com Part 2 =================
  ['D com Part 2', 1, ALL_DAYS, 'English', 'Sir Ali Hassan'],
  ['D com Part 2', 2, ALL_DAYS, 'ESH', 'Sir Razzaq Hussain'],
  ['D com Part 2', 3, ALL_DAYS, 'TTQ / Pak Study', 'Sir Hafiz Saleem'],
  ['D com Part 2', 4, ALL_DAYS, 'Urdu', 'Mam Saiqa Abid'],
  ['D com Part 2', 5, DAYS_1_3, 'C.Skill', 'Sir Ali Hassan'],
  ['D com Part 2', 5, DAYS_4_6, 'BIT', 'Mam Sidra'],
  ['D com Part 2', 6, DAYS_1_3, 'CBC', 'Sir Touseef'],
  ['D com Part 2', 6, DAYS_4_6, 'Economics', 'Mam Saiqa'],

  // ================= I com Part 2 =================
  ['I com Part 2', 1, ALL_DAYS, 'English', 'Sir Ali Hassan'],
  ['I com Part 2', 2, DAYS_1_3, 'Financial Accounting', 'Sir Ansar Ali'],
  ['I com Part 2', 2, DAYS_4_6, 'Banking', 'Sir Touseef'],
  ['I com Part 2', 3, ALL_DAYS, 'TTQ / Pak Study', 'Sir Hafiz Saleem'],
  ['I com Part 2', 4, ALL_DAYS, 'Urdu', 'Mam Saiqa Abid'],
  ['I com Part 2', 5, DAYS_1_3, 'B.Stat', 'Sir Sheraz'],
  ['I com Part 2', 5, DAYS_4_6, 'Financial Accounting', 'Sir Ansar Ali'],
  ['I com Part 2', 6, DAYS_4_6, 'C.Geo', 'Sir Touseef'],
];

async function ensureTeacher(key) {
  const def = TEACHER_DEFS[key];
  if (!def) throw new Error(`Unknown teacher key: ${key}`);
  const existing = await query('SELECT id FROM users WHERE email=$1', [def.email]);
  if (existing.rows.length) return existing.rows[0].id;

  const defaultPass = 'Teacher@2026';
  const hash = await bcrypt.hash(defaultPass, 10);
  const ins = await query(
    'INSERT INTO users (email, password_hash, role, full_name) VALUES ($1,$2,$3,$4)',
    [def.email, hash, 'teacher', def.fullName]
  );
  const userId = ins.insertId || ins.rows[0].id;
  const empId = 'EMP' + String(userId).padStart(4, '0');
  const existingT = await query('SELECT id FROM teachers WHERE user_id=$1', [userId]);
  if (!existingT.rows.length) {
    await query(
      'INSERT INTO teachers (user_id, employee_id, full_name, email) VALUES ($1,$2,$3,$4)',
      [userId, empId, def.fullName, def.email]
    );
  }
  return userId;
}

async function ensureClass(classKey) {
  const def = CLASS_DEFS[classKey];
  const found = await query('SELECT id FROM classes WHERE name=$1 AND semester=$2', [def.name, def.semester]);
  let classId;
  if (found.rows.length) {
    classId = found.rows[0].id;
  } else {
    const ins = await query(
      'INSERT INTO classes (name, semester, academic_year) VALUES ($1,$2,$3)',
      [def.name, def.semester, def.academic_year]
    );
    classId = ins.insertId || ins.rows[0].id;
  }
  const secFound = await query('SELECT id FROM sections WHERE class_id=$1 LIMIT 1', [classId]);
  if (!secFound.rows.length && def.defaultSection) {
    await query('INSERT INTO sections (class_id, name) VALUES ($1,$2)', [classId, def.defaultSection]);
  }
  return classId;
}

async function ensureSubject(classId, name) {
  const found = await query('SELECT id FROM subjects WHERE class_id=$1 AND name=$2', [classId, name]);
  if (found.rows.length) return found.rows[0].id;
  const ins = await query('INSERT INTO subjects (name, class_id) VALUES ($1,$2)', [name, classId]);
  return ins.insertId || ins.rows[0].id;
}

async function seedTimetable() {
  const teacherIds = {};
  for (const key of Object.keys(TEACHER_DEFS)) {
    teacherIds[key] = await ensureTeacher(key);
  }

  // Update teacher specialization with assigned subjects if empty
  const teacherSubjects = {};
  for (const [, , , subjectName, teacherKey] of SCHEDULE) {
    if (!teacherSubjects[teacherKey]) teacherSubjects[teacherKey] = new Set();
    teacherSubjects[teacherKey].add(subjectName);
  }
  for (const [teacherKey, userId] of Object.entries(teacherIds)) {
    const spec = Array.from(teacherSubjects[teacherKey] || []).join(', ').slice(0, 150);
    if (spec) {
      await query(
        "UPDATE teachers SET specialization=$1 WHERE user_id=$2 AND (specialization IS NULL OR specialization='')",
        [spec, userId]
      );
    }
  }

  const classIds = {};
  for (const key of Object.keys(CLASS_DEFS)) {
    classIds[key] = await ensureClass(key);
  }

  let inserted = 0;
  let updated = 0;

  for (const [classKey, period, days, subjectName, teacherKey] of SCHEDULE) {
    const classId = classIds[classKey];
    const isInter = CLASS_DEFS[classKey].isInter;
    const subjectId = await ensureSubject(classId, subjectName);
    const teacherId = teacherIds[teacherKey];

    for (const day of days) {
      const [startTime, endTime] = (isInter && day === 'Friday')
        ? INTER_FRIDAY_SLOTS[period]
        : BSIT_SLOTS[period];

      const existing = await query(
        'SELECT id FROM timetable WHERE class_id=$1 AND day_of_week=$2 AND period=$3',
        [classId, day, period]
      );

      if (existing.rows.length) {
        await query(
          'UPDATE timetable SET subject_id=$1, teacher_id=$2, start_time=$3, end_time=$4 WHERE id=$5',
          [subjectId, teacherId, startTime, endTime, existing.rows[0].id]
        );
        updated++;
      } else {
        await query(
          'INSERT INTO timetable (class_id, section_id, day_of_week, period, subject_id, teacher_id, start_time, end_time, room) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [classId, null, day, period, subjectId, teacherId, startTime, endTime, null]
        );
        inserted++;
      }
    }
  }

  console.log(`Timetable seed complete: ${inserted} inserted, ${updated} updated.`);
  return { inserted, updated };
}

if (require.main === module) {
  seedTimetable()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Timetable seed failed:', err);
      await pool.end();
      process.exit(1);
    });
}

module.exports = { seedTimetable };
