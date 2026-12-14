import React, { useState } from 'react';
import { Home, LogOut, Ticket, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatFirestoreErrorForUI } from '../firebase';
import { ROLE_LABELS, type CurrencyCode, type FamilyInvite } from '../types';

export const FamilyOnboarding: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const { authUser, userProfile, createFamily, lookupInvite, joinFamilyWithInvite, logout } = useApp();
  const initialInviteFromUrl =
    typeof window !== 'undefined'
      ? (new URLSearchParams(window.location.search).get('invite') || '').trim().toUpperCase()
      : '';
  const [tab, setTab] = useState<'create' | 'join'>(initialInviteFromUrl ? 'join' : 'create');
  const [familyName, setFamilyName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('ARS');
  const [inviteCode, setInviteCode] = useState(initialInviteFromUrl);
  const [previewInvite, setPreviewInvite] = useState<FamilyInvite | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await createFamily(familyName, currency);
      onClose?.();
    } catch (err) {
      setError(formatFirestoreErrorForUI(err, 'No se pudo crear la familia.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyInvite = async () => {
    setError(null);
    setPreviewInvite(null);
    setLoading(true);
    try {
      const inv = await lookupInvite(inviteCode);
      if (!inv) {
        setError('No encontramos un código con ese formato.');
      } else if (inv.status !== 'active') {
        setError('Ese código fue revocado o ya agotó sus usos.');
      } else {
        setPreviewInvite(inv);
      }
    } catch (err) {
      setError(formatFirestoreErrorForUI(err, 'No se pudo validar el código.'));
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await joinFamilyWithInvite(inviteCode);
      onClose?.();
    } catch (err) {
      setError(formatFirestoreErrorForUI(err, 'No se pudo vincular tu cuenta a la familia.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium accent-text">
              Hola, {userProfile?.displayName || authUser?.email}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              Configura tu espacio familiar
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Crea un nuevo hogar como administrador principal o únete usando el código que te compartió tu familia.
            </p>
          </div>
          {!onClose ? (
            <button
              type="button"
              onClick={logout}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white px-3 py-2"
            >
              Cancelar
            </button>
          )}
        </div>

        <div className="mt-6 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setError(null);
            }}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-medium rounded-lg transition-colors ${
              tab === 'create'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Home className="w-4 h-4" />
            Crear nueva familia
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('join');
              setError(null);
            }}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-medium rounded-lg transition-colors ${
              tab === 'join'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Ticket className="w-4 h-4" />
            Tengo un código de invitación
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {tab === 'create' ? (
          <form onSubmit={handleCreate} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nombre de la familia u hogar
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                placeholder="Ej. Familia Verón Millán"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Moneda principal
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="ARS">Peso Argentino (ARS $)</option>
                <option value="USD">Dólar Estadounidense (USD $)</option>
                <option value="EUR">Euro (EUR €)</option>
                <option value="MXN">Peso Mexicano (MXN $)</option>
                <option value="COP">Peso Colombiano (COP $)</option>
                <option value="CLP">Peso Chileno (CLP $)</option>
              </select>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300">
              Al crear este espacio serás el <strong>Administrador principal</strong> y podrás generar códigos de invitación con vencimiento, límite de usos y permisos personalizados por módulo.
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-sm font-medium transition-colors disabled:opacity-60"
            >
              {loading ? 'Creando espacio...' : 'Crear espacio familiar'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Código de invitación
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="FAM-8K4X9P"
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <button
                  type="button"
                  onClick={handleVerifyInvite}
                  disabled={loading || inviteCode.trim().length < 6}
                  className="px-4 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Validar
                </button>
              </div>
            </div>

            {previewInvite && (
              <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 p-4 space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-teal-900 dark:text-teal-100">
                  <Users className="w-4 h-4" />
                  {previewInvite.familyName}
                </div>
                <p className="text-xs text-teal-800 dark:text-teal-300">
                  Rol asignado: {previewInvite.customRoleName || ROLE_LABELS[previewInvite.assignedRole]} · Usos: {previewInvite.usedCount}/{previewInvite.maxUses}
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || inviteCode.trim().length < 6}
              className="w-full min-h-[44px] rounded-xl accent-bg accent-bg-hover text-white text-sm font-medium transition-colors disabled:opacity-60"
            >
              {loading ? 'Vinculando cuenta...' : 'Unirme a esta familia'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
