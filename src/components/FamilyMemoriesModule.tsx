import React, { useEffect, useMemo, useRef, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  AlertTriangle,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Heart,
  Hourglass,
  Lock,
  MapPin,
  Maximize2,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { AttachmentField } from './AttachmentField';
import { todayISO, type FamilyMemory } from '../types';

const ALBUM_OPTIONS: FamilyMemory['album'][] = [
  'Viajes',
  'Cumpleaños',
  'Logros',
  'Día a día',
  'Mascotas',
  'Hogar',
  'Cápsula',
];

function daysBetweenISO(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86400_000);
}

export const FamilyMemoriesModule: React.FC = () => {
  const { currentMember, members, canWrite } = useApp();
  const {
    familyMemories,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
    getCloudAttachmentUrl,
  } = useFamilyData();

  const editable = canWrite('family_memories');
  const today = todayISO();

  const [tab, setTab] = useState<'album' | 'capsules'>('album');
  const [albumFilter, setAlbumFilter] = useState<'all' | 'favorites' | FamilyMemory['album']>('all');
  const [memberFilter, setMemberFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Cloud photo URL cache
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const fetchedIdsRef = useRef<Set<string>>(new Set());

  // Lightbox / Slideshow state
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [slideshowPlaying, setSlideshowPlaying] = useState(false);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<FamilyMemory['kind']>('memory');
  const [title, setTitle] = useState('');
  const [album, setAlbum] = useState<FamilyMemory['album']>('Día a día');
  const [memoryDate, setMemoryDate] = useState(today);
  const [unlockDate, setUnlockDate] = useState('');
  const [location, setLocation] = useState('');
  const [taggedMembers, setTaggedMembers] = useState<string[]>([]);
  const [story, setStory] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeMemberNames = useMemo(
    () => members.filter((m) => m.status === 'active').map((m) => m.displayName),
    [members]
  );

  // Fetch cloud thumbnails lazily for unlocked items
  useEffect(() => {
    let cancelled = false;
    const toFetch = familyMemories.filter((m) => {
      if (!m.attachmentId) return false;
      if (m.kind === 'capsule' && (!m.opened || (m.unlockDate && m.unlockDate > today))) {
        return false;
      }
      return !fetchedIdsRef.current.has(m.attachmentId);
    });

    if (toFetch.length === 0) return;

    const loadBatch = async () => {
      for (const item of toFetch.slice(0, 20)) {
        const attId = item.attachmentId!;
        fetchedIdsRef.current.add(attId);
        try {
          const url = await getCloudAttachmentUrl(attId);
          if (!cancelled && url && url.startsWith('data:image/')) {
            setPhotoUrls((prev) => ({ ...prev, [attId]: url }));
          }
        } catch {
          // Ignore unavailable photo
        }
      }
    };
    void loadBatch();

    return () => {
      cancelled = true;
    };
  }, [familyMemories, today, getCloudAttachmentUrl]);

  const memoriesList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return familyMemories
      .filter((m) => m.kind === 'memory')
      .filter((m) => {
        if (albumFilter === 'favorites' && !m.isFavorite) return false;
        if (albumFilter !== 'all' && albumFilter !== 'favorites' && m.album !== albumFilter) {
          return false;
        }
        if (memberFilter !== 'all' && !m.taggedMembers.includes(memberFilter)) return false;
        if (
          q &&
          !`${m.title} ${m.story} ${m.location || ''} ${m.taggedMembers.join(' ')} ${m.authorName}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.memoryDate.localeCompare(a.memoryDate));
  }, [familyMemories, albumFilter, memberFilter, search]);

  const capsulesList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return familyMemories
      .filter((m) => m.kind === 'capsule')
      .filter((m) => {
        if (memberFilter !== 'all' && !m.taggedMembers.includes(memberFilter)) return false;
        if (
          q &&
          !`${m.title} ${m.location || ''} ${m.taggedMembers.join(' ')} ${m.authorName}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (a.unlockDate || '9999-99-99').localeCompare(b.unlockDate || '9999-99-99'));
  }, [familyMemories, memberFilter, search]);

  const unlockedAll = useMemo(() => {
    const source = tab === 'album' ? memoriesList : capsulesList.filter((c) => c.opened && (!c.unlockDate || c.unlockDate <= today));
    return source;
  }, [tab, memoriesList, capsulesList, today]);

  const stats = useMemo(() => {
    const totalMemories = familyMemories.filter((m) => m.kind === 'memory').length;
    const favoritesCount = familyMemories.filter((m) => m.isFavorite).length;
    const readyCapsules = familyMemories.filter(
      (m) => m.kind === 'capsule' && !m.opened && (!m.unlockDate || m.unlockDate <= today)
    ).length;
    const sealedCapsules = familyMemories.filter(
      (m) => m.kind === 'capsule' && (!m.opened || (m.unlockDate && m.unlockDate > today))
    ).length;
    return { totalMemories, favoritesCount, readyCapsules, sealedCapsules };
  }, [familyMemories, today]);

  // Lightbox keyboard & slideshow timer
  useEffect(() => {
    if (viewerIndex === null || unlockedAll.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewerIndex(null);
        setSlideshowPlaying(false);
      } else if (e.key === 'ArrowRight') {
        setViewerIndex((prev) => (prev === null ? null : (prev + 1) % unlockedAll.length));
      } else if (e.key === 'ArrowLeft') {
        setViewerIndex((prev) =>
          prev === null ? null : (prev - 1 + unlockedAll.length) % unlockedAll.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewerIndex, unlockedAll.length]);

  useEffect(() => {
    if (viewerIndex === null || !slideshowPlaying || unlockedAll.length <= 1) return;
    const timer = setInterval(() => {
      setViewerIndex((prev) => (prev === null ? null : (prev + 1) % unlockedAll.length));
    }, 4500);
    return () => clearInterval(timer);
  }, [viewerIndex, slideshowPlaying, unlockedAll.length]);

  const openNewModal = (targetKind: FamilyMemory['kind']) => {
    setEditingId(null);
    setKind(targetKind);
    setTitle('');
    setAlbum(targetKind === 'capsule' ? 'Cápsula' : 'Día a día');
    setMemoryDate(today);
    if (targetKind === 'capsule') {
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      setUnlockDate(nextYear.toISOString().slice(0, 10));
    } else {
      setUnlockDate('');
    }
    setLocation('');
    setTaggedMembers(currentMember ? [currentMember.displayName] : []);
    setStory('');
    setAttachmentId(undefined);
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (m: FamilyMemory) => {
    setEditingId(m.id);
    setKind(m.kind);
    setTitle(m.title);
    setAlbum(m.album);
    setMemoryDate(m.memoryDate);
    setUnlockDate(m.unlockDate || '');
    setLocation(m.location || '');
    setTaggedMembers(m.taggedMembers || []);
    setStory(m.story);
    setAttachmentId(m.attachmentId);
    setFormError(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanStory = story.trim();
    if (!cleanTitle || !cleanStory) {
      setFormError('Completa el título y la historia o mensaje.');
      return;
    }
    if (kind === 'capsule' && !unlockDate.trim()) {
      setFormError('Elegí la fecha futura en la que se podrá abrir la cápsula.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const existing = editingId ? familyMemories.find((m) => m.id === editingId) : undefined;
      const cleanTags = Array.from(new Set(taggedMembers.map((t) => t.trim()).filter(Boolean))).slice(0, 20);
      const isOpened =
        kind === 'memory'
          ? true
          : existing
          ? existing.opened
          : unlockDate <= today;

      const payload = {
        kind,
        title: cleanTitle.slice(0, 140),
        album,
        memoryDate: memoryDate || today,
        unlockDate:
          kind === 'capsule' && unlockDate.trim()
            ? unlockDate.trim().slice(0, 20)
            : editingId
            ? deleteField()
            : undefined,
        location: location.trim()
          ? location.trim().slice(0, 120)
          : editingId
          ? deleteField()
          : undefined,
        taggedMembers: cleanTags,
        story: cleanStory.slice(0, 2000),
        attachmentId: attachmentId ? attachmentId : editingId ? deleteField() : undefined,
        isFavorite: existing ? existing.isFavorite : false,
        opened: isOpened,
        authorName: (existing?.authorName || currentMember?.displayName || 'Integrante').slice(0, 80),
      };

      if (editingId) {
        await updateFamilyDoc('familyMemories', editingId, payload);
      } else {
        await createFamilyDoc('familyMemories', payload, 'mem', {
          title: kind === 'capsule' ? `Cápsula del tiempo: ${cleanTitle}` : `Recuerdo: ${cleanTitle}`,
          module: 'Recuerdos y Cápsula',
          isMilestone: true,
        });
      }
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el recuerdo.');
    } finally {
      setSaving(false);
    }
  };

  const toggleTaggedMember = (name: string) => {
    setTaggedMembers((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name].slice(0, 20)
    );
  };

  const currentViewerItem =
    viewerIndex !== null && viewerIndex >= 0 && viewerIndex < unlockedAll.length
      ? unlockedAll[viewerIndex]
      : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Recuerdos y Cápsula Familiar
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Álbum fotográfico con historias familiares, modo presentación y mensajes cerrados para abrir en fechas especiales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {unlockedAll.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setViewerIndex(0);
                setSlideshowPlaying(true);
              }}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Play className="w-3.5 h-3.5 accent-text" />
              Modo presentación
            </button>
          )}
          {editable && (
            <button
              type="button"
              onClick={() => openNewModal(tab === 'capsules' ? 'capsule' : 'memory')}
              className="min-h-[42px] px-4 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {tab === 'capsules' ? 'Sellar cápsula' : 'Guardar recuerdo'}
            </button>
          )}
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="ui-surface-card p-3.5">
          <span className="text-xs text-slate-500 dark:text-slate-400">Recuerdos en álbum</span>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.totalMemories}
          </p>
        </div>
        <div className="ui-surface-card p-3.5">
          <span className="text-xs text-slate-500 dark:text-slate-400">Favoritos</span>
          <p className="mt-1.5 text-xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {stats.favoritesCount}
          </p>
        </div>
        <div className="ui-surface-card p-3.5">
          <span className="text-xs text-slate-500 dark:text-slate-400">Cápsulas selladas</span>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.sealedCapsules}
          </p>
        </div>
        <div className="ui-surface-card p-3.5">
          <span className="text-xs text-slate-500 dark:text-slate-400">Listas para abrir</span>
          <p className="mt-1.5 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {stats.readyCapsules}
          </p>
        </div>
      </div>

      {/* Navigation & Filters */}
      <div className="ui-surface-card p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTab('album')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                tab === 'album'
                  ? 'accent-bg text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Álbum Familiar ({memoriesList.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('capsules')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                tab === 'capsules'
                  ? 'accent-bg text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Hourglass className="w-3.5 h-3.5" />
              Cápsula del Tiempo ({capsulesList.length})
              {stats.readyCapsules > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-md bg-emerald-500 text-white text-[10px] font-bold tabular-nums">
                  {stats.readyCapsules}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
            <select
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
            >
              <option value="all">Todos los integrantes</option>
              {activeMemberNames.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>

            <div className="relative min-w-[190px] flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar recuerdo, lugar o persona..."
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-8 text-xs outline-none focus:border-[var(--accent-600)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {tab === 'album' && (
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'favorites', label: 'Favoritos' },
                ...ALBUM_OPTIONS.filter((a) => a !== 'Cápsula').map((a) => ({ id: a, label: a })),
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAlbumFilter(opt.id as typeof albumFilter)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                  albumFilter === opt.id
                    ? 'accent-bg text-white border-transparent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: ALBUM */}
      {tab === 'album' && (
        <>
          {memoriesList.length === 0 ? (
            <div className="ui-surface-card p-8 text-center space-y-2">
              <Camera className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                El álbum familiar espera su primer recuerdo
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Subí fotos de viajes, cumpleaños, primeros logros o momentos cotidianos con la historia escrita para conservarlos siempre en familia.
              </p>
              {editable && (
                <button
                  type="button"
                  onClick={() => openNewModal('memory')}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Guardar primer recuerdo
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {memoriesList.map((mem, idx) => {
                const photoUrl = mem.attachmentId ? photoUrls[mem.attachmentId] : undefined;
                const isConfirmDel = confirmDeleteId === mem.id;
                return (
                  <article
                    key={mem.id}
                    className="ui-surface-card overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setViewerIndex(idx);
                          setSlideshowPlaying(false);
                        }}
                        className="w-full h-48 bg-slate-100 dark:bg-slate-800/80 relative overflow-hidden group text-left block"
                      >
                        {photoUrl ? (
                          <img
                            src={photoUrl}
                            alt={mem.title}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400">
                            <Camera className="w-8 h-8" />
                            <span className="text-[11px]">
                              {mem.attachmentId ? 'Cargando fotografía...' : 'Recuerdo escrito'}
                            </span>
                          </div>
                        )}
                        <span className="absolute bottom-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/60 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <Maximize2 className="w-3.5 h-3.5" />
                        </span>
                      </button>

                      <div className="p-4 space-y-2">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {mem.album} · {mem.memoryDate}
                          {mem.location ? ` · ${mem.location}` : ''}
                        </p>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                          {mem.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                          {mem.story}
                        </p>
                        {mem.taggedMembers.length > 0 && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 pt-1">
                            <Users className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{mem.taggedMembers.join(', ')}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400 truncate">Por {mem.authorName}</span>

                      <div className="flex items-center gap-1">
                        {editable && (
                          <button
                            type="button"
                            onClick={() =>
                              updateFamilyDoc('familyMemories', mem.id, { isFavorite: !mem.isFavorite })
                            }
                            className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 ${
                              mem.isFavorite ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'
                            }`}
                            title={mem.isFavorite ? 'Quitar de favoritos' : 'Marcar favorito'}
                          >
                            <Heart className={`w-3.5 h-3.5 ${mem.isFavorite ? 'fill-rose-500' : ''}`} />
                          </button>
                        )}

                        {editable && !isConfirmDel && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(mem)}
                              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                              title="Editar"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(mem.id)}
                              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {editable && isConfirmDel && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteFamilyDoc('familyMemories', mem.id);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[32px] px-2 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                            >
                              Eliminar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]"
                            >
                              No
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: TIME CAPSULES */}
      {tab === 'capsules' && (
        <>
          {capsulesList.length === 0 ? (
            <div className="ui-surface-card p-8 text-center space-y-2">
              <Hourglass className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No hay cápsulas del tiempo creadas todavía
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Escribí cartas o adjuntá fotos dedicadas a un cumpleaños, aniversario o año futuro. Permanecerán selladas hasta la fecha elegida.
              </p>
              {editable && (
                <button
                  type="button"
                  onClick={() => openNewModal('capsule')}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Sellar primera cápsula
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {capsulesList.map((cap) => {
                const targetDate = cap.unlockDate || today;
                const dateReached = targetDate <= today;
                const isRevealed = dateReached && cap.opened;
                const daysLeft = Math.max(0, daysBetweenISO(today, targetDate));
                const photoUrl = isRevealed && cap.attachmentId ? photoUrls[cap.attachmentId] : undefined;
                const isConfirmDel = confirmDeleteId === cap.id;

                return (
                  <article key={cap.id} className="ui-surface-card p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            Sellada el {cap.memoryDate} · Abre el {targetDate}
                          </p>
                          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                            {cap.title}
                          </h3>
                        </div>
                        {isRevealed ? (
                          <Unlock className="w-5 h-5 text-emerald-600 shrink-0" />
                        ) : (
                          <Lock className="w-5 h-5 text-amber-600 shrink-0" />
                        )}
                      </div>

                      {cap.taggedMembers.length > 0 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Para: <strong className="text-slate-800 dark:text-slate-200">{cap.taggedMembers.join(', ')}</strong>
                        </p>
                      )}

                      {!isRevealed ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-5 text-center space-y-2.5">
                          {dateReached ? (
                            <>
                              <Sparkles className="w-7 h-7 text-emerald-600 mx-auto" />
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                ¡Llegó la fecha de apertura!
                              </p>
                              <p className="text-xs text-slate-500">
                                Esta cápsula de {cap.authorName} ya puede revelarse.
                              </p>
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateFamilyDoc('familyMemories', cap.id, { opened: true })
                                  }
                                  className="mt-1 inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl accent-bg text-white text-xs font-semibold shadow-sm"
                                >
                                  <Unlock className="w-4 h-4" />
                                  Abrir cápsula ahora
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <Lock className="w-7 h-7 text-amber-500 mx-auto" />
                              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                Sellada · Faltan {daysLeft} {daysLeft === 1 ? 'día' : 'días'}
                              </p>
                              <p className="text-xs text-slate-500">
                                El mensaje y la fotografía permanecerán ocultos hasta el {targetDate}.
                              </p>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {photoUrl && (
                            <img
                              src={photoUrl}
                              alt={cap.title}
                              className="w-full h-48 object-cover rounded-xl"
                            />
                          )}
                          <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed bg-slate-50 dark:bg-slate-950 rounded-xl p-3.5 border border-slate-100 dark:border-slate-800">
                            {cap.story}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-xs text-slate-400">Escrita por {cap.authorName}</span>

                      {editable && !isConfirmDel && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cap.id)}
                          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600"
                          title="Eliminar cápsula"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {editable && isConfirmDel && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyDoc('familyMemories', cap.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            No
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* FULLSCREEN LIGHTBOX & SLIDESHOW */}
      {currentViewerItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 text-white flex flex-col justify-between p-4 sm:p-6"
          onClick={() => {
            setViewerIndex(null);
            setSlideshowPlaying(false);
          }}
        >
          <div className="flex items-center justify-between gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="min-w-0">
              <p className="text-xs text-slate-400 tabular-nums">
                {currentViewerItem.album} · {currentViewerItem.memoryDate} ·{' '}
                {(viewerIndex ?? 0) + 1} / {unlockedAll.length}
              </p>
              <h2 className="text-base sm:text-lg font-bold truncate">{currentViewerItem.title}</h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {unlockedAll.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSlideshowPlaying((p) => !p)}
                  className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {slideshowPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      Pausar
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      Presentación
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setViewerIndex(null);
                  setSlideshowPlaying(false);
                }}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 flex items-center justify-center relative my-4 min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            {unlockedAll.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setViewerIndex((prev) =>
                    prev === null ? 0 : (prev - 1 + unlockedAll.length) % unlockedAll.length
                  )
                }
                className="absolute left-2 z-10 w-10 h-10 rounded-full bg-black/50 hover:bg-black/80 flex items-center justify-center"
                aria-label="Anterior"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {currentViewerItem.attachmentId && photoUrls[currentViewerItem.attachmentId] ? (
              <img
                src={photoUrls[currentViewerItem.attachmentId]}
                alt={currentViewerItem.title}
                className="max-h-[65vh] max-w-full object-contain rounded-2xl shadow-2xl"
              />
            ) : (
              <div className="max-w-xl w-full rounded-2xl bg-slate-900 border border-slate-800 p-6 sm:p-8 text-center space-y-3">
                <Camera className="w-10 h-10 text-slate-500 mx-auto" />
                <p className="text-base sm:text-lg font-semibold">{currentViewerItem.title}</p>
                <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {currentViewerItem.story}
                </p>
              </div>
            )}

            {unlockedAll.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setViewerIndex((prev) => (prev === null ? 0 : (prev + 1) % unlockedAll.length))
                }
                className="absolute right-2 z-10 w-10 h-10 rounded-full bg-black/50 hover:bg-black/80 flex items-center justify-center"
                aria-label="Siguiente"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="max-w-3xl mx-auto w-full text-center space-y-1.5" onClick={(e) => e.stopPropagation()}>
            {currentViewerItem.attachmentId && photoUrls[currentViewerItem.attachmentId] && (
              <p className="text-sm text-slate-200 leading-relaxed">{currentViewerItem.story}</p>
            )}
            <p className="text-xs text-slate-400">
              {currentViewerItem.taggedMembers.length > 0
                ? `Con: ${currentViewerItem.taggedMembers.join(', ')} · `
                : ''}
              {currentViewerItem.location ? `${currentViewerItem.location} · ` : ''}
              Guardado por {currentViewerItem.authorName}
            </p>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4"
          onClick={() => setShowModal(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId
                  ? 'Editar recuerdo'
                  : kind === 'capsule'
                  ? 'Sellar nueva cápsula del tiempo'
                  : 'Guardar recuerdo familiar'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Modalidad
                </label>
                <select
                  value={kind}
                  onChange={(e) => {
                    const next = e.target.value as FamilyMemory['kind'];
                    setKind(next);
                    if (next === 'capsule') setAlbum('Cápsula');
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="memory">Recuerdo del álbum</option>
                  <option value="capsule">Cápsula del tiempo (con fecha)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Álbum
                </label>
                <select
                  value={album}
                  onChange={(e) => setAlbum(e.target.value as FamilyMemory['album'])}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                >
                  {ALBUM_OPTIONS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Título *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    kind === 'capsule'
                      ? 'Ej. Para abrir en el cumpleaños 18 de Mateo'
                      : 'Ej. Primer viaje a la nieve en familia'
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  <Calendar className="w-3.5 h-3.5 inline mr-1" />
                  Fecha del momento
                </label>
                <input
                  type="date"
                  value={memoryDate}
                  onChange={(e) => setMemoryDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                />
              </div>

              {kind === 'capsule' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Fecha de apertura *
                  </label>
                  <input
                    type="date"
                    required
                    value={unlockDate}
                    onChange={(e) => setUnlockDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    <MapPin className="w-3.5 h-3.5 inline mr-1" />
                    Lugar (opcional)
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Ej. Bariloche, Casa de los abuelos"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Integrantes etiquetados
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {activeMemberNames.map((name) => {
                    const selected = taggedMembers.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => toggleTaggedMember(name)}
                        className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium border transition-colors ${
                          selected
                            ? 'accent-bg text-white border-transparent'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Historia o mensaje *
                </label>
                <textarea
                  rows={4}
                  required
                  value={story}
                  onChange={(e) => setStory(e.target.value)}
                  placeholder="Contá qué pasó este día o escribí una carta para el futuro..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <AttachmentField
                  attachmentId={attachmentId}
                  onChange={setAttachmentId}
                  accept="image/*"
                  label="Adjuntar fotografía del recuerdo"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving ? 'Guardando...' : kind === 'capsule' ? 'Sellar cápsula' : 'Guardar recuerdo'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
