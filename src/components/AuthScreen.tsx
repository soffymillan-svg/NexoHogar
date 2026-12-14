import React, { useEffect, useState } from 'react';
import { Home, KeyRound, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { useApp } from '../context/AppContext';
import { HOME_BANNER_IMAGE } from '../types';
import { PWAInstallButton } from './PWAControls';

export const AuthScreen: React.FC = () => {
  const {
    authUser,
    isEmailVerified,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resetPassword,
    resendVerification,
    reloadAuthUser,
    logout,
  } = useApp();

  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [needsConsoleEmailEnable, setNeedsConsoleEmailEnable] = useState(false);
  const [needsAuthorizedDomain, setNeedsAuthorizedDomain] = useState(false);

  const handleAuthError = (err: unknown) => {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/operation-not-allowed') {
      setNeedsConsoleEmailEnable(true);
      setError(
        'El acceso con correo y contraseña aún no está habilitado en tu consola de Firebase. Activa "Correo electrónico / contraseña" en Firebase Console o inicia sesión con Google.'
      );
    } else if (code === 'auth/unauthorized-domain') {
      setNeedsAuthorizedDomain(true);
      setError(
        `Este dominio (${window.location.hostname}) aún no está autorizado en Firebase Authentication. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`
      );
    } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      setError('Correo o contraseña incorrectos.');
    } else if (code === 'auth/email-already-in-use') {
      setError('Ya existe una cuenta registrada con este correo.');
    } else if (code === 'auth/weak-password') {
      setError('La contraseña debe tener al menos 6 caracteres.');
    } else if (code === 'auth/too-many-requests') {
      setError(
        'Firebase limitó temporalmente los intentos por demasiadas solicitudes seguidas. Espera unos minutos antes de reintentar con correo o ingresa directamente con Google.'
      );
    } else if (code === 'auth/popup-closed-by-user') {
      setError('Se cerró la ventana de inicio de sesión.');
    } else {
      setError(err instanceof Error ? err.message : 'No se pudo completar la operación.');
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setNeedsConsoleEmailEnable(false);
    setNeedsAuthorizedDomain(false);
    setLoading(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else if (mode === 'register') {
        if (!name.trim()) throw new Error('Ingresa tu nombre.');
        await registerWithEmail(name, email, password);
        setResendCooldown(60);
        setInfo('Cuenta creada. Te enviamos un enlace de verificación a tu correo.');
      } else {
        await resetPassword(email);
        setInfo('Enviamos un correo para restablecer tu contraseña.');
      }
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  const onGoogle = async () => {
    setError(null);
    setInfo(null);
    setNeedsConsoleEmailEnable(false);
    setNeedsAuthorizedDomain(false);
    setLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  // Email verification holding state for Email/Password accounts
  if (authUser && !isEmailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-sm">
          <div className="w-12 h-12 rounded-xl accent-bg text-white flex items-center justify-center mb-4">
            <Mail className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Verifica tu correo electrónico
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Para proteger el espacio familiar y cumplir con los controles de seguridad, confirma tu dirección{' '}
            <strong className="text-slate-900 dark:text-slate-200">{authUser.email}</strong> abriendo el enlace que enviamos a tu bandeja.
          </p>

          {info && (
            <div className="mt-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 p-3 text-xs text-teal-800 dark:text-teal-200">
              {info}
            </div>
          )}
          {error && (
            <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                setError(null);
                setInfo(null);
                try {
                  const ok = await reloadAuthUser();
                  if (!ok) setInfo('Aún figura pendiente. Abre el enlace en tu bandeja o espera unos segundos.');
                } catch (err) {
                  handleAuthError(err);
                } finally {
                  setLoading(false);
                }
              }}
              className="w-full min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Ya verifiqué, ingresar
            </button>
            <button
              type="button"
              disabled={loading || resendCooldown > 0}
              onClick={async () => {
                setError(null);
                setInfo(null);
                setLoading(true);
                try {
                  await resendVerification();
                  setResendCooldown(60);
                  setInfo('Correo de verificación reenviado. Revisa tu bandeja o carpeta de spam.');
                } catch (err) {
                  handleAuthError(err);
                } finally {
                  setLoading(false);
                }
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {resendCooldown > 0 ? `Reenviar disponible en ${resendCooldown}s` : 'Reenviar correo'}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onGoogle}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Continuar con Google sin esperar
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full min-h-[40px] text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
            >
              Cambiar de cuenta
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Architectural Visual Panel */}
      <div className="relative lg:col-span-6 min-h-[240px] lg:min-h-screen overflow-hidden bg-slate-900">
        <img
          src={HOME_BANNER_IMAGE}
          alt="Interior luminoso de hogar familiar moderno"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/30" />
        <div className="relative h-full flex flex-col justify-between p-6 sm:p-10 lg:p-14 text-white">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl accent-bg flex items-center justify-center">
                <Home className="w-5 h-5 text-white" />
              </div>
              <span className="text-lg font-bold tracking-tight">FAMILIA GPS · NexoHogar</span>
            </div>
            <PWAInstallButton />
          </div>

          <div className="max-w-lg mt-12 lg:mt-0">
            <p className="text-xs font-medium text-teal-300">
              Ubicación familiar privada en tiempo real
            </p>
            <h1 className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight leading-tight">
              Comparte tu ubicación voluntariamente con tu pareja e hijos en un único mapa.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed">
              Activa y detén tu GPS cuando quieras desde Android o iPhone, recibe avisos de llegada en zonas seguras y accede también a todas las herramientas del hogar.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-400" />
                Consentimiento expreso y privacidad total
              </span>
              <span aria-hidden="true">·</span>
              <span>Sin rastreo oculto</span>
              <span aria-hidden="true">·</span>
              <span>Instalable en Android e iPhone</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Crear cuenta
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'reset'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Recuperar
            </button>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'login' && 'Bienvenido de nuevo'}
            {mode === 'register' && 'Crea tu cuenta personal'}
            {mode === 'reset' && 'Recuperar contraseña'}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'login' && 'Accede a tu espacio familiar sincronizado.'}
            {mode === 'register' && 'Luego podrás crear una familia o unirte con un código de invitación.'}
            {mode === 'reset' && 'Recibirás un enlace seguro para restablecer tu acceso.'}
          </p>

          {error && (
            <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3.5 text-xs text-red-700 dark:text-red-300 space-y-2">
              <p>{error}</p>
              {needsConsoleEmailEnable && (
                <a
                  href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block font-semibold underline"
                >
                  Abrir proveedores de acceso en Firebase Console
                </a>
              )}
              {needsAuthorizedDomain && (
                <a
                  href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block font-semibold underline"
                >
                  Abrir dominios autorizados en Firebase Console
                </a>
              )}
            </div>
          )}

          {info && (
            <div className="mt-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 p-3.5 text-xs text-teal-800 dark:text-teal-200">
              {info}
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Laura Gómez"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              {mode === 'login' && (loading ? 'Ingresando...' : 'Ingresar con correo')}
              {mode === 'register' && (loading ? 'Creando cuenta...' : 'Registrar cuenta')}
              {mode === 'reset' && (loading ? 'Enviando...' : 'Enviar enlace de recuperación')}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-xs text-slate-400">o continúa con</span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onGoogle}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center justify-center gap-2.5 transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            Continuar con Google
          </button>
        </div>
      </div>
    </div>
  );
};
