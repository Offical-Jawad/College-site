require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { isMysql, pool } = require('./pool');

const USER_ALTER_COLUMNS = [
  ['token_version', 'INT UNSIGNED NOT NULL DEFAULT 1 AFTER is_active'],
  ['last_login_at', 'TIMESTAMP NULL AFTER token_version'],
];

const STUDENT_ALTER_COLUMNS = [
  ['admission_number', 'VARCHAR(50) UNIQUE NULL AFTER user_id'],
  ['father_name', 'VARCHAR(150) NULL AFTER full_name'],
  ['photo_url', 'VARCHAR(500) NULL AFTER email'],
  ['cnic', 'VARCHAR(25) NULL AFTER photo_url'],
  ['shift', "ENUM('Morning','Evening') DEFAULT 'Morning' AFTER semester"],
  ['scholarship', 'VARCHAR(100) NULL AFTER shift'],
  ['city', 'VARCHAR(80) NULL AFTER address'],
  ['guardian_relation', 'VARCHAR(50) NULL AFTER guardian_name'],
  ['previous_school', 'VARCHAR(180) NULL AFTER guardian_email'],
  ['previous_qualification', 'VARCHAR(150) NULL AFTER previous_school'],
  ['previous_marks', 'VARCHAR(60) NULL AFTER previous_qualification'],
  ['student_status', "ENUM('active','inactive','graduated','suspended','transferred') NOT NULL DEFAULT 'active' AFTER admission_date"],
];

const TEACHER_ALTER_COLUMNS = [
  ['photo_url', 'VARCHAR(500) NULL AFTER email'],
  ['designation', "VARCHAR(120) DEFAULT 'Lecturer' AFTER photo_url"],
  ['department', "VARCHAR(120) DEFAULT 'Commerce & IT' AFTER designation"],
  ['cnic', 'VARCHAR(25) NULL AFTER specialization'],
  ['dob', 'DATE NULL AFTER cnic'],
  ['gender', 'VARCHAR(15) NULL AFTER dob'],
  ['address', 'TEXT NULL AFTER gender'],
  ['city', 'VARCHAR(80) NULL AFTER address'],
  ['employment_type', "ENUM('regular','visiting','contract') NOT NULL DEFAULT 'regular' AFTER salary"],
  ['employment_status', "ENUM('active','on_leave','resigned','retired','inactive') NOT NULL DEFAULT 'active' AFTER employment_type"],
];

const ADMISSION_ALTER_COLUMNS = [
  ['application_number', 'VARCHAR(50) UNIQUE NULL AFTER id'],
  ['guardian_name', 'VARCHAR(150) NULL AFTER city'],
  ['guardian_relation', 'VARCHAR(50) NULL AFTER guardian_name'],
  ['guardian_phone', 'VARCHAR(30) NULL AFTER guardian_relation'],
  ['previous_institution', 'VARCHAR(180) NULL AFTER previous_qualification'],
  ['board_name', 'VARCHAR(100) NULL AFTER previous_institution'],
  ['passing_year', 'VARCHAR(10) NULL AFTER board_name'],
  ['percentage', 'DECIMAL(5,2) NULL AFTER total_marks'],
  ['merit_rank', 'INT UNSIGNED NULL AFTER percentage'],
  ['merit_list_published', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER merit_rank'],
  ['reviewed_at', 'TIMESTAMP NULL AFTER reviewed_by'],
  ['enrolled_at', 'TIMESTAMP NULL AFTER enrolled_student_id'],
];

const CLASS_ALTER_COLUMNS = [
  ['program_type', "ENUM('degree','diploma','intermediate','certificate') NOT NULL DEFAULT 'degree' AFTER academic_year"],
  ['shift', "ENUM('Morning','Evening','Both') NOT NULL DEFAULT 'Morning' AFTER program_type"],
  ['capacity', 'INT UNSIGNED NOT NULL DEFAULT 60 AFTER shift'],
  ['room', 'VARCHAR(50) NULL AFTER capacity'],
  ['status', "ENUM('active','archived') NOT NULL DEFAULT 'active' AFTER room"],
];

const SECTION_ALTER_COLUMNS = [
  ['capacity', 'INT UNSIGNED NOT NULL DEFAULT 50 AFTER name'],
  ['room', 'VARCHAR(50) NULL AFTER capacity'],
  ['shift', "ENUM('Morning','Evening') NOT NULL DEFAULT 'Morning' AFTER room"],
];

const SUBJECT_ALTER_COLUMNS = [
  ['credit_hours', 'TINYINT UNSIGNED NOT NULL DEFAULT 3 AFTER code'],
  ['subject_type', "ENUM('core','elective','practical') NOT NULL DEFAULT 'core' AFTER credit_hours"],
  ['teacher_id', 'INT UNSIGNED NULL AFTER subject_type'],
];

const ATTENDANCE_ALTER_COLUMNS = [
  ['subject_id', 'INT UNSIGNED NULL AFTER section_id'],
  ['subject_key', 'INT UNSIGNED NOT NULL DEFAULT 0 AFTER subject_id'],
  ['updated_by', 'INT UNSIGNED NULL AFTER marked_by'],
  ['updated_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at'],
];

const TIMETABLE_ALTER_COLUMNS = [
  ['is_break', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER room'],
  ['break_label', 'VARCHAR(80) NULL AFTER is_break'],
  ['duration_minutes', 'SMALLINT UNSIGNED NULL AFTER break_label'],
  ['updated_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER duration_minutes'],
];

const EXAM_ALTER_COLUMNS = [
  ['class_id', 'INT UNSIGNED NULL AFTER academic_year'],
  ['instructions', 'TEXT NULL AFTER status'],
  ['updated_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at'],
];

const EXAM_SCHEDULE_ALTER_COLUMNS = [
  ['section_id', 'INT UNSIGNED NULL AFTER class_id'],
  ['duration_minutes', 'SMALLINT UNSIGNED NULL AFTER end_time'],
  ['invigilator_id', 'INT UNSIGNED NULL AFTER passing_marks'],
  ['instructions', 'VARCHAR(500) NULL AFTER invigilator_id'],
  ['updated_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER instructions'],
];

const FEE_INVOICE_ALTER_COLUMNS = [
  ['fee_structure_id', 'INT UNSIGNED NULL AFTER class_id'],
  ['fee_category', "ENUM('admission','tuition','semester','fine','other','combined') NOT NULL DEFAULT 'combined' AFTER fee_structure_id"],
  ['admission_fee', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER due_date'],
  ['tuition_fee', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER admission_fee'],
  ['semester_fee', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER tuition_fee'],
  ['fine_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER semester_fee'],
  ['additional_charges', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER fine_amount'],
];

const NOTICE_ALTER_COLUMNS = [
  ['category', "ENUM('general','academic','examination','fee','assignment','event','holiday','urgent') NOT NULL DEFAULT 'general' AFTER description"],
  ['target_user_id', 'INT UNSIGNED NULL AFTER target_class_id'],
  ['publish_date', 'DATE NULL AFTER target_user_id'],
  ['expiry_date', 'DATE NULL AFTER publish_date'],
  ['is_pinned', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER expiry_date'],
  ['attachment_original_name', 'VARCHAR(255) NULL AFTER is_pinned'],
  ['attachment_stored_name', 'VARCHAR(255) NULL AFTER attachment_original_name'],
  ['attachment_file_path', 'VARCHAR(500) NULL AFTER attachment_stored_name'],
  ['attachment_mime_type', 'VARCHAR(120) NULL AFTER attachment_file_path'],
  ['attachment_file_size', 'INT UNSIGNED NULL AFTER attachment_mime_type'],
  ['updated_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at'],
];

async function addMissingColumns(conn, dbName, tableName, columns) {
  const [colRows] = await conn.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
    [dbName, tableName]
  );
  const existingCols = new Set(colRows.map((r) => r.COLUMN_NAME));
  for (const [col, def] of columns) {
    if (!existingCols.has(col)) {
      await conn.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${col}\` ${def}`);
      console.log(`Added ${tableName}.${col}`);
    }
  }
}

(async () => {
  try {
    if (isMysql) {
      const mysql = require('mysql2/promise');
      const dbName = process.env.DB_NAME || 'ggcc_portal';
      const conn = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '3307', 10),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        multipleStatements: true,
      });
      await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbName.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE \`${dbName.replace(/`/g, '')}\`;`
      );
      const sql = fs.readFileSync(path.join(__dirname, 'schema.mysql.sql'), 'utf8');
      await conn.query(sql);

      // Idempotently add any new columns to existing tables
      await addMissingColumns(conn, dbName, 'users', USER_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'students', STUDENT_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'teachers', TEACHER_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'admissions', ADMISSION_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'classes', CLASS_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'sections', SECTION_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'subjects', SUBJECT_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'attendance', ATTENDANCE_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'timetable', TIMETABLE_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'exams', EXAM_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'exam_schedules', EXAM_SCHEDULE_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'fee_invoices', FEE_INVOICE_ALTER_COLUMNS);
      await addMissingColumns(conn, dbName, 'notices', NOTICE_ALTER_COLUMNS);

      // Add FK for subjects.teacher_id if missing
      const [subFk] = await conn.query(
        `SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'subjects' AND CONSTRAINT_NAME = 'fk_subjects_teacher'`,
        [dbName]
      );
      if (!subFk.length) {
        await conn.query(
          `ALTER TABLE subjects ADD CONSTRAINT fk_subjects_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL`
        );
      }

      // Sync subject_key & update unique key on attendance to support subject-wise + daily without duplicates
      await conn.query(`UPDATE attendance SET subject_key = COALESCE(subject_id, 0) WHERE subject_key != COALESCE(subject_id, 0)`);
      const [attIdx] = await conn.query(`SHOW INDEX FROM attendance`);
      const idxNames = new Set(attIdx.map((i) => i.Key_name));
      if (!idxNames.has('uq_att_student_date_sub')) {
        await conn.query(`ALTER TABLE attendance ADD UNIQUE KEY uq_att_student_date_sub (student_id, date, subject_key)`);
      }
      if (idxNames.has('uq_att_student_date')) {
        await conn.query(`ALTER TABLE attendance DROP INDEX uq_att_student_date`);
      }
      const [attFks] = await conn.query(
        `SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'attendance' AND CONSTRAINT_NAME IN ('fk_att_subject','fk_att_updater')`,
        [dbName]
      );
      const attFkNames = new Set(attFks.map((r) => r.CONSTRAINT_NAME));
      if (!attFkNames.has('fk_att_subject')) {
        await conn.query(`ALTER TABLE attendance ADD CONSTRAINT fk_att_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL`);
      }
      if (!attFkNames.has('fk_att_updater')) {
        await conn.query(`ALTER TABLE attendance ADD CONSTRAINT fk_att_updater FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL`);
      }

      // Ensure exams enums & FKs are up to date
      await conn.query(`ALTER TABLE exams MODIFY COLUMN exam_type ENUM('midterm','final','quiz','practical','annual','supplementary') NOT NULL DEFAULT 'midterm'`);
      await conn.query(`ALTER TABLE exams MODIFY COLUMN status ENUM('upcoming','ongoing','completed','published','cancelled') NOT NULL DEFAULT 'upcoming'`);
      const [examFks] = await conn.query(
        `SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'exams' AND CONSTRAINT_NAME = 'fk_exams_class'`,
        [dbName]
      );
      if (!examFks.length) {
        await conn.query(`ALTER TABLE exams ADD CONSTRAINT fk_exams_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL`);
      }
      const [esFks] = await conn.query(
        `SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'exam_schedules' AND CONSTRAINT_NAME IN ('fk_es_section','fk_es_invigilator')`,
        [dbName]
      );
      const esFkNames = new Set(esFks.map((r) => r.CONSTRAINT_NAME));
      if (!esFkNames.has('fk_es_section')) {
        await conn.query(`ALTER TABLE exam_schedules ADD CONSTRAINT fk_es_section FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE SET NULL`);
      }
      if (!esFkNames.has('fk_es_invigilator')) {
        await conn.query(`ALTER TABLE exam_schedules ADD CONSTRAINT fk_es_invigilator FOREIGN KEY (invigilator_id) REFERENCES users(id) ON DELETE SET NULL`);
      }

      const [fiFks] = await conn.query(
        `SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'fee_invoices' AND CONSTRAINT_NAME = 'fk_fi_structure'`,
        [dbName]
      );
      if (!fiFks.length) {
        await conn.query(`ALTER TABLE fee_invoices ADD CONSTRAINT fk_fi_structure FOREIGN KEY (fee_structure_id) REFERENCES fee_structures(id) ON DELETE SET NULL`);
      }

      const [notFks] = await conn.query(
        `SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'notices' AND CONSTRAINT_NAME = 'fk_notices_target_user'`,
        [dbName]
      );
      if (!notFks.length) {
        await conn.query(`ALTER TABLE notices ADD CONSTRAINT fk_notices_target_user FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE`);
      }
      await conn.query(`UPDATE notices SET publish_date = DATE(created_at) WHERE publish_date IS NULL`);

      // Ensure teachers.specialization can hold longer subject lists
      await conn.query(`ALTER TABLE teachers MODIFY COLUMN specialization VARCHAR(255) NULL`);

      // Sync teacher employment_status with users.is_active
      await conn.query(
        `UPDATE teachers t
         JOIN users u ON u.id = t.user_id
         SET t.employment_status = CASE WHEN u.is_active = 1 THEN 'active' ELSE 'inactive' END
         WHERE t.employment_status IS NULL`
      );

      // Ensure non-student staff/admin users have staff_profiles rows
      await conn.query(
        `INSERT IGNORE INTO staff_profiles (user_id, employee_id, designation, department, employment_status)
         SELECT u.id,
                CONCAT('EMP', LPAD(u.id, 4, '0')),
                CASE WHEN u.role = 'admin' THEN 'Principal / Administrator' ELSE 'Office Staff' END,
                'Administration',
                CASE WHEN u.is_active = 1 THEN 'active' ELSE 'inactive' END
         FROM users u
         WHERE u.role IN ('admin', 'staff')
           AND NOT EXISTS (SELECT 1 FROM staff_profiles sp WHERE sp.user_id = u.id)`
      );

      // Backfill admission_number for existing students without one
      await conn.query(
        `UPDATE students
         SET admission_number = CONCAT('ADM-', YEAR(COALESCE(admission_date, CURDATE())), '-', LPAD(id, 4, '0'))
         WHERE admission_number IS NULL OR admission_number = ''`
      );

      // Sync student_status with users.is_active for existing rows
      await conn.query(
        `UPDATE students s
         JOIN users u ON u.id = s.user_id
         SET s.student_status = CASE WHEN u.is_active = 1 THEN 'active' ELSE 'inactive' END
         WHERE s.student_status IS NULL`
      );

      // Remove all legacy plaintext password columns if present
      for (const tbl of ['users', 'students', 'teachers']) {
        const [lpCol] = await conn.query(
          `SELECT COLUMN_NAME FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = 'login_password'`,
          [dbName, tbl]
        );
        if (lpCol.length) {
          await conn.query(`UPDATE \`${tbl}\` SET login_password = NULL WHERE login_password IS NOT NULL`);
          await conn.query(`ALTER TABLE \`${tbl}\` DROP COLUMN \`login_password\``);
          console.log(`Removed legacy plaintext column ${tbl}.login_password`);
        }
      }

      // Seed default RBAC role_permissions idempotently
      const { seedDefaultRolePermissions } = require('../utils/rbac');
      await seedDefaultRolePermissions(conn);

      // Seed default system settings idempotently
      const { seedDefaultSettings } = require('../utils/settings');
      await seedDefaultSettings(conn);

      await conn.end();
      console.log('MySQL migration completed.');
      process.exit(0);
    }

    const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await pool.query(sql);
    console.log('Migration completed.');
    process.exit(0);
  } catch (e) {
    console.error('Migration failed:', e);
    process.exit(1);
  }
})();
