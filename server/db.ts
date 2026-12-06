import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_VIDEO_DIR = path.join(DATA_DIR, 'uploads', 'videos');
export const UPLOADS_COVER_DIR = path.join(DATA_DIR, 'uploads', 'covers');
const DB_PATH = path.join(DATA_DIR, 'academy.db');

fs.mkdirSync(UPLOADS_VIDEO_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_COVER_DIR, { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      notes TEXT NOT NULL DEFAULT '',
      all_access INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      instructor TEXT NOT NULL,
      category TEXT NOT NULL,
      price TEXT NOT NULL,
      cover_image TEXT NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      video_type TEXT NOT NULL,
      video_source TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      duration_label TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      student_id INTEGER NOT NULL,
      course_id INTEGER NOT NULL,
      granted_at TEXT NOT NULL,
      PRIMARY KEY (student_id, course_id),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lesson_progress (
      student_id INTEGER NOT NULL,
      lesson_id INTEGER NOT NULL,
      completed INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (student_id, lesson_id),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      student_id INTEGER,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );
  `);

  const defaultSettings: Record<string, string> = {
    academy_name: 'أكاديمية أيمن',
    login_headline: 'بوابة الدخول إلى كورساتك المدفوعة',
    login_subtitle: 'أدخل رقم الآي دي وكلمة السر الصادرة من إدارة المنصة للوصول إلى الدروس والفيديوهات المسجلة.',
    support_contact: 'لتفعيل حساب طالب جديد أو الاشتراك في كورس، تواصل مباشرة مع الإدارة.',
    support_phone: '01029075535',
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [key, value] of Object.entries(defaultSettings)) {
    insertSetting.run(key, value);
  }
  db.prepare("UPDATE settings SET value = '01029075535' WHERE key = 'support_phone' AND value = '+20 100 000 0000'").run();

  const courseCountRow = db.prepare('SELECT COUNT(*) as count FROM courses').get() as { count: number };
  if (courseCountRow.count === 0) {
    const now = new Date().toISOString();
    const insertCourse = db.prepare(`
      INSERT INTO courses (title, description, instructor, category, price, cover_image, is_published, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertLesson = db.prepare(`
      INSERT INTO lessons (course_id, title, description, video_type, video_source, file_size, duration_label, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const c1 = insertCourse.run(
      'هندسة تطبيقات الويب المتكاملة',
      'مسار عملي متكامل لبناء منصات ويب حقيقية من الصفر حتى الإطلاق، يشمل قواعد البيانات، حماية الجلسات، وبناء واجهات سريعة.',
      'م. محمد أيمن',
      'البرمجة وهندسة النظم',
      '950 ج.م',
      'preset:fullstack',
      1,
      now
    );
    const c1Id = Number(c1.lastInsertRowid);
    insertLesson.run(c1Id, 'تأسيس البنية المعمارية للمشروع وقواعد البيانات', 'فهم تقسيم الطبقات وتصميم الجداول بكفاءة عالية.', 'sample', 'sample:arch-01', 0, '18:40', 1, now);
    insertLesson.run(c1Id, 'بناء نظام التحقق وحماية الجلسات والصلاحيات', 'تطبيق آليات التشفير والتحقق من هوية المستخدمين عبر الخادم.', 'sample', 'sample:arch-02', 0, '24:15', 2, now);
    insertLesson.run(c1Id, 'تجهيز رفع وبث الفيديو عالي الجودة', 'شرح تقنية Range Streaming لحفظ وبث الدروس بسلاسة.', 'sample', 'sample:arch-03', 0, '21:05', 3, now);

    const c2 = insertCourse.run(
      'تصميم أنظمة الواجهات الاحترافية',
      'تعلم قواعد التصميم الشبكي، التوازن البصري، وبناء أنظمة ألوان وخطوط احترافية قابلة للتوسع في المشاريع الكبرى.',
      'م. محمد أيمن',
      'تصميم المنتجات والواجهات',
      '750 ج.م',
      'preset:ui',
      1,
      now
    );
    const c2Id = Number(c2.lastInsertRowid);
    insertLesson.run(c2Id, 'قواعد التباين والهرمية البصرية في الواجهات العربية', 'اختيار الخطوط وتوزيع المساحات البيضاء بدقة هندسية.', 'sample', 'sample:ui-01', 0, '16:30', 1, now);
    insertLesson.run(c2Id, 'بناء مكونات لوحات التحكم وجداول البيانات', 'تصميم جداول عالية الكثافة سهلة القراءة على مختلف الشاشات.', 'sample', 'sample:ui-02', 0, '22:50', 2, now);

    const c3 = insertCourse.run(
      'صناعة المحتوى التعليمي وإنتاج الفيديو',
      'دليل عملي لتصوير ومونتاج الدروس التعليمية بأعلى جودة صوت وصورة مع تنظيم المكتبة الرقمية.',
      'م. محمد أيمن',
      'الإنتاج المرئي',
      '650 ج.م',
      'preset:motion',
      1,
      now
    );
    const c3Id = Number(c3.lastInsertRowid);
    insertLesson.run(c3Id, 'إعداد الإضاءة والعدسة لتسجيل الدروس التقنية', 'توزيع الإضاءة الدافئة والباردة للحصول على صورة سينمائية.', 'sample', 'sample:vid-01', 0, '15:10', 1, now);
    insertLesson.run(c3Id, 'تصدير الفيديوهات بأفضل ضغط وجودة للبث السريع', 'إعدادات الترميز المناسبة للعرض عبر الويب دون تقطيع.', 'sample', 'sample:vid-02', 0, '19:45', 2, now);

    const studentCountRow = db.prepare('SELECT COUNT(*) as count FROM students').get() as { count: number };
    if (studentCountRow.count === 0) {
      const s1 = db.prepare(`
        INSERT INTO students (student_code, full_name, password_hash, status, notes, all_access, created_at)
        VALUES (?, ?, ?, 'active', ?, 0, ?)
      `).run('1001', 'أحمد محمود (حساب تجريبي)', hashPassword('123456'), 'حساب تجريبي لاختبار واجهة الطالب', now);
      const s1Id = Number(s1.lastInsertRowid);
      const insertEnroll = db.prepare('INSERT OR IGNORE INTO enrollments (student_id, course_id, granted_at) VALUES (?, ?, ?)');
      insertEnroll.run(s1Id, c1Id, now);
      insertEnroll.run(s1Id, c2Id, now);
    }
  }
}
