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
-- Admin Account Only (No dummy students, teachers, classes, or notices)
-- =====================================================================
INSERT IGNORE INTO users (email, password_hash, role, full_name, phone, is_active) VALUES
  ('admin@ggcck.edu.pk', '$2a$10$ufEweafv1/Tp3gmYcs9JnO2FGRcSg4aLYtHrBjHJ9ztBD44iI51Gq', 'admin', 'Rana Sarfraz Nawaz', '+923001234567', 1);
