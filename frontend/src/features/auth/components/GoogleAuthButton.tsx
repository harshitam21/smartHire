import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../lib/api';
import { useAuthStore } from '../../../store/authStore';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => { requestAccessToken: () => void };
        };
      };
    };
  }
}

function loadGsiScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      if (existing.dataset.status === 'error') {
        existing.remove();
      } else if (existing.dataset.status === 'loaded') {
        if (window.google?.accounts?.oauth2) resolve();
        else reject(new Error('Google Sign-In unavailable'));
        return;
      } else {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')), { once: true });
        return;
      }
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.status = 'loaded';
      resolve();
    };
    script.onerror = () => {
      script.dataset.status = 'error';
      reject(new Error('Failed to load Google Sign-In'));
    };
    document.head.appendChild(script);
  });
}

interface GoogleAuthButtonProps {
  mode: 'signin' | 'signup';
}

export default function GoogleAuthButton({ mode }: GoogleAuthButtonProps) {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [clientId, setClientId] = useState<string>(import.meta.env.VITE_GOOGLE_CLIENT_ID || '');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (clientId) return;
    api
      .get('/auth/google/config')
      .then((res) => {
        if (res.data?.client_id) setClientId(res.data.client_id);
      })
      .catch(() => {});
  }, [clientId]);

  const handleGoogleClick = async () => {
    let resolvedClientId = clientId;
    if (!resolvedClientId) {
      try {
        const res = await api.get('/auth/google/config');
        if (res.data?.client_id) {
          resolvedClientId = res.data.client_id;
          setClientId(res.data.client_id);
        }
      } catch (err: any) {
        if (!err?.response) {
          toast.error('Cannot reach backend API server on port 8000. Please start the backend.');
          return;
        }
      }
    }
    if (!resolvedClientId) {
      toast.error('Google OAuth Client ID is not configured yet (set GOOGLE_CLIENT_ID in backend/.env or VITE_GOOGLE_CLIENT_ID).');
      return;
    }

    setLoading(true);
    try {
      await loadGsiScript();
      const oauth2 = window.google?.accounts?.oauth2;
      if (!oauth2) {
        toast.error('Google Sign-In library failed to initialize.');
        setLoading(false);
        return;
      }

      const tokenClient = oauth2.initTokenClient({
        client_id: resolvedClientId,
        scope: 'openid email profile',
        error_callback: (err) => {
          setLoading(false);
          if (err?.type === 'popup_failed_to_open') {
            toast.error('Google Sign-In popup was blocked by your browser. Please allow popups for this site.');
          } else if (err?.type !== 'popup_closed') {
            toast.error(err?.message || 'Google Sign-In popup could not complete.');
          }
        },
        callback: async (tokenResponse) => {
          if (tokenResponse.error || !tokenResponse.access_token) {
            setLoading(false);
            if (tokenResponse.error !== 'access_denied') {
              toast.error('Google authentication was cancelled or failed.');
            }
            return;
          }
          try {
            const { data } = await api.post('/auth/google', {
              access_token: tokenResponse.access_token,
              role: 'candidate',
            });
            setAuth(data.user, data.access_token);
            toast.success(
              mode === 'signup'
                ? `Welcome, ${data.user.full_name}!`
                : `Welcome back, ${data.user.full_name}!`
            );
            navigate('/candidate/dashboard');
          } catch (err: any) {
            toast.error(err.response?.data?.detail || 'Google authentication failed.');
          } finally {
            setLoading(false);
          }
        },
      });
      tokenClient.requestAccessToken();
    } catch {
      toast.error('Could not load Google Sign-In. Check your network connection.');
      setLoading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={handleGoogleClick}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-xl py-2.5 px-4 text-sm font-semibold shadow-sm transition disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-[#ff6b00]" />
            Connecting to Google...
          </>
        ) : (
          <>
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
            </svg>
            {mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}
          </>
        )}
      </button>
      <p className="text-[11px] text-center text-slate-400">
        Candidates only • Recruiters &amp; Admins sign in with email/password
      </p>
    </div>
  );
}
