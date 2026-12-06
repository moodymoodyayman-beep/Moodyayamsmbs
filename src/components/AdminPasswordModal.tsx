import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, X } from 'lucide-react';
import { api, setStoredToken } from '../lib/api';
import type { AuthSession } from '../types';

interface AdminPasswordModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (session: AuthSession) => void;
}

export function AdminPasswordModal({ open, onClose, onSuccess }: AdminPasswordModalProps) {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const idInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setAdminId('');
      setPassword('');
      setError(null);
      setTimeout(() => idInputRef.current?.focus(), 60);
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!adminId.trim() || !password.trim()) {
      setError('يرجى إدخال رقم آي دي المدير وكلمة السر.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const session = await api.adminLogin(adminId.trim(), password);
      setStoredToken(session.token);
      onSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر التحقق من بيانات المدير.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-gate-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="admin-gate-title" className="text-lg font-bold text-slate-900">
                دخول لوحة تحكم المدير
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                منطقة إدارة محمية لنشر الكورسات وإنشاء حسابات الطلاب
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-id-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              رقم آي دي المدير
            </label>
            <input
              ref={idInputRef}
              id="admin-id-input"
              type="text"
              value={adminId}
              onChange={(e) => setAdminId(e.target.value)}
              placeholder="أدخل رقم الآي دي الخاص بالمدير"
              autoComplete="username"
              dir="ltr"
              className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600"
            />
          </div>

          <div>
            <label htmlFor="admin-secret-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              كلمة سر المدير
            </label>
            <div className="relative">
              <input
                id="admin-secret-input"
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="أدخل كلمة سر الإدارة"
                autoComplete="current-password"
                dir="ltr"
                className="w-full h-11 px-3.5 pl-11 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700" role="alert">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? 'جاري التحقق...' : 'فتح لوحة المدير'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
