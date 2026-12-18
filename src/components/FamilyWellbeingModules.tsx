import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  CheckCircle2,
  Coins,
  Handshake,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { formatFirestoreErrorForUI } from '../firebase';
import {
  formatMoney,
  todayISO,
  type FamilyAllowance,
  type FamilyMeeting,
} from '../types';

const FREQUENCY_LABELS: Record<FamilyAllowance['frequency'], string> = {
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
};

const MEETING_STATUS_LABELS: Record<FamilyMeeting['status'], string> = {
  pending: 'En agenda',
  agreed: 'Acordado',
  completed: 'Cumplido',
  archived: 'Archivado',
};

const MEETING_PRESETS: Array<{ label: string; kind: FamilyMeeting['kind']; title: string }> = [
  { label: 'Horarios de pantallas', kind: 'agreement', title: 'Reglas de uso de pantallas entre semana' },
  { label: 'Reparto semanal', kind: 'topic', title: 'Revisar tareas y turnos de la semana' },
  { label: 'Presupuesto del mes', kind: 'topic', title: 'Definir prioridades y gastos del mes' },
  { label: 'Salida familiar', kind: 'agreement', title: 'Elegir paseo o comida especial del domingo' },
];

export const FamilyAllowancesModule: React.FC = () => {
  const { activeFamily, members, canWrite } = useApp();
  const { familyAllowances, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('family_allowances');
  const currency = activeFamily?.currency ?? 'ARS';

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [quickAmount, setQuickAmount] = useState<Record<string, string>>({});
  const [quickReason, setQuickReason] = useState<Record<string, string>>({});
  const [editingMov, setEditingMov] = useState<{ allowanceId: string; index: number; text: string } | null>(null);
  const [confirmDeleteMovKey, setConfirmDeleteMovKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [memberName, setMemberName] = useState('');
  const [balance, setBalance] = useState('0');
  const [periodicAmount, setPeriodicAmount] = useState('');
  const [frequency, setFrequency] = useState<FamilyAllowance['frequency']>('weekly');
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [notes, setNotes] = useState('');

  const totals = useMemo(() => {
    const totalBalance = familyAllowances.reduce((acc, a) => acc + (Number(a.balance) || 0), 0);
    const totalGoals = familyAllowances.filter((a) => a.goalName && (a.goalTarget || 0) > 0).length;
    return { totalBalance, totalGoals };
  }, [familyAllowances]);

  const resetForm = () => {
    setEditingId(null);
    const firstChild = members.find((m) => m.role === 'child')?.displayName || members[0]?.displayName || '';
    setMemberName(firstChild);
    setBalance('0');
    setPeriodicAmount('');
    setFrequency('weekly');
    setGoalName('');
    setGoalTarget('');
    setNotes('');
    setErrorMsg(null);
  };

  const openEdit = (a: FamilyAllowance) => {
    setEditingId(a.id);
    setMemberName(a.memberName);
    setBalance(String(a.balance));
    setPeriodicAmount(String(a.periodicAmount));
    setFrequency(a.frequency);
    setGoalName(a.goalName || '');
    setGoalTarget(a.goalTarget ? String(a.goalTarget) : '');
    setNotes(a.notes || '');
    setShowForm(true);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) return;
    setErrorMsg(null);

    const cleanMember = memberName.trim().slice(0, 80);
    const balNum = Math.max(-100000000, Math.min(1000000000, Number(balance) || 0));
    const perNum = Math.max(0, Math.min(100000000, Number(periodicAmount) || 0));
    const cleanGoal = goalName.trim().slice(0, 100);
    const goalNum = goalTarget.trim() ? Math.max(0, Math.min(1000000000, Number(goalTarget) || 0)) : undefined;
    const cleanNotes = notes.trim().slice(0, 300);

    if (!cleanMember) {
      setErrorMsg('Indicá el integrante dueño de esta mesada.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateFamilyDoc('familyAllowances', editingId, {
          memberName: cleanMember,
          balance: balNum,
          periodicAmount: perNum,
          frequency,
          goalName: cleanGoal ? cleanGoal : deleteField(),
          goalTarget: goalNum !== undefined ? goalNum : deleteField(),
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'familyAllowances',
          {
            memberName: cleanMember,
            balance: balNum,
            periodicAmount: perNum,
            frequency,
            ...(cleanGoal ? { goalName: cleanGoal } : {}),
            ...(goalNum !== undefined ? { goalTarget: goalNum } : {}),
            recentMovements:
              balNum !== 0 ? [`${todayISO()} · Saldo inicial ${formatMoney(balNum, currency)}`.slice(0, 140)] : [],
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'alw'
        );
      }
      resetForm();
      setShowForm(false);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setSaving(false);
    }
  };

  const handleMovement = async (item: FamilyAllowance, sign: 1 | -1, overrideAmount?: number, defaultLabel?: string) => {
    if (!editable) return;
    setErrorMsg(null);
    const rawAmt = overrideAmount ?? Number(quickAmount[item.id]);
    if (!rawAmt || Number.isNaN(rawAmt) || rawAmt <= 0) {
      setErrorMsg('Ingresá un monto mayor a 0 para registrar el movimiento.');
      return;
    }
    const delta = sign * rawAmt;
    const nextBalance = Math.max(-100000000, Math.min(1000000000, (Number(item.balance) || 0) + delta));
    const reason = (quickReason[item.id] || defaultLabel || (sign > 0 ? 'Abono / Premio' : 'Gasto / Compra')).trim();
    const entry = `${todayISO()} · ${sign > 0 ? '+' : '-'}${formatMoney(rawAmt, currency)} · ${reason}`.slice(0, 140);
    const nextMovements = [...(item.recentMovements || []), entry].slice(-40);

    try {
      await updateFamilyDoc('familyAllowances', item.id, {
        balance: nextBalance,
        recentMovements: nextMovements,
      });
      setQuickAmount((prev) => ({ ...prev, [item.id]: '' }));
      setQuickReason((prev) => ({ ...prev, [item.id]: '' }));
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteFamilyDoc('familyAllowances', id);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  const handleSaveMovementEntry = async (item: FamilyAllowance, originalIndex: number, nextText: string) => {
    const clean = nextText.trim().slice(0, 140);
    if (!clean || !editable) return;
    const nextMovements = item.recentMovements.map((m, idx) => (idx === originalIndex ? clean : m));
    try {
      await updateFamilyDoc('familyAllowances', item.id, { recentMovements: nextMovements });
      setEditingMov(null);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo actualizar el movimiento.'));
    }
  };

  const handleDeleteMovementEntry = async (item: FamilyAllowance, originalIndex: number) => {
    if (!editable) return;
    const nextMovements = item.recentMovements.filter((_, idx) => idx !== originalIndex);
    try {
      await updateFamilyDoc('familyAllowances', item.id, { recentMovements: nextMovements });
      setConfirmDeleteMovKey(null);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo eliminar el movimiento.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Coins className="w-5 h-5 text-amber-500" />
            Mesadas y Ahorro Infantil
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Llevá el saldo de cada integrante, aboná mesadas o premios y acompañá sus metas de ahorro.
          </p>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) {
                setShowForm(false);
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-sm font-semibold shadow-sm self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            Nueva cuenta de mesada
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Cuentas activas</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {familyAllowances.length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Saldo total guardado</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {formatMoney(totals.totalBalance, currency)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Metas en progreso</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {totals.totalGoals}
          </p>
        </div>
      </div>

      {showForm && editable && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingId ? 'Editar cuenta de mesada' : 'Configurar cuenta de mesada'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Integrante</label>
              <input
                type="text"
                list="allowance-members-list"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                maxLength={80}
                placeholder="Nombre del hijo/a o integrante"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                required
              />
              <datalist id="allowance-members-list">
                {members.map((m) => (
                  <option key={m.uid} value={m.displayName} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Saldo actual ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Mesada periódica ({currency})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={periodicAmount}
                onChange={(e) => setPeriodicAmount(e.target.value)}
                placeholder="Ej: 5000"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Frecuencia</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as FamilyAllowance['frequency'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="weekly">Semanal</option>
                <option value="biweekly">Quincenal</option>
                <option value="monthly">Mensual</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Objetivo de ahorro (opcional)
              </label>
              <input
                type="text"
                value={goalName}
                onChange={(e) => setGoalName(e.target.value)}
                maxLength={100}
                placeholder="Ej: Bicicleta, Juego, Zapatillas"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Meta en {currency} (opcional)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder="Ej: 45000"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Acuerdo o notas (opcional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={300}
                placeholder="Ej: Se entrega los domingos si completó sus rutinas"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Crear cuenta'}
            </button>
          </div>
        </form>
      )}

      {familyAllowances.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <Coins className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Aún no creaste cuentas de mesada
          </p>
          <p className="text-xs text-slate-500">
            Creá una alcancía digital para cada chico o integrante con metas de ahorro y movimientos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {familyAllowances.map((item) => {
            const hasGoal = Boolean(item.goalName && item.goalTarget && item.goalTarget > 0);
            const goalPct = hasGoal && item.goalTarget ? Math.min(100, Math.max(0, Math.round((item.balance / item.goalTarget) * 100))) : 0;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{item.memberName}</h3>
                    <p className="text-xs text-slate-500">
                      Mesada {FREQUENCY_LABELS[item.frequency].toLowerCase()}:{' '}
                      <span className="font-mono font-semibold">{formatMoney(item.periodicAmount, currency)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatMoney(item.balance, currency)}
                    </span>
                    {editable && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                            >
                              Eliminar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {hasGoal && (
                  <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5" />
                        Meta: {item.goalName}
                      </span>
                      <span className="font-mono font-bold text-amber-800 dark:text-amber-300">
                        {goalPct}% ({formatMoney(item.goalTarget || 0, currency)})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-amber-200/70 dark:bg-amber-900/50 overflow-hidden">
                      <div className="h-full rounded-full bg-amber-500" style={{ width: `${goalPct}%` }} />
                    </div>
                  </div>
                )}

                {item.notes && <p className="text-xs text-slate-500">{item.notes}</p>}

                {editable && (
                  <div className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                    {item.periodicAmount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleMovement(item, 1, item.periodicAmount, `Mesada ${FREQUENCY_LABELS[item.frequency].toLowerCase()}`)}
                        className="w-full py-1.5 px-3 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 hover:bg-emerald-200 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        Entregar mesada ({formatMoney(item.periodicAmount, currency)})
                      </button>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        value={quickAmount[item.id] || ''}
                        onChange={(e) => setQuickAmount((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="Monto..."
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={quickReason[item.id] || ''}
                        onChange={(e) => setQuickReason((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="Motivo..."
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleMovement(item, 1)}
                        className="py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1"
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        Abonar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMovement(item, -1)}
                        className="py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1"
                      >
                        <ArrowDownCircle className="w-3.5 h-3.5" />
                        Registrar gasto
                      </button>
                    </div>
                  </div>
                )}

                {item.recentMovements.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Últimos movimientos</p>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {item.recentMovements
                        .map((text, idx) => ({ text, idx }))
                        .reverse()
                        .slice(0, 8)
                        .map(({ text, idx }) => {
                          const movKey = `${item.id}_mov_${idx}`;
                          const isEditingThis =
                            editingMov?.allowanceId === item.id && editingMov.index === idx;
                          return (
                            <div key={movKey} className="flex items-center justify-between gap-1.5 text-xs">
                              {isEditingThis ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    void handleSaveMovementEntry(item, idx, editingMov.text);
                                  }}
                                  className="flex items-center gap-1 w-full"
                                >
                                  <input
                                    type="text"
                                    autoFocus
                                    maxLength={140}
                                    value={editingMov.text}
                                    onChange={(e) =>
                                      setEditingMov((prev) => (prev ? { ...prev, text: e.target.value } : null))
                                    }
                                    className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                                  />
                                  <button
                                    type="submit"
                                    className="p-1 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                    title="Guardar"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingMov(null)}
                                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                                    title="Cancelar"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </form>
                              ) : (
                                <>
                                  <span className="text-slate-600 dark:text-slate-300 truncate">{text}</span>
                                  {editable && (
                                    <div className="flex items-center gap-0.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingMov({ allowanceId: item.id, index: idx, text })
                                        }
                                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                        title="Editar movimiento"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      {confirmDeleteMovKey === movKey ? (
                                        <button
                                          type="button"
                                          onClick={() => void handleDeleteMovementEntry(item, idx)}
                                          className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold"
                                        >
                                          Confirmar
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteMovKey(movKey)}
                                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600"
                                          title="Eliminar movimiento"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const FamilyMeetingsModule: React.FC = () => {
  const { currentMember, members, canWrite } = useApp();
  const { familyMeetings, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('family_meetings');
  const canSyncTasks = canWrite('chores');

  const [kindFilter, setKindFilter] = useState<'all' | 'topic' | 'agreement'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FamilyMeeting['status']>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [kind, setKind] = useState<FamilyMeeting['kind']>('topic');
  const [title, setTitle] = useState('');
  const [proposedBy, setProposedBy] = useState(currentMember?.displayName || '');
  const [responsibleName, setResponsibleName] = useState('');
  const [meetingDate, setMeetingDate] = useState(todayISO());
  const [status, setStatus] = useState<FamilyMeeting['status']>('pending');
  const [notes, setNotes] = useState('');

  const counts = useMemo(() => {
    const pending = familyMeetings.filter((m) => m.status === 'pending').length;
    const agreed = familyMeetings.filter((m) => m.status === 'agreed').length;
    const completed = familyMeetings.filter((m) => m.status === 'completed').length;
    return { pending, agreed, completed };
  }, [familyMeetings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return familyMeetings
      .filter((m) => {
        if (kindFilter !== 'all' && m.kind !== kindFilter) return false;
        if (statusFilter !== 'all' && m.status !== statusFilter) return false;
        if (q && !`${m.title} ${m.proposedBy} ${m.responsibleName || ''} ${m.notes || ''}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.meetingDate.localeCompare(a.meetingDate));
  }, [familyMeetings, kindFilter, statusFilter, search]);

  const resetForm = () => {
    setEditingId(null);
    setKind('topic');
    setTitle('');
    setProposedBy(currentMember?.displayName || members[0]?.displayName || 'Familia');
    setResponsibleName('');
    setMeetingDate(todayISO());
    setStatus('pending');
    setNotes('');
    setErrorMsg(null);
  };

  const openEdit = (m: FamilyMeeting) => {
    setEditingId(m.id);
    setKind(m.kind);
    setTitle(m.title);
    setProposedBy(m.proposedBy);
    setResponsibleName(m.responsibleName || '');
    setMeetingDate(m.meetingDate);
    setStatus(m.status);
    setNotes(m.notes || '');
    setShowForm(true);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) return;
    setErrorMsg(null);

    const cleanTitle = title.trim().slice(0, 140);
    const cleanProp = proposedBy.trim().slice(0, 80) || 'Familia';
    const cleanResp = responsibleName.trim().slice(0, 80);
    const cleanDate = meetingDate || todayISO();
    const cleanNotes = notes.trim().slice(0, 500);

    if (!cleanTitle) {
      setErrorMsg('Escribí el tema o acuerdo familiar.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateFamilyDoc('familyMeetings', editingId, {
          kind,
          title: cleanTitle,
          proposedBy: cleanProp,
          responsibleName: cleanResp ? cleanResp : deleteField(),
          meetingDate: cleanDate,
          status,
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'familyMeetings',
          {
            kind,
            title: cleanTitle,
            proposedBy: cleanProp,
            ...(cleanResp ? { responsibleName: cleanResp } : {}),
            meetingDate: cleanDate,
            status,
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'mt'
        );
      }
      resetForm();
      setShowForm(false);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (item: FamilyMeeting, nextStatus: FamilyMeeting['status']) => {
    if (!editable) return;
    setBusyId(item.id);
    try {
      await updateFamilyDoc('familyMeetings', item.id, {
        status: nextStatus,
        ...(nextStatus === 'agreed' && item.kind === 'topic' ? { kind: 'agreement' } : {}),
      });
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleConvertToTask = async (item: FamilyMeeting) => {
    if (!editable || !canSyncTasks || item.linkedTaskId) return;
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const taskId = await createFamilyDoc(
        'tasks',
        {
          area: 'home',
          title: item.title.slice(0, 140),
          category: 'Acuerdos familiares',
          assigneeName: (item.responsibleName || item.proposedBy || currentMember?.displayName || 'Familia').slice(0, 80),
          dueDate: item.meetingDate || todayISO(),
          frequency: 'once',
          estimatedMinutes: 30,
          priority: 'medium',
          status: 'pending',
          ...(item.notes ? { notes: item.notes.slice(0, 400) } : {}),
        },
        'tsk',
        {
          title: `Acuerdo convertido en tarea: ${item.title}`,
          module: 'Hogar',
        }
      );
      await updateFamilyDoc('familyMeetings', item.id, {
        linkedTaskId: taskId,
        kind: 'agreement',
        status: item.status === 'pending' ? 'agreed' : item.status,
      });
      setFeedbackMsg(`"${item.title}" se envió a Hogar y Limpieza como tarea asignada.`);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteFamilyDoc('familyMeetings', id);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorForUI(err, 'No se pudo completar la operación en la nube.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Handshake className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Reuniones y Acuerdos Familiares
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Proponé temas para la charla semanal, registrá acuerdos del hogar y convertilos en tareas con un clic.
          </p>
        </div>

        {editable && (
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) {
                setShowForm(false);
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-sm font-semibold shadow-sm self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            Proponer tema o acuerdo
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {feedbackMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{feedbackMsg}</span>
          <button type="button" onClick={() => setFeedbackMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Temas en agenda</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {counts.pending}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Acuerdos vigentes</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-1">
            {counts.agreed}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-medium text-slate-500">Compromisos cumplidos</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {counts.completed}
          </p>
        </div>
      </div>

      {showForm && editable && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingId ? 'Editar punto o acuerdo' : 'Nuevo tema o acuerdo familiar'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!editingId && (
            <div className="flex flex-wrap gap-1.5">
              {MEETING_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setKind(p.kind);
                    setTitle(p.title);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Sparkles className="w-3 h-3 text-emerald-500" />
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tipo</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as FamilyMeeting['kind'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="topic">Tema para conversar</option>
                <option value="agreement">Acuerdo aprobado</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Título del tema o acuerdo</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={140}
                placeholder="Ej: Organizar turnos para sacar la basura y pasear al perro"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Propuesto por</label>
              <select
                value={proposedBy}
                onChange={(e) => setProposedBy(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                {members.map((m) => (
                  <option key={m.uid} value={m.displayName}>
                    {m.displayName}
                  </option>
                ))}
                {!members.some((m) => m.displayName === proposedBy) && proposedBy && (
                  <option value={proposedBy}>{proposedBy}</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Responsable (opcional)</label>
              <select
                value={responsibleName}
                onChange={(e) => setResponsibleName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="">Toda la familia</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.displayName}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Fecha de reunión</label>
              <input
                type="date"
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as FamilyMeeting['status'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                {Object.entries(MEETING_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Conclusión o notas (opcional)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={500}
                placeholder="Qué se conversó o qué compromiso concreto asumió cada uno"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar tema, acuerdo o integrante..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'topic', 'agreement'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                kindFilter === k
                  ? 'accent-bg text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {k === 'all' ? 'Todo' : k === 'topic' ? 'Temas' : 'Acuerdos'}
            </button>
          ))}
          {(['all', 'pending', 'agreed', 'completed', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                statusFilter === st
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {st === 'all' ? 'Todos los estados' : MEETING_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <Handshake className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            No hay temas o acuerdos para mostrar
          </p>
          <p className="text-xs text-slate-500">
            Usá este espacio para alinear reglas del hogar, repartir responsabilidades y resolver pendientes en familia.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {item.kind === 'agreement' ? 'Acuerdo' : 'Tema'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                        item.status === 'completed'
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                          : item.status === 'agreed'
                          ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                          : item.status === 'pending'
                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {MEETING_STATUS_LABELS[item.status]}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{item.meetingDate}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{item.title}</h3>
                  <p className="text-xs text-slate-500">
                    Propuesto por <span className="font-semibold text-slate-700 dark:text-slate-300">{item.proposedBy}</span>
                    {item.responsibleName ? ` · Responsable: ${item.responsibleName}` : ''}
                  </p>
                  {item.notes && <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">{item.notes}</p>}
                </div>

                {editable && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {item.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleStatusChange(item, 'agreed')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold"
                      >
                        <Handshake className="w-3.5 h-3.5" />
                        Aprobar acuerdo
                      </button>
                    )}
                    {item.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleStatusChange(item, 'completed')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Cumplido
                      </button>
                    )}
                    {canSyncTasks && !item.linkedTaskId && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleConvertToTask(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        Enviar a Tareas del Hogar
                      </button>
                    )}
                    {item.linkedTaskId && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                        <Check className="w-3 h-3" /> En Tareas
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Editar"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                        >
                          Eliminar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
