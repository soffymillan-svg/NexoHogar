import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  CheckCircle2,
  Dices,
  History,
  Pencil,
  Plus,
  RefreshCw,
  SkipForward,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { todayISO, type FamilyTurnItem } from '../types';

const WHEEL_COLORS = [
  '#0d9488',
  '#4f46e5',
  '#d97706',
  '#e11d48',
  '#0284c7',
  '#7c3aed',
  '#16a34a',
  '#ea580c',
  '#db2777',
  '#0f766e',
];

const ROTATION_STARTERS = [
  { title: 'Sacar la basura', notes: 'Turnos iguales por noche' },
  { title: 'Pasear a la mascota', notes: 'Mañana y tarde rotativo' },
  { title: 'Elegir película del viernes', notes: 'Un integrante distinto cada semana' },
  { title: 'Lavar o guardar los platos', notes: 'Después de la cena' },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export const FamilyTurnsAndWheelModule: React.FC = () => {
  const { members, canWrite } = useApp();
  const { familyTurns, meals, familyLibrary, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('family_turns');

  const [tab, setTab] = useState<'rotations' | 'wheel'>('rotations');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeMemberNames = useMemo(
    () => members.filter((m) => m.status === 'active').map((m) => m.displayName),
    [members]
  );

  // Rotation Form State
  const [title, setTitle] = useState('');
  const [participantsText, setParticipantsText] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Decision Wheel State
  const [wheelOptions, setWheelOptions] = useState<string[]>(() =>
    activeMemberNames.length >= 2 ? activeMemberNames : ['Opción A', 'Opción B', 'Opción C', 'Opción D']
  );
  const [wheelInput, setWheelInput] = useState('');
  const [wheelPresetTitle, setWheelPresetTitle] = useState('Ruleta familiar rápida');
  const [wheelRotation, setWheelRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [wheelWinner, setWheelWinner] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);

  const rotations = useMemo(
    () => familyTurns.filter((t) => t.kind === 'rotation').sort((a, b) => a.title.localeCompare(b.title)),
    [familyTurns]
  );
  const wheelPresets = useMemo(
    () => familyTurns.filter((t) => t.kind === 'wheel_preset').sort((a, b) => a.title.localeCompare(b.title)),
    [familyTurns]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setParticipantsText(activeMemberNames.join(', '));
    setNotes('');
  };

  const openEdit = (item: FamilyTurnItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setParticipantsText(item.participants.join(', '));
    setNotes(item.notes || '');
    setShowForm(true);
  };

  const handleSaveRotation = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().slice(0, 120);
    const parsedParticipants = Array.from(
      new Set(
        participantsText
          .split(/[,;\n]/)
          .map((s) => s.trim().slice(0, 60))
          .filter(Boolean)
      )
    ).slice(0, 20);
    if (!cleanTitle || parsedParticipants.length === 0) return;
    setSaving(true);
    try {
      const cleanNotes = notes.trim().slice(0, 300);
      if (editingId) {
        const existing = familyTurns.find((t) => t.id === editingId);
        const nextCounts: Record<string, number> = {};
        parsedParticipants.forEach((p) => {
          nextCounts[p] = Number(existing?.counts?.[p] || 0);
        });
        await updateFamilyDoc('familyTurns', editingId, {
          title: cleanTitle,
          participants: parsedParticipants,
          currentIndex: (existing?.currentIndex || 0) % parsedParticipants.length,
          counts: nextCounts,
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
      } else {
        const initCounts: Record<string, number> = {};
        parsedParticipants.forEach((p) => {
          initCounts[p] = 0;
        });
        await createFamilyDoc(
          'familyTurns',
          {
            kind: 'rotation',
            title: cleanTitle,
            participants: parsedParticipants,
            currentIndex: 0,
            counts: initCounts,
            recentHistory: [],
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'turn'
        );
      }
      resetForm();
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateStarter = async (starter: (typeof ROTATION_STARTERS)[number]) => {
    const list = activeMemberNames.length > 0 ? activeMemberNames.slice(0, 20) : ['Integrante 1', 'Integrante 2'];
    const counts: Record<string, number> = {};
    list.forEach((p) => {
      counts[p] = 0;
    });
    await createFamilyDoc(
      'familyTurns',
      {
        kind: 'rotation',
        title: starter.title,
        participants: list,
        currentIndex: 0,
        counts,
        recentHistory: [],
        notes: starter.notes,
      },
      'turn'
    );
  };

  const handleCompleteTurn = async (item: FamilyTurnItem) => {
    if (!item.participants.length) return;
    const idx = item.currentIndex % item.participants.length;
    const currentPerson = item.participants[idx];
    const nextIndex = (idx + 1) % item.participants.length;
    const nextCounts = { ...(item.counts || {}) };
    nextCounts[currentPerson] = Number(nextCounts[currentPerson] || 0) + 1;
    const stamp = `${todayISO()} · ${currentPerson}`;
    const nextHistory = [stamp, ...(item.recentHistory || [])].slice(0, 25);
    await updateFamilyDoc('familyTurns', item.id, {
      currentIndex: nextIndex,
      counts: nextCounts,
      recentHistory: nextHistory,
      lastRotatedDate: todayISO(),
      lastResult: currentPerson,
    });
  };

  const handleSkipTurn = async (item: FamilyTurnItem) => {
    if (!item.participants.length) return;
    const idx = item.currentIndex % item.participants.length;
    const nextIndex = (idx + 1) % item.participants.length;
    await updateFamilyDoc('familyTurns', item.id, {
      currentIndex: nextIndex,
    });
  };

  const handleSpinWheel = () => {
    if (isSpinning || wheelOptions.length < 2) return;
    setIsSpinning(true);
    setWheelWinner(null);

    const n = wheelOptions.length;
    const sliceAngle = 360 / n;
    const winnerIndex = Math.floor(Math.random() * n);
    // Pointer is at top (0 deg). Center of slice i starts at i * sliceAngle + sliceAngle / 2.
    const targetMod = (360 - (winnerIndex * sliceAngle + sliceAngle / 2)) % 360;
    const currentMod = ((wheelRotation % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    const jitter = (Math.random() - 0.5) * Math.min(sliceAngle * 0.45, 16);
    const nextRotation = wheelRotation + 5 * 360 + delta + jitter;
    setWheelRotation(nextRotation);

    setTimeout(() => {
      const winner = wheelOptions[winnerIndex];
      setIsSpinning(false);
      setWheelWinner(winner);
      if (selectedPresetId && editable) {
        const preset = wheelPresets.find((p) => p.id === selectedPresetId);
        if (preset) {
          const nextCounts = { ...(preset.counts || {}) };
          nextCounts[winner] = Number(nextCounts[winner] || 0) + 1;
          const nextHist = [`${todayISO()} · ${winner}`, ...(preset.recentHistory || [])].slice(0, 25);
          void updateFamilyDoc('familyTurns', preset.id, {
            counts: nextCounts,
            recentHistory: nextHist,
            lastRotatedDate: todayISO(),
            lastResult: winner,
          });
        }
      }
    }, 3900);
  };

  const handleSaveWheelPreset = async () => {
    if (!editable || wheelOptions.length < 2) return;
    const cleanTitle = wheelPresetTitle.trim().slice(0, 120) || 'Ruleta familiar';
    const cleanOpts = wheelOptions.slice(0, 20);
    const counts: Record<string, number> = {};
    cleanOpts.forEach((o) => {
      counts[o] = 0;
    });
    const createdId = await createFamilyDoc(
      'familyTurns',
      {
        kind: 'wheel_preset',
        title: cleanTitle,
        participants: cleanOpts,
        currentIndex: 0,
        counts,
        recentHistory: [],
      },
      'wheel'
    );
    if (createdId) setSelectedPresetId(createdId);
  };

  const applyWheelSource = (source: 'members' | 'meals' | 'library') => {
    setSelectedPresetId(null);
    setWheelWinner(null);
    if (source === 'members') {
      const list = activeMemberNames.slice(0, 20);
      if (list.length >= 2) {
        setWheelOptions(list);
        setWheelPresetTitle('Integrantes de la familia');
      }
      return;
    }
    if (source === 'meals') {
      const titles = Array.from(new Set(meals.map((m) => m.title.trim()).filter(Boolean))).slice(0, 12);
      if (titles.length >= 2) {
        setWheelOptions(titles);
        setWheelPresetTitle('¿Qué comemos hoy?');
      } else {
        setWheelOptions(['Pasta casera', 'Milanesas', 'Tarta de verduras', 'Tacos', 'Sopa y ensalada', 'Pizza']);
        setWheelPresetTitle('Ideas de cena');
      }
      return;
    }
    if (source === 'library') {
      const pending = Array.from(
        new Set(familyLibrary.filter((i) => i.status === 'pending').map((i) => i.title.trim()).filter(Boolean))
      ).slice(0, 12);
      if (pending.length >= 2) {
        setWheelOptions(pending);
        setWheelPresetTitle('Ocio pendiente');
      } else {
        setWheelOptions(['Película en familia', 'Juego de mesa', 'Salida a caminar', 'Leer juntos']);
        setWheelPresetTitle('Plan familiar');
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <RefreshCw className="w-6 h-6 accent-text shrink-0" />
            Ruleta y Turnos Justos
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Turnos rotativos con contador equilibrado para tareas cotidianas y ruleta animada para decidir sin discusiones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setTab('rotations')}
              className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                tab === 'rotations' ? 'accent-bg text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Turnos ({rotations.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('wheel')}
              className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                tab === 'wheel' ? 'accent-bg text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Dices className="w-3.5 h-3.5" />
              Ruleta familiar
            </button>
          </div>

          {editable && tab === 'rotations' && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="min-h-[42px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Nuevo turno
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: ROTATIONS */}
      {tab === 'rotations' && (
        <div className="space-y-4">
          {editable && (
            <div className="ui-surface-card p-3.5 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Crear lista rotativa rápida con los integrantes de la familia
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ROTATION_STARTERS.map((st) => (
                  <button
                    key={st.title}
                    type="button"
                    onClick={() => void handleCreateStarter(st)}
                    className="px-2.5 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-slate-300 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3 accent-text" />
                    {st.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {showForm && editable && (
            <form onSubmit={handleSaveRotation} className="ui-surface-card ui-section-pad space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {editingId ? 'Editar turno rotativo' : 'Nuevo turno rotativo'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    resetForm();
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Nombre del turno *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej. Sacar la basura / Asiento delantero"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Nota breve</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Opcional"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Participantes en orden (separados por coma) *
                </label>
                <input
                  type="text"
                  required
                  value={participantsText}
                  onChange={(e) => setParticipantsText(e.target.value)}
                  placeholder="Ej. Ana, Mateo, Sofía"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    resetForm();
                  }}
                  className="px-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 min-h-[40px] rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar turno'}
                </button>
              </div>
            </form>
          )}

          {rotations.length === 0 ? (
            <div className="ui-surface-card p-8 text-center space-y-2">
              <RefreshCw className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Todavía no crearon colas de turnos
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Usa uno de los botones rápidos arriba para llevar un reparto justo de basura, paseos, cocina o elecciones.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rotations.map((rot) => {
                const len = Math.max(1, rot.participants.length);
                const curIdx = rot.currentIndex % len;
                const currentPerson = rot.participants[curIdx] || 'Sin asignar';
                const nextPerson = rot.participants[(curIdx + 1) % len] || '';
                const maxCount = Math.max(1, ...rot.participants.map((p) => Number(rot.counts?.[p] || 0)));

                return (
                  <div key={rot.id} className="ui-surface-card p-4 space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">{rot.title}</h3>
                        {rot.notes && <p className="text-xs text-slate-500 truncate">{rot.notes}</p>}
                      </div>
                      {editable && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEdit(rot)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            title="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === rot.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteFamilyDoc('familyTurns', rot.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-medium"
                              >
                                Borrar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 rounded-lg text-[11px] text-slate-500"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rot.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Current turn spotlight */}
                    <div className="rounded-xl accent-soft-bg border accent-border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wide accent-text">
                          Le toca ahora
                        </span>
                        <p className="text-lg font-bold text-slate-900 dark:text-white truncate">{currentPerson}</p>
                        {rot.participants.length > 1 && (
                          <p className="text-[11px] text-slate-500">Siguiente: {nextPerson}</p>
                        )}
                      </div>

                      {editable && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleCompleteTurn(rot)}
                            className="px-3 min-h-[38px] rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Hecho, avanzar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSkipTurn(rot)}
                            className="p-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                            title="Saltar turno sin sumar al contador"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Fairness Bars */}
                    <div className="space-y-1.5">
                      {rot.participants.map((p, idx) => {
                        const cnt = Number(rot.counts?.[p] || 0);
                        const pct = Math.round((cnt / maxCount) * 100);
                        const isCur = idx === curIdx;
                        return (
                          <div key={p} className="space-y-0.5">
                            <div className="flex items-center justify-between text-xs">
                              <span
                                className={`truncate ${
                                  isCur ? 'font-bold accent-text' : 'text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {isCur ? '▶ ' : ''}
                                {p}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">{cnt} veces</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div className="h-full accent-bg transition-all" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {rot.recentHistory && rot.recentHistory.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Últimos: {rot.recentHistory.slice(0, 3).join(' · ')}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERACTIVE SPINNING WHEEL */}
      {tab === 'wheel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Wheel Canvas */}
          <div className="lg:col-span-7 ui-surface-card p-5 flex flex-col items-center space-y-4">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wide accent-text">{wheelPresetTitle}</p>
              <p className="text-xs text-slate-500">{wheelOptions.length} opciones cargadas</p>
            </div>

            <div className="relative w-full max-w-[330px] aspect-square flex items-center justify-center">
              {/* Top Pointer */}
              <div
                className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-slate-900 dark:border-t-white drop-shadow"
                aria-hidden="true"
              />

              <svg
                viewBox="0 0 300 300"
                className="w-full h-full drop-shadow-md select-none"
                style={{
                  transform: `rotate(${wheelRotation}deg)`,
                  transition: isSpinning ? 'transform 3.8s cubic-bezier(0.15, 0.85, 0.25, 1)' : 'none',
                }}
              >
                {wheelOptions.map((opt, idx) => {
                  const n = wheelOptions.length;
                  const slice = 360 / n;
                  const start = idx * slice;
                  const end = start + slice;
                  const mid = start + slice / 2;
                  const color = WHEEL_COLORS[idx % WHEEL_COLORS.length];
                  const labelPos = polarToCartesian(150, 150, 96, mid);
                  return (
                    <g key={`${opt}-${idx}`}>
                      <path
                        d={describeSlice(150, 150, 144, start, end)}
                        fill={color}
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                      <text
                        x={labelPos.x}
                        y={labelPos.y}
                        fill="#ffffff"
                        fontSize={n > 10 ? '9.5' : n > 6 ? '11' : '12.5'}
                        fontWeight="700"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${mid - 90}, ${labelPos.x}, ${labelPos.y})`}
                      >
                        {opt.length > 14 ? `${opt.slice(0, 13)}…` : opt}
                      </text>
                    </g>
                  );
                })}
                <circle cx="150" cy="150" r="22" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
              </svg>
            </div>

            {wheelWinner && (
              <div className="w-full rounded-xl accent-soft-bg border accent-border px-4 py-3 text-center space-y-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide accent-text flex items-center justify-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  Resultado elegido
                </p>
                <p className="text-lg font-bold text-slate-900 dark:text-white">{wheelWinner}</p>
              </div>
            )}

            <button
              type="button"
              disabled={isSpinning || wheelOptions.length < 2}
              onClick={handleSpinWheel}
              className="w-full sm:w-auto px-8 min-h-[46px] rounded-xl accent-bg accent-bg-hover text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
            >
              <Dices className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} />
              {isSpinning ? 'Girando...' : 'Girar ruleta'}
            </button>
          </div>

          {/* Wheel Options Editor & Presets */}
          <div className="lg:col-span-5 space-y-4">
            <div className="ui-surface-card p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Cargar opciones desde la familia
              </h3>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyWheelSource('members')}
                  className="px-3 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Integrantes
                </button>
                <button
                  type="button"
                  onClick={() => applyWheelSource('meals')}
                  className="px-3 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Comidas / Menú
                </button>
                <button
                  type="button"
                  onClick={() => applyWheelSource('library')}
                  className="px-3 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Películas / Juegos
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <label className="block text-xs text-slate-500">Título de esta ruleta</label>
                <input
                  type="text"
                  maxLength={120}
                  value={wheelPresetTitle}
                  onChange={(e) => setWheelPresetTitle(e.target.value)}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={wheelInput}
                  onChange={(e) => setWheelInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const clean = wheelInput.trim();
                      if (clean && wheelOptions.length < 20) {
                        setWheelOptions((prev) => [...prev, clean]);
                        setWheelInput('');
                      }
                    }
                  }}
                  placeholder="Agregar opción a la ruleta..."
                  className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = wheelInput.trim();
                    if (clean && wheelOptions.length < 20) {
                      setWheelOptions((prev) => [...prev, clean]);
                      setWheelInput('');
                    }
                  }}
                  className="px-3 min-h-[38px] rounded-xl accent-bg text-white text-xs font-semibold"
                >
                  Añadir
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pt-1">
                {wheelOptions.map((opt, idx) => (
                  <span
                    key={`${opt}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: WHEEL_COLORS[idx % WHEEL_COLORS.length] }}
                    />
                    <span className="truncate max-w-[140px]">{opt}</span>
                    {wheelOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setWheelOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label={`Quitar ${opt}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {editable && (
                <button
                  type="button"
                  onClick={() => void handleSaveWheelPreset()}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Guardar ruleta en la familia
                </button>
              )}
            </div>

            {wheelPresets.length > 0 && (
              <div className="ui-surface-card p-4 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Ruletas guardadas ({wheelPresets.length})
                </h3>
                <div className="space-y-2">
                  {wheelPresets.map((preset) => (
                    <div
                      key={preset.id}
                      className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                        selectedPresetId === preset.id
                          ? 'accent-border accent-soft-bg'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPresetId(preset.id);
                          setWheelPresetTitle(preset.title);
                          setWheelOptions(preset.participants.length >= 2 ? preset.participants : ['A', 'B']);
                          setWheelWinner(preset.lastResult || null);
                        }}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{preset.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {preset.participants.length} opciones
                          {preset.lastResult ? ` · Último: ${preset.lastResult}` : ''}
                        </p>
                      </button>
                      {editable && (
                        <button
                          type="button"
                          onClick={() => void deleteFamilyDoc('familyTurns', preset.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 shrink-0"
                          title="Eliminar ruleta"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
