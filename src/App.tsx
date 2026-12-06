import { useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminPasswordModal } from './components/AdminPasswordModal';
import { LoginScreen } from './components/LoginScreen';
import { StudentPortal } from './components/StudentPortal';
import { api, getStoredToken, setStoredToken } from './lib/api';
import type { AuthSession, PlatformSettings } from './types';

const DEFAULT_SETTINGS: PlatformSettings = {
  academy_name: 'أكاديمية أيمن',
  login_headline: 'بوابة الدخول إلى كورساتك المدفوعة',
  login_subtitle: 'أدخل رقم الآي دي وكلمة السر الصادرة من إدارة المنصة للوصول إلى الدروس والفيديوهات المسجلة.',
  support_contact: 'لتفعيل حساب طالب جديد أو الاشتراك في كورس، تواصل مباشرة مع الإدارة.',
  support_phone: '01029075535',
};

export default function App() {
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [booting, setBooting] = useState(true);
  const [adminGateOpen, setAdminGateOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      try {
        const pubSettings = await api.getPublicSettings();
        if (mounted) {
          setSettings((prev) => ({ ...prev, ...pubSettings }));
          if (pubSettings.academy_name) {
            document.title = `${pubSettings.academy_name} — منصة الكورسات المدفوعة`;
          }
        }
      } catch {
        // Fallback to default settings
      }

      const token = getStoredToken();
      if (token) {
        try {
          const activeSession = await api.getSession();
          if (mounted) setSession(activeSession);
        } catch {
          setStoredToken(null);
        }
      }

      if (mounted) {
        setBooting(false);
        const hash = window.location.hash;
        const params = new URLSearchParams(window.location.search);
        if (hash === '#admin' || params.get('admin') === '1') {
          setAdminGateOpen(true);
        }
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  // Hidden keyboard shortcut: Ctrl+Shift+A or Cmd+Shift+A opens Admin Gate
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAdminGateOpen(true);
      }
    }
    function handleHashChange() {
      if (window.location.hash === '#admin') {
        setAdminGateOpen(true);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken(null);
    setSession(null);
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        جاري تهيئة المنصة...
      </div>
    );
  }

  return (
    <>
      {session?.role === 'admin' ? (
        <AdminDashboard
          settings={settings}
          onSettingsUpdated={(next) => {
            setSettings(next);
            if (next.academy_name) {
              document.title = `${next.academy_name} — منصة الكورسات المدفوعة`;
            }
          }}
          onLogout={handleLogout}
        />
      ) : session?.role === 'student' ? (
        <StudentPortal session={session} settings={settings} onLogout={handleLogout} />
      ) : (
        <LoginScreen
          settings={settings}
          onStudentLogin={(nextSession) => setSession(nextSession)}
          onOpenAdminGate={() => setAdminGateOpen(true)}
        />
      )}

      <AdminPasswordModal
        open={adminGateOpen}
        onClose={() => {
          setAdminGateOpen(false);
          if (window.location.hash === '#admin') {
            window.history.replaceState(null, '', window.location.pathname);
          }
        }}
        onSuccess={(adminSession) => {
          setAdminGateOpen(false);
          setSession(adminSession);
          if (window.location.hash === '#admin') {
            window.history.replaceState(null, '', window.location.pathname);
          }
        }}
      />
    </>
  );
}
