require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('./pool');

async function getOrCreateUser(email, password, role, fullName, phone) {
  const found = await pool.query('SELECT id FROM users WHERE email=$1', [email]);
  if (found.rows.length) return found.rows[0].id;
  const hash = await bcrypt.hash(password, 10);
  const ins = await pool.query(
    'INSERT INTO users (email,password_hash,role,full_name,phone) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [email, hash, role, fullName, phone]
  );
  return ins.rows[0].id;
}

(async () => {
  try {
    console.log('Seeding Govt. Graduate College of Commerce Kamoke data (including 1st Year & 2nd Year)...');

    // Admin Account
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@ggcck.edu.pk';
    const adminPass = process.env.ADMIN_PASSWORD || 'Admin@12345';
    const adminName = process.env.ADMIN_NAME || 'Principal / Admin GGCC Kamoke';

    const adminId = await getOrCreateUser(adminEmail, adminPass, 'admin', adminName, '+923001234567');
    console.log(`Admin ready: ${adminEmail} / ${adminPass}`);

    // Backup Admin
    if (adminEmail !== 'admin@hmsms.local') {
      await getOrCreateUser('admin@hmsms.local', 'Admin@12345', 'admin', 'System Administrator', '+923000000000');
    }

    // Staff Accounts
    await getOrCreateUser('staff@ggcck.edu.pk', 'Staff@12345', 'staff', 'Mr. Imran Rasheed (Admin Office)', '+923011234568');
    await getOrCreateUser('staff@hmsms.local', 'Staff@123', 'staff', 'Office Staff', '+923011234569');

    // Faculty Members
    const profTariqUid = await getOrCreateUser('prof.tariq@ggcck.edu.pk', 'Teacher@12345', 'teacher', 'Prof. Muhammad Tariq', '+923021234570');
    const profRehmanUid = await getOrCreateUser('prof.rehman@ggcck.edu.pk', 'Teacher@12345', 'teacher', 'Prof. Abdul Rehman', '+923031234571');
    const profZeeshanUid = await getOrCreateUser('prof.zeeshan@ggcck.edu.pk', 'Teacher@12345', 'teacher', 'Prof. Zeeshan Ali', '+923041234572');
    await getOrCreateUser('teacher@hmsms.local', 'Teacher@123', 'teacher', 'Faculty Member (Demo)', '+923051234573');

    // Teacher Profiles
    const teacherRecords = [
      [profTariqUid, 'TCH-001', 'M.Phil Commerce (Punjab University)', 'Principles of Accounting & Commerce', 85000],
      [profRehmanUid, 'TCH-002', 'MS Finance & Economics', 'Banking, Commercial Geography & Economics', 80000],
      [profZeeshanUid, 'TCH-003', 'M.Sc Computer Science', 'Computer Applications & IT', 75000],
    ];

    for (const [uid, eid, q, sp, sal] of teacherRecords) {
      await pool.query(
        `INSERT INTO teachers (user_id, employee_id, qualification, specialization, salary)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id) DO NOTHING`,
        [uid, eid, q, sp, sal]
      );
    }

    // Classes / Programs (Intermediate 1st Year, 2nd Year & Degree Programs)
    const classData = [
      // 1st Year & 2nd Year Intermediate Programs
      { name: 'I.Com (Commerce)', semester: '1st Year', year: '2025-2026', teacherId: profTariqUid },
      { name: 'I.Com (Commerce)', semester: '2nd Year', year: '2024-2025', teacherId: profRehmanUid },
      { name: 'ICS (Computer & Commerce)', semester: '1st Year', year: '2025-2026', teacherId: profZeeshanUid },
      { name: 'ICS (Computer & Commerce)', semester: '2nd Year', year: '2024-2025', teacherId: profZeeshanUid },

      // Graduate Degree Programs
      { name: 'BS Commerce', semester: 'Semester 1', year: '2025-2029', teacherId: profTariqUid },
      { name: 'BS Commerce', semester: 'Semester 3', year: '2024-2028', teacherId: profTariqUid },
      { name: 'BS Accounting & Finance', semester: 'Semester 1', year: '2025-2029', teacherId: profRehmanUid },
      { name: 'ADP Commerce', semester: 'Semester 1', year: '2025-2027', teacherId: profZeeshanUid },
    ];

    const classIds = {};
    for (const item of classData) {
      const key = `${item.name}-${item.semester}`;
      const r = await pool.query(
        `INSERT INTO classes (name, semester, academic_year, class_teacher_id)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (name, semester, academic_year) DO UPDATE SET name=EXCLUDED.name
         RETURNING id`,
        [item.name, item.semester, item.year, item.teacherId]
      );
      classIds[key] = r.rows[0].id;
    }

    // Sections for each class
    const sectionIds = {};
    for (const item of classData) {
      const classKey = `${item.name}-${item.semester}`;
      const cid = classIds[classKey];
      const sectionsToAdd = (item.name.includes('I.Com') || item.name.includes('BS Commerce'))
        ? ['Section A (Morning)', 'Section B (Morning)']
        : ['Section A (Morning)'];

      for (const s of sectionsToAdd) {
        const r = await pool.query(
          `INSERT INTO sections (class_id, name) VALUES ($1,$2)
           ON CONFLICT (class_id, name) DO UPDATE SET name=EXCLUDED.name
           RETURNING id`,
          [cid, s]
        );
        sectionIds[`${classKey}-${s}`] = r.rows[0].id;
      }
    }

    // Subjects by Class
    const classSubjectMap = {
      'I.Com (Commerce)-1st Year': [
        { name: 'Principles of Accounting - I', code: 'PAC-101' },
        { name: 'Principles of Commerce', code: 'POC-102' },
        { name: 'Principles of Economics', code: 'POE-103' },
        { name: 'Business Mathematics', code: 'BM-104' },
        { name: 'English Compulsory - I', code: 'ENG-105' },
        { name: 'Urdu Compulsory - I', code: 'URD-106' },
        { name: 'Islamic Education / Ethics', code: 'ISL-107' },
      ],
      'I.Com (Commerce)-2nd Year': [
        { name: 'Principles of Accounting - II', code: 'PAC-201' },
        { name: 'Commercial Geography', code: 'CG-202' },
        { name: 'Principles of Banking', code: 'POB-203' },
        { name: 'Business Statistics', code: 'BST-204' },
        { name: 'English Compulsory - II', code: 'ENG-205' },
        { name: 'Urdu Compulsory - II', code: 'URD-206' },
        { name: 'Pakistan Studies', code: 'PKS-207' },
      ],
      'ICS (Computer & Commerce)-1st Year': [
        { name: 'Computer Science - I', code: 'CS-101' },
        { name: 'Principles of Accounting - I', code: 'PAC-101' },
        { name: 'Business Mathematics', code: 'BM-104' },
        { name: 'English Compulsory - I', code: 'ENG-105' },
        { name: 'Urdu Compulsory - I', code: 'URD-106' },
        { name: 'Islamic Education', code: 'ISL-107' },
      ],
      'ICS (Computer & Commerce)-2nd Year': [
        { name: 'Computer Science - II', code: 'CS-201' },
        { name: 'Principles of Accounting - II', code: 'PAC-201' },
        { name: 'Business Statistics', code: 'BST-204' },
        { name: 'English Compulsory - II', code: 'ENG-205' },
        { name: 'Urdu Compulsory - II', code: 'URD-206' },
        { name: 'Pakistan Studies', code: 'PKS-207' },
      ],
      'BS Commerce-Semester 1': [
        { name: 'Financial Accounting', code: 'FAC-101' },
        { name: 'Business Mathematics & Statistics', code: 'BMS-102' },
        { name: 'Microeconomics', code: 'ECO-103' },
        { name: 'Business Communication', code: 'BCM-104' },
        { name: 'Computer Applications in Business', code: 'CAB-105' },
      ],
    };

    const subjectIds = {};
    for (const [classKey, subs] of Object.entries(classSubjectMap)) {
      const cid = classIds[classKey];
      if (!cid) continue;
      for (const sub of subs) {
        const exists = await pool.query('SELECT id FROM subjects WHERE name=$1 AND class_id=$2', [sub.name, cid]);
        if (exists.rows.length) {
          subjectIds[`${classKey}-${sub.name}`] = exists.rows[0].id;
        } else {
          const r = await pool.query(
            `INSERT INTO subjects (name, code, class_id) VALUES ($1,$2,$3) RETURNING id`,
            [sub.name, sub.code, cid]
          );
          subjectIds[`${classKey}-${sub.name}`] = r.rows[0].id;
        }
      }
    }

    // Students Data (Including 1st Year, 2nd Year, and BS programs)
    const studentSeeds = [
      // 1st Year Students
      ['bilal.hassan@ggcck.edu.pk', 'Muhammad Bilal Hassan', 'ICOM-1st-001', 'I.Com (Commerce)', '1st Year', 'Section A (Morning)', 'male', 'Mohallah Islamabad, Kamoke', 'Muhammad Hassan', '+923001112231'],
      ['saad.cheema@ggcck.edu.pk', 'Saad Ali Cheema', 'ICOM-1st-002', 'I.Com (Commerce)', '1st Year', 'Section A (Morning)', 'male', 'Main G.T. Road, Kamoke', 'Tariq Cheema', '+923001112232'],
      ['abdullah.tariq@ggcck.edu.pk', 'Abdullah Tariq', 'ICOM-1st-003', 'I.Com (Commerce)', '1st Year', 'Section B (Morning)', 'male', 'Railway Road, Kamoke', 'Tariq Mehmood', '+923001112233'],
      ['ahmad.raza@ggcck.edu.pk', 'Ahmad Raza', 'ICS-1st-001', 'ICS (Computer & Commerce)', '1st Year', 'Section A (Morning)', 'male', 'Model Town, Kamoke', 'Ghulam Raza', '+923001112234'],

      // 2nd Year Students
      ['danish.malik@ggcck.edu.pk', 'Danish Malik', 'ICOM-2nd-001', 'I.Com (Commerce)', '2nd Year', 'Section A (Morning)', 'male', 'Ghalla Mandi, Kamoke', 'Malik Aslam', '+923001112235'],
      ['faisal.rehman@ggcck.edu.pk', 'Faisal Ur Rehman', 'ICOM-2nd-002', 'I.Com (Commerce)', '2nd Year', 'Section A (Morning)', 'male', 'College Road, Kamoke', 'Abdul Rehman', '+923001112236'],
      ['shahid.mehmood@ggcck.edu.pk', 'Shahid Mehmood', 'ICS-2nd-001', 'ICS (Computer & Commerce)', '2nd Year', 'Section A (Morning)', 'male', 'Civil Lines, Kamoke', 'Mehmood Akhtar', '+923001112237'],

      // BS & ADP Students
      ['ali.ahmad@ggcck.edu.pk', 'Muhammad Ali Ahmad', 'COM-2025-001', 'BS Commerce', 'Semester 1', 'Section A (Morning)', 'male', 'Mohallah Islamabad, Kamoke', 'Muhammad Ahmad', '+923005550001'],
      ['hamza.khan@ggcck.edu.pk', 'Hamza Khan', 'COM-2025-002', 'BS Commerce', 'Semester 1', 'Section A (Morning)', 'male', 'Main G.T. Road, Kamoke', 'Tariq Khan', '+923005550002'],
      ['fatima.noor@ggcck.edu.pk', 'Fatima Noor', 'BSAF-2025-001', 'BS Accounting & Finance', 'Semester 1', 'Section A (Morning)', 'female', 'Model Town, Kamoke', 'Noor Muhammad', '+923005550004'],
      ['zain.ulabideen@ggcck.edu.pk', 'Zain Ul Abideen', 'ADP-2025-001', 'ADP Commerce', 'Semester 1', 'Section A (Morning)', 'male', 'Ghalla Mandi, Kamoke', 'Muhammad Rafique', '+923005550005'],
      ['alice@hmsms.local', 'Alice Smith (Demo Student)', 'DEMO-001', 'I.Com (Commerce)', '1st Year', 'Section A (Morning)', 'female', 'College Road, Kamoke', 'John Smith', '+923005550006'],
    ];

    for (const [email, name, roll, clsName, sem, secName, gender, address, gName, gPhone] of studentSeeds) {
      const uid = await getOrCreateUser(email, 'Student@12345', 'student', name, '+923' + Math.floor(100000000 + Math.random() * 900000000));
      const cid = classIds[`${clsName}-${sem}`];
      const secId = sectionIds[`${clsName}-${sem}-${secName}`];

      await pool.query(
        `INSERT INTO students (user_id, roll_number, class_id, section_id, semester, gender, address, guardian_name, guardian_phone, dob)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (user_id) DO NOTHING`,
        [uid, roll, cid, secId, sem, gender, address, gName, gPhone, '2006-05-10']
      );
    }

    // College Notices for Govt. Graduate College of Commerce Kamoke
    const noticesList = [
      {
        title: 'Admissions Open: 1st Year (I.Com / ICS) & BS 1st Semester',
        desc: 'Govt. Graduate College of Commerce Kamoke announces admissions for Intermediate (1st Year) and BS 4-Year programs. Prospectus and admission forms are available at the college counter.',
        priority: 'urgent',
      },
      {
        title: '2nd Year Class Commencement & Roll Call Schedule',
        desc: 'All enrolled 2nd Year (I.Com & ICS) students are notified to ensure 100% attendance as per the new board guidelines.',
        priority: 'high',
      },
      {
        title: 'Orientation Ceremony for 1st Year Freshmen',
        desc: 'Orientation for all 1st Year I.Com and ICS students will take place on Monday in the Main College Hall at 9:00 AM.',
        priority: 'normal',
      },
    ];

    for (const n of noticesList) {
      const exists = await pool.query('SELECT 1 FROM notices WHERE title=$1', [n.title]);
      if (!exists.rows.length) {
        await pool.query(
          `INSERT INTO notices (title, description, priority, target_role, created_by)
           VALUES ($1, $2, $3, 'all', $4)`,
          [n.title, n.desc, n.priority, adminId]
        );
      }
    }

    // Timetable for 1st Year (I.Com 1st Year - Section A)
    const icom1stKey = 'I.Com (Commerce)-1st Year';
    const icom1stId = classIds[icom1stKey];
    const icom1stSecA = sectionIds[`${icom1stKey}-Section A (Morning)`];
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

    const icom1stPeriods = [
      [1, '08:30', '09:15', 'Principles of Accounting - I', profTariqUid, 'Room 5 (1st Year Wing)'],
      [2, '09:15', '10:00', 'Principles of Commerce', profTariqUid, 'Room 5 (1st Year Wing)'],
      [3, '10:15', '11:00', 'Principles of Economics', profRehmanUid, 'Room 5 (1st Year Wing)'],
      [4, '11:00', '11:45', 'Business Mathematics', profRehmanUid, 'Room 5 (1st Year Wing)'],
      [5, '11:45', '12:30', 'English Compulsory - I', profTariqUid, 'Room 5 (1st Year Wing)'],
    ];

    for (const d of days) {
      for (const [p, st, et, subName, tUid, room] of icom1stPeriods) {
        const subId = subjectIds[`${icom1stKey}-${subName}`];
        if (subId) {
          const exists = await pool.query(
            `SELECT id FROM timetable WHERE class_id=$1 AND section_id=$2 AND day_of_week=$3 AND period=$4`,
            [icom1stId, icom1stSecA, d, p]
          );
          if (!exists.rows.length) {
            await pool.query(
              `INSERT INTO timetable (class_id, section_id, day_of_week, period, subject_id, teacher_id, start_time, end_time, room)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
              [icom1stId, icom1stSecA, d, p, subId, tUid, st, et, room]
            );
          }
        }
      }
    }

    // Timetable for 2nd Year (I.Com 2nd Year - Section A)
    const icom2ndKey = 'I.Com (Commerce)-2nd Year';
    const icom2ndId = classIds[icom2ndKey];
    const icom2ndSecA = sectionIds[`${icom2ndKey}-Section A (Morning)`];

    const icom2ndPeriods = [
      [1, '08:30', '09:15', 'Principles of Accounting - II', profTariqUid, 'Room 8 (2nd Year Wing)'],
      [2, '09:15', '10:00', 'Commercial Geography', profRehmanUid, 'Room 8 (2nd Year Wing)'],
      [3, '10:15', '11:00', 'Principles of Banking', profRehmanUid, 'Room 8 (2nd Year Wing)'],
      [4, '11:00', '11:45', 'Business Statistics', profTariqUid, 'Room 8 (2nd Year Wing)'],
      [5, '11:45', '12:30', 'English Compulsory - II', profRehmanUid, 'Room 8 (2nd Year Wing)'],
    ];

    for (const d of days) {
      for (const [p, st, et, subName, tUid, room] of icom2ndPeriods) {
        const subId = subjectIds[`${icom2ndKey}-${subName}`];
        if (subId) {
          const exists = await pool.query(
            `SELECT id FROM timetable WHERE class_id=$1 AND section_id=$2 AND day_of_week=$3 AND period=$4`,
            [icom2ndId, icom2ndSecA, d, p]
          );
          if (!exists.rows.length) {
            await pool.query(
              `INSERT INTO timetable (class_id, section_id, day_of_week, period, subject_id, teacher_id, start_time, end_time, room)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
              [icom2ndId, icom2ndSecA, d, p, subId, tUid, st, et, room]
            );
          }
        }
      }
    }

    console.log('Govt. Graduate College of Commerce Kamoke data (1st Year & 2nd Year) seeded successfully!');
    process.exit(0);
  } catch (e) {
    console.error('Seed failed:', e);
    process.exit(1);
  }
})();
