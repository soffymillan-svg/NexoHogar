import React, { useEffect, useMemo, useRef, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  ArrowDownCircle,
  ArrowLeft,
  ArrowUpCircle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Coins,
  FileText,
  History,
  Image as ImageIcon,
  Layers,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { useUiPreferences } from '../context/UiPreferencesContext';
import { formatFirestoreErrorForUI, makeSafeId } from '../firebase';
import {
  formatMoney,
  nowTimeHHMM,
  todayISO,
  type DreamCategory,
  type DreamMovement,
  type DreamRingColor,
  type FamilyDream,
} from '../types';
import { DreamCircleCard, getDreamCategoryIcon } from './DreamCircleCard';
import {
  compressDreamPhotoFile,
  DREAM_CATEGORIES,
  DREAM_GALLERY_ITEMS,
  DREAM_RING_THEMES,
  DREAM_TEMPLATES,
  parseDreamMovements,
  serializeDreamMovements,
} from '../utils/dreamGallery';

type StatusFilter = 'all' | 'active' | 'completed' | 'paused';
type DetailTab = 'movements' | 'contributors' | 'notes';
type MovementFilter = 'all' | 'deposit' | 'withdraw';

const STATUS_LABELS: Record<FamilyDream['status'], string> = {
  active: 'Activo',
  completed: 'Cumplido',
  paused: 'Pausado',
};

const RING_COLOR_KEYS: DreamRingColor[] = ['emerald', 'cyan', 'indigo', 'amber', 'rose', 'orange'];

function formatDateReadable(iso?: string): string {
  if (!iso) return 'Sin fecha estimada';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export const FamilyDreamsModule: React.FC = () => {
  const { activeFamily, members, currentMember, canWrite } = useApp();
  const { familyDreams, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('family_dreams');
  const canLogFinance = canWrite('finances');
  const currency = activeFamily?.currency ?? 'ARS';

  // Panel filters & navigation
  const [selectedDreamId, setSelectedDreamId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'Todas' | DreamCategory>('Todas');
  const { subNavRequest } = useUiPreferences();

  useEffect(() => {
    if (subNavRequest?.module === 'family_dreams') {
      setSelectedDreamId(null);
      setCategoryFilter(subNavRequest.subKey as 'Todas' | DreamCategory);
    }
  }, [subNavRequest]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit / Photo modal
  const [showFormModal, setShowFormModal] = useState(false);
  const [formFocusSection, setFormFocusSection] = useState<'all' | 'photo'>('all');
  const [editingDream, setEditingDream] = useState<FamilyDream | null>(null);
  const [showGalleryPicker, setShowGalleryPicker] = useState(false);
  const [galleryCatFilter, setGalleryCatFilter] = useState<'Todas' | DreamCategory>('Todas');

  // Form fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DreamCategory>('Vehículos');
  const [targetAmount, setTargetAmount] = useState('');
  const [initialSaved, setInitialSaved] = useState('0');
  const [ringColor, setRingColor] = useState<DreamRingColor>('emerald');
  const [photoUrl, setPhotoUrl] = useState(DREAM_GALLERY_ITEMS[0].url);
  const [estimatedDate, setEstimatedDate] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Movement (deposit / withdraw) modal
  const [txModalDream, setTxModalDream] = useState<FamilyDream | null>(null);
  const [editingMovement, setEditingMovement] = useState<DreamMovement | null>(null);
  const [confirmDeleteMovementId, setConfirmDeleteMovementId] = useState<string | null>(null);
  const [txType, setTxType] = useState<'deposit' | 'withdraw'>('deposit');
  const [txAmount, setTxAmount] = useState('');
  const [txMemberUid, setTxMemberUid] = useState('');
  const [txDate, setTxDate] = useState(todayISO());
  const [txNote, setTxNote] = useState('');
  const [txSyncFinance, setTxSyncFinance] = useState(false);
  const [savingTx, setSavingTx] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);

  // Detail view state
  const [detailTab, setDetailTab] = useState<DetailTab>('movements');
  const [movementFilter, setMovementFilter] = useState<MovementFilter>('all');
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const selectedDream = useMemo(
    () => (selectedDreamId ? familyDreams.find((d) => d.id === selectedDreamId) ?? null : null),
    [familyDreams, selectedDreamId]
  );

  // General statistics
  const stats = useMemo(() => {
    let totalSaved = 0;
    let activeCount = 0;
    let completedCount = 0;
    let totalPending = 0;
    let mostAdvanced: { dream: FamilyDream; pct: number } | null = null;

    for (const d of familyDreams) {
      const saved = Math.max(0, Number(d.savedAmount) || 0);
      const target = Math.max(1, Number(d.targetAmount) || 1);
      const pct = Math.min(100, (saved / target) * 100);
      const remaining = Math.max(0, target - saved);
      totalSaved += saved;

      if (d.status === 'completed' || saved >= target) {
        completedCount += 1;
      } else if (d.status === 'active') {
        activeCount += 1;
        totalPending += remaining;
        if (!mostAdvanced || pct > mostAdvanced.pct) {
          mostAdvanced = { dream: d, pct };
        }
      } else {
        totalPending += remaining;
      }
    }

    return {
      totalSaved,
      activeCount,
      completedCount,
      totalPending,
      mostAdvanced,
    };
  }, [familyDreams]);

  const filteredDreams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...familyDreams]
      .filter((d) => {
        if (categoryFilter !== 'Todas' && d.category !== categoryFilter) return false;
        const effectiveStatus: FamilyDream['status'] =
          d.savedAmount >= d.targetAmount && d.status !== 'paused' ? 'completed' : d.status;
        if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false;
        if (q) {
          const text = `${d.title} ${d.category} ${d.description || ''} ${d.notes || ''}`.toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Active first, then completed, then paused; within group sort by progress % desc
        const rank = (d: FamilyDream) => (d.status === 'active' ? 0 : d.status === 'completed' ? 1 : 2);
        const rDiff = rank(a) - rank(b);
        if (rDiff !== 0) return rDiff;
        const pctA = a.savedAmount / Math.max(1, a.targetAmount);
        const pctB = b.savedAmount / Math.max(1, b.targetAmount);
        return pctB - pctA;
      });
  }, [familyDreams, categoryFilter, statusFilter, searchQuery]);

  const flashFeedback = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => {
      setActionFeedback((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const openCreateModal = (template?: (typeof DREAM_TEMPLATES)[number]) => {
    setEditingDream(null);
    setFormFocusSection('all');
    setShowGalleryPicker(false);
    setGalleryCatFilter('Todas');
    setFormError(null);

    if (template) {
      setTitle(template.title);
      setCategory(template.category);
      setTargetAmount(String(template.targetAmount));
      setInitialSaved('0');
      setRingColor(template.ringColor);
      setPhotoUrl(template.photoUrl);
      setDescription(template.description);
      setEstimatedDate('');
      setNotes('');
    } else {
      setTitle('');
      setCategory('Vehículos');
      setTargetAmount('');
      setInitialSaved('0');
      setRingColor('emerald');
      setPhotoUrl(DREAM_GALLERY_ITEMS[0].url);
      setEstimatedDate('');
      setDescription('');
      setNotes('');
    }
    setShowFormModal(true);
  };

  const openEditModal = (dream: FamilyDream, focus: 'all' | 'photo' = 'all') => {
    setEditingDream(dream);
    setFormFocusSection(focus);
    setShowGalleryPicker(focus === 'photo');
    setGalleryCatFilter(dream.category);
    setFormError(null);

    setTitle(dream.title);
    setCategory(dream.category);
    setTargetAmount(String(dream.targetAmount));
    setInitialSaved(String(dream.savedAmount));
    setRingColor(dream.ringColor);
    setPhotoUrl(dream.photoUrl || DREAM_GALLERY_ITEMS[0].url);
    setEstimatedDate(dream.estimatedDate || '');
    setDescription(dream.description || '');
    setNotes(dream.notes || '');
    setShowFormModal(true);
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoUploading(true);
    setFormError(null);
    try {
      const compressed = await compressDreamPhotoFile(file);
      setPhotoUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo procesar la fotografía.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleSaveDream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) return;
    setFormError(null);

    const cleanTitle = title.trim().slice(0, 120);
    const parsedTarget = Math.min(100_000_000_000, Math.max(0, Number(targetAmount) || 0));
    const parsedInitial = Math.min(100_000_000_000, Math.max(0, Number(initialSaved) || 0));
    const cleanDate = estimatedDate.trim().slice(0, 20);
    const cleanDesc = description.trim().slice(0, 500);
    const cleanNotes = notes.trim().slice(0, 1000);
    const cleanPhoto = photoUrl.trim() || DREAM_GALLERY_ITEMS[0].url;

    if (!cleanTitle) {
      setFormError('Ingresá un nombre para este sueño o meta.');
      return;
    }
    if (parsedTarget <= 0) {
      setFormError('El importe objetivo debe ser mayor a cero.');
      return;
    }
    if (cleanPhoto.length > 140_000) {
      setFormError('La fotografía excede el tamaño máximo permitido.');
      return;
    }

    setSavingForm(true);
    try {
      if (editingDream) {
        const nextStatus: FamilyDream['status'] =
          editingDream.status === 'paused'
            ? 'paused'
            : editingDream.savedAmount >= parsedTarget
            ? 'completed'
            : 'active';

        await updateFamilyDoc('familyDreams', editingDream.id, {
          title: cleanTitle,
          category,
          targetAmount: parsedTarget,
          ringColor,
          photoUrl: cleanPhoto,
          status: nextStatus,
          estimatedDate: cleanDate ? cleanDate : deleteField(),
          description: cleanDesc ? cleanDesc : deleteField(),
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
        flashFeedback('Sueño actualizado correctamente.');
      } else {
        const initMovements: DreamMovement[] =
          parsedInitial > 0
            ? [
                {
                  id: makeSafeId('dm'),
                  type: 'deposit',
                  amount: parsedInitial,
                  date: todayISO(),
                  memberUid: currentMember?.uid || 'member',
                  memberName: (currentMember?.displayName || 'Familia').slice(0, 80),
                  note: 'Ahorro inicial',
                },
              ]
            : [];

        const newStatus: FamilyDream['status'] = parsedInitial >= parsedTarget ? 'completed' : 'active';

        const createdId = await createFamilyDoc(
          'familyDreams',
          {
            title: cleanTitle,
            category,
            targetAmount: parsedTarget,
            savedAmount: parsedInitial,
            ringColor,
            photoUrl: cleanPhoto,
            ...(cleanDate ? { estimatedDate: cleanDate } : {}),
            ...(cleanDesc ? { description: cleanDesc } : {}),
            ...(cleanNotes ? { notes: cleanNotes } : {}),
            status: newStatus,
            movementsJson: serializeDreamMovements(initMovements),
          },
          'drm',
          {
            title: `Nuevo sueño: ${cleanTitle}`,
            module: 'Sueños y Metas',
            amount: parsedTarget,
            isMilestone: true,
          }
        );
        setSelectedDreamId(createdId);
        flashFeedback('¡Nuevo sueño creado!');
      }
      setShowFormModal(false);
    } catch (err) {
      setFormError(formatFirestoreErrorForUI(err, 'No se pudo guardar el sueño en la nube.'));
    } finally {
      setSavingForm(false);
    }
  };

  const openMovementModal = (dream: FamilyDream, type: 'deposit' | 'withdraw') => {
    setTxModalDream(dream);
    setEditingMovement(null);
    setTxType(type);
    setTxAmount('');
    setTxMemberUid(currentMember?.uid || members[0]?.uid || '');
    setTxDate(todayISO());
    setTxNote('');
    setTxSyncFinance(false);
    setTxError(null);
  };

  const openEditMovementModal = (dream: FamilyDream, mv: DreamMovement) => {
    setTxModalDream(dream);
    setEditingMovement(mv);
    setTxType(mv.type);
    setTxAmount(String(mv.amount));
    const matchedMember =
      members.find((m) => m.uid === mv.memberUid) ||
      members.find((m) => m.displayName === mv.memberName);
    setTxMemberUid(matchedMember?.uid || currentMember?.uid || members[0]?.uid || '');
    setTxDate(mv.date || todayISO());
    setTxNote(mv.note || '');
    setTxSyncFinance(false);
    setTxError(null);
  };

  const handleDeleteMovement = async (dream: FamilyDream, mv: DreamMovement) => {
    if (!editable) return;
    const currentSaved = Math.max(0, Number(dream.savedAmount) || 0);
    const mvSigned = mv.type === 'deposit' ? mv.amount : -mv.amount;
    const newSaved = Math.min(100_000_000_000, Math.max(0, Math.round((currentSaved - mvSigned) * 100) / 100));
    const nextStatus: FamilyDream['status'] =
      dream.status === 'paused'
        ? 'paused'
        : newSaved >= dream.targetAmount
        ? 'completed'
        : 'active';
    const remainingMovements = parseDreamMovements(dream.movementsJson).filter((m) => m.id !== mv.id);

    await updateFamilyDoc('familyDreams', dream.id, {
      savedAmount: newSaved,
      status: nextStatus,
      movementsJson: serializeDreamMovements(remainingMovements),
    });
    setConfirmDeleteMovementId(null);
    flashFeedback('Movimiento eliminado y progreso actualizado.');
  };

  const handleSaveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable || !txModalDream) return;
    setTxError(null);

    const amountNum = Math.round((Number(txAmount) || 0) * 100) / 100;
    if (amountNum <= 0) {
      setTxError('Ingresá un importe mayor a cero.');
      return;
    }

    const currentSaved = Math.max(0, Number(txModalDream.savedAmount) || 0);
    const oldSigned = editingMovement
      ? editingMovement.type === 'deposit'
        ? editingMovement.amount
        : -editingMovement.amount
      : 0;
    const newSigned = txType === 'deposit' ? amountNum : -amountNum;
    const rawNewSaved = Math.round((currentSaved - oldSigned + newSigned) * 100) / 100;

    if (rawNewSaved < 0) {
      setTxError(
        editingMovement
          ? 'Con este ajuste el saldo acumulado del sueño quedaría negativo.'
          : `No podés retirar más de lo acumulado (${formatMoney(currentSaved, currency)}).`
      );
      return;
    }

    const chosenMember =
      members.find((m) => m.uid === txMemberUid) ||
      currentMember ||
      members[0];

    const actorUid = chosenMember?.uid || editingMovement?.memberUid || 'member';
    const actorName = (chosenMember?.displayName || editingMovement?.memberName || 'Integrante').slice(0, 80);

    const newSaved = Math.min(100_000_000_000, Math.max(0, rawNewSaved));
    const nextStatus: FamilyDream['status'] =
      txModalDream.status === 'paused'
        ? 'paused'
        : newSaved >= txModalDream.targetAmount
        ? 'completed'
        : 'active';

    const existingMovements = parseDreamMovements(txModalDream.movementsJson);
    const updatedList: DreamMovement[] = editingMovement
      ? existingMovements.map((m) =>
          m.id === editingMovement.id
            ? {
                id: m.id,
                type: txType,
                amount: amountNum,
                date: txDate || todayISO(),
                memberUid: actorUid,
                memberName: actorName,
                ...(txNote.trim() ? { note: txNote.trim().slice(0, 140) } : {}),
              }
            : m
        )
      : [
          {
            id: makeSafeId('dm'),
            type: txType,
            amount: amountNum,
            date: txDate || todayISO(),
            memberUid: actorUid,
            memberName: actorName,
            ...(txNote.trim() ? { note: txNote.trim().slice(0, 140) } : {}),
          },
          ...existingMovements,
        ];

    const updatedMovementsJson = serializeDreamMovements(updatedList);

    setSavingTx(true);
    try {
      await updateFamilyDoc('familyDreams', txModalDream.id, {
        savedAmount: newSaved,
        status: nextStatus,
        movementsJson: updatedMovementsJson,
      });

      if (!editingMovement && txType === 'deposit' && txSyncFinance && canLogFinance) {
        await createFamilyDoc(
          'finances',
          {
            type: 'variable_expense',
            amount: amountNum,
            date: txDate || todayISO(),
            time: nowTimeHHMM(),
            description: `Aporte a sueño: ${txModalDream.title}`.slice(0, 120),
            category: 'Compras personales',
            memberUid: actorUid,
            memberName: actorName,
            paymentMethod: 'Ahorro',
            accountName: 'Fondo Sueños Familiares',
            isRecurring: false,
            ...(txNote.trim() ? { notes: txNote.trim().slice(0, 300) } : {}),
          },
          'fin'
        );
      }

      if (editingMovement) {
        flashFeedback('Movimiento actualizado correctamente.');
      } else if (nextStatus === 'completed' && txModalDream.status !== 'completed') {
        flashFeedback(`¡Meta cumplida! Alcanzaron el 100% en "${txModalDream.title}".`);
      } else {
        flashFeedback(
          txType === 'deposit'
            ? `Se agregaron ${formatMoney(amountNum, currency)} a "${txModalDream.title}".`
            : `Se registró un retiro de ${formatMoney(amountNum, currency)}.`
        );
      }
      setEditingMovement(null);
      setTxModalDream(null);
    } catch (err) {
      setTxError(formatFirestoreErrorForUI(err, 'No se pudo registrar el movimiento.'));
    } finally {
      setSavingTx(false);
    }
  };

  const handleQuickRingColor = async (dream: FamilyDream, color: DreamRingColor) => {
    if (!editable || dream.ringColor === color) return;
    try {
      await updateFamilyDoc('familyDreams', dream.id, { ringColor: color });
    } catch {
      // Ignore silent quick color error
    }
  };

  const handleTogglePause = async (dream: FamilyDream) => {
    if (!editable) return;
    const nextStatus: FamilyDream['status'] =
      dream.status === 'paused'
        ? dream.savedAmount >= dream.targetAmount
          ? 'completed'
          : 'active'
        : 'paused';
    await updateFamilyDoc('familyDreams', dream.id, { status: nextStatus });
    flashFeedback(nextStatus === 'paused' ? 'Objetivo pausado.' : 'Objetivo reactivado.');
  };

  const handleSaveNotesDetail = async (dream: FamilyDream) => {
    if (!editable) return;
    setSavingNotes(true);
    try {
      const clean = notesDraft.trim().slice(0, 1000);
      await updateFamilyDoc('familyDreams', dream.id, {
        notes: clean ? clean : deleteField(),
      });
      setEditingNotes(false);
      flashFeedback('Notas guardadas.');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDeleteDream = async (dreamId: string) => {
    if (!editable) return;
    await deleteFamilyDoc('familyDreams', dreamId);
    setConfirmDeleteId(null);
    if (selectedDreamId === dreamId) {
      setSelectedDreamId(null);
    }
    flashFeedback('Sueño eliminado.');
  };

  // Detail Screen Data Derivations
  const detailMovements = useMemo(
    () => (selectedDream ? parseDreamMovements(selectedDream.movementsJson) : []),
    [selectedDream]
  );

  const detailContributors = useMemo(() => {
    if (!selectedDream) return [];
    const map = new Map<
      string,
      { memberName: string; deposits: number; withdrawals: number; count: number }
    >();
    for (const mv of detailMovements) {
      const key = mv.memberName.trim() || 'Integrante';
      const entry = map.get(key) ?? { memberName: key, deposits: 0, withdrawals: 0, count: 0 };
      if (mv.type === 'deposit') {
        entry.deposits += mv.amount;
        entry.count += 1;
      } else {
        entry.withdrawals += mv.amount;
      }
      map.set(key, entry);
    }
    const totalDeposits = Array.from(map.values()).reduce((sum, e) => sum + e.deposits, 0);
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        net: Math.max(0, item.deposits - item.withdrawals),
        sharePct: totalDeposits > 0 ? Math.round((item.deposits / totalDeposits) * 100) : 0,
      }))
      .sort((a, b) => b.net - a.net);
  }, [selectedDream, detailMovements]);

  const filteredDetailMovements = useMemo(() => {
    if (movementFilter === 'all') return detailMovements;
    return detailMovements.filter((m) => m.type === movementFilter);
  }, [detailMovements, movementFilter]);

  const filteredGalleryItems = useMemo(() => {
    if (galleryCatFilter === 'Todas') return DREAM_GALLERY_ITEMS;
    return DREAM_GALLERY_ITEMS.filter((g) => g.category === galleryCatFilter);
  }, [galleryCatFilter]);

  // ==================== DETAIL SCREEN VIEW ====================
  if (selectedDream) {
    const safeTarget = Math.max(1, selectedDream.targetAmount);
    const safeSaved = Math.max(0, selectedDream.savedAmount);
    const remaining = Math.max(0, safeTarget - safeSaved);
    const pct = Math.min(100, Math.round((safeSaved / safeTarget) * 100));
    const ringTheme = DREAM_RING_THEMES[selectedDream.ringColor] ?? DREAM_RING_THEMES.emerald;
    const CatIcon = getDreamCategoryIcon(selectedDream.category);

    let daysLeftLabel: string | null = null;
    if (selectedDream.estimatedDate && remaining > 0) {
      const targetTs = new Date(`${selectedDream.estimatedDate}T12:00:00`).getTime();
      const todayTs = new Date(`${todayISO()}T12:00:00`).getTime();
      if (!Number.isNaN(targetTs)) {
        const diffDays = Math.ceil((targetTs - todayTs) / (1000 * 60 * 60 * 24));
        if (diffDays > 0) daysLeftLabel = `Faltan ${diffDays} días`;
        else if (diffDays === 0) daysLeftLabel = 'Fecha objetivo hoy';
        else daysLeftLabel = `Pasaron ${Math.abs(diffDays)} días`;
      }
    }

    return (
      <div className="space-y-6">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedDreamId(null);
              setEditingNotes(false);
              setConfirmDeleteId(null);
            }}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver al panel general
          </button>

          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openEditModal(selectedDream, 'photo')}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                Cambiar foto
              </button>
              <button
                type="button"
                onClick={() => openEditModal(selectedDream, 'all')}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar sueño
              </button>
              <button
                type="button"
                onClick={() => void handleTogglePause(selectedDream)}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                {selectedDream.status === 'paused' ? (
                  <>
                    <PlayCircle className="w-3.5 h-3.5 text-emerald-500" />
                    Reactivar
                  </>
                ) : (
                  <>
                    <PauseCircle className="w-3.5 h-3.5 text-amber-500" />
                    Pausar
                  </>
                )}
              </button>
              {confirmDeleteId === selectedDream.id ? (
                <div className="inline-flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl px-2.5 py-1">
                  <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    ¿Eliminar?
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteDream(selectedDream.id)}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                  >
                    Sí
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-2 py-1 rounded-lg text-[11px] text-slate-600 dark:text-slate-300"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedDream.id)}
                  className="min-h-[40px] px-3 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar
                </button>
              )}
            </div>
          )}
        </div>

        {actionFeedback && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}

        {/* Main Detail Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Hero Circular Showcase */}
          <div className="lg:col-span-5 rounded-3xl bg-gradient-to-b from-[#071124] to-[#040914] border border-slate-800/90 p-5 sm:p-7 shadow-2xl flex flex-col items-center space-y-5">
            <div className="w-full flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 border border-white/10 text-xs font-semibold text-slate-200">
                <CatIcon className="w-3.5 h-3.5" />
                {selectedDream.category}
              </span>
              <span
                className={`px-3 py-1 rounded-lg border text-xs font-bold ${
                  selectedDream.status === 'completed' || remaining === 0
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : selectedDream.status === 'paused'
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    : ringTheme.badgeBgClass
                }`}
              >
                {remaining === 0 && selectedDream.status !== 'paused'
                  ? 'Meta cumplida'
                  : STATUS_LABELS[selectedDream.status]}
              </span>
            </div>

            <DreamCircleCard
              title={selectedDream.title}
              category={selectedDream.category}
              targetAmount={safeTarget}
              savedAmount={safeSaved}
              ringColor={selectedDream.ringColor}
              photoUrl={selectedDream.photoUrl}
              currency={currency}
              size="lg"
            />

            {/* Quick Ring Color Selector & Photo Shortcut */}
            {editable && (
              <div className="w-full pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-400">Anillo:</span>
                  <div className="flex items-center gap-1.5">
                    {RING_COLOR_KEYS.map((col) => {
                      const t = DREAM_RING_THEMES[col];
                      const active = selectedDream.ringColor === col;
                      return (
                        <button
                          key={col}
                          type="button"
                          onClick={() => void handleQuickRingColor(selectedDream, col)}
                          title={t.label}
                          aria-label={`Color ${t.label}`}
                          className={`w-6 h-6 rounded-full border-2 transition-transform ${
                            active ? 'border-white scale-110' : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                          style={{ background: `linear-gradient(135deg, ${t.startHex}, ${t.endHex})` }}
                        />
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openEditModal(selectedDream, 'photo')}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Cambiar fotografía
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Financials, Savings Controls & History Tabs */}
          <div className="lg:col-span-7 space-y-5">
            {/* Goal Title & Summary Metrics */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                    {selectedDream.title}
                  </h2>
                  {selectedDream.description && (
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                      {selectedDream.description}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-2xl font-extrabold font-mono tabular-nums accent-text">{pct}%</p>
                  <p className="text-[11px] text-slate-500">Avance actual</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3">
                  <p className="text-[11px] text-slate-500">Dinero acumulado</p>
                  <p className="text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                    {formatMoney(safeSaved, currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3">
                  <p className="text-[11px] text-slate-500">Importe objetivo</p>
                  <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {formatMoney(safeTarget, currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3">
                  <p className="text-[11px] text-slate-500">Dinero restante</p>
                  <p className="text-sm sm:text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                    {remaining === 0 ? '$0' : formatMoney(remaining, currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3">
                  <p className="text-[11px] text-slate-500">Fecha estimada</p>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {formatDateReadable(selectedDream.estimatedDate)}
                  </p>
                  {daysLeftLabel && <p className="text-[10px] text-slate-400">{daysLeftLabel}</p>}
                </div>
              </div>

              {/* Explicit Savings System Buttons */}
              <div className="pt-2 flex flex-wrap gap-2">
                {editable && (
                  <>
                    <button
                      type="button"
                      onClick={() => openMovementModal(selectedDream, 'deposit')}
                      className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm transition-colors"
                    >
                      <ArrowUpCircle className="w-4 h-4" />
                      Agregar dinero
                    </button>
                    <button
                      type="button"
                      onClick={() => openMovementModal(selectedDream, 'withdraw')}
                      disabled={safeSaved <= 0}
                      className="min-h-[42px] px-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-xs font-bold inline-flex items-center gap-2 disabled:opacity-45"
                    >
                      <ArrowDownCircle className="w-4 h-4" />
                      Registrar retiro
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setDetailTab('movements');
                    setMovementFilter('all');
                  }}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    detailTab === 'movements'
                      ? 'accent-bg border-transparent text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5" />
                  Consultar movimientos ({detailMovements.length})
                </button>

                <button
                  type="button"
                  onClick={() => setDetailTab('contributors')}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    detailTab === 'contributors'
                      ? 'accent-bg border-transparent text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Ver quién aportó ({detailContributors.length})
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDetailTab('movements');
                    setMovementFilter('all');
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <History className="w-3.5 h-3.5" />
                  Consultar historial
                </button>
              </div>
            </div>

            {/* Detail Tabbed Content */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailTab('movements')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      detailTab === 'movements'
                        ? 'accent-soft-bg accent-text'
                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Historial de aportes
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('contributors')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      detailTab === 'contributors'
                        ? 'accent-soft-bg accent-text'
                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Integrantes que colaboraron
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailTab('notes');
                      setNotesDraft(selectedDream.notes || '');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      detailTab === 'notes'
                        ? 'accent-soft-bg accent-text'
                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Notas y observaciones
                  </button>
                </div>

                {detailTab === 'movements' && (
                  <div className="flex items-center gap-1">
                    {(['all', 'deposit', 'withdraw'] as MovementFilter[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setMovementFilter(f)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                          movementFilter === f
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {f === 'all' ? 'Todos' : f === 'deposit' ? 'Aportes' : 'Retiros'}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 sm:p-5">
                {detailTab === 'movements' && (
                  <div className="space-y-2.5">
                    {filteredDetailMovements.length === 0 ? (
                      <div className="py-8 text-center space-y-2">
                        <p className="text-xs text-slate-500">
                          Todavía no hay movimientos registrados en este filtro.
                        </p>
                        {editable && (
                          <button
                            type="button"
                            onClick={() => openMovementModal(selectedDream, 'deposit')}
                            className="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Registrar primer aporte
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredDetailMovements.map((mv) => (
                          <div key={mv.id} className="py-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                  mv.type === 'deposit'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                }`}
                              >
                                {mv.type === 'deposit' ? (
                                  <ArrowUpCircle className="w-4 h-4" />
                                ) : (
                                  <ArrowDownCircle className="w-4 h-4" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {mv.memberName}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  {formatDateReadable(mv.date)}
                                  {mv.note ? ` · ${mv.note}` : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-sm font-bold font-mono tabular-nums ${
                                  mv.type === 'deposit'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {mv.type === 'deposit' ? '+' : '-'}
                                {formatMoney(mv.amount, currency)}
                              </span>
                              {editable && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditMovementModal(selectedDream, mv)}
                                    title="Editar movimiento"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-[var(--accent-600)] hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  {confirmDeleteMovementId === mv.id ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteMovement(selectedDream, mv)}
                                      className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                                    >
                                      Confirmar
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteMovementId(mv.id)}
                                      title="Eliminar movimiento"
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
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
                )}

                {detailTab === 'contributors' && (
                  <div className="space-y-3">
                    {detailContributors.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        Aún no hay aportes individuales registrados. Cuando alguien agregue dinero, aparecerá su participación aquí.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {detailContributors.map((c) => (
                          <div
                            key={c.memberName}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {c.memberName}
                              </p>
                              <p className="text-xs text-slate-500">
                                {c.count} {c.count === 1 ? 'aporte' : 'aportes'}
                                {c.withdrawals > 0 ? ` · Retiros: ${formatMoney(c.withdrawals, currency)}` : ''}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {formatMoney(c.net, currency)}
                              </p>
                              <p className="text-[11px] font-semibold text-slate-400 tabular-nums">
                                {c.sharePct}% del total
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {detailTab === 'notes' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                        <FileText className="w-4 h-4" />
                        <span>Notas y observaciones del sueño</span>
                      </div>
                      {editable && !editingNotes && (
                        <button
                          type="button"
                          onClick={() => {
                            setNotesDraft(selectedDream.notes || '');
                            setEditingNotes(true);
                          }}
                          className="text-xs font-semibold accent-text hover:underline inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Editar notas
                        </button>
                      )}
                    </div>

                    {editingNotes ? (
                      <div className="space-y-3">
                        <textarea
                          rows={4}
                          maxLength={1000}
                          value={notesDraft}
                          onChange={(e) => setNotesDraft(e.target.value)}
                          placeholder="Escribí detalles, presupuestos, enlaces o recordatorios sobre este objetivo..."
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs sm:text-sm outline-none focus:border-[var(--accent-600)]"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingNotes(false)}
                            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={savingNotes}
                            onClick={() => void handleSaveNotesDetail(selectedDream)}
                            className="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold disabled:opacity-60"
                          >
                            {savingNotes ? 'Guardando...' : 'Guardar notas'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                        {selectedDream.notes || 'Sin notas u observaciones registradas todavía.'}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Modals remain accessible from Detail View */}
        {renderFormModal()}
        {renderTransactionModal()}
      </div>
    );
  }

  // ==================== MODAL HELPERS ====================
  function renderFormModal() {
    if (!showFormModal) return null;

    return (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4">
        <div className="fixed inset-0" onClick={() => setShowFormModal(false)} />
        <div className="relative z-10 w-full max-w-2xl rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden shrink-0" />
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div>
              <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                {editingDream
                  ? formFocusSection === 'photo'
                    ? 'Personalizar fotografía y anillo'
                    : 'Editar sueño familiar'
                  : 'Crear nuevo sueño o meta'}
              </h3>
              <p className="text-xs text-slate-500">
                Subí una fotografía propia o elegí una de la galería para el centro del anillo.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowFormModal(false)}
              className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveDream} className="flex-1 overflow-y-auto p-5 space-y-5">
            {formError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}

            {/* Quick Example Templates when creating new */}
            {!editingDream && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Ejemplos rápidos para inspirarte
                </p>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {DREAM_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.title}
                      type="button"
                      onClick={() => {
                        setTitle(tpl.title);
                        setCategory(tpl.category);
                        setTargetAmount(String(tpl.targetAmount));
                        setRingColor(tpl.ringColor);
                        setPhotoUrl(tpl.photoUrl);
                        setDescription(tpl.description);
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-500 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {tpl.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Live Circular Preview + Photo Picker */}
            <div className="rounded-2xl bg-[#060f22] border border-slate-800 p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="w-[180px] shrink-0">
                  <DreamCircleCard
                    title={title || 'Tu próximo sueño'}
                    category={category}
                    targetAmount={Number(targetAmount) || 1000000}
                    savedAmount={editingDream ? editingDream.savedAmount : Number(initialSaved) || 0}
                    ringColor={ringColor}
                    photoUrl={photoUrl}
                    currency={currency}
                    size="sm"
                  />
                </div>

                <div className="flex-1 w-full space-y-3 text-white">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Fotografía central del sueño
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(ev) => void handlePhotoFileChange(ev)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={photoUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {photoUploading ? 'Procesando foto...' : 'Subir desde dispositivo'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowGalleryPicker((p) => !p)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      {showGalleryPicker ? 'Ocultar galería' : 'Elegir de la galería'}
                    </button>
                  </div>

                  {/* Ring color swatches */}
                  <div className="pt-1 space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-300">Color del anillo circular</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {RING_COLOR_KEYS.map((col) => {
                        const t = DREAM_RING_THEMES[col];
                        const active = ringColor === col;
                        return (
                          <button
                            key={col}
                            type="button"
                            onClick={() => setRingColor(col)}
                            className={`px-2.5 py-1 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                              active
                                ? 'border-white bg-white/15 text-white shadow-sm'
                                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ background: `linear-gradient(135deg, ${t.startHex}, ${t.endHex})` }}
                            />
                            {t.label.split(' ')[0]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Built-in Gallery Grid */}
              {showGalleryPicker && (
                <div className="pt-3 border-t border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Galería de sueños ({filteredGalleryItems.length})
                    </span>
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
                      {(['Todas', ...DREAM_CATEGORIES] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setGalleryCatFilter(cat)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap ${
                            galleryCatFilter === cat
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 max-h-52 overflow-y-auto pr-1">
                    {filteredGalleryItems.map((item) => {
                      const selected = photoUrl === item.url;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPhotoUrl(item.url)}
                          className={`group rounded-xl overflow-hidden border-2 text-left transition-all ${
                            selected
                              ? 'border-emerald-400 ring-2 ring-emerald-400/40'
                              : 'border-white/10 hover:border-white/30'
                          }`}
                        >
                          <div className="aspect-square bg-slate-900 relative">
                            <img
                              src={item.url}
                              alt={item.label}
                              className="w-full h-full object-cover"
                            />
                            {selected && (
                              <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <p className="px-1.5 py-1 text-[10px] font-medium text-slate-200 truncate bg-[#09152b]">
                            {item.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Goal Core Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nombre del objetivo *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Comprar un Auto, Viajar de Vacaciones..."
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Categoría *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DreamCategory)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                >
                  {DREAM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Importe total objetivo ({currency}) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="Ej: 10000000"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>

              {!editingDream && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Dinero ya ahorrado (opcional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={initialSaved}
                    onChange={(e) => setInitialSaved(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fecha estimada de cumplimiento
                </label>
                <input
                  type="date"
                  value={estimatedDate}
                  onChange={(e) => setEstimatedDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Descripción del sueño
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contá brevemente por qué este proyecto es importante para la familia..."
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Notas y observaciones
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Presupuestos, concesionaria, modelo buscado o acuerdos familiares..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingForm || photoUploading}
                className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                {savingForm
                  ? 'Guardando...'
                  : editingDream
                  ? 'Guardar cambios'
                  : 'Crear sueño'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  function renderTransactionModal() {
    if (!txModalDream) return null;
    const currentSaved = Math.max(0, Number(txModalDream.savedAmount) || 0);
    const oldSigned = editingMovement
      ? editingMovement.type === 'deposit'
        ? editingMovement.amount
        : -editingMovement.amount
      : 0;
    const baseSaved = Math.max(0, currentSaved - oldSigned);
    const remaining = Math.max(0, txModalDream.targetAmount - baseSaved);
    const amountNum = Math.max(0, Number(txAmount) || 0);
    const previewSaved = Math.max(0, baseSaved + (txType === 'deposit' ? amountNum : -amountNum));
    const previewPct = Math.min(100, Math.round((previewSaved / Math.max(1, txModalDream.targetAmount)) * 100));

    return (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4">
        <div
          className="fixed inset-0"
          onClick={() => {
            setEditingMovement(null);
            setTxModalDream(null);
          }}
        />
        <div className="relative z-10 w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden" />
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  txType === 'deposit'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                }`}
              >
                {txType === 'deposit' ? (
                  <ArrowUpCircle className="w-5 h-5" />
                ) : (
                  <ArrowDownCircle className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  {editingMovement
                    ? 'Editar movimiento'
                    : txType === 'deposit'
                    ? 'Agregar dinero al sueño'
                    : 'Registrar retiro'}
                </h3>
                <p className="text-xs text-slate-500 truncate">{txModalDream.title}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingMovement(null);
                setTxModalDream(null);
              }}
              className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveMovement} className="p-5 space-y-4">
            {txError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {txError}
              </div>
            )}

            {/* Toggle deposit/withdraw */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setTxType('deposit');
                  setTxError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                  txType === 'deposit'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                + Agregar dinero
              </button>
              <button
                type="button"
                onClick={() => {
                  setTxType('withdraw');
                  setTxError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                  txType === 'withdraw'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                - Registrar retiro
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Importe ({currency}) *
              </label>
              <input
                type="number"
                required
                autoFocus
                min="1"
                step="any"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="Ej: 500000"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-base font-bold tabular-nums"
              />
              {txType === 'deposit' && remaining > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    { label: '10% restante', val: Math.max(1, Math.round(remaining * 0.1)) },
                    { label: '25% restante', val: Math.max(1, Math.round(remaining * 0.25)) },
                    { label: 'Completar meta', val: Math.round(remaining) },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setTxAmount(String(chip.val))}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      {chip.label} ({formatMoney(chip.val, currency)})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Integrante que {txType === 'deposit' ? 'aporta' : 'retira'}
                </label>
                <select
                  value={txMemberUid}
                  onChange={(e) => setTxMemberUid(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-medium"
                >
                  {members.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nota o detalle (opcional)
              </label>
              <input
                type="text"
                maxLength={140}
                value={txNote}
                onChange={(e) => setTxNote(e.target.value)}
                placeholder="Ej: Aporte mensual, aguinaldo, venta..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
              />
            </div>

            {!editingMovement && txType === 'deposit' && canLogFinance && (
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={txSyncFinance}
                  onChange={(e) => setTxSyncFinance(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Registrar también como egreso en Finanzas Familiares
              </label>
            )}

            {/* Live Impact Summary */}
            <div className="rounded-xl bg-[#071226] border border-slate-800 p-3 flex items-center justify-between text-xs text-white">
              <div>
                <p className="text-slate-400">Nuevo acumulado</p>
                <p className="font-bold text-sm text-emerald-400 tabular-nums">
                  {formatMoney(previewSaved, currency)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-400">Nuevo avance</p>
                <p className="font-extrabold text-base tabular-nums">{previewPct}%</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingMovement(null);
                  setTxModalDream(null);
                }}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingTx}
                className={`min-h-[42px] px-5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 ${
                  txType === 'deposit'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                <Check className="w-4 h-4" />
                {savingTx
                  ? 'Guardando...'
                  : editingMovement
                  ? 'Guardar cambios'
                  : txType === 'deposit'
                  ? 'Confirmar aporte'
                  : 'Confirmar retiro'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ==================== MAIN PANEL GENERAL VIEW ====================
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm">
              <Target className="w-5 h-5" />
            </span>
            Sueños y Metas Familiares
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Visualizá cada sueño familiar con su fotografía rodeada por su anillo circular luminoso de progreso.
          </p>
        </div>

        {editable && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="min-h-[44px] px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-md transition-colors"
            >
              <Plus className="w-4 h-4" />
              Nuevo sueño
            </button>
          </div>
        )}
      </div>

      {actionFeedback && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {/* 5 Required General Statistics KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total ahorrado</span>
            <Wallet className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1.5 truncate">
            {formatMoney(stats.totalSaved, currency)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Suma acumulada familiar</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Objetivos activos</span>
            <Layers className="w-4 h-4 text-cyan-500" />
          </div>
          <p className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1.5">
            {stats.activeCount}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Metas en curso</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Objetivos cumplidos</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-lg sm:text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1.5">
            {stats.completedCount}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Sueños alcanzados</p>
        </div>

        <button
          type="button"
          disabled={!stats.mostAdvanced}
          onClick={() => {
            if (stats.mostAdvanced) setSelectedDreamId(stats.mostAdvanced.dream.id);
          }}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs hover:border-emerald-500/60 transition-colors disabled:opacity-80 disabled:cursor-default"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Más avanzado</span>
            <TrendingUp className="w-4 h-4 text-indigo-500" />
          </div>
          {stats.mostAdvanced ? (
            <>
              <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate mt-1.5">
                {Math.round(stats.mostAdvanced.pct)}% · {stats.mostAdvanced.dream.title}
              </p>
              <p className="text-[11px] accent-text font-semibold mt-0.5">Abrir detalle →</p>
            </>
          ) : (
            <>
              <p className="text-base font-bold text-slate-400 mt-1.5">—</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Sin activos en curso</p>
            </>
          )}
        </button>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pendiente de alcanzar</span>
            <Calendar className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-lg sm:text-xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-1.5 truncate">
            {formatMoney(stats.totalPending, currency)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Restante por reunir</p>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 space-y-3 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar sueño u objetivo..."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-8 text-xs sm:text-sm outline-none focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'active', label: 'Activos' },
                { id: 'completed', label: 'Cumplidos' },
                { id: 'paused', label: 'Pausados' },
              ] as { id: StatusFilter; label: string }[]
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                  statusFilter === st.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {(['Todas', ...DREAM_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                categoryFilter === cat
                  ? 'accent-bg border-transparent text-white shadow-xs'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Circular Showcase Grid OR Welcoming Empty State */}
      {familyDreams.length === 0 ? (
        <div className="rounded-3xl bg-gradient-to-br from-[#071124] via-[#0b1830] to-[#050b18] border border-slate-800 p-6 sm:p-10 text-white shadow-2xl space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 flex justify-center">
              <DreamCircleCard
                title="Comprar un Auto"
                category="Vehículos"
                targetAmount={10000000}
                savedAmount={6500000}
                ringColor="emerald"
                photoUrl={DREAM_TEMPLATES[0].photoUrl}
                currency={currency}
                size="md"
              />
            </div>

            <div className="lg:col-span-7 space-y-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                Ejemplo visual
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                Conviertan cada meta familiar en un círculo vivo de ahorro
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Cada objetivo muestra su fotografía en el centro rodeada por un anillo luminoso que avanza automáticamente con cada aporte familiar. Creá tantos sueños como quieran y seguí cuánto aportó cada integrante.
              </p>

              {editable && (
                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => openCreateModal(DREAM_TEMPLATES[0])}
                    className="min-h-[44px] px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg"
                  >
                    <Plus className="w-4 h-4" />
                    Crear "Comprar un Auto"
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateModal()}
                    className="min-h-[44px] px-5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
                  >
                    Personalizar desde cero
                  </button>
                </div>
              )}
            </div>
          </div>

          {editable && (
            <div className="pt-6 border-t border-white/10 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                O elegí una idea rápida para empezar ahora
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {DREAM_TEMPLATES.map((tpl) => {
                  const TplIcon = getDreamCategoryIcon(tpl.category);
                  return (
                    <button
                      key={tpl.title}
                      type="button"
                      onClick={() => openCreateModal(tpl)}
                      className="rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-3 text-left transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-emerald-400">
                        <TplIcon className="w-4 h-4" />
                        <Plus className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                      <p className="text-xs font-bold text-white truncate">{tpl.title}</p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {tpl.category} · {formatMoney(tpl.targetAmount, currency)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : filteredDreams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            No hay sueños que coincidan con los filtros seleccionados.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('Todas');
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold"
          >
            Mostrar todos los objetivos
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredDreams.map((dream) => {
            const CatIcon = getDreamCategoryIcon(dream.category);
            const isCompleted = dream.savedAmount >= dream.targetAmount && dream.status !== 'paused';
            const ringTheme = DREAM_RING_THEMES[dream.ringColor] ?? DREAM_RING_THEMES.emerald;

            return (
              <div
                key={dream.id}
                className="rounded-3xl bg-gradient-to-b from-[#071124] to-[#040914] border border-slate-800/90 p-4 sm:p-5 shadow-2xl flex flex-col justify-between gap-4 hover:border-slate-700 transition-colors"
              >
                {/* Top Card Metadata Row */}
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 text-[11px] font-semibold text-slate-200">
                    <CatIcon className="w-3.5 h-3.5" />
                    {dream.category}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                        isCompleted
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : dream.status === 'paused'
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                          : ringTheme.badgeBgClass
                      }`}
                    >
                      {isCompleted ? 'Cumplido' : STATUS_LABELS[dream.status]}
                    </span>
                    {editable && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(dream, 'photo')}
                          title="Cambiar fotografía"
                          aria-label={`Cambiar fotografía de ${dream.title}`}
                          className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors"
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(dream, 'all')}
                          title="Editar sueño"
                          aria-label={`Editar ${dream.title}`}
                          className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === dream.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteDream(dream.id)}
                            className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(dream.id)}
                            title="Eliminar sueño"
                            aria-label={`Eliminar ${dream.title}`}
                            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-rose-600/80 text-slate-200 flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Central Circular Progress Ring + Photo */}
                <DreamCircleCard
                  title={dream.title}
                  category={dream.category}
                  targetAmount={dream.targetAmount}
                  savedAmount={dream.savedAmount}
                  ringColor={dream.ringColor}
                  photoUrl={dream.photoUrl}
                  currency={currency}
                  size="md"
                  onClick={() => setSelectedDreamId(dream.id)}
                />

                {/* Card Bottom Actions */}
                <div className="flex items-center gap-2 pt-1">
                  {editable && (
                    <>
                      <button
                        type="button"
                        onClick={() => openMovementModal(dream, 'deposit')}
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar dinero
                      </button>
                      <button
                        type="button"
                        onClick={() => openMovementModal(dream, 'withdraw')}
                        disabled={dream.savedAmount <= 0}
                        title="Registrar retiro"
                        className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 text-xs font-semibold inline-flex items-center justify-center disabled:opacity-40"
                      >
                        <ArrowDownCircle className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedDreamId(dream.id)}
                    className={`${
                      editable ? '' : 'flex-1'
                    } min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-white text-xs font-semibold inline-flex items-center justify-center`}
                  >
                    Detalle
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {renderFormModal()}
      {renderTransactionModal()}
    </div>
  );
};
