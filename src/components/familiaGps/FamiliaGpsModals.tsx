import React, { useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  Camera,
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  GraduationCap,
  Home,
  Lock,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Ticket,
  Trash2,
  User,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  deleteField,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db, formatFirestoreErrorForUI } from '../../firebase';
import { useApp } from '../../context/AppContext';
import { useFamilyData } from '../../context/FamilyDataContext';
import type { MyLiveCoords, SafeZoneAlertEvent } from '../../hooks/useFamilyGeolocation';
import { parseLocationTimestampMs } from '../../hooks/useFamilyGeolocation';
import {
  AVATAR_PRESETS,
  ROLE_LABELS,
  type FamilyInvite,
  type FamilyLocation,
  type FamilyRole,
  type FamilySafeZone,
} from '../../types';

export type GpsModalType =
  | null
  | 'consent'
  | 'invites'
  | 'members'
  | 'zones'
  | 'profile'
  | 'privacy';

interface GpsModalShellProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}

const GpsModalShell: React.FC<GpsModalShellProps> = ({
  title,
  subtitle,
  icon,
  onClose,
  children,
}) => (
  <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4">
    <div className="fixed inset-0" onClick={onClose} />
    <div className="relative z-10 w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
      <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 mb-0.5 sm:hidden shrink-0" />
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          aria-label="Cerrar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-5">{children}</div>
    </div>
  </div>
);

export const LocationConsentModal: React.FC<{
  open: boolean;
  familyName: string;
  onAccept: () => Promise<void>;
  onClose: () => void;
}> = ({ open, familyName, onAccept, onClose }) => {
  const [busy, setBusy] = useState(false);
  if (!open) return null;

  return (
    <GpsModalShell
      title="Autorización de ubicación voluntaria"
      subtitle={`Grupo familiar: ${familyName}`}
      icon={<ShieldCheck className="w-5 h-5" />}
      onClose={onClose}
    >
      <div className="space-y-4 text-sm text-slate-700 dark:text-slate-200">
        <p className="leading-relaxed">
          Para compartir tu ubicación real con <strong>{familyName}</strong>, debes otorgar tu consentimiento expreso:
        </p>

        <div className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/30 p-4 space-y-2 text-xs text-teal-950 dark:text-teal-100">
          <p className="flex items-start gap-2">
            <Check className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <span>
              <strong>Solo mientras la app esté abierta:</strong> tu GPS se lee únicamente con la pantalla activa en primer plano. Nunca hacemos seguimiento oculto ni en segundo plano.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Check className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <span>
              <strong>Sin historial permanente:</strong> al tocar <em>Dejar de compartir</em>, eliminamos inmediatamente tus coordenadas activas de Firebase.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Check className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <span>
              <strong>Privacidad familiar estricta:</strong> únicamente integrantes verificados de tu grupo familiar pueden ver tu posición actual.
            </span>
          </p>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          El mapa utiliza Google Maps Platform y está sujeto a los{' '}
          <a
            href="https://maps.google.com/help/terms_maps/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-teal-600 dark:text-teal-400 underline"
          >
            Términos adicionales de Google Maps
          </a>{' '}
          y la{' '}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-teal-600 dark:text-teal-400 underline"
          >
            Política de privacidad de Google
          </a>
          . Puedes revocar este permiso en cualquier momento en Privacidad.
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onAccept();
              } finally {
                setBusy(false);
              }
            }}
            className="flex-1 min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4" />
            {busy ? 'Activando GPS...' : 'Acepto y comparto mi ubicación'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Ahora no
          </button>
        </div>
      </div>
    </GpsModalShell>
  );
};

export const GpsInvitesModal: React.FC<{
  onClose: () => void;
  onOpenOnboarding: () => void;
}> = ({ onClose, onOpenOnboarding }) => {
  const {
    activeFamily,
    isAdmin,
    createInvite,
    revokeInvite,
    deleteInvite,
  } = useApp();

  const [invites, setInvites] = useState<FamilyInvite[]>([]);
  const [assignedRole, setAssignedRole] = useState<Exclude<FamilyRole, 'primary_admin'>>('adult');
  const [customRoleName, setCustomRoleName] = useState('');
  const [expiryMode, setExpiryMode] = useState<'1h' | '24h' | '7d'>('24h');
  const [creating, setCreating] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!activeFamily?.id || !isAdmin) {
      setInvites([]);
      return;
    }
    const q = query(
      collection(db, 'invites'),
      where('familyId', '==', activeFamily.id),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        setInvites(snap.docs.map((d) => d.data() as FamilyInvite));
      },
      (err) => {
        console.warn('Invites listener:', err.message);
      }
    );
  }, [activeFamily?.id, isAdmin]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const code = await createInvite({
        assignedRole,
        customRoleName: customRoleName.trim() || undefined,
        maxUses: 1, // Single-use by design for maximum privacy
        expiresInDays: expiryMode === '7d' ? 7 : 1,
        expiresInHours: expiryMode === '1h' ? 1 : expiryMode === '24h' ? 24 : 168,
      });
      setFeedback(`Código privado de un solo uso generado: ${code}`);
      setCustomRoleName('');
    } catch (err) {
      setFeedback(formatFirestoreErrorForUI(err, 'No se pudo generar la invitación.'));
    } finally {
      setCreating(false);
    }
  };

  const copyShareUrl = async (code: string) => {
    const shareUrl = `${window.location.origin}/?invite=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      setFeedback(`Enlace: ${shareUrl}`);
    }
  };

  const nativeShare = async (code: string) => {
    const shareUrl = `${window.location.origin}/?invite=${encodeURIComponent(code)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Invitación a ${activeFamily?.name || 'FAMILIA GPS'}`,
          text: `Únete a nuestro grupo familiar privado en FAMILIA GPS con el código ${code} (válido para 1 uso).`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await copyShareUrl(code);
  };

  return (
    <GpsModalShell
      title="Invitaciones privadas"
      subtitle="Códigos privados de un solo uso y con vencimiento"
      icon={<Ticket className="w-5 h-5" />}
      onClose={onClose}
    >
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            ¿Recibiste un código para entrar a otra familia?
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenOnboarding();
            }}
            className="min-h-[36px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
          >
            Unirme con código / Crear familia
          </button>
        </div>

        {!isAdmin ? (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-800 dark:text-amber-200">
            Solo los administradores del grupo familiar pueden generar o administrar códigos de invitación privados.
          </div>
        ) : (
          <>
            <form onSubmit={handleGenerate} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Nuevo código de 1 solo uso
                </h3>
                <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                  1 uso · Vencimiento automático
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Rol al ingresar
                  </label>
                  <select
                    value={assignedRole}
                    onChange={(e) => setAssignedRole(e.target.value as Exclude<FamilyRole, 'primary_admin'>)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  >
                    <option value="adult">Adulto / Pareja</option>
                    <option value="child">Hijo / Hija</option>
                    <option value="secondary_admin">Administrador secundario</option>
                    <option value="custom">Rol personalizado</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Vencimiento
                  </label>
                  <select
                    value={expiryMode}
                    onChange={(e) => setExpiryMode(e.target.value as '1h' | '24h' | '7d')}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  >
                    <option value="1h">Expira en 1 hora</option>
                    <option value="24h">Expira en 24 horas</option>
                    <option value="7d">Expira en 7 días</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Parentesco / etiqueta (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={customRoleName}
                    onChange={(e) => setCustomRoleName(e.target.value)}
                    placeholder="Ej. Hijo, Pareja..."
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  />
                </div>
              </div>

              {feedback && (
                <p className="text-xs text-teal-700 dark:text-teal-300 font-medium">{feedback}</p>
              )}

              <button
                type="submit"
                disabled={creating}
                className="w-full min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                {creating ? 'Generando código...' : 'Generar código privado de un solo uso'}
              </button>
            </form>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Códigos generados ({invites.length})
              </h3>
              {invites.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Todavía no generaste invitaciones para esta familia.
                </p>
              ) : (
                invites.map((inv) => {
                  const expMs = parseLocationTimestampMs(inv.expiresAt);
                  const expired = expMs ? expMs < Date.now() : false;
                  const active = inv.status === 'active' && !expired && inv.usedCount < inv.maxUses;
                  return (
                    <div
                      key={inv.code}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                            {inv.code}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              active
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {active
                              ? 'Activo'
                              : expired
                              ? 'Vencido'
                              : inv.status === 'exhausted' || inv.usedCount >= inv.maxUses
                              ? 'Usado'
                              : 'Revocado'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {inv.customRoleName || ROLE_LABELS[inv.assignedRole]} · Usos: {inv.usedCount}/{inv.maxUses}
                          {expMs ? ` · Vence ${new Date(expMs).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {active && (
                          <>
                            <button
                              type="button"
                              onClick={() => copyShareUrl(inv.code)}
                              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              {copiedCode === inv.code ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedCode === inv.code ? 'Copiado' : 'Enlace'}
                            </button>
                            <button
                              type="button"
                              onClick={() => nativeShare(inv.code)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-teal-600 text-white text-xs font-medium inline-flex items-center gap-1"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              Enviar
                            </button>
                            <button
                              type="button"
                              onClick={() => void revokeInvite(inv.code)}
                              className="min-h-[34px] px-2.5 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-medium"
                            >
                              Revocar
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void deleteInvite(inv.code)}
                          className="min-h-[34px] px-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Eliminar invitación"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </GpsModalShell>
  );
};

export const GpsMembersModal: React.FC<{
  locations: FamilyLocation[];
  onClose: () => void;
}> = ({ locations, onClose }) => {
  const {
    authUser,
    activeFamily,
    members,
    isAdmin,
    isPrimaryAdmin,
    updateMemberPermissions,
    removeMember,
  } = useApp();
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const locByUid: Record<string, FamilyLocation> = {};
  locations.forEach((l) => {
    locByUid[l.uid] = l;
  });

  return (
    <GpsModalShell
      title="Integrantes de la familia"
      subtitle={`${activeFamily?.name || 'Familia'} · ${members.length} personas`}
      icon={<Users className="w-5 h-5" />}
      onClose={onClose}
    >
      <div className="space-y-3">
        {errMsg && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
            {errMsg}
          </div>
        )}

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Cada integrante decide libremente si autoriza o revoca el uso de su GPS. Los administradores gestionan membresías y accesos del grupo.
        </p>

        <div className="space-y-2.5">
          {members.map((m) => {
            const isSelf = m.uid === authUser?.uid;
            const liveLoc = locByUid[m.uid];
            const sharing = Boolean(liveLoc?.sharing);
            const canAdminManage = isAdmin && !isSelf && m.role !== 'primary_admin' && (isPrimaryAdmin || m.role !== 'secondary_admin');

            return (
              <div
                key={m.uid}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={m.photoURL || AVATAR_PRESETS[0]}
                    alt={m.displayName}
                    className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {m.displayName} {isSelf ? '(Vos)' : ''}
                      </p>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {m.customRoleName || ROLE_LABELS[m.role]}
                      </span>
                      {m.status === 'revoked' && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                          Suspendido
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={m.locationConsent ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400'}>
                        {m.locationConsent ? '✓ Consentimiento GPS otorgado' : 'Sin consentimiento GPS'}
                      </span>
                      <span>·</span>
                      <span className={sharing ? 'text-sky-600 dark:text-sky-400 font-semibold' : 'text-slate-500'}>
                        {sharing ? 'Compartiendo ahora' : m.locationStoppedAt ? 'Dejó de compartir' : 'Inactivo'}
                      </span>
                    </div>
                  </div>
                </div>

                {canAdminManage && (
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <select
                      disabled={busyUid === m.uid}
                      value={m.role}
                      onChange={async (e) => {
                        setBusyUid(m.uid);
                        setErrMsg(null);
                        try {
                          await updateMemberPermissions(m.uid, { role: e.target.value as FamilyRole });
                        } catch (err) {
                          setErrMsg(formatFirestoreErrorForUI(err, 'Error al actualizar rol.'));
                        } finally {
                          setBusyUid(null);
                        }
                      }}
                      className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                    >
                      <option value="secondary_admin">Admin secundario</option>
                      <option value="adult">Adulto / Pareja</option>
                      <option value="child">Hijo / Hija</option>
                      <option value="custom">Personalizado</option>
                    </select>

                    <button
                      type="button"
                      disabled={busyUid === m.uid}
                      onClick={async () => {
                        setBusyUid(m.uid);
                        setErrMsg(null);
                        try {
                          await updateMemberPermissions(m.uid, {
                            status: m.status === 'active' ? 'revoked' : 'active',
                          });
                        } catch (err) {
                          setErrMsg(formatFirestoreErrorForUI(err, 'Error al cambiar estado.'));
                        } finally {
                          setBusyUid(null);
                        }
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                      title={m.status === 'active' ? 'Suspender acceso' : 'Reactivar acceso'}
                    >
                      {m.status === 'active' ? <UserX className="w-3.5 h-3.5 text-amber-600" /> : <UserCheck className="w-3.5 h-3.5 text-emerald-600" />}
                      {m.status === 'active' ? 'Suspender' : 'Activar'}
                    </button>

                    <button
                      type="button"
                      disabled={busyUid === m.uid}
                      onClick={async () => {
                        setBusyUid(m.uid);
                        setErrMsg(null);
                        try {
                          await removeMember(m.uid);
                        } catch (err) {
                          setErrMsg(formatFirestoreErrorForUI(err, 'No se pudo quitar al integrante.'));
                        } finally {
                          setBusyUid(null);
                        }
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 text-xs font-medium inline-flex items-center gap-1 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      title="Quitar de la familia"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Quitar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </GpsModalShell>
  );
};

export const GpsSafeZonesModal: React.FC<{
  myCoords: MyLiveCoords | null;
  pickedCoords: { lat: number; lng: number } | null;
  safeZoneAlerts: SafeZoneAlertEvent[];
  onStartPickOnMap: () => void;
  onDismissAlert: (id: string) => void;
  onClose: () => void;
}> = ({
  myCoords,
  pickedCoords,
  safeZoneAlerts,
  onStartPickOnMap,
  onDismissAlert,
  onClose,
}) => {
  const { authUser, members, isAdmin } = useApp();
  const { safeZones, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const [name, setName] = useState('');
  const [zoneType, setZoneType] = useState<FamilySafeZone['zoneType']>('home');
  const [addressLabel, setAddressLabel] = useState('');
  const [latStr, setLatStr] = useState(pickedCoords ? String(pickedCoords.lat.toFixed(6)) : '');
  const [lngStr, setLngStr] = useState(pickedCoords ? String(pickedCoords.lng.toFixed(6)) : '');
  const [radiusMeters, setRadiusMeters] = useState(150);
  const [alertOnEnter, setAlertOnEnter] = useState(true);
  const [alertOnExit, setAlertOnExit] = useState(true);
  const [watchedUids, setWatchedUids] = useState<string[]>([]);
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [confirmDeleteZoneId, setConfirmDeleteZoneId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (pickedCoords) {
      setLatStr(pickedCoords.lat.toFixed(6));
      setLngStr(pickedCoords.lng.toFixed(6));
    }
  }, [pickedCoords]);

  const toggleWatchMember = (mUid: string) => {
    setWatchedUids((prev) =>
      prev.includes(mUid) ? prev.filter((id) => id !== mUid) : [...prev, mUid]
    );
  };

  const resetZoneForm = () => {
    setEditingZoneId(null);
    setName('');
    setZoneType('home');
    setAddressLabel('');
    setLatStr(pickedCoords ? pickedCoords.lat.toFixed(6) : '');
    setLngStr(pickedCoords ? pickedCoords.lng.toFixed(6) : '');
    setRadiusMeters(150);
    setAlertOnEnter(true);
    setAlertOnExit(true);
    setWatchedUids([]);
  };

  const startEditZone = (zone: FamilySafeZone) => {
    setEditingZoneId(zone.id);
    setName(zone.name);
    setZoneType(zone.zoneType);
    setAddressLabel(zone.addressLabel || '');
    setLatStr(zone.lat.toFixed(6));
    setLngStr(zone.lng.toFixed(6));
    setRadiusMeters(zone.radiusMeters || 150);
    setAlertOnEnter(zone.alertOnEnter);
    setAlertOnExit(zone.alertOnExit);
    setWatchedUids(Array.isArray(zone.watchedMemberUids) ? zone.watchedMemberUids : []);
    setMsg(null);
  };

  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setMsg('Ingresa o selecciona coordenadas reales válidas (usa tu GPS o toca un punto en el mapa).');
      return;
    }
    const cleanName = name.trim().slice(0, 80);
    if (!cleanName) return;
    const cleanAddress = addressLabel.trim().slice(0, 160);
    const cleanWatched = watchedUids.slice(0, 30);

    setSaving(true);
    try {
      if (editingZoneId) {
        await updateFamilyDoc('safeZones', editingZoneId, {
          name: cleanName,
          zoneType,
          addressLabel: cleanAddress ? cleanAddress : deleteField(),
          lat,
          lng,
          radiusMeters,
          alertOnEnter,
          alertOnExit,
          watchedMemberUids: cleanWatched,
        });
        resetZoneForm();
        setMsg('Zona segura actualizada.');
      } else {
        await createFamilyDoc(
          'safeZones',
          {
            name: cleanName,
            zoneType,
            ...(cleanAddress ? { addressLabel: cleanAddress } : {}),
            lat,
            lng,
            radiusMeters,
            alertOnEnter,
            alertOnExit,
            watchedMemberUids: cleanWatched,
            active: true,
          },
          'zone'
        );
        resetZoneForm();
        setMsg('Zona segura guardada. El radar de llegadas y salidas está activo mientras la app permanezca abierta.');
      }
    } catch (err) {
      setMsg(formatFirestoreErrorForUI(err, 'No se pudo guardar la zona segura.'));
    } finally {
      setSaving(false);
    }
  };

  const activeMembers = members.filter((m) => m.status === 'active');

  return (
    <GpsModalShell
      title="Zonas seguras y alertas"
      subtitle="Avisos de llegada o salida en domicilio, colegio y trabajo"
      icon={<Shield className="w-5 h-5" />}
      onClose={onClose}
    >
      <div className="space-y-5">
        {safeZoneAlerts.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              Alertas recientes en esta sesión ({safeZoneAlerts.length})
            </h3>
            {safeZoneAlerts.map((al) => (
              <div
                key={al.id}
                className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {al.eventType === 'enter'
                      ? `${al.memberName} llegó a ${al.zoneName}`
                      : `${al.memberName} salió de ${al.zoneName}`}
                  </p>
                  <p className="text-slate-500">
                    {new Date(al.occurredAtMs).toLocaleTimeString('es-AR')} · Distancia: {al.distanceMeters} m
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDismissAlert(al.id)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-white/60"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleCreateOrUpdate} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {editingZoneId ? 'Editar zona segura' : 'Crear nueva zona segura'}
            </h3>
            {editingZoneId && (
              <button
                type="button"
                onClick={resetZoneForm}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Cancelar
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nombre de la zona
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Casa, Colegio San Martín..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tipo de lugar
              </label>
              <select
                value={zoneType}
                onChange={(e) => setZoneType(e.target.value as FamilySafeZone['zoneType'])}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              >
                <option value="home">Domicilio / Casa</option>
                <option value="school">Colegio / Universidad</option>
                <option value="work">Trabajo</option>
                <option value="other">Otro lugar</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onStartPickOnMap}
              className="min-h-[38px] px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5" />
              Elegir punto tocando el mapa
            </button>
            <button
              type="button"
              disabled={!myCoords}
              onClick={() => {
                if (myCoords) {
                  setLatStr(myCoords.lat.toFixed(6));
                  setLngStr(myCoords.lng.toFixed(6));
                }
              }}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Crosshair className="w-3.5 h-3.5" />
              {myCoords ? 'Usar mi GPS actual' : 'Activa GPS para usar tu ubicación'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Latitud
              </label>
              <input
                type="number"
                step="any"
                required
                value={latStr}
                onChange={(e) => setLatStr(e.target.value)}
                placeholder="-34.603722"
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Longitud
              </label>
              <input
                type="number"
                step="any"
                required
                value={lngStr}
                onChange={(e) => setLngStr(e.target.value)}
                placeholder="-58.381592"
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Radio: {radiusMeters} m
              </label>
              <input
                type="range"
                min={50}
                max={2000}
                step={25}
                value={radiusMeters}
                onChange={(e) => setRadiusMeters(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Referencia / dirección (opcional)
            </label>
            <input
              type="text"
              maxLength={120}
              value={addressLabel}
              onChange={(e) => setAddressLabel(e.target.value)}
              placeholder="Ej. Av. Rivadavia 1200"
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={alertOnEnter}
                onChange={(e) => setAlertOnEnter(e.target.checked)}
                className="rounded accent-teal-600"
              />
              <span>Avisar al llegar</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={alertOnExit}
                onChange={(e) => setAlertOnExit(e.target.checked)}
                className="rounded accent-teal-600"
              />
              <span>Avisar al salir</span>
            </label>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Alertas individuales (sin selección = todos los integrantes):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {activeMembers.map((m) => {
                const selected = watchedUids.includes(m.uid);
                return (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => toggleWatchMember(m.uid)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-teal-600 border-teal-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.displayName}
                  </button>
                );
              })}
            </div>
          </div>

          {msg && (
            <p className="text-xs font-medium text-teal-700 dark:text-teal-300">{msg}</p>
          )}

          <div className="flex gap-2">
            {editingZoneId && (
              <button
                type="button"
                onClick={resetZoneForm}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {editingZoneId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {saving ? 'Guardando zona...' : editingZoneId ? 'Guardar cambios' : 'Guardar zona segura'}
            </button>
          </div>
        </form>

        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Zonas configuradas ({safeZones.length})
          </h3>
          {safeZones.length === 0 ? (
            <p className="text-xs text-slate-500 py-3 text-center">
              Aún no hay zonas seguras configuradas (casa, colegio o trabajo).
            </p>
          ) : (
            safeZones.map((zone) => {
              const Icon =
                zone.zoneType === 'home'
                  ? Home
                  : zone.zoneType === 'school'
                  ? GraduationCap
                  : zone.zoneType === 'work'
                  ? Briefcase
                  : Shield;
              const canDelete = isAdmin || zone.createdByUid === authUser?.uid;
              return (
                <div
                  key={zone.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{zone.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Radio {zone.radiusMeters} m · {zone.alertOnEnter ? 'Llegada' : ''} {zone.alertOnEnter && zone.alertOnExit ? 'y ' : ''}{zone.alertOnExit ? 'Salida' : ''}
                        {zone.watchedMemberUids.length > 0 ? ` · ${zone.watchedMemberUids.length} personas` : ' · Toda la familia'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void updateFamilyDoc('safeZones', zone.id, { active: !zone.active })}
                      className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold ${
                        zone.active
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {zone.active ? 'Activa' : 'Pausada'}
                    </button>
                    {canDelete && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditZone(zone)}
                          className="min-h-[32px] px-2 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                          title="Editar zona"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteZoneId === zone.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (editingZoneId === zone.id) resetZoneForm();
                              void deleteFamilyDoc('safeZones', zone.id);
                              setConfirmDeleteZoneId(null);
                            }}
                            className="min-h-[32px] px-2 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteZoneId(zone.id)}
                            className="min-h-[32px] px-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Eliminar zona"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </GpsModalShell>
  );
};

export const GpsProfileModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const {
    authUser,
    userProfile,
    privateInfo,
    currentMember,
    updateUserProfileData,
    updateUserPrivateData,
    resetPassword,
    logout,
  } = useApp();

  const [displayName, setDisplayName] = useState(
    currentMember?.displayName || userProfile?.displayName || ''
  );
  const [photoURL, setPhotoURL] = useState(
    currentMember?.photoURL || userProfile?.photoURL || AVATAR_PRESETS[0]
  );
  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [emergencyNotes, setEmergencyNotes] = useState(privateInfo?.emergencyNotes || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.max(64, Math.round(img.width * scale));
        canvas.height = Math.max(64, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPhotoURL(canvas.toDataURL('image/jpeg', 0.8));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateUserProfileData({
        displayName: displayName.trim().slice(0, 80),
        photoURL,
      });
      await updateUserPrivateData({
        phone: phone.trim().slice(0, 40),
        emergencyNotes: emergencyNotes.trim().slice(0, 300),
      });
      setFeedback('Perfil actualizado correctamente.');
    } catch (err) {
      setFeedback(formatFirestoreErrorForUI(err, 'No se pudo actualizar el perfil.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GpsModalShell
      title="Mi perfil"
      subtitle={authUser?.email || 'Cuenta personal'}
      icon={<User className="w-5 h-5" />}
      onClose={onClose}
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <img
            src={photoURL}
            alt="Foto de perfil"
            className="w-20 h-20 rounded-full object-cover border-2 border-teal-500 shrink-0"
          />
          <div className="space-y-2 text-center sm:text-left">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Camera className="w-4 h-4 text-teal-600" />
              Subir fotografía para el marcador
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
            <div className="flex flex-wrap justify-center sm:justify-start gap-1.5">
              {AVATAR_PRESETS.slice(0, 5).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPhotoURL(preset)}
                  className={`w-8 h-8 rounded-full overflow-hidden border-2 ${
                    photoURL === preset ? 'border-teal-600' : 'border-transparent'
                  }`}
                >
                  <img src={preset} alt="Avatar" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Nombre visible en el mapa
          </label>
          <input
            type="text"
            required
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Teléfono (privado)
            </label>
            <input
              type="tel"
              maxLength={40}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+54 9 ..."
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Nota de emergencia personal
            </label>
            <input
              type="text"
              maxLength={250}
              value={emergencyNotes}
              onChange={(e) => setEmergencyNotes(e.target.value)}
              placeholder="Ej. Grupo sanguíneo, contacto..."
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
          </div>
        </div>

        {feedback && (
          <p className="text-xs font-medium text-teal-700 dark:text-teal-300">{feedback}</p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold disabled:opacity-60"
        >
          {saving ? 'Guardando...' : 'Guardar cambios'}
        </button>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          {authUser?.email && (
            <button
              type="button"
              onClick={async () => {
                await resetPassword(authUser.email!);
                setFeedback('Enviamos un correo para cambiar tu contraseña.');
              }}
              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
            >
              Cambiar contraseña por correo
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[38px] px-3 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </button>
        </div>
      </form>
    </GpsModalShell>
  );
};

export const GpsPrivacyModal: React.FC<{
  hasConsent: boolean;
  isSharing: boolean;
  platform: 'android' | 'ios' | 'web';
  isSecureHttps: boolean;
  permissionState: 'granted' | 'prompt' | 'denied' | 'unknown';
  onRevokeAndStop: () => Promise<void>;
  onGrantConsent: () => Promise<void>;
  onStopNow: () => Promise<void>;
  onClose: () => void;
}> = ({
  hasConsent,
  isSharing,
  platform,
  isSecureHttps,
  permissionState,
  onRevokeAndStop,
  onGrantConsent,
  onStopNow,
  onClose,
}) => {
  const { currentMember, updateSelfLocationPrivacy } = useApp();
  const [busy, setBusy] = useState(false);
  const [notifState, setNotifState] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const alertsEnabled = currentMember?.locationAlertsEnabled !== false;

  return (
    <GpsModalShell
      title="Privacidad y seguridad GPS"
      subtitle="Control voluntario, HTTPS y cero seguimiento oculto"
      icon={<Lock className="w-5 h-5" />}
      onClose={onClose}
    >
      <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300">
        {/* Consent Control */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Autorización voluntaria de ubicación
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {hasConsent
                  ? 'Autorizaste compartir tu GPS cuando toques Compartir mi ubicación.'
                  : 'Actualmente no autorizaste el uso de tu ubicación GPS.'}
              </p>
            </div>
            <span
              className={`px-2 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                hasConsent
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {hasConsent ? 'Autorizado' : 'Revocado'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {hasConsent ? (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onRevokeAndStop();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5"
              >
                <ShieldAlert className="w-4 h-4" />
                Revocar permiso y borrar coordenadas
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onGrantConsent();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                Autorizar uso voluntario de GPS
              </button>
            )}

            {isSharing && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onStopNow()}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
              >
                Eliminar ubicación activa ahora
              </button>
            )}
          </div>
        </div>

        {/* Alerts Toggle */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Alertas de zonas seguras
              </h3>
              <p className="text-xs text-slate-500">
                Avisos en pantalla cuando un familiar entra o sale de una zona segura configurada.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void updateSelfLocationPrivacy({ locationAlertsEnabled: !alertsEnabled })}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold ${
                alertsEnabled
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {alertsEnabled ? 'Activadas' : 'Silenciadas'}
            </button>
          </div>

          {typeof Notification !== 'undefined' && notifState !== 'granted' && (
            <button
              type="button"
              onClick={async () => {
                const res = await Notification.requestPermission();
                setNotifState(res);
              }}
              className="min-h-[36px] px-3 rounded-xl border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 font-semibold inline-flex items-center gap-1.5"
            >
              <Bell className="w-3.5 h-3.5" />
              Permitir notificaciones del navegador ({notifState})
            </button>
          )}
        </div>

        {/* Technical & Multiplatform Disclosure */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <Smartphone className="w-4 h-4 text-teal-600" />
            <span>Compatibilidad Android / iPhone y garantías</span>
          </div>
          <ul className="space-y-1.5 list-disc list-inside text-slate-600 dark:text-slate-300">
            <li>
              Conexión cifrada HTTPS: <strong>{isSecureHttps ? 'Activa' : 'Requiere HTTPS'}</strong> · Estado navegador: <strong>{permissionState}</strong> · Dispositivo: <strong className="uppercase">{platform}</strong>.
            </li>
            <li>
              <strong>Android (Chrome):</strong> al tocar Compartir, acepta la solicitud de Ubicación precisa. Para instalarla, abre el menú ⋮ → <em>Instalar aplicación</em>.
            </li>
            <li>
              <strong>iPhone (Safari):</strong> iOS solicita permiso GPS por sesión o mediante <em>Ajustes → Privacidad → Localización → Safari ("Al usar la app")</em>. Instala como app desde <em>Compartir → Agregar a inicio</em>.
            </li>
            <li>
              <strong>Solo primer plano:</strong> cuando minimizas o cierras la app, la lectura GPS se detiene automáticamente. No existe seguimiento oculto ni almacenamiento de rutas históricas.
            </li>
          </ul>
          <p className="pt-1 text-[11px] text-slate-500 flex flex-wrap gap-3">
            <a
              href="https://maps.google.com/help/terms_maps/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-teal-600 hover:underline"
            >
              Términos de Google Maps <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-teal-600 hover:underline"
            >
              Política de privacidad de Google <ExternalLink className="w-3 h-3" />
            </a>
          </p>
        </div>
      </div>
    </GpsModalShell>
  );
};
