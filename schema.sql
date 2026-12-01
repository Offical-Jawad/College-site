-- =====================================================================
-- GGCC Kamoke Portal — MySQL schema   (MySQL 8+ / MariaDB 10.5+)
-- Run once:   mysql -u root -p < schema.sql
-- =====================================================================
CREATE DATABASE IF NOT EXISTS ggcc_portal
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ggcc_portal;

-- ---------- users (everyone who can sign in) ----------
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(120)  NOT NULL,
  email         VARCHAR(150)  NOT NULL UNIQUE,
  password_hash VARCHAR(255)  NOT NULL,
  role          ENUM('admin','faculty','staff','student') NOT NULL DEFAULT 'student',
  is_active     TINYINT(1)    NOT NULL DEFAULT 1,
  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------- programs & classes ----------
CREATE TABLE IF NOT EXISTS programs (
  id   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS classes (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  program_id INT UNSIGNED NOT NULL,
  term       VARCHAR(30)  NOT NULL,
  UNIQUE KEY uq_class (program_id, term),
  CONSTRAINT fk_class_program FOREIGN KEY (program_id) REFERENCES programs(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- students ----------
CREATE TABLE IF NOT EXISTS students (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id           INT UNSIGNED NULL UNIQUE,
  roll_no           VARCHAR(30)  NULL UNIQUE,
  full_name         VARCHAR(120) NOT NULL,
  father_name       VARCHAR(120) NULL,
  cnic              VARCHAR(15)  NULL,
  mobile            VARCHAR(15)  NULL,
  dob               DATE         NULL,
  gender            ENUM('male','female') NULL,
  address           VARCHAR(255) NULL,
  city              VARCHAR(60)  NULL,
  district          VARCHAR(60)  NULL,
  guardian_name     VARCHAR(120) NULL,
  guardian_phone    VARCHAR(15)  NULL,
  guardian_relation VARCHAR(30)  NULL,
  class_id          INT UNSIGNED NULL,
  section           VARCHAR(40)  NULL,
  shift             ENUM('Morning','Evening') NULL,
  created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_students_class (class_id),
  KEY idx_students_name (full_name),
  CONSTRAINT fk_student_user  FOREIGN KEY (user_id)  REFERENCES users(id)   ON DELETE SET NULL,
  CONSTRAINT fk_student_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- attendance ----------
CREATE TABLE IF NOT EXISTS attendance (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  class_id   INT UNSIGNED NOT NULL,
  att_date   DATE         NOT NULL,
  status     ENUM('present','absent','late','leave') NOT NULL,
  remarks    VARCHAR(255) NULL,
  marked_by  INT UNSIGNED NULL,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_att (student_id, class_id, att_date),
  KEY idx_att_date (att_date),
  CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_class   FOREIGN KEY (class_id)   REFERENCES classes(id)  ON DELETE CASCADE,
  CONSTRAINT fk_att_user    FOREIGN KEY (marked_by)  REFERENCES users(id)    ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- notices ----------
CREATE TABLE IF NOT EXISTS notices (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(200) NOT NULL,
  body       TEXT         NULL,
  priority   ENUM('normal','high','urgent') NOT NULL DEFAULT 'normal',
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notice_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- Starter data: programs and classes shown in the portal
-- =====================================================================
INSERT IGNORE INTO programs (name) VALUES
  ('I.Com'), ('D.Com'), ('DIT'), ('BSIT'), ('ADP Commerce');

INSERT IGNORE INTO classes (program_id, term)
  SELECT id, '1st Year'        FROM programs WHERE name = 'I.Com';
INSERT IGNORE INTO classes (program_id, term)
  SELECT id, '2nd Year'        FROM programs WHERE name = 'I.Com';
INSERT IGNORE INTO classes (program_id, term)
  SELECT id, 'Part 1 (Annual)' FROM programs WHERE name = 'D.Com';
INSERT IGNORE INTO classes (program_id, term)
  SELECT id, 'Part 2 (Annual)' FROM programs WHERE name = 'D.Com';
INSERT IGNORE INTO classes (program_id, term)
  SELECT id, 'Semester 1'      FROM programs WHERE name IN ('BSIT', 'ADP Commerce', 'DIT');
INSERT IGNORE INTO classes (program_id, term)
  SELECT id, 'Semester 2'      FROM programs WHERE name = 'DIT';
INSERT IGNORE INTO classes (program_id, term)
  SELECT id, 'Semester 3'      FROM programs WHERE name = 'BSIT';

