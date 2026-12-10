import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Heart,
  Lock,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  StickyNote,
  Trash2,
  Trophy,
  Unlock,
  Vote,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  AVATAR_PRESETS,
  formatMoney,
  type FamilyNote,
  type FamilyPoll,
  type FamilyRewardItem,
  type HouseholdTask,
} from '../types';
import { AttachmentField, AttachmentPreviewButton } from './AttachmentField';

const NOTE_CATEGORY_LABELS: Record<FamilyNote['category'], string> = {
  wifi_claves: 'Wi-Fi y Claves',
  acuerdo: 'Acuerdo familiar',
  regla: 'Regla de convivencia',
  aviso: 'Aviso importante',
  recado: 'Recado / Nota',
};

const NOTE_COLOR_CLASSES: Record<FamilyNote['color'], string> = {
  amber: 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/20',
  teal: 'border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/20',
  indigo: 'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/20',
  rose: 'border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/20',
  slate: 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900',
};

export function taskPointsValue(t: Pick<HouseholdTask, 'priority' | 'estimatedMinutes'>): number {
  const base = t.priority === 'high' ? 25 : t.priority === 'medium' ? 15 : 10;
  const durationBonus = t.estimatedMinutes >= 45 ? 5 : 0;
  return base + durationBonus;
}

export const FamilyBoardModule: React.FC = () => {
  const { authUser, currentMember, members, isAdmin, canWrite } = useApp();
  const { familyNotes, familyPolls, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('board');
  const uid = authUser?.uid || '';
  const [tab, setTab] = useState<'notes' | 'polls'>('notes');
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | FamilyNote['category']>('all');
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);

  // Note Form
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteCategory, setNoteCategory] = useState<FamilyNote['category']>('aviso');
  const [noteColor, setNoteColor] = useState<FamilyNote['color']>('amber');
  const [notePinned, setNotePinned] = useState(true);
  const [noteAttachmentId, setNoteAttachmentId] = useState<string | undefined>(undefined);
  const [savingNote, setSavingNote] = useState(false);

  // Poll Form
  const [showPollForm, setShowPollForm] = useState(false);
  const [editingPollId, setEditingPollId] = useState<string | null>(null);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollClosesAt, setPollClosesAt] = useState('');
  const [savingPoll, setSavingPoll] = useState(false);

  const memberNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    members.forEach((m) => map.set(m.uid, m.displayName));
    return map;
  }, [members]);

  const filteredNotes = useMemo(() => {
    return familyNotes
      .filter((n) => (filterCategory === 'all' ? true : n.category === filterCategory))
      .filter((n) =>
        search.trim()
          ? `${n.title} ${n.content} ${n.authorName}`.toLowerCase().includes(search.toLowerCase())
          : true
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [familyNotes, filterCategory, search]);

  const sortedPolls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...familyPolls]
      .filter((p) => !q || `${p.question} ${p.options.join(' ')} ${p.authorName}`.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
        return b.question.localeCompare(a.question);
      });
  }, [familyPolls, search]);

  const resetNoteForm = () => {
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteContent('');
    setNoteCategory('aviso');
    setNoteColor('amber');
    setNotePinned(true);
    setNoteAttachmentId(undefined);
    setShowNoteForm(false);
  };

  const startEditNote = (note: FamilyNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteCategory(note.category);
    setNoteColor(note.color);
    setNotePinned(note.pinned);
    setNoteAttachmentId(note.attachmentId);
    setShowNoteForm(true);
    setTab('notes');
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    setSavingNote(true);
    try {
      if (editingNoteId) {
        await updateFamilyDoc('familyNotes', editingNoteId, {
          title: noteTitle.trim().slice(0, 120),
          content: noteContent.trim().slice(0, 1500),
          category: noteCategory,
          color: noteColor,
          pinned: notePinned,
          attachmentId: noteAttachmentId ? noteAttachmentId : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'familyNotes',
          {
            title: noteTitle.trim().slice(0, 120),
            content: noteContent.trim().slice(0, 1500),
            category: noteCategory,
            color: noteColor,
            pinned: notePinned,
            authorName: (currentMember?.displayName || 'Integrante').slice(0, 80),
            ...(noteAttachmentId ? { attachmentId: noteAttachmentId } : {}),
          },
          'not',
          { title: `Nota en tablón: ${noteTitle.trim()}`, module: 'Tablón' }
        );
      }
      resetNoteForm();
    } finally {
      setSavingNote(false);
    }
  };

  const resetPollForm = () => {
    setEditingPollId(null);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollClosesAt('');
    setShowPollForm(false);
  };

  const startEditPoll = (poll: FamilyPoll) => {
    setEditingPollId(poll.id);
    setPollQuestion(poll.question);
    setPollOptions(poll.options.length >= 2 ? [...poll.options] : ['', '']);
    setPollClosesAt(poll.closesAt || '');
    setShowPollForm(true);
    setTab('polls');
  };

  const handleSavePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOptions = pollOptions.map((o) => o.trim().slice(0, 100)).filter(Boolean).slice(0, 6);
    if (!pollQuestion.trim() || cleanOptions.length < 2) return;
    setSavingPoll(true);
    try {
      if (editingPollId) {
        await updateFamilyDoc('familyPolls', editingPollId, {
          question: pollQuestion.trim().slice(0, 200),
          options: cleanOptions,
          closesAt: pollClosesAt.trim() ? pollClosesAt.trim().slice(0, 20) : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'familyPolls',
          {
            question: pollQuestion.trim().slice(0, 200),
            options: cleanOptions,
            votes: {},
            status: 'open',
            ...(pollClosesAt.trim() ? { closesAt: pollClosesAt.trim().slice(0, 20) } : {}),
            authorName: (currentMember?.displayName || 'Integrante').slice(0, 80),
          },
          'pol',
          { title: `Nueva votación: ${pollQuestion.trim()}`, module: 'Tablón' }
        );
      }
      resetPollForm();
    } finally {
      setSavingPoll(false);
    }
  };

  const handleVote = async (poll: FamilyPoll, optionIndex: number) => {
    if (!uid || poll.status !== 'open') return;
    const nextVotes = { ...(poll.votes || {}) };
    if (nextVotes[uid] === optionIndex) {
      delete nextVotes[uid];
    } else {
      nextVotes[uid] = optionIndex;
    }
    await updateFamilyDoc('familyPolls', poll.id, { votes: nextVotes });
  };

  const addQuickWifiTemplate = () => {
    setEditingNoteId(null);
    setNoteTitle('Wi-Fi y Claves del Hogar');
    setNoteContent('Red Wi-Fi: MiCasa\nContraseña: \nCódigo alarma: ');
    setNoteCategory('wifi_claves');
    setNoteColor('indigo');
    setNotePinned(true);
    setShowNoteForm(true);
    setTab('notes');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Tablón Familiar, Acuerdos y Votaciones
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Pizarra compartida en la nube para claves Wi-Fi, reglas de convivencia, recados y encuestas en tiempo real.
          </p>
        </div>

        {editable && (
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={addQuickWifiTemplate}
              className="flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <StickyNote className="w-3.5 h-3.5 accent-text" />
              Plantilla Wi-Fi
            </button>
            <button
              type="button"
              onClick={() => {
                resetNoteForm();
                setShowNoteForm(true);
                setTab('notes');
              }}
              className="flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[40px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nueva nota
            </button>
            <button
              type="button"
              onClick={() => {
                resetPollForm();
                setShowPollForm(true);
                setTab('polls');
              }}
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Vote className="w-3.5 h-3.5 accent-text" />
              Nueva encuesta
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/60 dark:bg-slate-800/80 rounded-xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setTab('notes')}
          className={`flex-1 sm:flex-initial px-4 py-2 min-h-[40px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
            tab === 'notes'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <StickyNote className="w-3.5 h-3.5" />
          Notas y Acuerdos ({familyNotes.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('polls')}
          className={`flex-1 sm:flex-initial px-4 py-2 min-h-[40px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
            tab === 'polls'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          Encuestas ({familyPolls.filter((p) => p.status === 'open').length} activas)
        </button>
      </div>

      {/* NOTE FORM */}
      {showNoteForm && editable && tab === 'notes' && (
        <form
          onSubmit={handleSaveNote}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingNoteId ? 'Editar nota del tablón' : 'Publicar nota, clave o acuerdo familiar'}
            </h2>
            <button
              type="button"
              onClick={resetNoteForm}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-xs text-slate-500 mb-1">Título</label>
              <input
                type="text"
                required
                maxLength={120}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Ej. Clave Wi-Fi / Regla de cocina"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Categoría</label>
              <select
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value as FamilyNote['category'])}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Object.entries(NOTE_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Color de tarjeta</label>
              <select
                value={noteColor}
                onChange={(e) => setNoteColor(e.target.value as FamilyNote['color'])}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="amber">Ámbar (Post-it)</option>
                <option value="teal">Esmeralda</option>
                <option value="indigo">Índigo</option>
                <option value="rose">Rosa (Urgente)</option>
                <option value="slate">Neutro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Contenido</label>
            <textarea
              rows={3}
              required
              maxLength={1500}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Escribe instrucciones, claves, acuerdos o recados para toda la familia..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notePinned}
                  onChange={(e) => setNotePinned(e.target.checked)}
                  className="rounded"
                />
                Fijar arriba y destacar en Panel Principal
              </label>
              <AttachmentField
                attachmentId={noteAttachmentId}
                onChange={setNoteAttachmentId}
                label="Adjuntar archivo / foto"
                compact
              />
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={resetNoteForm}
                className="px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingNote}
                className="px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingNote ? 'Guardando...' : editingNoteId ? 'Guardar cambios' : 'Publicar nota'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* POLL FORM */}
      {showPollForm && editable && tab === 'polls' && (
        <form
          onSubmit={handleSavePoll}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingPollId ? 'Editar encuesta familiar' : 'Nueva votación en tiempo real'}
            </h2>
            <button
              type="button"
              onClick={resetPollForm}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Pregunta o tema a decidir</label>
              <input
                type="text"
                required
                maxLength={200}
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Ej. ¿Qué cenamos el viernes? o ¿A dónde vamos de paseo?"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha límite (opcional)</label>
              <input
                type="date"
                value={pollClosesAt}
                onChange={(e) => setPollClosesAt(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Opciones (mín. 2, máx. 6)
              </label>
              {pollOptions.length < 6 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((prev) => [...prev, ''])}
                  className="text-xs font-medium accent-text hover:underline"
                >
                  + Agregar opción
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    required={idx < 2}
                    maxLength={100}
                    value={opt}
                    onChange={(e) =>
                      setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder={`Opción ${idx + 1}`}
                    className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                      title="Quitar opción"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetPollForm}
              className="px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingPoll}
              className="px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingPoll ? 'Guardando...' : editingPollId ? 'Guardar cambios' : 'Abrir votación'}
            </button>
          </div>
        </form>
      )}

      {/* TAB: NOTES */}
      {tab === 'notes' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:flex sm:items-center gap-2.5">
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as typeof filterCategory)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
            >
              <option value="all">Todas las categorías</option>
              {Object.entries(NOTE_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nota, clave Wi-Fi, regla..."
              className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
            />
          </div>

          {filteredNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
              <StickyNote className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Aún no hay notas en el tablón familiar
              </p>
              <p className="text-xs text-slate-500">
                Guarda aquí la clave del Wi-Fi, códigos de acceso, horarios de basura o acuerdos del hogar.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredNotes.map((note) => {
                const canModify = editable && (isAdmin || note.createdByUid === uid);
                return (
                  <article
                    key={note.id}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-shadow hover:shadow-sm ${
                      NOTE_COLOR_CLASSES[note.color] || NOTE_COLOR_CLASSES.slate
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300">
                            {note.pinned && <Pin className="w-2.5 h-2.5 accent-text" />}
                            {NOTE_CATEGORY_LABELS[note.category]}
                          </span>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1.5">
                            {note.title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(note.content);
                            setCopiedNoteId(note.id);
                            setTimeout(() => setCopiedNoteId(null), 1800);
                          }}
                          className="p-2 min-w-[34px] min-h-[34px] rounded-lg bg-white/70 dark:bg-slate-900/70 text-slate-500 hover:text-slate-800 dark:hover:text-white shrink-0"
                          title="Copiar contenido"
                        >
                          {copiedNoteId === note.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                        {note.content}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/5 dark:border-white/10 text-[11px] text-slate-500">
                      <span>Por {note.authorName}</span>
                      <div className="flex items-center gap-1 ml-auto">
                        {note.attachmentId && (
                          <AttachmentPreviewButton
                            attachmentId={note.attachmentId}
                            label="Adjunto"
                            title={note.title}
                            compact
                          />
                        )}
                        {editable && (
                          <button
                            type="button"
                            onClick={() => updateFamilyDoc('familyNotes', note.id, { pinned: !note.pinned })}
                            className="p-1.5 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800 text-slate-500"
                            title={note.pinned ? 'Desfijar' : 'Fijar arriba'}
                          >
                            {note.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        {editable && (
                          <button
                            type="button"
                            onClick={() => startEditNote(note)}
                            className="p-1.5 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800 text-slate-500 hover:text-teal-600"
                            title="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canModify && (
                          <button
                            type="button"
                            onClick={() => {
                              if (editingNoteId === note.id) resetNoteForm();
                              deleteFamilyDoc('familyNotes', note.id);
                            }}
                            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: POLLS */}
      {tab === 'polls' && (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar encuesta o tema..."
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 text-xs"
            />
          </div>
          {sortedPolls.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
              <Vote className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No hay votaciones familiares activas
              </p>
              <p className="text-xs text-slate-500">
                Crea una encuesta rápida para decidir comidas, paseos, películas o compras del hogar.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {sortedPolls.map((poll) => {
                const votesMap = poll.votes || {};
                const voteEntries = Object.entries(votesMap);
                const totalVotes = voteEntries.length;
                const myChoice = uid in votesMap ? votesMap[uid] : null;
                const canControl = editable && (isAdmin || poll.createdByUid === uid);

                return (
                  <div
                    key={poll.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                              poll.status === 'open'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {poll.status === 'open' ? 'Votación abierta' : 'Cerrada'}
                          </span>
                          {poll.closesAt && (
                            <span className="text-[11px] text-slate-400 font-mono">Hasta {poll.closesAt}</span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{poll.question}</h3>
                        <p className="text-[11px] text-slate-500">
                          Por {poll.authorName} · {totalVotes} {totalVotes === 1 ? 'voto' : 'votos'}
                        </p>
                      </div>

                      {canControl && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateFamilyDoc('familyPolls', poll.id, {
                                status: poll.status === 'open' ? 'closed' : 'open',
                              })
                            }
                            className="p-2 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title={poll.status === 'open' ? 'Cerrar votación' : 'Reabrir votación'}
                          >
                            {poll.status === 'open' ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditPoll(poll)}
                            className="p-2 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Editar"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteFamilyDoc('familyPolls', poll.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Eliminar"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      {poll.options.map((opt, idx) => {
                        const votersForOpt = voteEntries
                          .filter(([, choice]) => choice === idx)
                          .map(([voterUid]) => memberNameByUid.get(voterUid) || 'Integrante');
                        const pct = totalVotes > 0 ? Math.round((votersForOpt.length / totalVotes) * 100) : 0;
                        const selected = myChoice === idx;

                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={poll.status !== 'open'}
                            onClick={() => handleVote(poll, idx)}
                            className={`w-full text-left rounded-xl border p-3 transition-all relative overflow-hidden ${
                              selected
                                ? 'border-teal-500 ring-1 ring-teal-500/30'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            } ${poll.status !== 'open' ? 'cursor-default' : 'cursor-pointer'}`}
                          >
                            <div
                              className={`absolute inset-y-0 left-0 transition-all ${
                                selected ? 'bg-teal-500/15 dark:bg-teal-500/20' : 'bg-slate-100 dark:bg-slate-800/60'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                            <div className="relative flex items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                                {selected && <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                                {opt}
                              </span>
                              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                                {votersForOpt.length} ({pct}%)
                              </span>
                            </div>
                            {votersForOpt.length > 0 && (
                              <p className="relative text-[10px] text-slate-500 mt-1 truncate">
                                Votaron: {votersForOpt.join(', ')}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const REWARD_PRESETS = [
  { title: 'Elegir película del fin de semana', points: 40, desc: 'Control total del cine en casa el viernes o sábado.' },
  { title: 'Día libre de lavar los platos', points: 60, desc: 'Se transfiere el turno a otro integrante.' },
  { title: 'Salida por helado o merienda', points: 80, desc: 'Postre o merienda especial elegida por el ganador.' },
  { title: 'Mesada / Bono extra semanal', points: 120, desc: 'Premio económico acordado por esfuerzo en el hogar.' },
];

export const RewardsAndWishlistModule: React.FC = () => {
  const { authUser, activeFamily, members, currentMember, isAdmin, canWrite } = useApp();
  const { tasks, familyRewards, shoppingLists, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('rewards');
  const uid = authUser?.uid || '';
  const currency = activeFamily?.currency ?? 'ARS';
  const [tab, setTab] = useState<'ranking' | 'rewards' | 'wishlist'>('ranking');
  const [rewardStatusFilter, setRewardStatusFilter] = useState<'all' | 'available' | 'claimed' | 'delivered'>('all');
  const [rewardFeedback, setRewardFeedback] = useState<string | null>(null);

  // Forms
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formKind, setFormKind] = useState<FamilyRewardItem['kind']>('reward');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pointsCost, setPointsCost] = useState('50');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [targetMemberName, setTargetMemberName] = useState(currentMember?.displayName || '');
  const [linkOrStore, setLinkOrStore] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const activeMembers = useMemo(() => members.filter((m) => m.status === 'active'), [members]);

  const memberScoreboard = useMemo(() => {
    return activeMembers
      .map((m) => {
        const completedTasks = tasks.filter(
          (t) =>
            t.status === 'completed' &&
            (t.completedBy === m.displayName || (!t.completedBy && t.assigneeName === m.displayName))
        );
        const taskPoints = completedTasks.reduce((sum, t) => sum + taskPointsValue(t), 0);
        const bonusPoints = familyRewards
          .filter((r) => r.kind === 'bonus' && r.targetMemberName === m.displayName)
          .reduce((sum, r) => sum + (r.pointsCost || 0), 0);
        const spentPoints = familyRewards
          .filter(
            (r) =>
              r.kind === 'reward' &&
              r.status !== 'available' &&
              (r.claimedByUid === m.uid || r.claimedByName === m.displayName)
          )
          .reduce((sum, r) => sum + (r.pointsCost || 0), 0);
        const totalEarned = taskPoints + bonusPoints;
        const availablePoints = Math.max(0, totalEarned - spentPoints);
        return {
          member: m,
          completedCount: completedTasks.length,
          taskPoints,
          bonusPoints,
          spentPoints,
          totalEarned,
          availablePoints,
        };
      })
      .sort((a, b) => b.totalEarned - a.totalEarned);
  }, [activeMembers, tasks, familyRewards]);

  const myScore = memberScoreboard.find((s) => s.member.uid === uid)?.availablePoints ?? 0;

  const rewardItems = useMemo(
    () =>
      familyRewards
        .filter((r) => r.kind === 'reward')
        .filter((r) => rewardStatusFilter === 'all' || r.status === rewardStatusFilter),
    [familyRewards, rewardStatusFilter]
  );
  const bonusItems = useMemo(
    () => familyRewards.filter((r) => r.kind === 'bonus'),
    [familyRewards]
  );
  const wishlistItems = useMemo(
    () => familyRewards.filter((r) => r.kind === 'wishlist'),
    [familyRewards]
  );

  const sendWishToShopping = async (item: FamilyRewardItem) => {
    let listId = shoppingLists[0]?.id;
    if (!listId) {
      listId = await createFamilyDoc(
        'shoppingLists',
        { name: 'Regalos y Compras', scope: 'shared', isFrequent: false },
        'lst'
      );
    }
    await createFamilyDoc(
      'shoppingItems',
      {
        listId,
        name: `${item.title}${item.targetMemberName ? ` (${item.targetMemberName})` : ''}`.slice(0, 120),
        quantity: '1 unid.',
        estimatedPrice: item.estimatedPrice || 0,
        category: 'Hogar',
        checked: false,
      },
      'itm'
    );
    setRewardFeedback(`"${item.title}" enviado a la lista de compras.`);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setPointsCost('50');
    setEstimatedPrice('');
    setTargetMemberName(currentMember?.displayName || activeMembers[0]?.displayName || '');
    setLinkOrStore('');
    setAttachmentId(undefined);
    setShowForm(false);
  };

  const openNewForm = (kind: FamilyRewardItem['kind']) => {
    resetForm();
    setFormKind(kind);
    setTargetMemberName(currentMember?.displayName || activeMembers[0]?.displayName || '');
    setPointsCost(kind === 'bonus' ? '25' : kind === 'reward' ? '50' : '0');
    setShowForm(true);
  };

  const startEdit = (item: FamilyRewardItem) => {
    setEditingId(item.id);
    setFormKind(item.kind);
    setTitle(item.title);
    setDescription(item.description || '');
    setPointsCost(String(item.pointsCost ?? 0));
    setEstimatedPrice(item.estimatedPrice ? String(item.estimatedPrice) : '');
    setTargetMemberName(item.targetMemberName || '');
    setLinkOrStore(item.linkOrStore || '');
    setAttachmentId(item.attachmentId);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const pts = Math.max(0, Number(pointsCost) || 0);
      const est = Number(estimatedPrice);
      const payload: Record<string, unknown> = {
        kind: formKind,
        title: title.trim().slice(0, 140),
        pointsCost: formKind === 'wishlist' ? 0 : pts,
        ...(description.trim() ? { description: description.trim().slice(0, 400) } : {}),
        ...(Number.isFinite(est) && est > 0 ? { estimatedPrice: est } : {}),
        ...(targetMemberName.trim() ? { targetMemberName: targetMemberName.trim().slice(0, 80) } : {}),
        ...(linkOrStore.trim() ? { linkOrStore: linkOrStore.trim().slice(0, 200) } : {}),
        ...(attachmentId ? { attachmentId } : {}),
      };

      if (editingId) {
        await updateFamilyDoc('familyRewards', editingId, {
          ...payload,
          description: description.trim() ? description.trim().slice(0, 400) : deleteField(),
          estimatedPrice: Number.isFinite(est) && est > 0 ? est : deleteField(),
          targetMemberName: targetMemberName.trim() ? targetMemberName.trim().slice(0, 80) : deleteField(),
          linkOrStore: linkOrStore.trim() ? linkOrStore.trim().slice(0, 200) : deleteField(),
          attachmentId: attachmentId ? attachmentId : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'familyRewards',
          {
            ...payload,
            status: formKind === 'bonus' ? 'delivered' : 'available',
          },
          'rew',
          {
            title:
              formKind === 'bonus'
                ? `Bono de ${pts} pts a ${targetMemberName}: ${title.trim()}`
                : formKind === 'wishlist'
                ? `Regalo deseado: ${title.trim()}`
                : `Nueva recompensa: ${title.trim()}`,
            module: 'Puntos y Regalos',
          }
        );
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleClaim = async (item: FamilyRewardItem) => {
    if (!uid) return;
    await updateFamilyDoc('familyRewards', item.id, {
      status: 'claimed',
      claimedByUid: uid,
      claimedByName: (currentMember?.displayName || 'Integrante').slice(0, 80),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Puntos, Recompensas y Regalos
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cada tarea cumplida suma puntos automáticos para canjear premios, además de wishlist compartida de cumpleaños y regalos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs font-semibold text-amber-800 dark:text-amber-200 inline-flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-500" />
            Tus puntos disponibles: <span className="font-mono font-bold tabular-nums">{myScore} pts</span>
          </div>
          {editable && (
            <>
              <button
                type="button"
                onClick={() => openNewForm('bonus')}
                className="px-3.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Sparkles className="w-3.5 h-3.5 accent-text" />
                Dar puntos
              </button>
              <button
                type="button"
                onClick={() => openNewForm(tab === 'wishlist' ? 'wishlist' : 'reward')}
                className="px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {tab === 'wishlist' ? 'Agregar deseo' : 'Nueva recompensa'}
              </button>
            </>
          )}
        </div>
      </div>

      {rewardFeedback && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <span>{rewardFeedback}</span>
          <button type="button" onClick={() => setRewardFeedback(null)} className="p-0.5"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 bg-slate-200/60 dark:bg-slate-800/80 rounded-xl w-full sm:w-fit">
          {[
            { id: 'ranking', label: 'Ranking Familiar', icon: Trophy },
            { id: 'rewards', label: `Premios y Canjes (${rewardItems.length})`, icon: Award },
            { id: 'wishlist', label: `Wishlist de Regalos (${wishlistItems.length})`, icon: Gift },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  tab === t.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        {tab === 'rewards' && (
          <select
            value={rewardStatusFilter}
            onChange={(e) => setRewardStatusFilter(e.target.value as typeof rewardStatusFilter)}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <option value="all">Todos los estados</option>
            <option value="available">Disponibles</option>
            <option value="claimed">Canjeados</option>
            <option value="delivered">Entregados</option>
          </select>
        )}
      </div>

      {/* FORM */}
      {showForm && editable && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId
                ? 'Editar registro'
                : formKind === 'bonus'
                ? 'Otorgar bono de puntos extra'
                : formKind === 'wishlist'
                ? 'Agregar idea de regalo / Wishlist'
                : 'Crear premio o recompensa canjeable'}
            </h2>
            <button
              type="button"
              onClick={resetForm}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tipo</label>
              <select
                value={formKind}
                disabled={Boolean(editingId)}
                onChange={(e) => setFormKind(e.target.value as FamilyRewardItem['kind'])}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm disabled:opacity-60"
              >
                <option value="reward">Recompensa canjeable</option>
                <option value="bonus">Bono de puntos</option>
                <option value="wishlist">Lista de deseos / Regalo</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 mb-1">
                {formKind === 'wishlist' ? 'Regalo o deseo' : formKind === 'bonus' ? 'Motivo del bono' : 'Nombre del premio'}
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  formKind === 'wishlist'
                    ? 'Ej. Zapatillas running / Juego de mesa'
                    : formKind === 'bonus'
                    ? 'Ej. Excelente nota en examen / Ayudó en orden general'
                    : 'Ej. Elegir película del sábado'
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            {formKind !== 'wishlist' ? (
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {formKind === 'bonus' ? 'Puntos otorgados' : 'Costo en puntos'}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={pointsCost}
                  onChange={(e) => setPointsCost(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs text-slate-500 mb-1">Precio estimado ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={estimatedPrice}
                  onChange={(e) => setEstimatedPrice(e.target.value)}
                  placeholder="Opcional"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>
            )}

            {(formKind === 'bonus' || formKind === 'wishlist') && (
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {formKind === 'bonus' ? 'Integrante premiado' : '¿Para quién es?'}
                </label>
                <select
                  value={targetMemberName}
                  onChange={(e) => setTargetMemberName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  {activeMembers.map((m) => (
                    <option key={m.uid} value={m.displayName}>{m.displayName}</option>
                  ))}
                  <option value="Familia">Toda la familia</option>
                </select>
              </div>
            )}

            {formKind === 'wishlist' && (
              <div>
                <label className="block text-xs text-slate-500 mb-1">Tienda o enlace (opcional)</label>
                <input
                  type="text"
                  maxLength={200}
                  value={linkOrStore}
                  onChange={(e) => setLinkOrStore(e.target.value)}
                  placeholder="Ej. MercadoLibre / Librería centro"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
            )}

            <div className={formKind === 'reward' ? 'sm:col-span-2 lg:col-span-3' : 'sm:col-span-2'}>
              <label className="block text-xs text-slate-500 mb-1">Descripción o detalles</label>
              <input
                type="text"
                maxLength={400}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detalle opcional, talle, color, condiciones..."
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div className="flex items-end">
              <AttachmentField
                attachmentId={attachmentId}
                onChange={setAttachmentId}
                label="Foto / captura"
                compact
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 min-h-[42px] rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Guardar'}
            </button>
          </div>
        </form>
      )}

      {/* TAB: RANKING */}
      {tab === 'ranking' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-3">
            {memberScoreboard.map((row, idx) => (
              <div
                key={row.member.uid}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                      idx === 0
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        : idx === 1
                        ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800/60'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <img
                    src={row.member.photoURL || AVATAR_PRESETS[0]}
                    alt={row.member.displayName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {row.member.displayName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {row.completedCount} tareas ({row.taskPoints} pts)
                      {row.bonusPoints > 0 ? ` + ${row.bonusPoints} bonos` : ''}
                      {row.spentPoints > 0 ? ` · -${row.spentPoints} canjeados` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 ml-auto">
                  <div className="text-right">
                    <p className="text-xs text-slate-400">Disponibles</p>
                    <p className="text-base font-bold font-mono tabular-nums accent-text">
                      {row.availablePoints} pts
                    </p>
                  </div>
                  {editable && (
                    <button
                      type="button"
                      onClick={() => {
                        openNewForm('bonus');
                        setTargetMemberName(row.member.displayName);
                      }}
                      className="px-3 py-2 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + Bono
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 accent-text" />
              Últimos bonos otorgados
            </h2>
            {bonusItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Cada tarea de Hogar o Jardín suma entre 10 y 30 puntos automáticamente al marcarla cumplida.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {bonusItems.slice(0, 6).map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{b.title}</p>
                      <p className="text-[11px] text-slate-500">Para {b.targetMemberName || 'Familia'}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-mono font-bold text-emerald-600 tabular-nums">+{b.pointsCost}</span>
                      {editable && isAdmin && (
                        <button
                          type="button"
                          onClick={() => deleteFamilyDoc('familyRewards', b.id)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                          title="Eliminar bono"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: REWARDS */}
      {tab === 'rewards' && (
        <div className="space-y-4">
          {editable && rewardItems.length === 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Crea recompensas rápidas con 1 clic para motivar al hogar:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {REWARD_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() =>
                      createFamilyDoc(
                        'familyRewards',
                        {
                          kind: 'reward',
                          title: preset.title,
                          description: preset.desc,
                          pointsCost: preset.points,
                          status: 'available',
                        },
                        'rew'
                      )
                    }
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:border-teal-500 transition-colors"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">{preset.title}</p>
                    <p className="text-[11px] text-amber-600 font-mono font-bold mt-1">{preset.points} pts</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rewardItems.map((item) => {
              const enoughPoints = myScore >= item.pointsCost;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                          item.status === 'available'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : item.status === 'claimed'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {item.status === 'available'
                          ? 'Disponible'
                          : item.status === 'claimed'
                          ? `Canjeado por ${item.claimedByName || 'Integrante'}`
                          : `Entregado (${item.claimedByName || 'Integrante'})`}
                      </span>
                      <span className="font-mono text-xs font-bold text-amber-600 tabular-nums">
                        {item.pointsCost} pts
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                    {item.description && <p className="text-xs text-slate-500">{item.description}</p>}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {item.status === 'available' ? (
                      <button
                        type="button"
                        disabled={!enoughPoints}
                        onClick={() => handleClaim(item)}
                        className="flex-1 min-h-[38px] px-3 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold disabled:opacity-40"
                      >
                        {enoughPoints ? 'Canjear premio' : `Faltan ${item.pointsCost - myScore} pts`}
                      </button>
                    ) : editable && item.status === 'claimed' ? (
                      <button
                        type="button"
                        onClick={() => updateFamilyDoc('familyRewards', item.id, { status: 'delivered' })}
                        className="flex-1 min-h-[38px] px-3 rounded-xl border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                      >
                        Marcar entregado
                      </button>
                    ) : editable ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateFamilyDoc('familyRewards', item.id, {
                            status: 'available',
                            claimedByUid: deleteField(),
                            claimedByName: deleteField(),
                          })
                        }
                        className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                      >
                        Volver a habilitar
                      </button>
                    ) : null}

                    {editable && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="p-2 rounded-lg text-slate-400 hover:text-teal-600"
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFamilyDoc('familyRewards', item.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: WISHLIST */}
      {tab === 'wishlist' && (
        <div className="space-y-4">
          {wishlistItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
              <Gift className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                La lista de deseos y regalos está vacía
              </p>
              <p className="text-xs text-slate-500">
                Guarda ideas de regalos para cumpleaños, Día de la Madre/Padre o fiestas sin repetir compras.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {wishlistItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">
                        <Heart className="w-3 h-3" />
                        Para {item.targetMemberName || 'Familia'}
                      </span>
                      {typeof item.estimatedPrice === 'number' && item.estimatedPrice > 0 && (
                        <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                          {formatMoney(item.estimatedPrice, currency)}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                    {item.description && <p className="text-xs text-slate-500">{item.description}</p>}
                    {item.linkOrStore && (
                      <p className="text-[11px] accent-text truncate">Tienda / Ref: {item.linkOrStore}</p>
                    )}
                    {item.status !== 'available' && (
                      <p className="text-[11px] font-medium text-emerald-600">
                        ✓ Reservado / comprado por {item.claimedByName || 'Integrante'}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {item.attachmentId && (
                      <AttachmentPreviewButton
                        attachmentId={item.attachmentId}
                        label="Foto"
                        title={item.title}
                        compact
                      />
                    )}
                    {item.status === 'available' ? (
                      <button
                        type="button"
                        onClick={() => handleClaim(item)}
                        className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
                      >
                        Reservar regalo
                      </button>
                    ) : editable ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateFamilyDoc('familyRewards', item.id, {
                            status: 'available',
                            claimedByUid: deleteField(),
                            claimedByName: deleteField(),
                          })
                        }
                        className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        Liberar
                      </button>
                    ) : null}

                    {editable && (
                      <div className="flex items-center gap-1">
                        {canWrite('shopping') && (
                          <button
                            type="button"
                            onClick={() => sendWishToShopping(item)}
                            className="p-2 rounded-lg text-slate-400 hover:text-teal-600"
                            title="Pasar a lista de compras"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="p-2 rounded-lg text-slate-400 hover:text-teal-600"
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFamilyDoc('familyRewards', item.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
