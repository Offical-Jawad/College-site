-- =====================================================================
-- Govt. Graduate College of Commerce, Kamoke (GGCC) — MySQL Database
-- Compatible with MySQL 8.0+ / MariaDB (XAMPP) & MySQL Workbench
-- Connected to backend/.env (DB_CLIENT=mysql, DB_PORT=3307, DB_NAME=ggcc_portal)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS ggcc_portal
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ggcc_portal;

-- ---------- 1. users (Admin / Principal, Teachers, Staff, Students) ----------
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','teacher','staff','student') NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NULL,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------- 2. classes ----------
CREATE TABLE IF NOT EXISTS classes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  semester VARCHAR(50) DEFAULT 'Semester 1',
  academic_year VARCHAR(20) NOT NULL,
  class_teacher_id INT UNSIGNED NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_class_sem_year (name, semester, academic_year),
  CONSTRAINT fk_classes_teacher FOREIGN KEY (class_teacher_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- 3. sections ----------
CREATE TABLE IF NOT EXISTS sections (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  class_id INT UNSIGNED NOT NULL,
  name VARCHAR(50) NOT NULL,
  UNIQUE KEY uq_class_section (class_id, name),
  CONSTRAINT fk_sections_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- 4. subjects ----------
CREATE TABLE IF NOT EXISTS subjects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(30) NULL,
  class_id INT UNSIGNED NULL,
  CONSTRAINT fk_subjects_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- 5. students ----------
CREATE TABLE IF NOT EXISTS students (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED UNIQUE NOT NULL,
  roll_number VARCHAR(50) UNIQUE NOT NULL,
  class_id INT UNSIGNED NULL,
  section_id INT UNSIGNED NULL,
  semester VARCHAR(50) NULL,
  dob DATE NULL,
  gender VARCHAR(10) NULL,
  blood_group VARCHAR(10) NULL,
  address TEXT NULL,
  guardian_name VARCHAR(150) NULL,
  guardian_phone VARCHAR(30) NULL,
  guardian_email VARCHAR(150) NULL,
  admission_date DATE NULL,
  CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_students_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL,
  CONSTRAINT fk_students_section FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- 6. teachers ----------
CREATE TABLE IF NOT EXISTS teachers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED UNIQUE NOT NULL,
  employee_id VARCHAR(50) UNIQUE NOT NULL,
  qualification VARCHAR(150) NULL,
  specialization VARCHAR(150) NULL,
  joining_date DATE NULL,
  salary DECIMAL(12,2) NULL,
  CONSTRAINT fk_teachers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- 7. attendance ----------
CREATE TABLE IF NOT EXISTS attendance (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  class_id INT UNSIGNED NULL,
  section_id INT UNSIGNED NULL,
  date DATE NOT NULL,
  status ENUM('present','absent','late','leave') NOT NULL,
  remarks TEXT NULL,
  marked_by INT UNSIGNED NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_att_student_date (student_id, date),
  CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL,
  CONSTRAINT fk_att_section FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE SET NULL,
  CONSTRAINT fk_att_marker FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- 8. notices ----------
CREATE TABLE IF NOT EXISTS notices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  priority ENUM('low','normal','high','urgent') DEFAULT 'normal',
  target_role VARCHAR(20) DEFAULT 'all',
  target_class_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notices_class FOREIGN KEY (target_class_id) REFERENCES classes(id) ON DELETE SET NULL,
  CONSTRAINT fk_notices_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- 9. timetable ----------
CREATE TABLE IF NOT EXISTS timetable (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  class_id INT UNSIGNED NOT NULL,
  section_id INT UNSIGNED NULL,
  day_of_week VARCHAR(10) NOT NULL,
  period INT NOT NULL,
  subject_id INT UNSIGNED NULL,
  teacher_id INT UNSIGNED NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  room VARCHAR(50) NULL,
  CONSTRAINT fk_tt_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
  CONSTRAINT fk_tt_section FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE SET NULL,
  CONSTRAINT fk_tt_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
  CONSTRAINT fk_tt_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- Seed Data: Users
-- Logins:
--   admin@ggcck.edu.pk      -> Admin@12345   (Rana Sarfraz Nawaz)
--   staff@ggcck.edu.pk      -> Staff@12345
--   prof.tariq@ggcck.edu.pk -> Teacher@12345
--   students                -> Student@12345
-- =====================================================================
INSERT IGNORE INTO users (email, password_hash, role, full_name, phone, is_active) VALUES
  ('admin@ggcck.edu.pk', '$2a$10$ufEweafv1/Tp3gmYcs9JnO2FGRcSg4aLYtHrBjHJ9ztBD44iI51Gq', 'admin', 'Rana Sarfraz Nawaz', '+923001234567', 1),
  ('staff@ggcck.edu.pk', '$2a$10$dkB49GP.ub46hUyNET6Ka.LOkebnkyqDCwrsyh.9FqX0Ctqz0FlbC', 'staff', 'Mr. Imran Rasheed (Admin Office)', '+923011234568', 1),
  ('prof.tariq@ggcck.edu.pk', '$2a$10$4.X.v66RtFZB0tJCTbTfEe3kxrdUqNkCgPug7ltVBzoDPz7LRadq.', 'teacher', 'Prof. Muhammad Tariq', '+923021234570', 1),
  ('prof.rehman@ggcck.edu.pk', '$2a$10$4.X.v66RtFZB0tJCTbTfEe3kxrdUqNkCgPug7ltVBzoDPz7LRadq.', 'teacher', 'Prof. Abdul Rehman', '+923031234571', 1),
  ('prof.zeeshan@ggcck.edu.pk', '$2a$10$4.X.v66RtFZB0tJCTbTfEe3kxrdUqNkCgPug7ltVBzoDPz7LRadq.', 'teacher', 'Prof. Zeeshan Ali', '+923041234572', 1),
  ('bilal.hassan@ggcck.edu.pk', '$2a$10$.t1tdNdzRRzscaSGaUSq9e.zeDbgL1o.PhpuFgAKCuVSct0CAxgXW', 'student', 'Muhammad Bilal Hassan', '+923001112231', 1),
  ('saad.cheema@ggcck.edu.pk', '$2a$10$.t1tdNdzRRzscaSGaUSq9e.zeDbgL1o.PhpuFgAKCuVSct0CAxgXW', 'student', 'Saad Ali Cheema', '+923001112232', 1),
  ('ali.ahmad@ggcck.edu.pk', '$2a$10$.t1tdNdzRRzscaSGaUSq9e.zeDbgL1o.PhpuFgAKCuVSct0CAxgXW', 'student', 'Muhammad Ali Ahmad', '+923005550001', 1),
  ('fatima.noor@ggcck.edu.pk', '$2a$10$.t1tdNdzRRzscaSGaUSq9e.zeDbgL1o.PhpuFgAKCuVSct0CAxgXW', 'student', 'Fatima Noor', '+923005550004', 1);

-- =====================================================================
-- Seed Data: Teachers
-- =====================================================================
INSERT IGNORE INTO teachers (user_id, employee_id, qualification, specialization, salary)
SELECT id, 'TCH-001', 'M.Phil Commerce (Punjab University)', 'Principles of Accounting & Commerce', 85000.00
FROM users WHERE email = 'prof.tariq@ggcck.edu.pk';

INSERT IGNORE INTO teachers (user_id, employee_id, qualification, specialization, salary)
SELECT id, 'TCH-002', 'MS Finance & Economics', 'Banking, Commercial Geography & Economics', 80000.00
FROM users WHERE email = 'prof.rehman@ggcck.edu.pk';

INSERT IGNORE INTO teachers (user_id, employee_id, qualification, specialization, salary)
SELECT id, 'TCH-003', 'M.Sc Computer Science', 'Computer Applications & IT', 75000.00
FROM users WHERE email = 'prof.zeeshan@ggcck.edu.pk';

-- =====================================================================
-- Seed Data: Classes & Sections
-- =====================================================================
INSERT IGNORE INTO classes (name, semester, academic_year, class_teacher_id)
SELECT 'I.Com', '1st Year', '2025-2026', id FROM users WHERE email = 'prof.tariq@ggcck.edu.pk';
INSERT IGNORE INTO classes (name, semester, academic_year, class_teacher_id)
SELECT 'I.Com', '2nd Year', '2024-2025', id FROM users WHERE email = 'prof.rehman@ggcck.edu.pk';
INSERT IGNORE INTO classes (name, semester, academic_year, class_teacher_id)
SELECT 'D.Com', 'Part 1 (Annual)', '2025-2026', id FROM users WHERE email = 'prof.tariq@ggcck.edu.pk';
INSERT IGNORE INTO classes (name, semester, academic_year, class_teacher_id)
SELECT 'D.Com', 'Part 2 (Annual)', '2024-2025', id FROM users WHERE email = 'prof.rehman@ggcck.edu.pk';
INSERT IGNORE INTO classes (name, semester, academic_year, class_teacher_id)
SELECT 'DIT', 'Semester 1', '2025-2026', id FROM users WHERE email = 'prof.zeeshan@ggcck.edu.pk';
INSERT IGNORE INTO classes (name, semester, academic_year, class_teacher_id)
SELECT 'DIT', 'Semester 2', '2025-2026', id FROM users WHERE email = 'prof.zeeshan@ggcck.edu.pk';
INSERT IGNORE INTO classes (name, semester, academic_year, class_teacher_id)
SELECT 'BSIT', 'Semester 1', '2025-2029', id FROM users WHERE email = 'prof.zeeshan@ggcck.edu.pk';
INSERT IGNORE INTO classes (name, semester, academic_year, class_teacher_id)
SELECT 'BSIT', 'Semester 3', '2024-2028', id FROM users WHERE email = 'prof.zeeshan@ggcck.edu.pk';
INSERT IGNORE INTO classes (name, semester, academic_year, class_teacher_id)
SELECT 'ADP Commerce', 'Semester 1', '2025-2027', id FROM users WHERE email = 'prof.rehman@ggcck.edu.pk';

INSERT IGNORE INTO sections (class_id, name)
SELECT id, 'Section A (Morning)' FROM classes;

INSERT IGNORE INTO sections (class_id, name)
SELECT id, 'Section B (Morning)' FROM classes WHERE name IN ('I.Com', 'BSIT');

-- =====================================================================
-- Seed Data: Students
-- =====================================================================
INSERT IGNORE INTO students (user_id, roll_number, class_id, section_id, semester, gender, address, guardian_name, guardian_phone, dob)
SELECT u.id, 'ICOM-1st-001', c.id, sec.id, '1st Year', 'male', 'Mohallah Islamabad, Kamoke', 'Muhammad Hassan', '+923001112231', '2008-05-10'
FROM users u
JOIN classes c ON c.name = 'I.Com' AND c.semester = '1st Year'
JOIN sections sec ON sec.class_id = c.id AND sec.name = 'Section A (Morning)'
WHERE u.email = 'bilal.hassan@ggcck.edu.pk';

INSERT IGNORE INTO students (user_id, roll_number, class_id, section_id, semester, gender, address, guardian_name, guardian_phone, dob)
SELECT u.id, 'ICOM-1st-002', c.id, sec.id, '1st Year', 'male', 'Main G.T. Road, Kamoke', 'Tariq Cheema', '+923001112232', '2008-06-14'
FROM users u
JOIN classes c ON c.name = 'I.Com' AND c.semester = '1st Year'
JOIN sections sec ON sec.class_id = c.id AND sec.name = 'Section A (Morning)'
WHERE u.email = 'saad.cheema@ggcck.edu.pk';

INSERT IGNORE INTO students (user_id, roll_number, class_id, section_id, semester, gender, address, guardian_name, guardian_phone, dob)
SELECT u.id, 'BSIT-2025-001', c.id, sec.id, 'Semester 1', 'male', 'Mohallah Islamabad, Kamoke', 'Muhammad Ahmad', '+923005550001', '2006-03-20'
FROM users u
JOIN classes c ON c.name = 'BSIT' AND c.semester = 'Semester 1'
JOIN sections sec ON sec.class_id = c.id AND sec.name = 'Section A (Morning)'
WHERE u.email = 'ali.ahmad@ggcck.edu.pk';

INSERT IGNORE INTO students (user_id, roll_number, class_id, section_id, semester, gender, address, guardian_name, guardian_phone, dob)
SELECT u.id, 'BSIT-2024-001', c.id, sec.id, 'Semester 3', 'female', 'Model Town, Kamoke', 'Noor Muhammad', '+923005550004', '2006-07-11'
FROM users u
JOIN classes c ON c.name = 'BSIT' AND c.semester = 'Semester 3'
JOIN sections sec ON sec.class_id = c.id AND sec.name = 'Section A (Morning)'
WHERE u.email = 'fatima.noor@ggcck.edu.pk';

-- =====================================================================
-- Seed Data: Notices
-- =====================================================================
INSERT INTO notices (title, description, priority, target_role, created_by)
SELECT 'Welcome to GGCC Kamoke Digital Portal',
       'Welcome message from Principal Rana Sarfraz Nawaz. Students and faculty can now check daily attendance, classes, and official college notices online.',
       'high', 'all', u.id
FROM users u
WHERE u.email = 'admin@ggcck.edu.pk'
  AND NOT EXISTS (SELECT 1 FROM notices WHERE title = 'Welcome to GGCC Kamoke Digital Portal');

INSERT INTO notices (title, description, priority, target_role, created_by)
SELECT '75% Attendance Mandatory',
       'All Intermediate and BS students are informed that a minimum of 75% lecture attendance is mandatory to appear in final examinations.',
       'urgent', 'all', u.id
FROM users u
WHERE u.email = 'admin@ggcck.edu.pk'
  AND NOT EXISTS (SELECT 1 FROM notices WHERE title = '75% Attendance Mandatory');
