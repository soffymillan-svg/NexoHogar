import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Shield,
  Sliders,
  Ticket,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { useUiPreferences } from '../context/UiPreferencesContext';
import { compressAvatarForProfile, db, formatFirestoreErrorForUI } from '../firebase';
import {
  ALL_MODULES,
  AVATAR_PRESETS,
  ROLE_LABELS,
  type AccentColor,
  type CurrencyCode,
  type FamilyInvite,
  type FamilyMember,
  type FamilyRole,
  type ModuleKey,
  type PermissionLevel,
} from '../types';
import { FamilyOnboarding } from './FamilyOnboarding';

export const FamilySettingsModule: React.FC = () => {
  const {
    authUser,
    userProfile,
    privateInfo,
    memberships,
    activeFamily,
    members,
    isAdmin,
    isPrimaryAdmin,
    theme,
    accentColor,
    setTheme,
    setAccentColor,
    createInvite,
    revokeInvite,
    deleteInvite,
    updateMemberPermissions,
    removeMember,
    updateFamilySettings,
    updateUserProfileData,
    updateUserPrivateData,
    switchFamily,
    deleteFamily,
    resetPassword,
  } = useApp();
  const { setStudioOpen, updatePrefs } = useUiPreferences();
  const {
    transactions,
    financeAccounts,
    shoppingLists,
    shoppingItems,
    inventory,
    tasks,
    assets,
    repairs,
    vehicles,
    vehicleLogs,
    events,
    meals,
    healthRecords,
    pets,
    petLogs,
    documents,
    bills,
    utilityReadings,
    projects,
    educationItems,
    trips,
    contacts,
    loans,
    timeline,
    familyNotes,
    familyPolls,
    familyRewards,
    sharedExpenses,
    familyRoutines,
    growthRecords,
    familyLibrary,
    homeGuides,
    familyTurns,
  } = useFamilyData();

  const [invites, setInvites] = useState<FamilyInvite[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);

  // Member editing state (photo, name, role label)
  const [editingMemberUid, setEditingMemberUid] = useState<string | null>(null);
  const [memberEditName, setMemberEditName] = useState('');
  const [memberEditRoleLabel, setMemberEditRoleLabel] = useState('');
  const [memberEditPhoto, setMemberEditPhoto] = useState('');
  const [memberPhotoUploading, setMemberPhotoUploading] = useState(false);
  const [memberEditError, setMemberEditError] = useState<string | null>(null);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);

  // Invite creation state
  const [invRole, setInvRole] = useState<Exclude<FamilyRole, 'primary_admin'>>('adult');
  const [invCustomRole, setInvCustomRole] = useState('');
  const [invMaxUses, setInvMaxUses] = useState(1);
  const [invDays, setInvDays] = useState(7);
  const [creatingInv, setCreatingInv] = useState(false);

  // Profile edit state
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [photoURL, setPhotoURL] = useState(userProfile?.photoURL || AVATAR_PRESETS[0]);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [birthDate, setBirthDate] = useState(privateInfo?.birthDate || '');
  const [bloodType, setBloodType] = useState(privateInfo?.bloodType || '');
  const [allergies, setAllergies] = useState(privateInfo?.allergies || '');
  const [emergencyNotes, setEmergencyNotes] = useState(privateInfo?.emergencyNotes || '');
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [passwordResetNotice, setPasswordResetNotice] = useState<string | null>(null);

  // Family edit state
  const [famName, setFamName] = useState(activeFamily?.name || '');
  const [famCurrency, setFamCurrency] = useState<CurrencyCode>(activeFamily?.currency || 'ARS');
  const [famEmergencyInstructions, setFamEmergencyInstructions] = useState(activeFamily?.emergencyInstructions || '');
  const [famInsuranceSummary, setFamInsuranceSummary] = useState(activeFamily?.insuranceSummary || '');
  const [famDocsLocation, setFamDocsLocation] = useState(activeFamily?.documentsLocationNote || '');
  const [familySaved, setFamilySaved] = useState(false);

  // Delete family state
  const [showDeleteFamilyConfirm, setShowDeleteFamilyConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingFamily, setDeletingFamily] = useState(false);
  const [deleteFamilyError, setDeleteFamilyError] = useState<string | null>(null);

  // Backup inspector state
  const [backupPreview, setBackupPreview] = useState<{
    familyName: string;
    exportedAt: string;
    counts: { label: string; count: number }[];
  } | null>(null);
  const [backupInspectError, setBackupInspectError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(userProfile?.displayName || '');
    setPhotoURL(userProfile?.photoURL || AVATAR_PRESETS[0]);
  }, [userProfile]);

  useEffect(() => {
    setPhone(privateInfo?.phone || '');
    setBirthDate(privateInfo?.birthDate || '');
    setBloodType(privateInfo?.bloodType || '');
    setAllergies(privateInfo?.allergies || '');
    setEmergencyNotes(privateInfo?.emergencyNotes || '');
  }, [privateInfo]);

  useEffect(() => {
    setFamName(activeFamily?.name || '');
    setFamCurrency(activeFamily?.currency || 'ARS');
    setFamEmergencyInstructions(activeFamily?.emergencyInstructions || '');
    setFamInsuranceSummary(activeFamily?.insuranceSummary || '');
    setFamDocsLocation(activeFamily?.documentsLocationNote || '');
  }, [activeFamily]);

  // Listen to family invites if admin
  useEffect(() => {
    if (!activeFamily || !isAdmin) {
      setInvites([]);
      return;
    }
    const q = query(
      collection(db, 'invites'),
      where('familyId', '==', activeFamily.id),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setInvites(snap.docs.map((d) => d.data() as FamilyInvite));
      },
      () => setInvites([])
    );
    return unsub;
  }, [activeFamily?.id, isAdmin]);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInv(true);
    try {
      await createInvite({
        assignedRole: invRole,
        customRoleName: invRole === 'custom' ? invCustomRole : undefined,
        maxUses: invMaxUses,
        expiresInDays: invDays,
      });
      setInvCustomRole('');
    } finally {
      setCreatingInv(false);
    }
  };

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleToggleModule = async (modKey: ModuleKey) => {
    if (!activeFamily || !isAdmin) return;
    try {
      localStorage.setItem(`nh_v3_seeded_${activeFamily.id}`, '1');
    } catch {
      // ignore storage errors
    }
    const enabled = activeFamily.enabledModules.includes(modKey);
    const next = enabled
      ? activeFamily.enabledModules.filter((m) => m !== modKey)
      : [...activeFamily.enabledModules, modKey];
    await updateFamilySettings({ enabledModules: next });
  };

  const handleOwnPhotoUpload = async (file: File | null) => {
    if (!file) return;
    setPhotoError(null);
    setPhotoUploading(true);
    try {
      const compressed = await compressAvatarForProfile(file);
      setPhotoURL(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'No se pudo cargar la foto.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleMemberPhotoUpload = async (file: File | null) => {
    if (!file) return;
    setMemberEditError(null);
    setMemberPhotoUploading(true);
    try {
      const compressed = await compressAvatarForProfile(file);
      setMemberEditPhoto(compressed);
    } catch (err) {
      setMemberEditError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setMemberPhotoUploading(false);
    }
  };

  const openMemberEditor = (m: FamilyMember) => {
    setEditingMemberUid(m.uid);
    setMemberEditName(m.displayName || '');
    setMemberEditRoleLabel(m.customRoleName || '');
    setMemberEditPhoto(m.photoURL || AVATAR_PRESETS[0]);
    setMemberEditError(null);
  };

  const saveMemberEdit = async (memberUid: string) => {
    const cleanName = memberEditName.trim();
    if (!cleanName) {
      setMemberEditError('El nombre no puede quedar vacío.');
      return;
    }
    setMemberEditError(null);
    await updateMemberPermissions(memberUid, {
      displayName: cleanName.slice(0, 80),
      customRoleName: memberEditRoleLabel.trim().slice(0, 50),
      photoURL: memberEditPhoto || AVATAR_PRESETS[0],
    });
    if (memberUid === authUser?.uid) {
      await updateUserProfileData({
        displayName: cleanName.slice(0, 80),
        photoURL: memberEditPhoto || AVATAR_PRESETS[0],
      });
    }
    setEditingMemberUid(null);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSaving(true);
    try {
      await updateUserProfileData({
        displayName: displayName.trim().slice(0, 80),
        photoURL: photoURL || AVATAR_PRESETS[0],
      });
      await updateUserPrivateData({
        phone: phone.trim().slice(0, 40),
        birthDate: birthDate.trim().slice(0, 20),
        bloodType: bloodType.trim().slice(0, 16),
        allergies: allergies.trim().slice(0, 400),
        emergencyNotes: emergencyNotes.trim().slice(0, 600),
      });
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 3000);
    } catch (err) {
      setProfileError(formatFirestoreErrorForUI(err, 'No se pudieron guardar los cambios.'));
    } finally {
      setProfileSaving(false);
    }
  };

  const saveFamilyDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!famName.trim()) return;
    await updateFamilySettings({
      name: famName.trim().slice(0, 100),
      currency: famCurrency,
      emergencyInstructions: famEmergencyInstructions.trim().slice(0, 2000),
      insuranceSummary: famInsuranceSummary.trim().slice(0, 1200),
      documentsLocationNote: famDocsLocation.trim().slice(0, 600),
    });
    setFamilySaved(true);
    setTimeout(() => setFamilySaved(false), 3000);
  };

  const handleSendPasswordReset = async () => {
    if (!authUser?.email) return;
    setPasswordResetNotice(null);
    try {
      await resetPassword(authUser.email);
      setPasswordResetNotice(`Enviamos un correo a ${authUser.email} para cambiar tu contraseña.`);
    } catch (err) {
      setPasswordResetNotice(err instanceof Error ? err.message : 'No se pudo enviar el correo.');
    }
  };

  const handleDeleteFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily || !isPrimaryAdmin) return;
    if (deleteConfirmText.trim().toLowerCase() !== activeFamily.name.trim().toLowerCase()) {
      setDeleteFamilyError(`Escribe exactamente "${activeFamily.name}" para confirmar.`);
      return;
    }
    setDeleteFamilyError(null);
    setDeletingFamily(true);
    try {
      await deleteFamily(activeFamily.id);
      setShowDeleteFamilyConfirm(false);
      setDeleteConfirmText('');
    } catch (err) {
      setDeleteFamilyError(formatFirestoreErrorForUI(err, 'No se pudo eliminar el espacio familiar.'));
    } finally {
      setDeletingFamily(false);
    }
  };

  const applyPermissionPreset = (member: FamilyMember, level: PermissionLevel) => {
    const nextPerms: Partial<Record<ModuleKey, PermissionLevel>> = { ...member.permissions };
    ALL_MODULES.filter((mod) => mod.key !== 'cycle' && mod.key !== 'family_settings').forEach((mod) => {
      nextPerms[mod.key] = level;
    });
    updateMemberPermissions(member.uid, { permissions: nextPerms });
  };

  const handleInspectBackupFile = async (file: File | null) => {
    if (!file) return;
    setBackupInspectError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || parsed.app !== 'NexoHogar') {
        throw new Error('El archivo no corresponde a un respaldo válido de NexoHogar.');
      }
      const famObj = parsed.family as { name?: string } | undefined;
      const sections: [string, string][] = [
        ['finances', 'Movimientos'],
        ['accounts', 'Cuentas y metas'],
        ['shoppingItems', 'Compras'],
        ['inventory', 'Inventario'],
        ['tasks', 'Tareas'],
        ['vehicles', 'Vehículos'],
        ['bills', 'Facturas'],
        ['documents', 'Documentos'],
        ['contacts', 'Contactos'],
        ['events', 'Eventos'],
        ['familyNotes', 'Notas tablón'],
        ['sharedExpenses', 'Gastos compartidos'],
        ['familyRoutines', 'Rutinas'],
        ['growthRecords', 'Crecimiento'],
        ['familyLibrary', 'Ocio'],
        ['homeGuides', 'Guía hogar'],
        ['familyTurns', 'Turnos y ruleta'],
      ];
      const counts = sections.map(([key, label]) => ({
        label,
        count: Array.isArray(parsed[key]) ? (parsed[key] as unknown[]).length : 0,
      }));
      setBackupPreview({
        familyName: famObj?.name || 'Hogar',
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
        counts,
      });
    } catch (err) {
      setBackupPreview(null);
      setBackupInspectError(err instanceof Error ? err.message : 'No se pudo leer el respaldo JSON.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Familia, Permisos y Preferencias
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Administra cuentas, códigos de invitación, permisos por módulo, apariencia y espacios familiares.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && activeFamily && (
            <button
              type="button"
              onClick={() => {
                const payload = {
                  exportedAt: new Date().toISOString(),
                  app: 'NexoHogar',
                  family: activeFamily,
                  members: members.map((m) => ({ displayName: m.displayName, role: m.role, status: m.status })),
                  finances: transactions,
                  accounts: financeAccounts,
                  shoppingLists,
                  shoppingItems,
                  inventory,
                  tasks,
                  assets,
                  repairs,
                  vehicles,
                  vehicleLogs,
                  events,
                  meals,
                  healthRecords,
                  pets,
                  petLogs,
                  documents,
                  bills,
                  utilityReadings,
                  projects,
                  educationItems,
                  trips,
                  contacts,
                  loans,
                  timeline,
                  familyNotes,
                  familyPolls,
                  familyRewards,
                  sharedExpenses,
                  familyRoutines,
                  growthRecords,
                  familyLibrary,
                  homeGuides,
                  familyTurns,
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `nexohogar_respaldo_${activeFamily.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-4 h-4 accent-text" />
              Respaldo JSON
            </button>
          )}
          {isAdmin && activeFamily && (
            <label className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer">
              <Upload className="w-4 h-4 accent-text" />
              Verificar respaldo
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  void handleInspectBackupFile(e.target.files?.[0] || null);
                  e.target.value = '';
                }}
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => setShowOnboardingModal(true)}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Crear o unir otra familia
          </button>
        </div>
      </div>

      {backupInspectError && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{backupInspectError}</span>
          <button type="button" onClick={() => setBackupInspectError(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {backupPreview && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                Respaldo válido · {backupPreview.familyName}
              </p>
              {backupPreview.exportedAt && (
                <p className="text-[11px] text-slate-500">
                  Exportado el {new Date(backupPreview.exportedAt).toLocaleString('es-AR')}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setBackupPreview(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {backupPreview.counts.map((item) => (
              <div key={item.label} className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
                <p className="text-[11px] text-slate-500 truncate">{item.label}</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">{item.count}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Multi-family Switcher */}
      {memberships.length > 1 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-slate-500">Espacio activo:</span>
          {memberships.map((m) => (
            <button
              key={m.familyId}
              type="button"
              onClick={() => switchFamily(m.familyId)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                m.familyId === activeFamily?.id
                  ? 'accent-bg text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {m.familyName} ({ROLE_LABELS[m.role]})
            </button>
          ))}
        </div>
      )}

      {/* Personal Profile & Theme */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={saveProfile}
          className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Mi perfil, foto y datos privados</h2>

          {/* Photo preview + upload + presets */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <img
              src={photoURL || AVATAR_PRESETS[0]}
              alt={displayName || 'Foto de perfil'}
              className="w-20 h-20 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-white"
            />
            <div className="space-y-2.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3.5 py-2 min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                  {photoUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  Subir foto propia
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleOwnPhotoUpload(e.target.files?.[0] || null);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Camera className="w-3.5 h-3.5" />
                  Cámara
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    onChange={(e) => {
                      void handleOwnPhotoUpload(e.target.files?.[0] || null);
                      e.target.value = '';
                    }}
                  />
                </label>
                {!AVATAR_PRESETS.includes(photoURL) && (
                  <button
                    type="button"
                    onClick={() => setPhotoURL(AVATAR_PRESETS[0])}
                    className="px-3 py-2 min-h-[40px] rounded-xl text-xs text-slate-500 hover:text-rose-600"
                  >
                    Restablecer avatar
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-500">O elegir avatar:</span>
                {AVATAR_PRESETS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setPhotoURL(av)}
                    className={`w-9 h-9 rounded-full overflow-hidden border-2 transition-all ${
                      photoURL === av ? 'border-teal-600 scale-105' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={av} alt="Avatar" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>

              {photoError && <p className="text-xs text-rose-600">{photoError}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nombre visible</label>
              <input
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Correo de acceso (privado)</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  disabled
                  value={authUser?.email || ''}
                  className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-500"
                />
                {authUser?.email && (
                  <button
                    type="button"
                    onClick={() => void handleSendPasswordReset()}
                    className="px-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                    title="Enviar correo para cambiar contraseña"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Clave
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Teléfono (privado)</label>
              <input
                type="text"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+54 9 ..."
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha de nacimiento (privado)</label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Grupo sanguíneo (privado)</label>
              <input
                type="text"
                maxLength={16}
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}
                placeholder="Ej. O+"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Alergias (solo tú las ves)</label>
              <input
                type="text"
                maxLength={400}
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="Ej. Penicilina, frutos secos..."
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Notas médicas y emergencia personal (obra social, medicación habitual, contacto)</label>
            <textarea
              rows={2}
              maxLength={600}
              value={emergencyNotes}
              onChange={(e) => setEmergencyNotes(e.target.value)}
              placeholder="Ej. Obra social OSDE plan 210, credencial..., contacto de urgencia..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          {passwordResetNotice && (
            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-xl">
              {passwordResetNotice}
            </p>
          )}
          {profileError && <p className="text-xs text-rose-600">{profileError}</p>}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            {profileSaved ? (
              <span className="text-xs text-emerald-600 font-medium">✓ Foto y todos los datos personales guardados.</span>
            ) : (
              <span className="text-[11px] text-slate-400">Al guardar, tu foto y nombre se actualizan en tu familia.</span>
            )}
            <button
              type="submit"
              disabled={profileSaving || photoUploading}
              className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
            >
              {profileSaving ? 'Guardando...' : 'Guardar perfil completo'}
            </button>
          </div>
        </form>

        {/* Appearance & Family Identity */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Apariencia</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex-1 py-2.5 rounded-xl text-xs font-medium border ${
                  theme === 'light'
                    ? 'accent-bg text-white border-transparent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                Modo claro
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex-1 py-2.5 rounded-xl text-xs font-medium border ${
                  theme === 'dark'
                    ? 'accent-bg text-white border-transparent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                Modo oscuro
              </button>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-2">Color de acento</p>
              <div className="flex items-center gap-2.5">
                {([
                  { id: 'emerald', label: 'Esmeralda', hex: '#0d9488' },
                  { id: 'indigo', label: 'Índigo', hex: '#4f46e5' },
                  { id: 'amber', label: 'Ámbar', hex: '#d97706' },
                  { id: 'rose', label: 'Rosa', hex: '#e11d48' },
                  { id: 'slate', label: 'Grafito', hex: '#334155' },
                ] as { id: AccentColor; label: string; hex: string }[]).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      updatePrefs({ customAccentHex: null });
                      void setAccentColor(c.id);
                    }}
                    title={c.label}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      accentColor === c.id ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setStudioOpen(true)}
                className="w-full min-h-[42px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Sliders className="w-4 h-4" />
                Abrir Modo Edición Ultra (Letras, Diseño y Panel)
              </button>
            </div>
          </div>

          {isAdmin && activeFamily && (
            <form
              onSubmit={saveFamilyDetails}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Datos completos del hogar</h2>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Nombre de la familia u hogar</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={famName}
                  onChange={(e) => setFamName(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Moneda principal</label>
                <select
                  value={famCurrency}
                  onChange={(e) => setFamCurrency(e.target.value as CurrencyCode)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="ARS">ARS ($)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="MXN">MXN ($)</option>
                  <option value="COP">COP ($)</option>
                  <option value="CLP">CLP ($)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Instrucciones de emergencia del hogar</label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={famEmergencyInstructions}
                  onChange={(e) => setFamEmergencyInstructions(e.target.value)}
                  placeholder="Llaves de paso gas/agua, tablero eléctrico, punto de encuentro..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Resumen de seguros del hogar y salud</label>
                <textarea
                  rows={2}
                  maxLength={1200}
                  value={famInsuranceSummary}
                  onChange={(e) => setFamInsuranceSummary(e.target.value)}
                  placeholder="Pólizas de hogar, auto, cobertura médica familiar..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Ubicación física de documentos y llaves</label>
                <input
                  type="text"
                  maxLength={600}
                  value={famDocsLocation}
                  onChange={(e) => setFamDocsLocation(e.target.value)}
                  placeholder="Ej. Carpeta azul en escritorio, llave de repuesto..."
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>
              {familySaved && (
                <p className="text-xs text-emerald-600 font-medium">✓ Datos del hogar actualizados.</p>
              )}
              <button
                type="submit"
                className="w-full min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium"
              >
                Actualizar datos de familia
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Invitations (Admin) */}
      {isAdmin && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Ticket className="w-5 h-5 accent-text" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Códigos de invitación familiar
            </h2>
          </div>

          <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Rol asignado</label>
              <select
                value={invRole}
                onChange={(e) => setInvRole(e.target.value as typeof invRole)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="adult">Adulto</option>
                <option value="secondary_admin">Administrador secundario</option>
                <option value="child">Hijo / Hija</option>
                <option value="custom">Integrante personalizado</option>
              </select>
            </div>
            {invRole === 'custom' && (
              <div>
                <label className="block text-xs text-slate-500 mb-1">Nombre del rol</label>
                <input
                  type="text"
                  required
                  value={invCustomRole}
                  onChange={(e) => setInvCustomRole(e.target.value)}
                  placeholder="Ej. Abuela / Niñera"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
            )}
            <div>
              <label className="block text-xs text-slate-500 mb-1">Usos máximos</label>
              <input
                type="number"
                min={1}
                max={20}
                value={invMaxUses}
                onChange={(e) => setInvMaxUses(Number(e.target.value) || 1)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Vencimiento (días)</label>
              <input
                type="number"
                min={1}
                max={90}
                value={invDays}
                onChange={(e) => setInvDays(Number(e.target.value) || 7)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={creatingInv}
              className="min-h-[42px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-medium"
            >
              {creatingInv ? 'Generando...' : 'Generar código'}
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {invites.map((inv) => {
              const expDate = (inv.expiresAt as { toDate?: () => Date })?.toDate
                ? (inv.expiresAt as { toDate: () => Date }).toDate()
                : new Date();
              return (
                <div key={inv.code} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">{inv.code}</span>
                    <span className="ml-3 text-slate-500">
                      {inv.customRoleName || ROLE_LABELS[inv.assignedRole]} · Usos {inv.usedCount}/{inv.maxUses} · Vence {expDate.toLocaleDateString('es-AR')} · Estado: {inv.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(inv.code)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {copiedCode === inv.code ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode === inv.code ? 'Copiado' : 'Copiar'}
                    </button>
                    {inv.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => revokeInvite(inv.code)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                      >
                        Revocar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteInvite(inv.code)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="Eliminar código de invitación"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar
                    </button>
                  </div>
                </div>
              );
            })}
            {invites.length === 0 && (
              <p className="text-xs text-slate-500 py-2">Aún no generaste códigos de invitación.</p>
            )}
          </div>
        </div>
      )}

      {/* Members & Per-Module Permissions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 accent-text" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Integrantes y permisos por módulo
          </h2>
        </div>

        <div className="space-y-4">
          {members.map((m) => (
            <div key={m.uid} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={m.photoURL || AVATAR_PRESETS[0]}
                    alt={m.displayName}
                    className="w-11 h-11 rounded-full object-cover bg-slate-200 border border-slate-200 dark:border-slate-700"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{m.displayName}</p>
                    <p className="text-xs text-slate-500">
                      {m.customRoleName || ROLE_LABELS[m.role]} · {m.status === 'active' ? 'Activo' : 'Acceso revocado'}
                    </p>
                  </div>
                </div>

                {isAdmin && (m.role !== 'primary_admin' || isPrimaryAdmin || m.uid === authUser?.uid) && (
                  <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        editingMemberUid === m.uid ? setEditingMemberUid(null) : openMemberEditor(m)
                      }
                      className="flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      {editingMemberUid === m.uid ? 'Cerrar edición' : 'Editar datos y foto'}
                    </button>

                    {m.uid !== authUser?.uid && (m.role !== 'primary_admin' || isPrimaryAdmin) && (
                      <>
                        <select
                          value={m.role}
                          onChange={(e) =>
                            updateMemberPermissions(m.uid, { role: e.target.value as FamilyRole })
                          }
                          className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                        >
                          {isPrimaryAdmin && <option value="primary_admin">Administrador principal</option>}
                          <option value="secondary_admin">Administrador secundario</option>
                          <option value="adult">Adulto</option>
                          <option value="child">Hijo / Hija</option>
                          <option value="custom">Personalizado</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            updateMemberPermissions(m.uid, {
                              status: m.status === 'active' ? 'revoked' : 'active',
                            })
                          }
                          className={`flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium ${
                            m.status === 'active'
                              ? 'text-amber-600 border border-amber-200 dark:border-amber-900'
                              : 'text-emerald-600 border border-emerald-200 dark:border-emerald-900'
                          }`}
                        >
                          {m.status === 'active' ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          {m.status === 'active' ? 'Revocar' : 'Reactivar'}
                        </button>
                        {isPrimaryAdmin && (
                          confirmRemoveUid === m.uid ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await removeMember(m.uid);
                                  setConfirmRemoveUid(null);
                                }}
                                className="px-3 py-2 min-h-[38px] rounded-xl bg-rose-600 text-white text-xs font-medium hover:bg-rose-700"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveUid(null)}
                                className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveUid(m.uid)}
                              className="flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-xl text-rose-600 border border-rose-200 dark:border-rose-900 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              title="Eliminar integrante de la familia"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Eliminar
                            </button>
                          )
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {editingMemberUid === m.uid && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <img
                      src={memberEditPhoto || AVATAR_PRESETS[0]}
                      alt={memberEditName}
                      className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-white"
                    />
                    <div className="space-y-2 flex-1 min-w-[200px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                          {memberPhotoUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                          Subir foto
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              void handleMemberPhotoUpload(e.target.files?.[0] || null);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {AVATAR_PRESETS.map((av) => (
                          <button
                            key={av}
                            type="button"
                            onClick={() => setMemberEditPhoto(av)}
                            className={`w-7 h-7 rounded-full overflow-hidden border-2 ${
                              memberEditPhoto === av ? 'border-teal-600' : 'border-transparent opacity-70 hover:opacity-100'
                            }`}
                          >
                            <img src={av} alt="Preset" className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Nombre visible</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={memberEditName}
                        onChange={(e) => setMemberEditName(e.target.value)}
                        className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Etiqueta de rol (ej. Mamá, Papá, Hijo)</label>
                      <input
                        type="text"
                        maxLength={50}
                        value={memberEditRoleLabel}
                        onChange={(e) => setMemberEditRoleLabel(e.target.value)}
                        placeholder="Opcional"
                        className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                      />
                    </div>
                  </div>
                  {memberEditError && <p className="text-xs text-rose-600">{memberEditError}</p>}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMemberUid(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" /> Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void saveMemberEdit(m.uid)}
                      disabled={memberPhotoUploading}
                      className="px-3.5 py-1.5 rounded-lg accent-bg text-white text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Guardar integrante
                    </button>
                  </div>
                </div>
              )}

              {isAdmin && m.role !== 'primary_admin' && m.role !== 'secondary_admin' && (
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">Aplicar plantilla rápida:</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyPermissionPreset(m, 'view')}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Solo lectura
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPermissionPreset(m, 'edit')}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Editor estándar
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPermissionPreset(m, 'none')}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        Sin acceso
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {ALL_MODULES.filter((mod) => mod.key !== 'cycle' && mod.key !== 'family_settings').map((mod) => (
                    <div key={mod.key} className="text-xs">
                      <span className="block text-slate-600 dark:text-slate-400 truncate mb-0.5">{mod.label}</span>
                      <select
                        value={
                          m.permissions?.[mod.key] ??
                          ((mod.key === 'board' ||
                            mod.key === 'rewards' ||
                            mod.key === 'chat' ||
                            mod.key === 'routines' ||
                            mod.key === 'family_library' ||
                            mod.key === 'family_turns' ||
                            mod.key === 'family_memories') &&
                          (m.role === 'adult' || m.role === 'child')
                            ? 'edit'
                            : (mod.key === 'expenses_split' ||
                                mod.key === 'guest_guide' ||
                                mod.key === 'child_growth' ||
                                mod.key === 'price_compare' ||
                                mod.key === 'procedures') &&
                              m.role === 'adult'
                            ? 'edit'
                            : (mod.key === 'expenses_split' ||
                                mod.key === 'guest_guide' ||
                                mod.key === 'price_compare') &&
                              m.role === 'child'
                            ? 'view'
                            : 'none')
                        }
                        onChange={(e) => {
                          const nextPerms = { ...m.permissions, [mod.key]: e.target.value as PermissionLevel };
                          updateMemberPermissions(m.uid, { permissions: nextPerms });
                        }}
                        className="w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
                      >
                        <option value="none">Sin acceso</option>
                        <option value="view">Solo lectura</option>
                        <option value="edit">Editar</option>
                        <option value="admin">Control total</option>
                      </select>
                    </div>
                  ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Module Customization (Req 32) */}
      {isAdmin && activeFamily && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Personalización de módulos de la familia
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Activa o desactiva módulos para adaptar la plataforma a las necesidades reales de tu hogar.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ALL_MODULES.filter((m) => m.customizable).map((mod) => {
              const active = activeFamily.enabledModules.includes(mod.key);
              return (
                <label
                  key={mod.key}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">{mod.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{mod.description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => handleToggleModule(mod.key)}
                    className="mt-1 rounded"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Delete Family Danger Zone (Primary Admin only) */}
      {isPrimaryAdmin && activeFamily && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-rose-900 dark:text-rose-200">
                  Eliminar espacio familiar
                </h2>
                <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">
                  Elimina permanentemente la familia <strong>{activeFamily.name}</strong> junto con sus finanzas, compras, tareas, vehículos, documentos, mascotas y códigos de invitación.
                </p>
              </div>
            </div>
            {!showDeleteFamilyConfirm && (
              <button
                type="button"
                onClick={() => {
                  setShowDeleteFamilyConfirm(true);
                  setDeleteConfirmText('');
                  setDeleteFamilyError(null);
                }}
                className="w-full sm:w-auto justify-center px-4 py-2.5 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                Eliminar familia
              </button>
            )}
          </div>

          {showDeleteFamilyConfirm && (
            <form onSubmit={handleDeleteFamily} className="rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 p-4 space-y-3">
              <p className="text-xs text-slate-700 dark:text-slate-200">
                Esta acción no se puede deshacer. Para confirmar, escribe el nombre exacto de la familia:{' '}
                <strong className="font-mono text-rose-700 dark:text-rose-300">{activeFamily.name}</strong>
              </p>
              <input
                type="text"
                required
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={activeFamily.name}
                className="w-full min-h-[42px] rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              {deleteFamilyError && <p className="text-xs text-rose-600">{deleteFamilyError}</p>}
              <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingFamily}
                  onClick={() => {
                    setShowDeleteFamilyConfirm(false);
                    setDeleteConfirmText('');
                    setDeleteFamilyError(null);
                  }}
                  className="px-4 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={deletingFamily}
                  className="px-4 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {deletingFamily ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  {deletingFamily ? 'Eliminando...' : 'Confirmar borrado'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {showOnboardingModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-sm">
          <FamilyOnboarding onClose={() => setShowOnboardingModal(false)} />
        </div>
      )}
    </div>
  );
};
