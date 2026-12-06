import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Edit3,
  Film,
  HardDrive,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Play,
  Plus,
  Search,
  Settings,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  extractVideoDurationLabel,
  formatBytes,
  formatTitleFromFilename,
} from '../lib/api';
import { COVER_PRESETS } from '../lib/courseImages';
import type {
  AdminOverviewStats,
  CourseDetail,
  CourseSummary,
  LessonItem,
  PlatformSettings,
  StudentRecord,
} from '../types';
import { CourseCover } from './CourseCover';
import { VideoPlayerStage } from './VideoPlayerStage';

interface AdminDashboardProps {
  settings: PlatformSettings;
  onSettingsUpdated: (next: PlatformSettings) => void;
  onLogout: () => void;
}

type AdminSection = 'overview' | 'courses' | 'students' | 'settings';

export function AdminDashboard({ settings, onSettingsUpdated, onLogout }: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Selected course for Video Vault & Lessons management
  const [activeCourseDetail, setActiveCourseDetail] = useState<CourseDetail | null>(null);
  const [previewLesson, setPreviewLesson] = useState<LessonItem | null>(null);

  // Course Form Modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseSummary | null>(null);
  const [courseForm, setCourseForm] = useState({
    title: '',
    description: '',
    instructor: 'م. محمد أيمن',
    category: 'البرمجة وتطوير الويب',
    price: '950 ج.م',
    cover_image: 'preset:fullstack',
    is_published: true,
  });
  const [uploadingCover, setUploadingCover] = useState(false);

  // Add Lesson / Fast Multi-Video Queue State
  const [addMode, setAddMode] = useState<'upload' | 'url'>('upload');
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<
    Array<{
      uid: string;
      file: File;
      title: string;
      durationLabel: string;
      progress: number;
      speedMBps?: number;
      etaSeconds?: number;
      status: 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';
      error?: string;
    }>
  >([]);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const isQueueRunningRef = useRef(false);

  const [urlLessonForm, setUrlLessonForm] = useState({
    title: '',
    description: '',
    duration_label: '',
    video_url: '',
  });
  const [savingUrlLesson, setSavingUrlLesson] = useState(false);

  // Inline lesson title/duration edit state
  const [editingLessonId, setEditingLessonId] = useState<number | null>(null);
  const [editingLessonDraft, setEditingLessonDraft] = useState({ title: '', duration_label: '' });

  // Student Search / Filter & Modal
  const [studentSearch, setStudentSearch] = useState('');
  const [studentFilter, setStudentFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [studentForm, setStudentForm] = useState({
    student_code: '',
    full_name: '',
    password: '',
    status: 'active' as 'active' | 'suspended',
    notes: '',
    all_access: false,
    enrolled_course_ids: [] as number[],
  });
  const [createdCredentials, setCreatedCredentials] = useState<{
    student_code: string;
    password: string;
    full_name: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Settings form
  const [settingsForm, setSettingsForm] = useState<PlatformSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  }

  async function refreshAll() {
    setLoading(true);
    setBannerError(null);
    try {
      const [ov, cList, sList] = await Promise.all([
        api.getAdminOverview(),
        api.getAdminCourses(),
        api.getAdminStudents(),
      ]);
      setOverview(ov);
      setCourses(cList);
      setStudents(sList);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر تحميل بيانات لوحة المدير');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshAll();
  }, []);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  async function openCourseStudio(courseId: number) {
    try {
      const detail = await api.getAdminCourseDetail(courseId);
      setActiveCourseDetail(detail);
      setSection('courses');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر فتح تفاصيل الكورس');
    }
  }

  function openCreateCourse() {
    setEditingCourse(null);
    setCourseForm({
      title: '',
      description: '',
      instructor: 'م. محمد أيمن',
      category: 'كورس متخصص',
      price: '950 ج.م',
      cover_image: 'preset:fullstack',
      is_published: true,
    });
    setCourseModalOpen(true);
  }

  function openEditCourse(c: CourseSummary) {
    setEditingCourse(c);
    setCourseForm({
      title: c.title,
      description: c.description,
      instructor: c.instructor,
      category: c.category,
      price: c.price,
      cover_image: c.cover_image,
      is_published: c.is_published,
    });
    setCourseModalOpen(true);
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const res = await api.uploadCoverFile(file);
      setCourseForm((prev) => ({ ...prev, cover_image: res.url }));
      showToast('تم رفع صورة الغلاف بنجاح.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'فشل رفع الغلاف');
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleSaveCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!courseForm.title.trim()) return;
    try {
      if (editingCourse) {
        await api.updateCourse(editingCourse.id, courseForm);
        showToast('تم تحديث بيانات الكورس.');
      } else {
        const created = await api.createCourse(courseForm);
        showToast('تم نشر الكورس بنجاح.');
        setCourseModalOpen(false);
        await refreshAll();
        await openCourseStudio(created.id);
        return;
      }
      setCourseModalOpen(false);
      await refreshAll();
      if (activeCourseDetail && editingCourse && activeCourseDetail.id === editingCourse.id) {
        await openCourseStudio(editingCourse.id);
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر حفظ الكورس');
    }
  }

  async function handleDeleteCourse(courseId: number) {
    try {
      await api.deleteCourse(courseId);
      if (activeCourseDetail?.id === courseId) {
        setActiveCourseDetail(null);
      }
      showToast('تم حذف الكورس وجميع فيديوهاته.');
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر حذف الكورس');
    }
  }

  async function enqueueVideoFiles(fileList: FileList | File[]) {
    if (!activeCourseDetail) return;
    const courseId = activeCourseDetail.id;
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv)$/i.test(f.name)
    );
    if (files.length === 0) {
      setBannerError('يرجى اختيار ملفات فيديو صالحة (MP4, WebM, MOV, MKV).');
      return;
    }

    const newItems = await Promise.all(
      files.map(async (file) => {
        const durationLabel = await extractVideoDurationLabel(file);
        return {
          uid: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          file,
          title: formatTitleFromFilename(file.name),
          durationLabel,
          progress: 0,
          status: 'queued' as const,
        };
      })
    );

    setUploadQueue((prev) => [...prev, ...newItems]);
    processUploadQueue(courseId, newItems);
  }

  async function processUploadQueue(
    courseId: number,
    itemsToProcess: Array<{
      uid: string;
      file: File;
      title: string;
      durationLabel: string;
    }>
  ) {
    if (isQueueRunningRef.current) return;
    isQueueRunningRef.current = true;

    try {
      for (const item of itemsToProcess) {
        // Check latest title/status
        const controller = new AbortController();
        abortControllersRef.current.set(item.uid, controller);

        setUploadQueue((prev) =>
          prev.map((q) => (q.uid === item.uid && q.status === 'queued' ? { ...q, status: 'uploading' } : q))
        );

        try {
          const uploaded = await api.uploadVideoFile(
            item.file,
            (pct, speedMBps, etaSeconds) => {
              setUploadQueue((prev) =>
                prev.map((q) =>
                  q.uid === item.uid ? { ...q, progress: pct, speedMBps, etaSeconds } : q
                )
              );
            },
            controller.signal
          );

          await api.addLesson(courseId, {
            title: item.title,
            description: '',
            video_type: 'upload',
            video_source: uploaded.filename,
            file_size: uploaded.size,
            duration_label: item.durationLabel,
          });

          setUploadQueue((prev) =>
            prev.map((q) => (q.uid === item.uid ? { ...q, progress: 100, status: 'done' } : q))
          );

          const detail = await api.getAdminCourseDetail(courseId);
          setActiveCourseDetail(detail);
          await refreshAll();
        } catch (err) {
          const aborted = err instanceof DOMException && err.name === 'AbortError';
          setUploadQueue((prev) =>
            prev.map((q) =>
              q.uid === item.uid
                ? {
                    ...q,
                    status: aborted ? 'cancelled' : 'error',
                    error: aborted ? 'تم الإلغاء' : err instanceof Error ? err.message : 'فشل الرفع',
                  }
                : q
            )
          );
        } finally {
          abortControllersRef.current.delete(item.uid);
        }
      }
    } finally {
      isQueueRunningRef.current = false;
    }
  }

  function cancelQueuedUpload(uid: string) {
    const controller = abortControllersRef.current.get(uid);
    if (controller) {
      controller.abort();
    }
    setUploadQueue((prev) => prev.filter((q) => q.uid !== uid));
  }

  async function handleAddUrlLesson(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCourseDetail) return;
    if (!urlLessonForm.title.trim() || !urlLessonForm.video_url.trim()) {
      setBannerError('يرجى إدخال عنوان الدرس ورابط الفيديو.');
      return;
    }

    setSavingUrlLesson(true);
    setBannerError(null);
    try {
      await api.addLesson(activeCourseDetail.id, {
        title: urlLessonForm.title.trim(),
        description: urlLessonForm.description.trim(),
        video_type: 'url',
        video_source: urlLessonForm.video_url.trim(),
        file_size: 0,
        duration_label: urlLessonForm.duration_label.trim(),
      });

      setUrlLessonForm({ title: '', description: '', duration_label: '', video_url: '' });
      showToast('تم إضافة رابط الفيديو للكورس بنجاح.');
      await openCourseStudio(activeCourseDetail.id);
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'فشل إضافة الدرس');
    } finally {
      setSavingUrlLesson(false);
    }
  }

  async function handleSaveInlineLessonEdit(lessonId: number) {
    if (!activeCourseDetail || !editingLessonDraft.title.trim()) return;
    try {
      await api.updateLesson(lessonId, {
        title: editingLessonDraft.title.trim(),
        duration_label: editingLessonDraft.duration_label.trim(),
      });
      setEditingLessonId(null);
      showToast('تم تحديث عنوان الدرس.');
      await openCourseStudio(activeCourseDetail.id);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر تعديل الدرس');
    }
  }

  async function handleMoveLesson(index: number, dir: -1 | 1) {
    if (!activeCourseDetail) return;
    const lessons = [...activeCourseDetail.lessons];
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= lessons.length) return;
    const current = lessons[index];
    const swap = lessons[targetIdx];
    try {
      await Promise.all([
        api.updateLesson(current.id, { sort_order: targetIdx + 1 }),
        api.updateLesson(swap.id, { sort_order: index + 1 }),
      ]);
      await openCourseStudio(activeCourseDetail.id);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر إعادة ترتيب الدروس');
    }
  }

  async function handleDeleteLesson(lessonId: number) {
    if (!activeCourseDetail) return;
    try {
      await api.deleteLesson(lessonId);
      showToast('تم حذف الدرس والملف المرتبط به.');
      await openCourseStudio(activeCourseDetail.id);
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر حذف الدرس');
    }
  }

  function generateRandomStudentId() {
    const num = Math.floor(1000 + Math.random() * 9000);
    setStudentForm((prev) => ({ ...prev, student_code: String(num) }));
  }

  function generateRandomPassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < 8; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setStudentForm((prev) => ({ ...prev, password: out }));
  }

  function openCreateStudent() {
    setEditingStudent(null);
    const nextCode = String(1001 + students.length);
    setStudentForm({
      student_code: nextCode,
      full_name: '',
      password: '',
      status: 'active',
      notes: '',
      all_access: false,
      enrolled_course_ids: [],
    });
    setStudentModalOpen(true);
  }

  function openEditStudent(s: StudentRecord) {
    setEditingStudent(s);
    setStudentForm({
      student_code: s.student_code,
      full_name: s.full_name,
      password: '',
      status: s.status,
      notes: s.notes,
      all_access: s.all_access,
      enrolled_course_ids: s.enrolled_course_ids,
    });
    setStudentModalOpen(true);
  }

  function toggleStudentCourseAccess(courseId: number) {
    setStudentForm((prev) => {
      const exists = prev.enrolled_course_ids.includes(courseId);
      return {
        ...prev,
        enrolled_course_ids: exists
          ? prev.enrolled_course_ids.filter((id) => id !== courseId)
          : [...prev.enrolled_course_ids, courseId],
      };
    });
  }

  async function handleSaveStudent(e: React.FormEvent) {
    e.preventDefault();
    setBannerError(null);
    try {
      if (editingStudent) {
        await api.updateStudent(editingStudent.id, {
          student_code: studentForm.student_code,
          full_name: studentForm.full_name,
          password: studentForm.password || undefined,
          status: studentForm.status,
          notes: studentForm.notes,
          all_access: studentForm.all_access,
          enrolled_course_ids: studentForm.enrolled_course_ids,
        });
        if (studentForm.password.trim()) {
          setCreatedCredentials({
            student_code: studentForm.student_code.trim(),
            password: studentForm.password.trim(),
            full_name: studentForm.full_name.trim(),
          });
        }
        showToast('تم تحديث بيانات الطالب وصلاحياته.');
      } else {
        if (!studentForm.password.trim()) {
          setBannerError('يرجى إدخال كلمة سر للطالب.');
          return;
        }
        await api.createStudent(studentForm);
        setCreatedCredentials({
          student_code: studentForm.student_code.trim(),
          password: studentForm.password.trim(),
          full_name: studentForm.full_name.trim(),
        });
        showToast('تم إنشاء حساب الطالب بنجاح.');
      }
      setStudentModalOpen(false);
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر حفظ حساب الطالب');
    }
  }

  async function handleToggleStudentStatus(s: StudentRecord) {
    const nextStatus = s.status === 'active' ? 'suspended' : 'active';
    try {
      await api.updateStudent(s.id, { status: nextStatus });
      showToast(nextStatus === 'active' ? 'تم تفعيل حساب الطالب.' : 'تم إيقاف حساب الطالب.');
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر تغيير حالة الحساب');
    }
  }

  async function handleDeleteStudent(studentId: number) {
    try {
      await api.deleteStudent(studentId);
      showToast('تم حذف حساب الطالب.');
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر حذف الطالب');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await api.updateSettings(settingsForm);
      onSettingsUpdated(updated);
      showToast('تم حفظ إعدادات المنصة بنجاح.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات');
    } finally {
      setSavingSettings(false);
    }
  }

  function copyCredentialsText() {
    if (!createdCredentials) return;
    const text = `${settings.academy_name}\nاسم الطالب: ${createdCredentials.full_name}\nرقم الآي دي (ID): ${createdCredentials.student_code}\nكلمة السر: ${createdCredentials.password}`;
    navigator.clipboard.writeText(text);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  }

  const filteredStudents = students.filter((s) => {
    if (studentFilter !== 'all' && s.status !== studentFilter) return false;
    if (studentSearch.trim()) {
      const q = studentSearch.trim().toLowerCase();
      return s.student_code.toLowerCase().includes(q) || s.full_name.toLowerCase().includes(q);
    }
    return true;
  });

  const sectionTitleMap: Record<AdminSection, string> = {
    overview: 'نظرة عامة',
    courses: activeCourseDetail ? `إدارة الفيديوهات · ${activeCourseDetail.title}` : 'الكورسات ومستودع الفيديوهات',
    students: 'حسابات الطلاب والصلاحيات',
    settings: 'إعدادات المنصة',
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar Navigation (260px) */}
      <aside
        className={`fixed inset-y-0 right-0 z-40 w-64 bg-white border-l border-slate-200 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-base font-bold text-slate-900 font-display">{settings.academy_name}</div>
              <div className="text-xs text-amber-800 font-medium mt-0.5">لوحة تحكم المدير</div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800 rounded"
              aria-label="إغلاق القائمة"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {[
              { id: 'overview' as const, label: 'نظرة عامة', icon: LayoutDashboard },
              { id: 'courses' as const, label: 'الكورسات والفيديوهات', icon: Film },
              { id: 'students' as const, label: 'حسابات الطلاب', icon: Users },
              { id: 'settings' as const, label: 'إعدادات المنصة', icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    if (item.id !== 'courses') setActiveCourseDetail(null);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3.5 py-2.5 rounded-lg text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>خروج من لوحة المدير</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Breadcrumb Bar */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="فتح القائمة"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 flex items-center gap-2 truncate">
              <span>الإدارة</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{sectionTitleMap[section]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openCreateStudent}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>حساب طالب</span>
            </button>
            <button
              type="button"
              onClick={openCreateCourse}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>نشر كورس</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {toastMsg && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 font-medium flex items-center justify-between">
              <span>{toastMsg}</span>
              <button type="button" onClick={() => setToastMsg(null)} className="text-emerald-700">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {bannerError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 font-medium flex items-center justify-between">
              <span>{bannerError}</span>
              <button type="button" onClick={() => setBannerError(null)} className="text-red-700">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">جاري تحميل بيانات الإدارة...</div>
          ) : (
            <>
              {/* ==================== OVERVIEW SECTION ==================== */}
              {section === 'overview' && overview && (
                <div className="space-y-8">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">إجمالي الكورسات</div>
                      <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {overview.total_courses}
                      </div>
                      <div className="mt-1 text-xs text-emerald-700 font-medium">
                        {overview.published_courses} منشور للطلاب
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">الدروس والفيديوهات</div>
                      <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {overview.total_lessons}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                        {overview.uploaded_videos_count} مرفوع · {formatBytes(overview.total_storage_bytes)}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">حسابات الطلاب</div>
                      <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {overview.total_students}
                      </div>
                      <div className="mt-1 text-xs text-emerald-700 font-medium">
                        {overview.active_students} حساب نشط
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">تفعيلات الكورسات</div>
                      <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                        {overview.total_enrollments}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">اشتراك مدفوع مفعل</div>
                    </div>
                  </div>

                  {/* Quick Summary Panels */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h2 className="text-sm font-bold text-slate-900">أحدث الكورسات</h2>
                        <button
                          type="button"
                          onClick={() => setSection('courses')}
                          className="text-xs font-medium text-amber-800 hover:underline"
                        >
                          إدارة الكل
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {courses.slice(0, 4).map((c) => (
                          <div key={c.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">{c.title}</div>
                              <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                                {c.lesson_count} دروس · {c.price}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openCourseStudio(c.id)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
                            >
                              الفيديوهات
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h2 className="text-sm font-bold text-slate-900">أحدث حسابات الطلاب</h2>
                        <button
                          type="button"
                          onClick={() => setSection('students')}
                          className="text-xs font-medium text-amber-800 hover:underline"
                        >
                          إدارة الحسابات
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {students.slice(0, 4).map((s) => (
                          <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">{s.full_name}</div>
                              <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5" dir="ltr">
                                ID: {s.student_code}
                              </div>
                            </div>
                            <span
                              className={`text-xs font-medium whitespace-nowrap ${
                                s.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {s.status === 'active' ? 'نشط' : 'موقوف'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== COURSES & VIDEO VAULT SECTION ==================== */}
              {section === 'courses' && !activeCourseDetail && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900 font-display">الكورسات ومستودع الفيديوهات</h1>
                      <p className="text-sm text-slate-600 mt-0.5">
                        أنشئ الكورسات المدفوعة وارفع الفيديوهات مباشرة لحفظها بأمان على الخادم.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCreateCourse}
                      className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة كورس جديد</span>
                    </button>
                  </div>

                  {courses.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                      <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                      <h2 className="text-base font-bold text-slate-900">لا توجد كورسات بعد</h2>
                      <p className="text-sm text-slate-500 mt-1">ابدأ بنشر أول كورس مدفوع ورفع دروسه.</p>
                      <button
                        type="button"
                        onClick={openCreateCourse}
                        className="mt-4 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold"
                      >
                        إنشاء أول كورس
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {courses.map((course) => (
                        <div
                          key={course.id}
                          className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                        >
                          <div>
                            <div className="aspect-[4/3] w-full bg-slate-900 overflow-hidden">
                              <CourseCover coverImage={course.cover_image} title={course.title} className="w-full h-full" />
                            </div>
                            <div className="p-5 space-y-2">
                              <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>{course.category}</span>
                                <span className={course.is_published ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                                  {course.is_published ? 'منشور' : 'مسودة'}
                                </span>
                              </div>
                              <h3 className="text-base font-bold text-slate-900 font-display">{course.title}</h3>
                              <div className="text-xs text-slate-500 font-mono tabular-nums">
                                {course.lesson_count} دروس · {course.price}
                              </div>
                            </div>
                          </div>

                          <div className="px-5 pb-5 pt-2 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openCourseStudio(course.id)}
                              className="flex-1 h-10 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>رفع وإدارة الفيديوهات</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditCourse(course)}
                              aria-label="تعديل الكورس"
                              className="h-10 w-10 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCourse(course.id)}
                              aria-label="حذف الكورس"
                              className="h-10 w-10 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ==================== COURSE VIDEO VAULT DETAIL ==================== */}
              {section === 'courses' && activeCourseDetail && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
                    <div>
                      <button
                        type="button"
                        onClick={() => setActiveCourseDetail(null)}
                        className="text-xs font-medium text-amber-800 hover:underline mb-1 inline-block"
                      >
                        ← العودة إلى جميع الكورسات
                      </button>
                      <h1 className="text-xl font-bold text-slate-900 font-display">{activeCourseDetail.title}</h1>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                        {activeCourseDetail.lessons.length} دروس محفوظة · السعر: {activeCourseDetail.price}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditCourse(activeCourseDetail)}
                      className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>تعديل بيانات الكورس</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Fast Drag & Drop Uploader / Quick Link Panel */}
                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-slate-900 font-display">رفع فيديوهات سريعة</h2>
                        <span className="text-xs text-emerald-700 font-medium">رفع متوازي فوري</span>
                      </div>

                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setAddMode('upload')}
                          className={`flex-1 py-2 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                            addMode === 'upload'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>رفع ملفات مباشرة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddMode('url')}
                          className={`flex-1 py-2 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                            addMode === 'url'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600'
                          }`}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>رابط فيديو خارجي</span>
                        </button>
                      </div>

                      {addMode === 'upload' ? (
                        <div className="space-y-4">
                          <label
                            onDragOver={(e) => {
                              e.preventDefault();
                              setIsDraggingVideo(true);
                            }}
                            onDragLeave={() => setIsDraggingVideo(false)}
                            onDrop={(e) => {
                              e.preventDefault();
                              setIsDraggingVideo(false);
                              if (e.dataTransfer.files?.length) {
                                enqueueVideoFiles(e.dataTransfer.files);
                              }
                            }}
                            className={`flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-7 cursor-pointer transition-colors text-center ${
                              isDraggingVideo
                                ? 'border-amber-600 bg-amber-50/70'
                                : 'border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <div className="w-11 h-11 rounded-full bg-slate-900 text-amber-400 flex items-center justify-center mb-3">
                              <Upload className="w-5 h-5" />
                            </div>
                            <span className="text-sm font-bold text-slate-900">
                              اسحب الفيديوهات هنا أو اضغط للاختيار
                            </span>
                            <span className="text-xs text-slate-500 mt-1">
                              يمكنك اختيار فيديو واحد أو عدة فيديوهات معاً — يبدأ الرفع ويُحفظ تلقائياً باسم الملف ومدته
                            </span>
                            <input
                              type="file"
                              accept="video/*"
                              multiple
                              className="hidden"
                              onChange={(e) => {
                                if (e.target.files?.length) {
                                  enqueueVideoFiles(e.target.files);
                                  e.target.value = '';
                                }
                              }}
                            />
                          </label>

                          {uploadQueue.length > 0 && (
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between text-xs text-slate-600">
                                <span className="font-semibold">طابور الرفع المباشر</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setUploadQueue((prev) =>
                                      prev.filter((q) => q.status === 'uploading' || q.status === 'queued')
                                    )
                                  }
                                  className="text-slate-500 hover:text-slate-900"
                                >
                                  مسح المكتمل
                                </button>
                              </div>

                              <div className="space-y-2 max-h-72 overflow-y-auto">
                                {uploadQueue.map((item) => (
                                  <div
                                    key={item.uid}
                                    className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="text-xs font-bold text-slate-900 truncate">
                                          {item.title}
                                        </div>
                                        <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                                          {formatBytes(item.file.size)}
                                          {item.durationLabel ? ` · ${item.durationLabel}` : ''}
                                          {item.speedMBps ? ` · ${item.speedMBps.toFixed(1)} MB/s` : ''}
                                          {item.etaSeconds && item.etaSeconds > 0
                                            ? ` · متبقي ${item.etaSeconds} ث`
                                            : ''}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {item.status === 'done' ? (
                                          <span className="text-[11px] font-semibold text-emerald-700">تم الحفظ</span>
                                        ) : item.status === 'error' ? (
                                          <span className="text-[11px] font-semibold text-red-700">
                                            {item.error || 'خطأ'}
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => cancelQueuedUpload(item.uid)}
                                            aria-label="إلغاء الرفع"
                                            className="p-1 text-slate-400 hover:text-red-600 rounded"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                        <div
                                          className={`h-full transition-all ${
                                            item.status === 'done'
                                              ? 'bg-emerald-600'
                                              : item.status === 'error'
                                                ? 'bg-red-600'
                                                : 'bg-amber-600'
                                          }`}
                                          style={{ width: `${item.progress}%` }}
                                        />
                                      </div>
                                      <span className="text-[11px] font-mono tabular-nums text-slate-700 w-9 text-left">
                                        {item.progress}%
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <form onSubmit={handleAddUrlLesson} className="space-y-3.5">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">عنوان الدرس</label>
                            <input
                              type="text"
                              required
                              value={urlLessonForm.title}
                              onChange={(e) => setUrlLessonForm((p) => ({ ...p, title: e.target.value }))}
                              placeholder="مثال: الدرس الأول — شرح الأساسيات"
                              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              رابط الفيديو (YouTube أو Vimeo أو رابط MP4 مباشر)
                            </label>
                            <input
                              type="url"
                              required
                              value={urlLessonForm.video_url}
                              onChange={(e) => setUrlLessonForm((p) => ({ ...p, video_url: e.target.value }))}
                              placeholder="https://..."
                              dir="ltr"
                              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-600"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">المدة (اختياري)</label>
                            <input
                              type="text"
                              value={urlLessonForm.duration_label}
                              onChange={(e) => setUrlLessonForm((p) => ({ ...p, duration_label: e.target.value }))}
                              placeholder="18:30"
                              dir="ltr"
                              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-600"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">وصف مختصر (اختياري)</label>
                            <textarea
                              rows={2}
                              value={urlLessonForm.description}
                              onChange={(e) => setUrlLessonForm((p) => ({ ...p, description: e.target.value }))}
                              placeholder="ملخص سريع لما سيتعلمه الطالب"
                              className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={savingUrlLesson}
                            className="w-full h-11 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                          >
                            {savingUrlLesson ? 'جاري الإضافة...' : 'إضافة الرابط للكورس'}
                          </button>
                        </form>
                      )}
                    </div>

                    {/* Stored Lessons List */}
                    <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h2 className="text-sm font-bold text-slate-900">قائمة الدروس المحفوظة</h2>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          {activeCourseDetail.lessons.length} دروس
                        </span>
                      </div>

                      {activeCourseDetail.lessons.length === 0 ? (
                        <div className="p-10 text-center text-sm text-slate-500">
                          لا توجد فيديوهات مضافة في هذا الكورس بعد. اسحب الفيديوهات في الصندوق المجاور لرفعها فوراً.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {activeCourseDetail.lessons.map((lesson, idx) => (
                            <div key={lesson.id} className="px-5 py-4 flex items-center justify-between gap-4">
                              {editingLessonId === lesson.id ? (
                                <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                  <input
                                    type="text"
                                    value={editingLessonDraft.title}
                                    onChange={(e) =>
                                      setEditingLessonDraft((p) => ({ ...p, title: e.target.value }))
                                    }
                                    className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                                  />
                                  <input
                                    type="text"
                                    dir="ltr"
                                    placeholder="15:00"
                                    value={editingLessonDraft.duration_label}
                                    onChange={(e) =>
                                      setEditingLessonDraft((p) => ({ ...p, duration_label: e.target.value }))
                                    }
                                    className="w-24 h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-600"
                                  />
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleSaveInlineLessonEdit(lesson.id)}
                                      className="h-9 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                                    >
                                      حفظ
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingLessonId(null)}
                                      className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-600"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="min-w-0 space-y-1">
                                    <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                                      <span className="font-mono tabular-nums text-slate-400">
                                        {String(idx + 1).padStart(2, '0')}.
                                      </span>
                                      <span className="truncate">{lesson.title}</span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                      <span className="flex items-center gap-1">
                                        <HardDrive className="w-3.5 h-3.5" />
                                        {lesson.video_type === 'upload'
                                          ? `ملف محفوظ (${formatBytes(lesson.file_size)})`
                                          : lesson.video_type === 'url'
                                            ? 'رابط خارجي'
                                            : 'عرض تجريبي'}
                                      </span>
                                      {lesson.duration_label && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-mono tabular-nums">{lesson.duration_label}</span>
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => setPreviewLesson(lesson)}
                                      title="معاينة الفيديو"
                                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap"
                                    >
                                      <Play className="w-3.5 h-3.5" />
                                      <span>معاينة</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingLessonId(lesson.id);
                                        setEditingLessonDraft({
                                          title: lesson.title,
                                          duration_label: lesson.duration_label || '',
                                        });
                                      }}
                                      aria-label="تعديل العنوان"
                                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleMoveLesson(idx, -1)}
                                      aria-label="تحريك للأعلى"
                                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === activeCourseDetail.lessons.length - 1}
                                      onClick={() => handleMoveLesson(idx, 1)}
                                      aria-label="تحريك للأسفل"
                                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteLesson(lesson.id)}
                                      aria-label="حذف الدرس"
                                      className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== STUDENTS ACCOUNTS SECTION ==================== */}
              {section === 'students' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900 font-display">حسابات الطلاب والصلاحيات</h1>
                      <p className="text-sm text-slate-600 mt-0.5">
                        أنشئ رقم الآي دي وكلمة السر لكل طالب وحدد الكورسات المدفوعة المسموح له بمشاهدتها.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCreateStudent}
                      className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إنشاء حساب طالب</span>
                    </button>
                  </div>

                  {/* Search & Filter Toolbar */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="بحث برقم الآي دي أو اسم الطالب..."
                        className="w-full h-10 pr-10 pl-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                      />
                    </div>

                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                      {[
                        { id: 'all' as const, label: 'الكل' },
                        { id: 'active' as const, label: 'النشطون' },
                        { id: 'suspended' as const, label: 'الموقوفون' },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setStudentFilter(tab.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            studentFilter === tab.id
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* High-Density Students Table */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-right border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">رقم الآي دي (ID)</th>
                          <th className="py-3 px-4">اسم الطالب</th>
                          <th className="py-3 px-4">الكورسات المفعلة</th>
                          <th className="py-3 px-4">الحالة</th>
                          <th className="py-3 px-4">الإجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredStudents.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-slate-500">
                              لا توجد حسابات مطابقة للبحث.
                            </td>
                          </tr>
                        ) : (
                          filteredStudents.map((student) => (
                            <tr key={student.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900" dir="ltr">
                                {student.student_code}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-medium text-slate-900">{student.full_name}</div>
                                {student.notes && <div className="text-xs text-slate-500">{student.notes}</div>}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600">
                                {student.all_access ? (
                                  <span className="font-semibold text-amber-800">صلاحية كاملة لجميع الكورسات</span>
                                ) : (
                                  <span className="font-mono tabular-nums">
                                    {student.enrolled_course_ids.length} كورسات محددة
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-xs font-medium">
                                <span className={student.status === 'active' ? 'text-emerald-700' : 'text-red-700'}>
                                  {student.status === 'active' ? 'نشط' : 'موقوف'}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openEditStudent(student)}
                                    className="px-2.5 py-1.5 rounded border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap"
                                  >
                                    تعديل الصلاحيات
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleStudentStatus(student)}
                                    className="px-2.5 py-1.5 rounded border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap"
                                  >
                                    {student.status === 'active' ? 'إيقاف' : 'تفعيل'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteStudent(student.id)}
                                    aria-label="حذف الحساب"
                                    className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ==================== PLATFORM SETTINGS SECTION ==================== */}
              {section === 'settings' && (
                <form
                  onSubmit={handleSaveSettings}
                  className="max-w-2xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
                >
                  <div>
                    <h1 className="text-xl font-bold text-slate-900 font-display">إعدادات المنصة والهوية</h1>
                    <p className="text-sm text-slate-600 mt-0.5">
                      تعديل اسم الأكاديمية ونصوص صفحة تسجيل الدخول وبيانات التواصل للاشتراك.
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">اسم الأكاديمية / المنصة</label>
                    <input
                      type="text"
                      value={settingsForm.academy_name}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, academy_name: e.target.value }))}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">العنوان الرئيسي لصفحة الدخول</label>
                    <input
                      type="text"
                      value={settingsForm.login_headline}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, login_headline: e.target.value }))}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">النص التوضيحي تحت العنوان</label>
                    <textarea
                      rows={2}
                      value={settingsForm.login_subtitle}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, login_subtitle: e.target.value }))}
                      className="w-full p-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">رسالة التواصل لطلب الاشتراك</label>
                    <textarea
                      rows={2}
                      value={settingsForm.support_contact}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, support_contact: e.target.value }))}
                      className="w-full p-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">رقم الهاتف / واتساب الإدارة</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={settingsForm.support_phone}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, support_phone: e.target.value }))}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-600"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-6 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                  >
                    {savingSettings ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                  </button>
                </form>
              )}
            </>
          )}
        </main>
      </div>

      {/* ==================== CREATE / EDIT COURSE MODAL ==================== */}
      {courseModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveCourse}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 font-display">
                {editingCourse ? 'تعديل بيانات الكورس' : 'نشر كورس مدفوع جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setCourseModalOpen(false)}
                className="p-1.5 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">اسم الكورس</label>
              <input
                type="text"
                required
                value={courseForm.title}
                onChange={(e) => setCourseForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="مثال: احتراف تطوير التطبيقات"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">وصف الكورس</label>
              <textarea
                rows={3}
                value={courseForm.description}
                onChange={(e) => setCourseForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="نبذة مختصرة عن محاور الكورس ومخرجاته..."
                className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">المحاضر</label>
                <input
                  type="text"
                  value={courseForm.instructor}
                  onChange={(e) => setCourseForm((p) => ({ ...p, instructor: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">التصنيف</label>
                <input
                  type="text"
                  value={courseForm.category}
                  onChange={(e) => setCourseForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">السعر</label>
                <input
                  type="text"
                  value={courseForm.price}
                  onChange={(e) => setCourseForm((p) => ({ ...p, price: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-700">صورة غلاف الكورس</label>
                <label className="text-xs font-semibold text-amber-800 hover:underline cursor-pointer">
                  {uploadingCover ? 'جاري الرفع...' : 'أو ارفع صورة من جهازك'}
                  <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setCourseForm((p) => ({ ...p, cover_image: preset.key }))}
                    className={`rounded-lg overflow-hidden border-2 transition-colors ${
                      courseForm.cover_image === preset.key ? 'border-amber-600' : 'border-slate-200'
                    }`}
                  >
                    <img src={preset.src} alt={preset.label} className="w-full aspect-[4/3] object-cover" />
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={courseForm.is_published}
                onChange={(e) => setCourseForm((p) => ({ ...p, is_published: e.target.checked }))}
                className="w-4 h-4 accent-slate-900"
              />
              <span>نشر الكورس فوراً للطلاب</span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setCourseModalOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
              >
                {editingCourse ? 'حفظ التعديلات' : 'إنشاء ومتابعة لرفع الفيديوهات'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== CREATE / EDIT STUDENT MODAL ==================== */}
      {studentModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveStudent}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 font-display">
                {editingStudent ? 'تعديل حساب الطالب' : 'إنشاء حساب طالب جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="p-1.5 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">رقم الآي دي (ID)</label>
                  <button
                    type="button"
                    onClick={generateRandomStudentId}
                    className="text-xs text-amber-800 hover:underline"
                  >
                    توليد تلقائي
                  </button>
                </div>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={studentForm.student_code}
                  onChange={(e) => setStudentForm((p) => ({ ...p, student_code: e.target.value }))}
                  placeholder="1002"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">
                    {editingStudent ? 'كلمة سر جديدة (اتركها فارغة للإبقاء)' : 'كلمة السر'}
                  </label>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="text-xs text-amber-800 hover:underline"
                  >
                    توليد عشوائي
                  </button>
                </div>
                <input
                  type="text"
                  required={!editingStudent}
                  dir="ltr"
                  value={studentForm.password}
                  onChange={(e) => setStudentForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder={editingStudent ? '••••••••' : 'كلمة سر الدخول'}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">اسم الطالب</label>
              <input
                type="text"
                required
                value={studentForm.full_name}
                onChange={(e) => setStudentForm((p) => ({ ...p, full_name: e.target.value }))}
                placeholder="الاسم الكامل للطالب"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات الإدارة (اختياري)</label>
              <input
                type="text"
                value={studentForm.notes}
                onChange={(e) => setStudentForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="مثال: تم الدفع فودافون كاش"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">صلاحية الوصول للكورسات</span>
                <label className="flex items-center gap-2 text-xs font-semibold text-amber-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={studentForm.all_access}
                    onChange={(e) => setStudentForm((p) => ({ ...p, all_access: e.target.checked }))}
                    className="w-4 h-4 accent-amber-700"
                  />
                  <span>فتح جميع الكورسات</span>
                </label>
              </div>

              {!studentForm.all_access && (
                <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {courses.map((c) => (
                    <label
                      key={c.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm cursor-pointer hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={studentForm.enrolled_course_ids.includes(c.id)}
                          onChange={() => toggleStudentCourseAccess(c.id)}
                          className="w-4 h-4 accent-slate-900 shrink-0"
                        />
                        <span className="truncate font-medium text-slate-800">{c.title}</span>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">{c.price}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
              >
                {editingStudent ? 'حفظ التعديلات' : 'إنشاء الحساب'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== CREDENTIALS READY MODAL (ONE-CLICK COPY) ==================== */}
      {createdCredentials && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 font-display">
              بيانات دخول الطالب جاهزة
            </h3>
            <p className="text-sm text-slate-600">
              انسخ البيانات التالية وأرسلها للطالب للدخول بها مباشرة:
            </p>
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">الطالب:</span>
                <span className="font-semibold text-slate-900">{createdCredentials.full_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">رقم الآي دي (ID):</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums" dir="ltr">
                  {createdCredentials.student_code}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">كلمة السر:</span>
                <span className="font-mono font-bold text-slate-900" dir="ltr">
                  {createdCredentials.password}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={copyCredentialsText}
                className="flex-1 h-11 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                {copiedId ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedId ? 'تم النسخ!' : 'نسخ بيانات الدخول'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="px-4 h-11 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VIDEO PREVIEW MODAL ==================== */}
      {previewLesson && activeCourseDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 font-display">{previewLesson.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewLesson(null)}
                className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <VideoPlayerStage lesson={previewLesson} courseTitle={activeCourseDetail.title} />
          </div>
        </div>
      )}
    </div>
  );
}
