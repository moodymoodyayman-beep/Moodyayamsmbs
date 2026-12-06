import type {
  AdminOverviewStats,
  AuthSession,
  CourseDetail,
  CourseSummary,
  LessonItem,
  PlatformSettings,
  StudentRecord,
} from '../types';

const TOKEN_STORAGE_KEY = 'academy_session_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `حدث خطأ غير متوقع (${res.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

export const api = {
  getPublicSettings: () => apiFetch<PlatformSettings>('/api/settings/public'),

  getSession: () => apiFetch<AuthSession>('/api/auth/me'),

  studentLogin: (student_code: string, password: string) =>
    apiFetch<AuthSession>('/api/auth/student-login', {
      method: 'POST',
      body: JSON.stringify({ student_code, password }),
    }),

  adminLogin: (admin_id: string, password: string) =>
    apiFetch<AuthSession>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ admin_id, password }),
    }),

  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Student endpoints
  getStudentCourses: () => apiFetch<CourseSummary[]>('/api/student/courses'),
  getStudentCourseDetail: (courseId: number) => apiFetch<CourseDetail>(`/api/student/courses/${courseId}`),
  toggleLessonComplete: (lessonId: number, completed: boolean) =>
    apiFetch<{ lesson_id: number; completed: boolean }>(`/api/student/lessons/${lessonId}/toggle-complete`, {
      method: 'POST',
      body: JSON.stringify({ completed }),
    }),

  // Admin endpoints
  getAdminOverview: () => apiFetch<AdminOverviewStats>('/api/admin/overview'),
  updateSettings: (payload: Partial<PlatformSettings>) =>
    apiFetch<PlatformSettings>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getAdminCourses: () => apiFetch<CourseSummary[]>('/api/admin/courses'),
  getAdminCourseDetail: (courseId: number) => apiFetch<CourseDetail>(`/api/admin/courses/${courseId}`),
  createCourse: (payload: {
    title: string;
    description: string;
    instructor: string;
    category: string;
    price: string;
    cover_image: string;
    is_published: boolean;
  }) =>
    apiFetch<CourseSummary>('/api/admin/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCourse: (
    courseId: number,
    payload: Partial<{
      title: string;
      description: string;
      instructor: string;
      category: string;
      price: string;
      cover_image: string;
      is_published: boolean;
    }>
  ) =>
    apiFetch<CourseSummary>(`/api/admin/courses/${courseId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCourse: (courseId: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/courses/${courseId}`, { method: 'DELETE' }),

  addLesson: (
    courseId: number,
    payload: {
      title: string;
      description: string;
      video_type: 'upload' | 'url' | 'sample';
      video_source: string;
      file_size?: number;
      duration_label?: string;
    }
  ) =>
    apiFetch<LessonItem>(`/api/admin/courses/${courseId}/lessons`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLesson: (
    lessonId: number,
    payload: Partial<{ title: string; description: string; duration_label: string; sort_order: number }>
  ) =>
    apiFetch<LessonItem>(`/api/admin/lessons/${lessonId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteLesson: (lessonId: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/lessons/${lessonId}`, { method: 'DELETE' }),

  getAdminStudents: () => apiFetch<StudentRecord[]>('/api/admin/students'),
  createStudent: (payload: {
    student_code: string;
    full_name: string;
    password: string;
    status: 'active' | 'suspended';
    notes: string;
    all_access: boolean;
    enrolled_course_ids: number[];
  }) =>
    apiFetch<StudentRecord>('/api/admin/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateStudent: (
    studentId: number,
    payload: Partial<{
      student_code: string;
      full_name: string;
      password: string;
      status: 'active' | 'suspended';
      notes: string;
      all_access: boolean;
      enrolled_course_ids: number[];
    }>
  ) =>
    apiFetch<StudentRecord>(`/api/admin/students/${studentId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteStudent: (studentId: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/students/${studentId}`, { method: 'DELETE' }),

  uploadCoverFile: (file: File) => {
    const form = new FormData();
    form.append('cover', file);
    return apiFetch<{ url: string }>('/api/admin/upload/cover', {
      method: 'POST',
      body: form,
    });
  },

  uploadVideoFile: (
    file: File,
    onProgress: (percent: number, speedMBps?: number, etaSeconds?: number) => void,
    signal?: AbortSignal
  ): Promise<{ filename: string; size: number }> => {
    return uploadVideoChunked(file, onProgress, signal);
  },
};

async function uploadVideoChunked(
  file: File,
  onProgress: (percent: number, speedMBps?: number, etaSeconds?: number) => void,
  signal?: AbortSignal
): Promise<{ filename: string; size: number }> {
  const token = getStoredToken();
  const headersBase: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headersBase['Authorization'] = `Bearer ${token}`;

  const initRes = await fetch('/api/admin/upload/video/init', {
    method: 'POST',
    headers: headersBase,
    body: JSON.stringify({ filename: file.name, size: file.size }),
    signal,
  });
  const initJson = await initRes.json();
  if (!initRes.ok) {
    throw new Error(initJson?.error || 'فشل بدء رفع الفيديو');
  }
  const uploadId: string = initJson.uploadId;

  const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB chunks
  const CONCURRENCY = 4; // 4 parallel streams
  const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
  let nextChunkIndex = 0;
  let uploadedBytes = 0;
  const startedAt = performance.now();

  async function sendChunkWithRetry(chunkIdx: number) {
    const start = chunkIdx * CHUNK_SIZE;
    const end = Math.min(file.size, start + CHUNK_SIZE);
    const blob = file.slice(start, end);

    for (let attempt = 0; attempt < 3; attempt++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const res = await fetch('/api/admin/upload/video/chunk', {
          method: 'POST',
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            'Content-Type': 'application/octet-stream',
            'x-upload-id': uploadId,
            'x-chunk-offset': String(start),
          },
          body: blob,
          signal,
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          throw new Error(errBody?.error || 'فشل رفع جزء من الفيديو');
        }
        uploadedBytes += blob.size;
        const elapsedSec = Math.max(0.2, (performance.now() - startedAt) / 1000);
        const bytesPerSec = uploadedBytes / elapsedSec;
        const speedMBps = bytesPerSec / (1024 * 1024);
        const remainingBytes = Math.max(0, file.size - uploadedBytes);
        const etaSeconds = bytesPerSec > 0 ? Math.ceil(remainingBytes / bytesPerSec) : 0;
        const pct = Math.min(99, Math.round((uploadedBytes / file.size) * 100));
        onProgress(pct, speedMBps, etaSeconds);
        return;
      } catch (err) {
        if (signal?.aborted || attempt === 2) throw err;
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }

  try {
    const workers = Array.from({ length: Math.min(CONCURRENCY, totalChunks) }, async () => {
      while (nextChunkIndex < totalChunks) {
        const idx = nextChunkIndex++;
        await sendChunkWithRetry(idx);
      }
    });
    await Promise.all(workers);

    const completeRes = await fetch('/api/admin/upload/video/complete', {
      method: 'POST',
      headers: headersBase,
      body: JSON.stringify({ uploadId }),
      signal,
    });
    const completeJson = await completeRes.json();
    if (!completeRes.ok) {
      throw new Error(completeJson?.error || 'فشل تجميع ملف الفيديو');
    }
    onProgress(100, undefined, 0);
    return { filename: completeJson.filename, size: completeJson.size };
  } catch (err) {
    fetch(`/api/admin/upload/video/abort/${uploadId}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(() => {});
    throw err;
  }
}

export function formatTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, '');
  return withoutExt.replace(/[_-]+/g, ' ').trim() || 'درس جديد';
}

export function extractVideoDurationLabel(file: File): Promise<string> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);
    video.onloadedmetadata = () => {
      const secs = Math.floor(video.duration || 0);
      cleanup();
      if (!secs || !Number.isFinite(secs)) {
        resolve('');
        return;
      }
      const hrs = Math.floor(secs / 3600);
      const mins = Math.floor((secs % 3600) / 60);
      const rem = secs % 60;
      if (hrs > 0) {
        resolve(`${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`);
      } else {
        resolve(`${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`);
      }
    };
    video.onerror = () => {
      cleanup();
      resolve('');
    };
    video.src = url;
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}
