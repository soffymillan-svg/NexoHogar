import React, { useMemo, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Film,
  Gamepad2,
  Heart,
  MapPin,
  Pencil,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import type { FamilyLibraryItem } from '../types';

const MEDIA_TYPES: {
  id: FamilyLibraryItem['mediaType'];
  label: string;
  singular: string;
  creatorLabel: string;
  locationLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'movie',
    label: 'Películas y Series',
    singular: 'Película / Serie',
    creatorLabel: 'Director / Género',
    locationLabel: 'Plataforma (Netflix, Cine...)',
    icon: Film,
  },
  {
    id: 'book',
    label: 'Libros y Cómics',
    singular: 'Libro',
    creatorLabel: 'Autor / Editorial',
    locationLabel: 'Formato o ubicación (Estante, Kindle...)',
    icon: BookOpen,
  },
  {
    id: 'game',
    label: 'Juegos',
    singular: 'Juego',
    creatorLabel: 'Jugadores / Tipo',
    locationLabel: 'Consola o mueble',
    icon: Gamepad2,
  },
  {
    id: 'place',
    label: 'Salidas y Lugares',
    singular: 'Salida / Lugar',
    creatorLabel: 'Plan / Categoría',
    locationLabel: 'Barrio o dirección',
    icon: MapPin,
  },
];

const STATUS_META: Record<
  FamilyLibraryItem['status'],
  { label: string; next: FamilyLibraryItem['status']; nextLabel: string; tone: string }
> = {
  pending: {
    label: 'Por ver / hacer',
    next: 'in_progress',
    nextLabel: 'Empezar',
    tone: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
  },
  in_progress: {
    label: 'En curso',
    next: 'completed',
    nextLabel: 'Completar',
    tone: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800',
  },
  completed: {
    label: 'Completado',
    next: 'pending',
    nextLabel: 'Repetir',
    tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
  },
};

export const FamilyLibraryModule: React.FC = () => {
  const { currentMember, members, canWrite } = useApp();
  const { familyLibrary, createFamilyDoc, updateFamilyDoc, deleteFamilyDoc } = useFamilyData();

  const editable = canWrite('family_library');

  const [typeFilter, setTypeFilter] = useState<'all' | FamilyLibraryItem['mediaType']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FamilyLibraryItem['status']>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [search, setSearch] = useState('');

  const [pickedItem, setPickedItem] = useState<FamilyLibraryItem | null>(null);
  const [pickEmptyNotice, setPickEmptyNotice] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form state
  const [mediaType, setMediaType] = useState<FamilyLibraryItem['mediaType']>('movie');
  const [title, setTitle] = useState('');
  const [creatorOrAuthor, setCreatorOrAuthor] = useState('');
  const [platformOrLocation, setPlatformOrLocation] = useState('');
  const [status, setStatus] = useState<FamilyLibraryItem['status']>('pending');
  const [rating, setRating] = useState<number>(0);
  const [isFavorite, setIsFavorite] = useState(false);
  const [recommendedBy, setRecommendedBy] = useState(currentMember?.displayName || '');
  const [borrowedBy, setBorrowedBy] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const memberNames = useMemo(
    () => members.filter((m) => m.status === 'active').map((m) => m.displayName),
    [members]
  );

  const summary = useMemo(() => {
    const pending = familyLibrary.filter((i) => i.status === 'pending').length;
    const inProgress = familyLibrary.filter((i) => i.status === 'in_progress').length;
    const completed = familyLibrary.filter((i) => i.status === 'completed').length;
    const favorites = familyLibrary.filter((i) => i.isFavorite).length;
    const lent = familyLibrary.filter((i) => Boolean(i.borrowedBy?.trim())).length;
    return { pending, inProgress, completed, favorites, lent };
  }, [familyLibrary]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...familyLibrary]
      .filter((item) => {
        if (typeFilter !== 'all' && item.mediaType !== typeFilter) return false;
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (onlyFavorites && !item.isFavorite) return false;
        if (q) {
          const hay = `${item.title} ${item.creatorOrAuthor || ''} ${item.platformOrLocation || ''} ${
            item.recommendedBy || ''
          } ${item.borrowedBy || ''} ${item.notes || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
        const order: Record<FamilyLibraryItem['status'], number> = {
          in_progress: 0,
          pending: 1,
          completed: 2,
        };
        if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
        return a.title.localeCompare(b.title);
      });
  }, [familyLibrary, typeFilter, statusFilter, onlyFavorites, search]);

  const handleRandomPick = () => {
    setPickEmptyNotice(null);
    const base = familyLibrary.filter((item) => item.status === 'pending');
    const scoped = typeFilter !== 'all' ? base.filter((i) => i.mediaType === typeFilter) : base;
    const pool = scoped.length > 0 ? scoped : base;
    if (pool.length === 0) {
      setPickedItem(null);
      setPickEmptyNotice('No hay elementos pendientes para elegir al azar. Agrega alguno primero.');
      return;
    }
    let choice = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && pickedItem && choice.id === pickedItem.id) {
      const others = pool.filter((p) => p.id !== pickedItem.id);
      choice = others[Math.floor(Math.random() * others.length)];
    }
    setPickedItem(choice);
  };

  const resetForm = () => {
    setEditingId(null);
    setMediaType(typeFilter === 'all' ? 'movie' : typeFilter);
    setTitle('');
    setCreatorOrAuthor('');
    setPlatformOrLocation('');
    setStatus('pending');
    setRating(0);
    setIsFavorite(false);
    setRecommendedBy(currentMember?.displayName || '');
    setBorrowedBy('');
    setNotes('');
  };

  const openEdit = (item: FamilyLibraryItem) => {
    setEditingId(item.id);
    setMediaType(item.mediaType);
    setTitle(item.title);
    setCreatorOrAuthor(item.creatorOrAuthor || '');
    setPlatformOrLocation(item.platformOrLocation || '');
    setStatus(item.status);
    setRating(typeof item.rating === 'number' ? item.rating : 0);
    setIsFavorite(Boolean(item.isFavorite));
    setRecommendedBy(item.recommendedBy || '');
    setBorrowedBy(item.borrowedBy || '');
    setNotes(item.notes || '');
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().slice(0, 140);
    if (!cleanTitle) return;
    setSaving(true);
    try {
      const cleanRating = Math.max(0, Math.min(5, Math.round(rating)));
      const cleanCreator = creatorOrAuthor.trim().slice(0, 100);
      const cleanPlatform = platformOrLocation.trim().slice(0, 80);
      const cleanRec = recommendedBy.trim().slice(0, 80);
      const cleanBorrowed = borrowedBy.trim().slice(0, 80);
      const cleanNotes = notes.trim().slice(0, 400);

      if (editingId) {
        await updateFamilyDoc('familyLibrary', editingId, {
          mediaType,
          title: cleanTitle,
          status,
          isFavorite,
          rating: cleanRating > 0 ? cleanRating : deleteField(),
          creatorOrAuthor: cleanCreator ? cleanCreator : deleteField(),
          platformOrLocation: cleanPlatform ? cleanPlatform : deleteField(),
          recommendedBy: cleanRec ? cleanRec : deleteField(),
          borrowedBy: cleanBorrowed ? cleanBorrowed : deleteField(),
          notes: cleanNotes ? cleanNotes : deleteField(),
        });
      } else {
        await createFamilyDoc(
          'familyLibrary',
          {
            mediaType,
            title: cleanTitle,
            status,
            isFavorite,
            ...(cleanRating > 0 ? { rating: cleanRating } : {}),
            ...(cleanCreator ? { creatorOrAuthor: cleanCreator } : {}),
            ...(cleanPlatform ? { platformOrLocation: cleanPlatform } : {}),
            ...(cleanRec ? { recommendedBy: cleanRec } : {}),
            ...(cleanBorrowed ? { borrowedBy: cleanBorrowed } : {}),
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          },
          'lib'
        );
      }
      resetForm();
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const activeMediaMeta = MEDIA_TYPES.find((m) => m.id === mediaType) || MEDIA_TYPES[0];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Film className="w-6 h-6 accent-text shrink-0" />
            Películas, Libros y Ocio
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Lista compartida de series, libros, juegos de mesa y salidas familiares con calificación y préstamos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRandomPick}
            className="flex-1 sm:flex-none min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
          >
            <Shuffle className="w-4 h-4 accent-text" />
            ¿Qué elegimos hoy?
          </button>
          {editable && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="flex-1 sm:flex-none min-h-[42px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Agregar título o plan
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="ui-surface-card p-3">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-amber-500" /> Pendientes
          </p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{summary.pending}</p>
        </div>
        <div className="ui-surface-card p-3">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-sky-500" /> En curso
          </p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{summary.inProgress}</p>
        </div>
        <div className="ui-surface-card p-3">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Completados
          </p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{summary.completed}</p>
        </div>
        <div className="ui-surface-card p-3">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <Heart className="w-3.5 h-3.5 text-rose-500" /> Favoritos
          </p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{summary.favorites}</p>
        </div>
        <div className="ui-surface-card p-3 col-span-2 sm:col-span-1">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5 text-indigo-500" /> Prestados
          </p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{summary.lent}</p>
        </div>
      </div>

      {/* Random pick highlight */}
      {pickEmptyNotice && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
          <span>{pickEmptyNotice}</span>
          <button type="button" onClick={() => setPickEmptyNotice(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {pickedItem && (
        <div className="rounded-2xl border-2 accent-border accent-soft-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide accent-text flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              Sugerencia aleatoria del día · {MEDIA_TYPES.find((m) => m.id === pickedItem.mediaType)?.singular}
            </span>
            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">{pickedItem.title}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {[pickedItem.creatorOrAuthor, pickedItem.platformOrLocation, pickedItem.recommendedBy ? `Propuesto por ${pickedItem.recommendedBy}` : '']
                .filter(Boolean)
                .join(' · ') || 'Listo para disfrutar en familia'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRandomPick}
              className="px-3 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Shuffle className="w-3.5 h-3.5" /> Otro azar
            </button>
            {editable && (
              <button
                type="button"
                onClick={async () => {
                  await updateFamilyDoc('familyLibrary', pickedItem.id, { status: 'in_progress' });
                  setPickedItem(null);
                }}
                className="px-3.5 min-h-[38px] rounded-xl accent-bg text-white text-xs font-semibold"
              >
                ¡Vamos con este!
              </button>
            )}
            <button
              type="button"
              onClick={() => setPickedItem(null)}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600"
              aria-label="Cerrar sugerencia"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="ui-surface-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`px-3 min-h-[36px] rounded-xl text-xs font-medium transition-colors ${
              typeFilter === 'all'
                ? 'accent-bg text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Todos ({familyLibrary.length})
          </button>
          {MEDIA_TYPES.map((mt) => {
            const Icon = mt.icon;
            const count = familyLibrary.filter((i) => i.mediaType === mt.id).length;
            return (
              <button
                key={mt.id}
                type="button"
                onClick={() => setTypeFilter(mt.id)}
                className={`px-3 min-h-[36px] rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  typeFilter === mt.id
                    ? 'accent-bg text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {mt.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar título, autor, plataforma, quién lo recomendó..."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="all">Cualquier estado</option>
              <option value="pending">Por ver / hacer</option>
              <option value="in_progress">En curso</option>
              <option value="completed">Completado</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlyFavorites((prev) => !prev)}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                onlyFavorites
                  ? 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-rose-500 text-rose-500' : ''}`} />
              Favoritos
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && editable && (
        <form onSubmit={handleSubmit} className="ui-surface-card ui-section-pad space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {editingId ? 'Editar elemento de ocio' : 'Nuevo libro, película, juego o salida'}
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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MEDIA_TYPES.map((mt) => {
              const Icon = mt.icon;
              return (
                <button
                  key={mt.id}
                  type="button"
                  onClick={() => setMediaType(mt.id)}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 ${
                    mediaType === mt.id
                      ? 'accent-bg text-white border-transparent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate">{mt.singular}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Título *</label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Intensamente 2, El Principito, Catan..."
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">{activeMediaMeta.creatorLabel}</label>
              <input
                type="text"
                maxLength={100}
                value={creatorOrAuthor}
                onChange={(e) => setCreatorOrAuthor(e.target.value)}
                placeholder="Opcional"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">{activeMediaMeta.locationLabel}</label>
              <input
                type="text"
                maxLength={80}
                value={platformOrLocation}
                onChange={(e) => setPlatformOrLocation(e.target.value)}
                placeholder="Opcional"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as FamilyLibraryItem['status'])}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="pending">Por ver / hacer</option>
                <option value="in_progress">En curso</option>
                <option value="completed">Completado</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Propuesto por</label>
              <input
                type="text"
                list="lib-member-list"
                maxLength={80}
                value={recommendedBy}
                onChange={(e) => setRecommendedBy(e.target.value)}
                placeholder="Nombre del integrante"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <datalist id="lib-member-list">
                {memberNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Prestado a (si aplica)</label>
              <input
                type="text"
                maxLength={80}
                value={borrowedBy}
                onChange={(e) => setBorrowedBy(e.target.value)}
                placeholder="Ej. Tía Laura (para libros/juegos)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500">Valoración familiar:</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating((prev) => (prev === star ? 0 : star))}
                    className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title={`${star} estrellas`}
                  >
                    <Star
                      className={`w-4 h-4 ${
                        star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isFavorite}
                onChange={(e) => setIsFavorite(e.target.checked)}
                className="rounded"
              />
              Marcar como favorito de la familia
            </label>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">Notas o reseña</label>
            <textarea
              rows={2}
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Ideal para ver el viernes con pochoclos, capítulo 4 pendiente..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 min-h-[42px] rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingId ? 'Actualizar' : 'Guardar'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {filteredItems.length === 0 ? (
        <div className="ui-surface-card p-8 text-center space-y-2">
          <Film className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Todavía no hay títulos o planes en esta vista
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Anota películas pendientes, libros de los chicos, juegos de mesa o paseos para decidir rápido qué hacer en familia.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredItems.map((item) => {
            const mediaMeta = MEDIA_TYPES.find((m) => m.id === item.mediaType) || MEDIA_TYPES[0];
            const MediaIcon = mediaMeta.icon;
            const statusMeta = STATUS_META[item.status];
            return (
              <div
                key={item.id}
                className="ui-surface-card p-4 flex flex-col justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
                        <MediaIcon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-[11px] font-medium text-slate-400 block truncate">
                          {mediaMeta.singular}
                          {item.platformOrLocation ? ` · ${item.platformOrLocation}` : ''}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{item.title}</h3>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!editable}
                      onClick={() => updateFamilyDoc('familyLibrary', item.id, { isFavorite: !item.isFavorite })}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 shrink-0"
                      title={item.isFavorite ? 'Quitar de favoritos' : 'Marcar favorito'}
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          item.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-slate-400'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className={`px-2 py-0.5 rounded-lg border font-medium ${statusMeta.tone}`}>
                      {statusMeta.label}
                    </span>
                    {item.creatorOrAuthor && (
                      <span className="text-slate-600 dark:text-slate-300 truncate">{item.creatorOrAuthor}</span>
                    )}
                  </div>

                  {item.borrowedBy && (
                    <p className="text-[11px] text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-lg px-2.5 py-1 inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      Prestado a: <strong>{item.borrowedBy}</strong>
                    </p>
                  )}

                  {item.notes && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{item.notes}</p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          disabled={!editable}
                          onClick={() =>
                            updateFamilyDoc('familyLibrary', item.id, {
                              rating: item.rating === star ? deleteField() : star,
                            })
                          }
                          className="p-0.5 disabled:cursor-default"
                          title={`Calificar ${star}/5`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              star <= (item.rating || 0)
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300 dark:text-slate-700'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    {item.recommendedBy && (
                      <span className="text-[11px] text-slate-400 truncate">Por {item.recommendedBy}</span>
                    )}
                  </div>
                </div>

                {editable && (
                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => updateFamilyDoc('familyLibrary', item.id, { status: statusMeta.next })}
                      className="px-2.5 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {statusMeta.nextLabel}
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="Editar"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('familyLibrary', item.id);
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
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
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
