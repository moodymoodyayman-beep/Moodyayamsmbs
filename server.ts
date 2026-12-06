import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import {
  db,
  hashPassword,
  initDatabase,
  UPLOADS_COVER_DIR,
  UPLOADS_VIDEO_DIR,
  verifyPassword,
} from './server/db.ts';

initDatabase();

const ADMIN_ID = process.env.ADMIN_ID || '01029075535';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Mohamedayman@1';
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// In-memory brute-force rate limiter for login endpoints
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

function getClientKey(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const ip = typeof fwd === 'string' ? fwd.split(',')[0].trim() : req.ip || 'unknown';
  return ip;
}

function isRateLimited(key: string): { limited: boolean; minutesLeft: number } {
  const entry = loginAttempts.get(key);
  if (!entry) return { limited: false, minutesLeft: 0 };
  if (Date.now() > entry.resetAt) {
    loginAttempts.delete(key);
    return { limited: false, minutesLeft: 0 };
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    const mins = Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 60000));
    return { limited: true, minutesLeft: mins };
  }
  return { limited: false, minutesLeft: 0 };
}

function recordFailedLogin(key: string) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOCK_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailedLogin(key: string) {
  loginAttempts.delete(key);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function safeCompareSecret(input: string, expected: string): boolean {
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

interface SessionRow {
  token: string;
  role: 'admin' | 'student';
  student_id: number | null;
  expires_at: string;
}

interface AuthedRequest extends Request {
  session?: SessionRow;
}

function createSession(role: 'admin' | 'student', studentId: number | null = null): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 14);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now.toISOString());
  db.prepare(`
    INSERT INTO sessions (token, role, student_id, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(tokenHash, role, studentId, now.toISOString(), expires.toISOString());
  return rawToken;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const queryToken = req.query.token;
  if (typeof queryToken === 'string' && queryToken.length > 0) {
    return queryToken;
  }
  return null;
}

function getValidSession(rawToken: string | null): SessionRow | null {
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare('SELECT token, role, student_id, expires_at FROM sessions WHERE token = ?')
    .get(tokenHash) as SessionRow | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenHash);
    return null;
  }
  return { ...row, token: rawToken };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const session = getValidSession(extractToken(req));
  if (!session) {
    res.status(401).json({ error: 'جلسة الدخول غير صالحة أو منتهية. يرجى تسجيل الدخول مجدداً.' });
    return;
  }
  req.session = session;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const session = getValidSession(extractToken(req));
  if (!session || session.role !== 'admin') {
    res.status(403).json({ error: 'غير مصرح. هذه الصلاحية للمدير فقط.' });
    return;
  }
  req.session = session;
  next();
}

const videoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_VIDEO_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.mp4';
    cb(null, `vid_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const coverStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_COVER_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `cov_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v', '.mkv']);
const ALLOWED_COVER_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const uploadVideo = multer({
  storage: videoStorage,
  limits: { fileSize: 1024 * 1024 * 1024 }, // 1 GB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_VIDEO_EXTS.has(ext) && !file.mimetype.startsWith('video/')) {
      cb(new Error('صيغة الفيديو غير مدعومة. الصيغ المدعومة: MP4, WebM, MOV, M4V, MKV'));
      return;
    }
    cb(null, true);
  },
});

const uploadCover = multer({
  storage: coverStorage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_COVER_EXTS.has(ext) && !file.mimetype.startsWith('image/')) {
      cb(new Error('صيغة الصورة غير مدعومة. يرجى رفع صورة JPG أو PNG أو WebP'));
      return;
    }
    cb(null, true);
  },
});

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(express.json({ limit: '10mb' }));

// Public platform settings (used on login screen without leaking user data)
app.get('/api/settings/public', (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  res.json(map);
});

// Serve uploaded cover images safely
app.get('/api/media/cover/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const fullPath = path.join(UPLOADS_COVER_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    res.status(404).end();
    return;
  }
  res.sendFile(fullPath);
});

// Protected video streaming with HTTP Range support
app.get('/api/media/video/:lessonId', requireAuth, (req: AuthedRequest, res) => {
  const lessonId = Number(req.params.lessonId);
  const lesson = db
    .prepare('SELECT id, course_id, video_type, video_source FROM lessons WHERE id = ?')
    .get(lessonId) as { id: number; course_id: number; video_type: string; video_source: string } | undefined;

  if (!lesson || lesson.video_type !== 'upload') {
    res.status(404).json({ error: 'الفيديو غير موجود' });
    return;
  }

  if (req.session!.role === 'student') {
    const student = db
      .prepare('SELECT id, status, all_access FROM students WHERE id = ?')
      .get(req.session!.student_id) as { id: number; status: string; all_access: number } | undefined;
    if (!student || student.status !== 'active') {
      res.status(403).json({ error: 'الحساب موقوف' });
      return;
    }
    if (!student.all_access) {
      const enrolled = db
        .prepare('SELECT 1 FROM enrollments WHERE student_id = ? AND course_id = ?')
        .get(student.id, lesson.course_id);
      if (!enrolled) {
        res.status(403).json({ error: 'غير مشترك في هذا الكورس' });
        return;
      }
    }
  }

  const safeName = path.basename(lesson.video_source);
  const filePath = path.join(UPLOADS_VIDEO_DIR, safeName);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'ملف الفيديو غير موجود على الخادم' });
    return;
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const ext = path.extname(safeName).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.m4v': 'video/mp4',
    '.mkv': 'video/x-matroska',
  };
  const contentType = mimeMap[ext] || 'video/mp4';

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : Math.min(start + 2 * 1024 * 1024, fileSize - 1);
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

// ==================== AUTH ROUTES ====================

app.post('/api/auth/student-login', (req, res) => {
  const clientKey = `login:${getClientKey(req)}`;
  const rate = isRateLimited(clientKey);
  if (rate.limited) {
    res.status(429).json({
      error: `تم تجاوز الحد المسموح من محاولات الدخول. يرجى الانتظار ${rate.minutesLeft} دقيقة والمحاولة مجدداً.`,
    });
    return;
  }

  const { student_code, password } = req.body as { student_code?: string; password?: string };
  const code = (student_code || '').trim();
  const pass = password || '';

  if (!code || !pass) {
    res.status(400).json({ error: 'يرجى إدخال رقم الآي دي وكلمة السر.' });
    return;
  }

  // Seamless hidden admin login if Admin ID + Password are entered
  if (safeCompareSecret(code, ADMIN_ID) && safeCompareSecret(pass, ADMIN_PASSWORD)) {
    clearFailedLogin(clientKey);
    const token = createSession('admin', null);
    res.json({ role: 'admin', token });
    return;
  }

  const student = db
    .prepare('SELECT id, student_code, full_name, password_hash, status, all_access FROM students WHERE student_code = ?')
    .get(code) as
    | { id: number; student_code: string; full_name: string; password_hash: string; status: string; all_access: number }
    | undefined;

  if (!student || !verifyPassword(pass, student.password_hash)) {
    recordFailedLogin(clientKey);
    res.status(401).json({ error: 'رقم الآي دي أو كلمة السر غير صحيحة.' });
    return;
  }

  if (student.status !== 'active') {
    res.status(403).json({ error: 'تم إيقاف هذا الحساب مؤقتاً. يرجى التواصل مع الإدارة.' });
    return;
  }

  clearFailedLogin(clientKey);
  db.prepare('UPDATE students SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), student.id);
  const token = createSession('student', student.id);

  res.json({
    role: 'student',
    token,
    student: {
      id: student.id,
      student_code: student.student_code,
      full_name: student.full_name,
      all_access: Boolean(student.all_access),
    },
  });
});

app.post('/api/admin/login', (req, res) => {
  const clientKey = `admin:${getClientKey(req)}`;
  const rate = isRateLimited(clientKey);
  if (rate.limited) {
    res.status(429).json({
      error: `تم قفل محاولات دخول المدير مؤقتاً للحماية. يرجى الانتظار ${rate.minutesLeft} دقيقة.`,
    });
    return;
  }

  const { admin_id, password } = req.body as { admin_id?: string; password?: string };
  const idInput = (admin_id || '').trim();
  const passInput = password || '';

  if (!idInput || !passInput) {
    res.status(400).json({ error: 'يرجى إدخال رقم آي دي المدير وكلمة السر.' });
    return;
  }

  if (!safeCompareSecret(idInput, ADMIN_ID) || !safeCompareSecret(passInput, ADMIN_PASSWORD)) {
    recordFailedLogin(clientKey);
    res.status(401).json({ error: 'رقم الآي دي أو كلمة سر المدير غير صحيحة.' });
    return;
  }

  clearFailedLogin(clientKey);
  const token = createSession('admin', null);
  res.json({ role: 'admin', token });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const session = req.session!;
  if (session.role === 'admin') {
    res.json({ role: 'admin', token: session.token });
    return;
  }

  const student = db
    .prepare('SELECT id, student_code, full_name, status, all_access FROM students WHERE id = ?')
    .get(session.student_id) as
    | { id: number; student_code: string; full_name: string; status: string; all_access: number }
    | undefined;

  if (!student || student.status !== 'active') {
    res.status(401).json({ error: 'الحساب غير متاح' });
    return;
  }

  res.json({
    role: 'student',
    token: session.token,
    student: {
      id: student.id,
      student_code: student.student_code,
      full_name: student.full_name,
      all_access: Boolean(student.all_access),
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(hashSessionToken(token));
  }
  res.json({ ok: true });
});

// ==================== STUDENT COURSE ROUTES ====================

app.get('/api/student/courses', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'student' || !req.session!.student_id) {
    res.status(403).json({ error: 'مخصص لحسابات الطلاب' });
    return;
  }

  const student = db
    .prepare('SELECT id, all_access, status FROM students WHERE id = ?')
    .get(req.session!.student_id) as { id: number; all_access: number; status: string } | undefined;
  if (!student || student.status !== 'active') {
    res.status(403).json({ error: 'الحساب موقوف' });
    return;
  }

  const courses = db
    .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) as lesson_count,
        (SELECT COUNT(*) FROM lesson_progress lp JOIN lessons l2 ON lp.lesson_id = l2.id WHERE l2.course_id = c.id AND lp.student_id = ? AND lp.completed = 1) as completed_count
      FROM courses c
      WHERE c.is_published = 1
      ORDER BY c.id DESC
    `)
    .all(student.id) as Array<Record<string, unknown>>;

  const enrolledRows = db
    .prepare('SELECT course_id FROM enrollments WHERE student_id = ?')
    .all(student.id) as { course_id: number }[];
  const enrolledSet = new Set(enrolledRows.map((r) => r.course_id));

  const mapped = courses.map((c) => ({
    ...c,
    is_published: Boolean(c.is_published),
    has_access: Boolean(student.all_access) || enrolledSet.has(Number(c.id)),
  }));

  res.json(mapped);
});

app.get('/api/student/courses/:courseId', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'student' || !req.session!.student_id) {
    res.status(403).json({ error: 'مخصص لحسابات الطلاب' });
    return;
  }
  const courseId = Number(req.params.courseId);
  const student = db
    .prepare('SELECT id, all_access, status FROM students WHERE id = ?')
    .get(req.session!.student_id) as { id: number; all_access: number; status: string } | undefined;

  if (!student || student.status !== 'active') {
    res.status(403).json({ error: 'الحساب موقوف' });
    return;
  }

  const course = db
    .prepare('SELECT * FROM courses WHERE id = ? AND is_published = 1')
    .get(courseId) as Record<string, unknown> | undefined;
  if (!course) {
    res.status(404).json({ error: 'الكورس غير موجود' });
    return;
  }

  const hasAccess =
    Boolean(student.all_access) ||
    Boolean(db.prepare('SELECT 1 FROM enrollments WHERE student_id = ? AND course_id = ?').get(student.id, courseId));

  if (!hasAccess) {
    res.status(403).json({ error: 'هذا الكورس غير مفعل في حسابك حالياً.' });
    return;
  }

  const lessons = db
    .prepare(`
      SELECT l.*,
        COALESCE((SELECT completed FROM lesson_progress lp WHERE lp.lesson_id = l.id AND lp.student_id = ?), 0) as completed
      FROM lessons l
      WHERE l.course_id = ?
      ORDER BY l.sort_order ASC, l.id ASC
    `)
    .all(student.id, courseId) as Array<Record<string, unknown>>;

  res.json({
    ...course,
    is_published: Boolean(course.is_published),
    has_access: true,
    lesson_count: lessons.length,
    completed_count: lessons.filter((l) => Boolean(l.completed)).length,
    lessons: lessons.map((l) => ({
      ...l,
      completed: Boolean(l.completed),
    })),
  });
});

app.post('/api/student/lessons/:lessonId/toggle-complete', requireAuth, (req: AuthedRequest, res) => {
  if (req.session!.role !== 'student' || !req.session!.student_id) {
    res.status(403).json({ error: 'مخصص لحسابات الطلاب' });
    return;
  }
  const lessonId = Number(req.params.lessonId);
  const { completed } = req.body as { completed?: boolean };
  const val = completed ? 1 : 0;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO lesson_progress (student_id, lesson_id, completed, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(student_id, lesson_id) DO UPDATE SET completed = excluded.completed, updated_at = excluded.updated_at
  `).run(req.session!.student_id, lessonId, val, now);

  res.json({ lesson_id: lessonId, completed: Boolean(val) });
});

// ==================== ADMIN ROUTES ====================

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const courses = db.prepare('SELECT COUNT(*) as total, SUM(CASE WHEN is_published = 1 THEN 1 ELSE 0 END) as pub FROM courses').get() as { total: number; pub: number | null };
  const lessons = db.prepare("SELECT COUNT(*) as total, SUM(CASE WHEN video_type = 'upload' THEN 1 ELSE 0 END) as uploaded, COALESCE(SUM(file_size), 0) as bytes FROM lessons").get() as { total: number; uploaded: number | null; bytes: number };
  const students = db.prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active FROM students").get() as { total: number; active: number | null };
  const enrollments = db.prepare('SELECT COUNT(*) as total FROM enrollments').get() as { total: number };

  res.json({
    total_courses: courses.total,
    published_courses: courses.pub || 0,
    total_lessons: lessons.total,
    uploaded_videos_count: lessons.uploaded || 0,
    total_storage_bytes: lessons.bytes || 0,
    total_students: students.total,
    active_students: students.active || 0,
    total_enrollments: enrollments.total,
  });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const allowed = ['academy_name', 'login_headline', 'login_subtitle', 'support_contact', 'support_phone'];
  const body = req.body as Record<string, unknown>;
  const upsert = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  for (const key of allowed) {
    if (typeof body[key] === 'string') {
      upsert.run(key, body[key] as string);
    }
  }
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  res.json(map);
});

// Admin upload endpoints (supports both direct single upload and fast parallel chunked upload)
const pendingChunkUploads = new Map<string, { tempPath: string; finalFilename: string; expectedSize: number }>();

app.post('/api/admin/upload/video/init', requireAdmin, async (req, res) => {
  const { filename, size } = req.body as { filename?: string; size?: number };
  const ext = path.extname(filename || '').toLowerCase() || '.mp4';
  if (!ALLOWED_VIDEO_EXTS.has(ext)) {
    res.status(400).json({ error: 'صيغة الفيديو غير مدعومة. الصيغ المدعومة: MP4, WebM, MOV, M4V, MKV' });
    return;
  }
  const totalSize = Number(size || 0);
  if (totalSize <= 0 || totalSize > 2 * 1024 * 1024 * 1024) {
    res.status(400).json({ error: 'حجم الملف غير صالح (الحد الأقصى 2 جيجابايت).' });
    return;
  }

  const uploadId = crypto.randomBytes(12).toString('hex');
  const finalFilename = `vid_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const tempPath = path.join(UPLOADS_VIDEO_DIR, `${finalFilename}.part`);

  const fh = await fs.promises.open(tempPath, 'w');
  await fh.close();

  pendingChunkUploads.set(uploadId, { tempPath, finalFilename, expectedSize: totalSize });
  res.json({ uploadId, filename: finalFilename });
});

app.post(
  '/api/admin/upload/video/chunk',
  requireAdmin,
  express.raw({ type: 'application/octet-stream', limit: '8mb' }),
  async (req, res) => {
    const uploadId = String(req.headers['x-upload-id'] || '');
    const offset = Number(req.headers['x-chunk-offset']);
    const meta = pendingChunkUploads.get(uploadId);

    if (!meta || Number.isNaN(offset) || offset < 0) {
      res.status(400).json({ error: 'بيانات الجزء المرفوع غير صالحة.' });
      return;
    }

    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
      res.status(400).json({ error: 'محتوى الجزء فارغ.' });
      return;
    }

    const fh = await fs.promises.open(meta.tempPath, 'r+');
    try {
      await fh.write(buf, 0, buf.length, offset);
    } finally {
      await fh.close();
    }
    res.json({ ok: true, received: buf.length });
  }
);

app.post('/api/admin/upload/video/complete', requireAdmin, async (req, res) => {
  const { uploadId } = req.body as { uploadId?: string };
  const meta = uploadId ? pendingChunkUploads.get(uploadId) : undefined;
  if (!meta) {
    res.status(404).json({ error: 'جلسة الرفع غير موجودة.' });
    return;
  }
  const finalPath = path.join(UPLOADS_VIDEO_DIR, meta.finalFilename);
  await fs.promises.rename(meta.tempPath, finalPath);
  const stat = await fs.promises.stat(finalPath);
  pendingChunkUploads.delete(uploadId!);
  res.json({ filename: meta.finalFilename, size: stat.size });
});

app.delete('/api/admin/upload/video/abort/:uploadId', requireAdmin, async (req, res) => {
  const uploadId = req.params.uploadId;
  const meta = pendingChunkUploads.get(uploadId);
  if (meta) {
    pendingChunkUploads.delete(uploadId);
    if (fs.existsSync(meta.tempPath)) {
      await fs.promises.unlink(meta.tempPath).catch(() => {});
    }
  }
  res.json({ ok: true });
});

app.post('/api/admin/upload/video', requireAdmin, uploadVideo.single('video'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'لم يتم اختيار ملف فيديو' });
    return;
  }
  res.json({
    filename: req.file.filename,
    size: req.file.size,
    originalname: req.file.originalname,
  });
});

app.post('/api/admin/upload/cover', requireAdmin, uploadCover.single('cover'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'لم يتم اختيار صورة' });
    return;
  }
  res.json({
    url: `/api/media/cover/${req.file.filename}`,
  });
});

// Admin Courses CRUD
app.get('/api/admin/courses', requireAdmin, (_req, res) => {
  const courses = db
    .prepare(`
      SELECT c.*, (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) as lesson_count
      FROM courses c
      ORDER BY c.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  res.json(
    courses.map((c) => ({
      ...c,
      is_published: Boolean(c.is_published),
    }))
  );
});

app.get('/api/admin/courses/:courseId', requireAdmin, (req, res) => {
  const courseId = Number(req.params.courseId);
  const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId) as Record<string, unknown> | undefined;
  if (!course) {
    res.status(404).json({ error: 'الكورس غير موجود' });
    return;
  }
  const lessons = db
    .prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY sort_order ASC, id ASC')
    .all(courseId);
  res.json({
    ...course,
    is_published: Boolean(course.is_published),
    lesson_count: lessons.length,
    lessons,
  });
});

app.post('/api/admin/courses', requireAdmin, (req, res) => {
  const { title, description, instructor, category, price, cover_image, is_published } = req.body as {
    title?: string;
    description?: string;
    instructor?: string;
    category?: string;
    price?: string;
    cover_image?: string;
    is_published?: boolean;
  };
  if (!title?.trim()) {
    res.status(400).json({ error: 'عنوان الكورس مطلوب' });
    return;
  }
  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO courses (title, description, instructor, category, price, cover_image, is_published, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      title.trim(),
      (description || '').trim(),
      (instructor || 'إدارة الأكاديمية').trim(),
      (category || 'كورس متخصص').trim(),
      (price || 'مدفوع').trim(),
      (cover_image || 'preset:fullstack').trim(),
      is_published === false ? 0 : 1,
      now
    );

  const created = db.prepare('SELECT * FROM courses WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>;
  res.status(201).json({ ...created, is_published: Boolean(created.is_published), lesson_count: 0 });
});

app.put('/api/admin/courses/:courseId', requireAdmin, (req, res) => {
  const courseId = Number(req.params.courseId);
  const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'الكورس غير موجود' });
    return;
  }
  const { title, description, instructor, category, price, cover_image, is_published } = req.body as {
    title?: string;
    description?: string;
    instructor?: string;
    category?: string;
    price?: string;
    cover_image?: string;
    is_published?: boolean;
  };

  db.prepare(`
    UPDATE courses
    SET title = ?, description = ?, instructor = ?, category = ?, price = ?, cover_image = ?, is_published = ?
    WHERE id = ?
  `).run(
    title !== undefined ? title.trim() : existing.title,
    description !== undefined ? description.trim() : existing.description,
    instructor !== undefined ? instructor.trim() : existing.instructor,
    category !== undefined ? category.trim() : existing.category,
    price !== undefined ? price.trim() : existing.price,
    cover_image !== undefined ? cover_image.trim() : existing.cover_image,
    is_published !== undefined ? (is_published ? 1 : 0) : existing.is_published,
    courseId
  );

  const updated = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId) as Record<string, unknown>;
  const countRow = db.prepare('SELECT COUNT(*) as count FROM lessons WHERE course_id = ?').get(courseId) as { count: number };
  res.json({ ...updated, is_published: Boolean(updated.is_published), lesson_count: countRow.count });
});

app.delete('/api/admin/courses/:courseId', requireAdmin, (req, res) => {
  const courseId = Number(req.params.courseId);
  const uploadedLessons = db
    .prepare("SELECT video_source FROM lessons WHERE course_id = ? AND video_type = 'upload'")
    .all(courseId) as { video_source: string }[];

  for (const l of uploadedLessons) {
    const filePath = path.join(UPLOADS_VIDEO_DIR, path.basename(l.video_source));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  db.prepare('DELETE FROM courses WHERE id = ?').run(courseId);
  res.json({ ok: true });
});

// Admin Lessons CRUD
app.post('/api/admin/courses/:courseId/lessons', requireAdmin, (req, res) => {
  const courseId = Number(req.params.courseId);
  const { title, description, video_type, video_source, file_size, duration_label } = req.body as {
    title?: string;
    description?: string;
    video_type?: 'upload' | 'url' | 'sample';
    video_source?: string;
    file_size?: number;
    duration_label?: string;
  };
  if (!title?.trim() || !video_source?.trim()) {
    res.status(400).json({ error: 'عنوان الدرس ومصدر الفيديو مطلوبان' });
    return;
  }

  const maxOrderRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) as max_order FROM lessons WHERE course_id = ?')
    .get(courseId) as { max_order: number };
  const nextOrder = (maxOrderRow.max_order || 0) + 1;
  const now = new Date().toISOString();

  const result = db
    .prepare(`
      INSERT INTO lessons (course_id, title, description, video_type, video_source, file_size, duration_label, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      courseId,
      title.trim(),
      (description || '').trim(),
      video_type || 'url',
      video_source.trim(),
      Number(file_size || 0),
      (duration_label || '').trim(),
      nextOrder,
      now
    );

  const created = db.prepare('SELECT * FROM lessons WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(created);
});

app.put('/api/admin/lessons/:lessonId', requireAdmin, (req, res) => {
  const lessonId = Number(req.params.lessonId);
  const existing = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'الدرس غير موجود' });
    return;
  }
  const { title, description, duration_label, sort_order } = req.body as {
    title?: string;
    description?: string;
    duration_label?: string;
    sort_order?: number;
  };
  db.prepare(`
    UPDATE lessons SET title = ?, description = ?, duration_label = ?, sort_order = ? WHERE id = ?
  `).run(
    title !== undefined ? title.trim() : existing.title,
    description !== undefined ? description.trim() : existing.description,
    duration_label !== undefined ? duration_label.trim() : existing.duration_label,
    sort_order !== undefined ? Number(sort_order) : existing.sort_order,
    lessonId
  );
  const updated = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId);
  res.json(updated);
});

app.delete('/api/admin/lessons/:lessonId', requireAdmin, (req, res) => {
  const lessonId = Number(req.params.lessonId);
  const existing = db.prepare('SELECT video_type, video_source FROM lessons WHERE id = ?').get(lessonId) as
    | { video_type: string; video_source: string }
    | undefined;
  if (existing && existing.video_type === 'upload') {
    const filePath = path.join(UPLOADS_VIDEO_DIR, path.basename(existing.video_source));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
  db.prepare('DELETE FROM lessons WHERE id = ?').run(lessonId);
  res.json({ ok: true });
});

// Admin Students CRUD
app.get('/api/admin/students', requireAdmin, (_req, res) => {
  const students = db
    .prepare('SELECT id, student_code, full_name, status, notes, all_access, created_at, last_login_at FROM students ORDER BY id DESC')
    .all() as Array<Record<string, unknown>>;

  const enrollRows = db.prepare('SELECT student_id, course_id FROM enrollments').all() as {
    student_id: number;
    course_id: number;
  }[];

  const mapByStudent = new Map<number, number[]>();
  for (const r of enrollRows) {
    const list = mapByStudent.get(r.student_id) || [];
    list.push(r.course_id);
    mapByStudent.set(r.student_id, list);
  }

  res.json(
    students.map((s) => ({
      ...s,
      all_access: Boolean(s.all_access),
      enrolled_course_ids: mapByStudent.get(Number(s.id)) || [],
    }))
  );
});

app.post('/api/admin/students', requireAdmin, (req, res) => {
  const { student_code, full_name, password, status, notes, all_access, enrolled_course_ids } = req.body as {
    student_code?: string;
    full_name?: string;
    password?: string;
    status?: 'active' | 'suspended';
    notes?: string;
    all_access?: boolean;
    enrolled_course_ids?: number[];
  };

  const code = (student_code || '').trim();
  const name = (full_name || '').trim();
  const pass = (password || '').trim();

  if (!code || !name || !pass) {
    res.status(400).json({ error: 'رقم الآي دي، اسم الطالب، وكلمة السر جميعها مطلوبة.' });
    return;
  }

  if (code === ADMIN_ID) {
    res.status(409).json({ error: 'رقم الآي دي هذا محجوز لإدارة المنصة ولا يمكن استخدامه لطالب.' });
    return;
  }

  const dup = db.prepare('SELECT id FROM students WHERE student_code = ?').get(code);
  if (dup) {
    res.status(409).json({ error: 'رقم الآي دي هذا مسجل لطالب آخر بالفعل.' });
    return;
  }

  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO students (student_code, full_name, password_hash, status, notes, all_access, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(code, name, hashPassword(pass), status === 'suspended' ? 'suspended' : 'active', (notes || '').trim(), all_access ? 1 : 0, now);

  const studentId = Number(result.lastInsertRowid);
  const courseIds = Array.isArray(enrolled_course_ids) ? enrolled_course_ids : [];
  const insertEnroll = db.prepare('INSERT OR IGNORE INTO enrollments (student_id, course_id, granted_at) VALUES (?, ?, ?)');
  for (const cid of courseIds) {
    insertEnroll.run(studentId, Number(cid), now);
  }

  const created = db
    .prepare('SELECT id, student_code, full_name, status, notes, all_access, created_at, last_login_at FROM students WHERE id = ?')
    .get(studentId) as Record<string, unknown>;

  res.status(201).json({
    ...created,
    all_access: Boolean(created.all_access),
    enrolled_course_ids: courseIds.map(Number),
  });
});

app.put('/api/admin/students/:studentId', requireAdmin, (req, res) => {
  const studentId = Number(req.params.studentId);
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'الحساب غير موجود' });
    return;
  }

  const { student_code, full_name, password, status, notes, all_access, enrolled_course_ids } = req.body as {
    student_code?: string;
    full_name?: string;
    password?: string;
    status?: 'active' | 'suspended';
    notes?: string;
    all_access?: boolean;
    enrolled_course_ids?: number[];
  };

  const nextCode = student_code !== undefined ? student_code.trim() : String(existing.student_code);
  if (nextCode === ADMIN_ID) {
    res.status(409).json({ error: 'رقم الآي دي هذا محجوز لإدارة المنصة.' });
    return;
  }
  if (nextCode !== existing.student_code) {
    const dup = db.prepare('SELECT id FROM students WHERE student_code = ? AND id != ?').get(nextCode, studentId);
    if (dup) {
      res.status(409).json({ error: 'رقم الآي دي مستخدم بالفعل لحساب آخر.' });
      return;
    }
  }

  const nextHash = password && password.trim() ? hashPassword(password.trim()) : String(existing.password_hash);
  const nextStatus = status !== undefined ? status : String(existing.status);

  db.prepare(`
    UPDATE students
    SET student_code = ?, full_name = ?, password_hash = ?, status = ?, notes = ?, all_access = ?
    WHERE id = ?
  `).run(
    nextCode,
    full_name !== undefined ? full_name.trim() : existing.full_name,
    nextHash,
    nextStatus,
    notes !== undefined ? notes.trim() : existing.notes,
    all_access !== undefined ? (all_access ? 1 : 0) : existing.all_access,
    studentId
  );

  if (nextStatus === 'suspended') {
    db.prepare("DELETE FROM sessions WHERE role = 'student' AND student_id = ?").run(studentId);
  }

  if (Array.isArray(enrolled_course_ids)) {
    const now = new Date().toISOString();
    db.prepare('DELETE FROM enrollments WHERE student_id = ?').run(studentId);
    const insertEnroll = db.prepare('INSERT OR IGNORE INTO enrollments (student_id, course_id, granted_at) VALUES (?, ?, ?)');
    for (const cid of enrolled_course_ids) {
      insertEnroll.run(studentId, Number(cid), now);
    }
  }

  const updated = db
    .prepare('SELECT id, student_code, full_name, status, notes, all_access, created_at, last_login_at FROM students WHERE id = ?')
    .get(studentId) as Record<string, unknown>;
  const enrollRows = db.prepare('SELECT course_id FROM enrollments WHERE student_id = ?').all(studentId) as { course_id: number }[];

  res.json({
    ...updated,
    all_access: Boolean(updated.all_access),
    enrolled_course_ids: enrollRows.map((r) => r.course_id),
  });
});

app.delete('/api/admin/students/:studentId', requireAdmin, (req, res) => {
  const studentId = Number(req.params.studentId);
  db.prepare('DELETE FROM students WHERE id = ?').run(studentId);
  res.json({ ok: true });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
