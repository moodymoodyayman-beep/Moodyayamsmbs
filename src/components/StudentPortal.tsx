import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Lock,
  LogOut,
  Phone,
  Play,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AuthSession, CourseDetail, CourseSummary, LessonItem, PlatformSettings } from '../types';
import { CourseCover } from './CourseCover';
import { VideoPlayerStage } from './VideoPlayerStage';

interface StudentPortalProps {
  session: AuthSession;
  settings: PlatformSettings;
  onLogout: () => void;
}

export function StudentPortal({ session, settings, onLogout }: StudentPortalProps) {
  const [activeTab, setActiveTab] = useState<'my-courses' | 'catalog'>('my-courses');
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCourse, setSelectedCourse] = useState<CourseDetail | null>(null);
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);
  const [courseLoading, setCourseLoading] = useState(false);

  const [lockedCoursePrompt, setLockedCoursePrompt] = useState<CourseSummary | null>(null);

  async function loadCourses() {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getStudentCourses();
      setCourses(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل الكورسات');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCourses();
  }, []);

  async function openCourse(courseId: number) {
    setCourseLoading(true);
    setError(null);
    try {
      const detail = await api.getStudentCourseDetail(courseId);
      setSelectedCourse(detail);
      const firstUnfinished = detail.lessons.find((l) => !l.completed) || detail.lessons[0] || null;
      setActiveLesson(firstUnfinished);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر فتح الكورس');
    } finally {
      setCourseLoading(false);
    }
  }

  async function handleToggleComplete(lesson: LessonItem) {
    if (!selectedCourse) return;
    const nextState = !lesson.completed;
    try {
      await api.toggleLessonComplete(lesson.id, nextState);
      const updatedLessons = selectedCourse.lessons.map((l) =>
        l.id === lesson.id ? { ...l, completed: nextState } : l
      );
      const completedCount = updatedLessons.filter((l) => l.completed).length;
      setSelectedCourse({
        ...selectedCourse,
        lessons: updatedLessons,
        completed_count: completedCount,
      });
      if (activeLesson?.id === lesson.id) {
        setActiveLesson({ ...activeLesson, completed: nextState });
      }
      setCourses((prev) =>
        prev.map((c) => (c.id === selectedCourse.id ? { ...c, completed_count: completedCount } : c))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث حالة الدرس');
    }
  }

  const myCourses = courses.filter((c) => c.has_access);
  const displayedCourses = activeTab === 'my-courses' ? myCourses : courses;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => {
              setSelectedCourse(null);
              setActiveLesson(null);
              setActiveTab('my-courses');
            }}
            className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0 text-right"
          >
            {settings.academy_name}
          </button>

          {/* Zone 2: Clean Text Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => {
                setSelectedCourse(null);
                setActiveTab('my-courses');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                !selectedCourse && activeTab === 'my-courses'
                  ? 'border-amber-600 text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              كورساتي
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCourse(null);
                setActiveTab('catalog');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                !selectedCourse && activeTab === 'catalog'
                  ? 'border-amber-600 text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              جميع الكورسات
            </button>
          </nav>

          {/* Zone 3: Student ID + Primary Action */}
          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
              <span className="font-medium text-slate-900 truncate max-w-[140px]">
                {session.student?.full_name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-500" dir="ltr">
                ID: {session.student?.student_code}
              </span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Tab Switcher (only when browsing courses) */}
      {!selectedCourse && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('my-courses')}
            className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'my-courses' ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
            }`}
          >
            كورساتي ({myCourses.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'catalog' ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
            }`}
          >
            جميع الكورسات ({courses.length})
          </button>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8">
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
            {error}
          </div>
        )}

        {courseLoading ? (
          <div className="py-20 text-center text-sm text-slate-500">جاري تجهيز قاعة الدرس...</div>
        ) : selectedCourse ? (
          /* ==================== COURSE VIDEO STUDIO VIEW ==================== */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCourse(null);
                    setActiveLesson(null);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  <span>العودة إلى كورساتي</span>
                </button>
                <div>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
                    {selectedCourse.title}
                  </h1>
                  <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5 tabular-nums">
                    <span>{selectedCourse.instructor}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      تم إكمال {selectedCourse.completed_count || 0} من {selectedCourse.lessons.length} دروس
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {selectedCourse.lessons.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                <p className="text-base font-semibold text-slate-800">لم يتم إضافة فيديوهات لهذا الكورس بعد</p>
                <p className="text-sm text-slate-500 mt-1">سيتم نشر الدروس المسجلة قريباً من قِبل المحاضر.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Main Video Stage (8 cols) */}
                <div className="lg:col-span-8 space-y-4">
                  {activeLesson && (
                    <>
                      <VideoPlayerStage
                        lesson={activeLesson}
                        courseTitle={selectedCourse.title}
                        studentCode={session.student?.student_code}
                      />

                      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-xs text-slate-500 font-mono tabular-nums">
                            الدرس رقم {String(selectedCourse.lessons.findIndex((l) => l.id === activeLesson.id) + 1).padStart(2, '0')}
                            {activeLesson.duration_label ? ` · ${activeLesson.duration_label}` : ''}
                          </div>
                          <h2 className="text-lg font-bold text-slate-900 font-display">
                            {activeLesson.title}
                          </h2>
                          {activeLesson.description && (
                            <p className="text-sm text-slate-600 leading-relaxed pt-1">
                              {activeLesson.description}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleComplete(activeLesson)}
                          className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                            activeLesson.completed
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          {activeLesson.completed ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                              <span>مكتمل (إلغاء التحديد)</span>
                            </>
                          ) : (
                            <>
                              <Circle className="w-4 h-4" aria-hidden="true" />
                              <span>تحديد الدرس كمكتمل</span>
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Playlist Sidebar (4 cols) */}
                <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">محتوى الكورس</h3>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {selectedCourse.lessons.length} دروس
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                    {selectedCourse.lessons.map((lesson, idx) => {
                      const isActive = activeLesson?.id === lesson.id;
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => setActiveLesson(lesson)}
                          className={`w-full text-right px-5 py-3.5 flex items-start gap-3 transition-colors ${
                            isActive ? 'bg-amber-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span className="mt-0.5 shrink-0">
                            {lesson.completed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                            ) : isActive ? (
                              <Play className="w-4 h-4 text-amber-700" aria-hidden="true" />
                            ) : (
                              <Circle className="w-4 h-4 text-slate-300" aria-hidden="true" />
                            )}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-sm leading-snug ${
                                isActive ? 'font-bold text-slate-900' : 'font-medium text-slate-800'
                              }`}
                            >
                              <span className="font-mono tabular-nums text-slate-400 ml-1.5">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              {lesson.title}
                            </p>
                            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                              <span>{lesson.duration_label || 'درس مسجل'}</span>
                              {lesson.completed && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-sans text-emerald-700 font-medium">تمت المشاهدة</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </aside>
              </div>
            )}
          </div>
        ) : (
          /* ==================== COURSES GRID VIEW ==================== */
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 font-display">
                  {activeTab === 'my-courses' ? 'كورساتي المفعلة' : 'جميع الكورسات المتاحة'}
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  {activeTab === 'my-courses'
                    ? 'اختر أي كورس مفعل في حسابك لمتابعة الدروس المسجلة.'
                    : 'تصفح كافة الكورسات المدفوعة المنشورة على المنصة.'}
                </p>
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                {activeTab === 'my-courses'
                  ? `${myCourses.length} كورسات مفعلة`
                  : `${courses.length} كورس منشور`}
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse">
                    <div className="aspect-[4/3] bg-slate-200" />
                    <div className="p-5 space-y-3">
                      <div className="h-4 bg-slate-200 rounded w-3/4" />
                      <div className="h-3 bg-slate-100 rounded w-full" />
                      <div className="h-9 bg-slate-200 rounded w-full mt-4" />
                    </div>
                  </div>
                ))}
              </div>
            ) : displayedCourses.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-xl mx-auto">
                <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <h2 className="text-lg font-bold text-slate-900 font-display">
                  لا توجد كورسات مفعلة في حسابك حالياً
                </h2>
                <p className="text-sm text-slate-600 mt-1.5">
                  تواصل مع إدارة الأكاديمية لتفعيل الكورسات المطلوبة لحسابك، أو تصفح الكورسات المتاحة.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('catalog')}
                  className="mt-5 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
                >
                  استعراض جميع الكورسات
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {displayedCourses.map((course) => {
                  const total = course.lesson_count || 0;
                  const done = course.completed_count || 0;
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

                  return (
                    <article
                      key={course.id}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between transition-colors hover:border-slate-300"
                    >
                      <div>
                        <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900">
                          <CourseCover
                            coverImage={course.cover_image}
                            title={course.title}
                            className="w-full h-full"
                          />
                        </div>

                        <div className="p-5 space-y-2.5">
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span>{course.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{total} دروس</span>
                          </div>

                          <h2 className="text-lg font-bold text-slate-900 font-display leading-snug">
                            {course.title}
                          </h2>

                          <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                            {course.description}
                          </p>
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-2 space-y-3">
                        {course.has_access ? (
                          <>
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                                <span className="font-sans text-emerald-700 font-medium">مفعل في حسابك</span>
                                <span>{pct}%</span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-600 transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => openCourse(course.id)}
                              className="w-full h-11 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                            >
                              <Play className="w-4 h-4" aria-hidden="true" />
                              <span>{done > 0 ? 'متابعة المشاهدة' : 'ابدأ الكورس'}</span>
                            </button>
                          </>
                        ) : (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-xs text-slate-500">سعر الاشتراك</div>
                              <div className="text-base font-bold text-slate-900 font-mono tabular-nums">
                                {course.price}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setLockedCoursePrompt(course)}
                              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                            >
                              <Lock className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                              <span>تفعيل الكورس</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Locked Course Subscription Contact Modal */}
      {lockedCoursePrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 font-display">
                  طلب تفعيل كورس مدفوع
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{lockedCoursePrompt.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setLockedCoursePrompt(null)}
                aria-label="إغلاق"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              {settings.support_contact}
            </p>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">رقم الآي دي الخاص بك:</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums" dir="ltr">
                  {session.student?.student_code}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">قيمة الكورس:</span>
                <span className="font-mono font-semibold text-amber-800 tabular-nums">
                  {lockedCoursePrompt.price}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-500">رقم التواصل / واتساب:</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums flex items-center gap-1.5" dir="ltr">
                  <Phone className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                  {settings.support_phone}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLockedCoursePrompt(null)}
              className="w-full h-11 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
            >
              حسناً
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
