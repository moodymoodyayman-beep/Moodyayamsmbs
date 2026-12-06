import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Phone, ShieldCheck } from 'lucide-react';
import { api, setStoredToken } from '../lib/api';
import { LOGIN_BACKDROP_SRC } from '../lib/courseImages';
import type { AuthSession, PlatformSettings } from '../types';

interface LoginScreenProps {
  settings: PlatformSettings;
  onStudentLogin: (session: AuthSession) => void;
  onOpenAdminGate: () => void;
}

export function LoginScreen({ settings, onStudentLogin, onOpenAdminGate }: LoginScreenProps) {
  const [studentCode, setStudentCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showContactInfo, setShowContactInfo] = useState(false);
  const [clickCounter, setClickCounter] = useState(0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!studentCode.trim() || !password) {
      setError('يرجى إدخال رقم الآي دي وكلمة السر الصادرة من الإدارة.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const session = await api.studentLogin(studentCode.trim(), password);
      setStoredToken(session.token);
      onStudentLogin(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول. تأكد من البيانات.');
    } finally {
      setLoading(false);
    }
  }

  function handleSecretCopyrightTap() {
    const next = clickCounter + 1;
    if (next >= 3) {
      setClickCounter(0);
      onOpenAdminGate();
    } else {
      setClickCounter(next);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Main 2-column balanced workspace */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-6xl bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-sm">
          {/* Right Side (RTL start): Student ID & Password Login Form */}
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-14 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-4 mb-10">
                <span className="text-xl font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
                  {settings.academy_name}
                </span>
                <span className="text-xs text-slate-500 whitespace-nowrap">
                  نظام الحسابات المعتمدة
                </span>
              </div>

              <div className="max-w-md">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-snug text-balance">
                  {settings.login_headline}
                </h1>
                <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
                  {settings.login_subtitle}
                </p>

                <form onSubmit={handleSubmit} className="mt-8 space-y-5">
                  <div>
                    <label htmlFor="student-id-input" className="block text-sm font-medium text-slate-800 mb-1.5">
                      رقم الآي دي (ID)
                    </label>
                    <input
                      id="student-id-input"
                      type="text"
                      value={studentCode}
                      onChange={(e) => setStudentCode(e.target.value)}
                      placeholder="مثال: 1001"
                      autoComplete="username"
                      dir="ltr"
                      className="w-full h-12 px-4 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono text-base tabular-nums placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600 transition-colors"
                    />
                  </div>

                  <div>
                    <label htmlFor="student-password-input" className="block text-sm font-medium text-slate-800 mb-1.5">
                      كلمة السر
                    </label>
                    <div className="relative">
                      <input
                        id="student-password-input"
                        type={showPass ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="أدخل كلمة السر الخاصة بحسابك"
                        autoComplete="current-password"
                        dir="ltr"
                        className="w-full h-12 px-4 pl-12 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono text-base placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 rounded-md focus-visible:outline-2 focus-visible:outline-slate-900"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div
                      className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 font-medium"
                      role="alert"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 px-6 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>{loading ? 'جاري تسجيل الدخول...' : 'دخول إلى كورساتي'}</span>
                  </button>
                </form>

                <div className="mt-8 pt-6 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowContactInfo((v) => !v)}
                    className="text-sm font-medium text-amber-800 hover:text-amber-900 underline underline-offset-4 transition-colors"
                  >
                    ليس لديك رقم آي دي وكلمة سر؟ تواصل للاشتراك
                  </button>

                  {showContactInfo && (
                    <div className="mt-3 p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-1.5">
                      <p>{settings.support_contact}</p>
                      <p className="font-mono tabular-nums text-slate-900 font-medium flex items-center gap-2" dir="ltr">
                        <Phone className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                        <span>{settings.support_phone}</span>
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Left Side (RTL end): Editorial Studio Photography */}
          <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-[580px] bg-slate-900">
            <img
              src={LOGIN_BACKDROP_SRC}
              alt="مكتب دراسي حديث لمنصة الكورسات"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent flex flex-col justify-end p-6 sm:p-10">
              <div className="max-w-md space-y-2.5 text-white">
                <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>محتوى تعليمي محمي ومخصص للمشتركين</span>
                </div>
                <p className="text-lg sm:text-xl font-bold font-display leading-snug text-balance">
                  مكتبة فيديو منظمة، دروس مسجلة بجودة عالية، ومتابعة دقيقة لتقدمك الدراسي.
                </p>
                <p className="text-xs text-slate-300">
                  يتم إصدار حسابات الطلاب وتفعيل الكورسات المدفوعة حصرياً عبر إدارة الأكاديمية.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet minimal footer with discreet hidden admin lock button */}
      <footer className="px-6 py-4 border-t border-slate-200/80 bg-white flex items-center justify-between text-xs text-slate-400">
        <button
          type="button"
          onClick={handleSecretCopyrightTap}
          className="text-slate-400 hover:text-slate-500 transition-colors select-none cursor-default"
        >
          © {new Date().getFullYear()} {settings.academy_name} · جميع الحقوق محفوظة
        </button>

        <button
          type="button"
          onClick={onOpenAdminGate}
          title="إدارة المنصة"
          aria-label="دخول لوحة تحكم المدير"
          className="p-2 rounded-md text-slate-300 hover:text-slate-600 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-slate-900"
        >
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
