import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteField } from 'firebase/firestore';
import {
  Bookmark,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  Film,
  Flame,
  Gamepad2,
  Heart,
  Home,
  Info,
  KeyRound,
  Layers,
  Loader2,
  MapPin,
  Pencil,
  Play,
  Plus,
  Power,
  Radio,
  RefreshCw,
  RotateCw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Tv,
  Upload,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { useUiPreferences } from '../context/UiPreferencesContext';
import {
  ALL_GENRE_OPTIONS,
  ANIMATION_SUBCATEGORIES,
  ANIME_SUBCATEGORIES,
  ARGENTINA_PLATFORMS,
  DEFAULT_FILTERS,
  DOCUMENTARY_SUBCATEGORIES,
  type EntertainmentDetail,
  type EntertainmentPreferences,
  type EntertainmentSummary,
  MOVIE_SUBCATEGORIES,
  type OpenLibraryBookResult,
  PLATFORM_MAP,
  type PlatformKey,
  SERIES_SUBCATEGORIES,
  type SearchFilterState,
  type WeeklyCatalogState,
  applyCatalogFilters,
  buildPersonalizedFeed,
  fetchWeeklyBillboard,
  fetchPlatformCatalog,
  formatRelativeUpdateEs,
  isWeeklyCacheStale,
  kindLabelEs,
  loadCachedWeeklyCatalog,
  loadPreferences,
  savePreferences,
  searchEntertainmentCatalog,
  searchOpenLibraryBooks,
} from '../services/entertainmentApi';
import type { FamilyLibraryItem } from '../types';
import { MediaDetailModal } from './entertainment/MediaDetailModal';
import { MediaPosterCard, PlatformBadgeIcon } from './entertainment/PlatformBrand';
import { ModoTvView } from './entertainment/ModoTvView';
import { IptvPlayerModal } from './entertainment/IptvPlayerModal';
import { fetchM3uPlaylistFromServer, parseM3uPlaylist } from '../services/iptvParser';
import type { FamilyIptvChannel, FamilyIptvList } from '../types';

type SectionKey =
  | 'inicio'
  | 'cartelera'
  | 'estrenos'
  | 'peliculas'
  | 'series'
  | 'animacion'
  | 'anime'
  | 'documentales'
  | 'plataformas'
  | 'recomendados'
  | 'mi_lista'
  | 'ocio_libros';

const MENU_SECTIONS: { key: SectionKey; label: string; icon: React.FC<{ className?: string }> }[] = [
  { key: 'inicio', label: 'Inicio', icon: Home },
  { key: 'cartelera', label: 'Cartelera de la semana', icon: Calendar },
  { key: 'estrenos', label: 'Estrenos', icon: Flame },
  { key: 'peliculas', label: 'Películas', icon: Film },
  { key: 'series', label: 'Series', icon: Tv },
  { key: 'animacion', label: 'Dibujos y animación', icon: Sparkles },
  { key: 'anime', label: 'Anime', icon: Compass },
  { key: 'documentales', label: 'Documentales', icon: Video },
  { key: 'plataformas', label: 'Por plataformas', icon: Layers },
  { key: 'recomendados', label: 'Recomendados para vos', icon: Star },
  { key: 'mi_lista', label: 'Mi lista', icon: Bookmark },
  { key: 'ocio_libros', label: 'Libros y otros contenidos de ocio', icon: BookOpen },
];

const LEISURE_TYPES: {
  id: FamilyLibraryItem['mediaType'];
  label: string;
  singular: string;
  creatorLabel: string;
  locationLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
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
  {
    id: 'movie',
    label: 'Películas y Series',
    singular: 'Película / Serie',
    creatorLabel: 'Director / Género',
    locationLabel: 'Plataforma (Netflix, Prime...)',
    icon: Film,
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

function uidForSavedItem(item: FamilyLibraryItem): string | null {
  if (!item.externalSource || !item.externalId) return null;
  if (item.externalSource === 'tmdb') {
    const media = item.mediaSubtype === 'series' ? 'tv' : 'movie';
    return `tmdb:${media}:${item.externalId}`;
  }
  return `${item.externalSource}:${item.externalId}`;
}

interface CarouselRowProps {
  title: string;
  subtitle?: string;
  items: EntertainmentSummary[];
  savedByUid: Map<string, FamilyLibraryItem>;
  onOpen: (item: EntertainmentSummary) => void;
  onQuickSave?: (item: EntertainmentSummary) => void;
  onToggleFavorite?: (item: EntertainmentSummary) => void;
  onSeeAll?: () => void;
}

const CarouselRow: React.FC<CarouselRowProps> = ({
  title,
  subtitle,
  items,
  savedByUid,
  onOpen,
  onQuickSave,
  onToggleFavorite,
  onSeeAll,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  if (items.length === 0) return null;

  const scrollByAmount = (dir: -1 | 1) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 480, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              className="text-xs font-semibold accent-text hover:underline mr-1"
            >
              Ver todo
            </button>
          )}
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            aria-label="Desplazar a la izquierda"
            className="hidden sm:flex w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            aria-label="Desplazar a la derecha"
            className="hidden sm:flex w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth"
      >
        {items.map((item) => (
          <div key={item.uid} className="snap-start">
            <MediaPosterCard
              item={item}
              savedItem={savedByUid.get(item.uid)}
              onOpen={onOpen}
              onQuickSave={onQuickSave}
              onToggleFavorite={onToggleFavorite}
              compact
            />
          </div>
        ))}
      </div>
    </section>
  );
};

export const FamilyLibraryModule: React.FC = () => {
  const { currentMember, members, canWrite } = useApp();
  const {
    familyLibrary,
    iptvLists,
    iptvChannels,
    createFamilyDoc,
    updateFamilyDoc,
    deleteFamilyDoc,
    batchImportIptvChannels,
    deleteIptvListChannels,
    deleteIptvChannelsBatch,
    deleteAllIptvData,
  } = useFamilyData();
  const editable = canWrite('family_library');

  // Dual mode: entertainment vs iptv
  const [appMode, setAppMode] = useState<'entertainment' | 'iptv'>('entertainment');
  const [showModoTv, setShowModoTv] = useState(false);
  const [iptvTab, setIptvTab] = useState<'lists' | 'live' | 'movies' | 'series' | 'favorites' | 'guide'>('lists');
  const [liveCategoryFilter, setLiveCategoryFilter] = useState<string>('all');
  const [importSourceMode, setImportSourceMode] = useState<'url' | 'provider' | 'text' | 'channel'>('url');
  const [newListName, setNewListName] = useState('');
  const [newListUrl, setNewListUrl] = useState('');
  const [newListRawText, setNewListRawText] = useState('');
  const [newChannelCategory, setNewChannelCategory] = useState<FamilyIptvChannel['category']>('live_tv');
  const [newChannelLogo, setNewChannelLogo] = useState('');
  const [newListUser, setNewListUser] = useState('');
  const [newListPass, setNewListPass] = useState('');
  const [importingIptv, setImportingIptv] = useState(false);
  const [refreshingListId, setRefreshingListId] = useState<string | null>(null);
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editingListName, setEditingListName] = useState('');
  const [iptvError, setIptvError] = useState<string | null>(null);
  const [iptvNotice, setIptvNotice] = useState<string | null>(null);
  const [playingChannel, setPlayingChannel] = useState<FamilyIptvChannel | null>(null);
  const [channelSearch, setChannelSearch] = useState('');
  const [confirmDeleteAllIptv, setConfirmDeleteAllIptv] = useState(false);
  const [deletingAllIptv, setDeletingAllIptv] = useState(false);
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string | null>(null);
  const [deletingListId, setDeletingListId] = useState<string | null>(null);
  const [confirmDeleteVisibleChannels, setConfirmDeleteVisibleChannels] = useState(false);
  const [deletingVisibleChannels, setDeletingVisibleChannels] = useState(false);
  const [deletingChannelId, setDeletingChannelId] = useState<string | null>(null);
  const [editingChannel, setEditingChannel] = useState<FamilyIptvChannel | null>(null);
  const [editChName, setEditChName] = useState('');
  const [editChUrl, setEditChUrl] = useState('');
  const [editChLogo, setEditChLogo] = useState('');
  const [editChGroup, setEditChGroup] = useState('');
  const [editChCategory, setEditChCategory] = useState<FamilyIptvChannel['category']>('live_tv');
  const [savingChEdit, setSavingChEdit] = useState(false);
  const [editChError, setEditChError] = useState<string | null>(null);

  const enabledListIds = useMemo(
    () => new Set(iptvLists.filter((l) => l.enabled !== false).map((l) => l.id)),
    [iptvLists]
  );

  const visibleIptvChannels = useMemo(
    () => iptvChannels.filter((c) => enabledListIds.has(c.listId)),
    [iptvChannels, enabledListIds]
  );

  const persistParsedPlaylist = async (params: {
    name: string;
    sourceType: FamilyIptvList['sourceType'];
    rawText: string;
    url?: string;
    username?: string;
    password?: string;
  }) => {
    const parsed = parseM3uPlaylist(params.rawText, {
      fallbackTitle: params.name,
      sourceUrl: params.url,
    });
    const liveTotal =
      parsed.counts.live_tv +
      parsed.counts.sports +
      parsed.counts.news +
      parsed.counts.kids +
      parsed.counts.music +
      parsed.counts.documentary +
      parsed.counts.other;

    const listId = await createFamilyDoc(
      'iptvLists',
      {
        name: params.name.trim().slice(0, 100) || 'Lista IPTV',
        sourceType: params.sourceType,
        ...(params.url && params.url.trim().length <= 1000 ? { url: params.url.trim() } : {}),
        ...(params.username ? { username: params.username.trim().slice(0, 80) } : {}),
        ...(params.password ? { password: params.password.trim().slice(0, 80) } : {}),
        enabled: true,
        channelCount: liveTotal,
        movieCount: parsed.counts.movie,
        seriesCount: parsed.counts.series,
        lastUpdated: new Date().toISOString().slice(0, 24),
      },
      'iptvl'
    );

    const importedCount = await batchImportIptvChannels(listId, parsed.channels);
    if (parsed.totalFound > importedCount) {
      setIptvNotice(
        `Lista "${params.name}" agregada: se importaron los primeros ${importedCount} de ${parsed.totalFound} elementos.`
      );
    } else {
      setIptvNotice(`Lista "${params.name}" agregada con ${importedCount} elementos organizados.`);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editable) return;
    setImportingIptv(true);
    setIptvError(null);
    setIptvNotice(null);
    try {
      const text = await file.text();
      const listName = file.name.replace(/\.[^/.]+$/, '') || 'Lista M3U';
      await persistParsedPlaylist({
        name: listName,
        sourceType: 'file',
        rawText: text,
      });
    } catch (err) {
      setIptvError(err instanceof Error ? err.message : 'No se pudo importar el archivo M3U.');
    } finally {
      setImportingIptv(false);
      if (e.target) e.target.value = '';
    }
  };

  const saveSingleDirectChannel = async (params: {
    name: string;
    streamUrl: string;
    category: FamilyIptvChannel['category'];
    logoUrl?: string;
  }) => {
    const normalizedStreamUrl = /^(https?:|rtmp:|rtsp:)\/\//i.test(params.streamUrl.trim())
      ? params.streamUrl.trim()
      : `https://${params.streamUrl.trim()}`;
    if (normalizedStreamUrl.length > 2000) {
      throw new Error('La URL del canal supera el máximo permitido de 2000 caracteres.');
    }
    const cleanLogo = (params.logoUrl || '').trim();
    const validLogo =
      cleanLogo && /^https?:\/\//i.test(cleanLogo) && cleanLogo.length <= 800 ? cleanLogo : undefined;

    const channelName = params.name.trim().slice(0, 140) || 'Canal en vivo';
    const isMovie = params.category === 'movie';
    const isSeries = params.category === 'series';
    const targetList = iptvLists.find((l) => l.name === 'Canales individuales');
    let targetListId = targetList?.id;

    if (!targetListId) {
      targetListId = await createFamilyDoc(
        'iptvLists',
        {
          name: 'Canales individuales',
          sourceType: 'url',
          enabled: true,
          channelCount: isMovie || isSeries ? 0 : 1,
          movieCount: isMovie ? 1 : 0,
          seriesCount: isSeries ? 1 : 0,
          lastUpdated: new Date().toISOString().slice(0, 24),
        },
        'iptvl'
      );
    } else if (targetList) {
      await updateFamilyDoc('iptvLists', targetList.id, {
        enabled: true,
        channelCount: (targetList.channelCount || 0) + (isMovie || isSeries ? 0 : 1),
        movieCount: (targetList.movieCount || 0) + (isMovie ? 1 : 0),
        seriesCount: (targetList.seriesCount || 0) + (isSeries ? 1 : 0),
        lastUpdated: new Date().toISOString().slice(0, 24),
      });
    }

    await batchImportIptvChannels(targetListId, [
      {
        name: channelName,
        streamUrl: normalizedStreamUrl,
        ...(validLogo ? { logoUrl: validLogo } : {}),
        groupTitle: 'Canales individuales',
        category: params.category,
        isFavorite: false,
      },
    ]);
    return channelName;
  };

  const handleUrlOrProviderImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable || !newListName.trim()) return;
    if (importSourceMode === 'text') {
      if (!newListRawText.trim()) return;
      setImportingIptv(true);
      setIptvError(null);
      setIptvNotice(null);
      try {
        await persistParsedPlaylist({
          name: newListName.trim(),
          sourceType: 'file',
          rawText: newListRawText,
        });
        setNewListName('');
        setNewListRawText('');
      } catch (err) {
        setIptvError(
          err instanceof Error ? err.message : 'No se pudo procesar el texto de la lista.'
        );
      } finally {
        setImportingIptv(false);
      }
      return;
    }

    if (importSourceMode === 'channel') {
      if (!newListUrl.trim()) return;
      setImportingIptv(true);
      setIptvError(null);
      setIptvNotice(null);
      try {
        const channelName = await saveSingleDirectChannel({
          name: newListName.trim(),
          streamUrl: newListUrl.trim(),
          category: newChannelCategory,
          logoUrl: newChannelLogo,
        });
        setNewListName('');
        setNewListUrl('');
        setNewChannelLogo('');
        setIptvNotice(`Canal "${channelName}" agregado directamente y listo para reproducir.`);
      } catch (err) {
        setIptvError(err instanceof Error ? err.message : 'No se pudo agregar el canal directo.');
      } finally {
        setImportingIptv(false);
      }
      return;
    }

    if (!newListUrl.trim()) return;
    setImportingIptv(true);
    setIptvError(null);
    setIptvNotice(null);
    try {
      const normalizedInputUrl = /^https?:\/\//i.test(newListUrl.trim())
        ? newListUrl.trim()
        : `https://${newListUrl.trim()}`;
      try {
        const { content, resolvedUrl } = await fetchM3uPlaylistFromServer({
          mode: importSourceMode,
          url: normalizedInputUrl,
          username: newListUser.trim() || undefined,
          password: newListPass.trim() || undefined,
        });
        await persistParsedPlaylist({
          name: newListName.trim(),
          sourceType: importSourceMode,
          rawText: content,
          url: importSourceMode === 'provider' ? normalizedInputUrl : resolvedUrl || normalizedInputUrl,
          username: newListUser.trim() || undefined,
          password: newListPass.trim() || undefined,
        });
      } catch (fetchErr) {
        if (
          importSourceMode === 'url' &&
          /\.(m3u8|mp4)(\?|$)/i.test(normalizedInputUrl) &&
          normalizedInputUrl.length <= 2000
        ) {
          const channelName = await saveSingleDirectChannel({
            name: newListName.trim(),
            streamUrl: normalizedInputUrl,
            category: 'live_tv',
          });
          setIptvNotice(`Canal "${channelName}" agregado como transmisión directa.`);
        } else {
          throw fetchErr;
        }
      }
      setNewListName('');
      setNewListUrl('');
      setNewListUser('');
      setNewListPass('');
    } catch (err) {
      setIptvError(
        err instanceof Error ? err.message : 'No se pudo descargar o procesar la lista desde la URL.'
      );
    } finally {
      setImportingIptv(false);
    }
  };

  const handleRefreshIptvList = async (list: FamilyIptvList) => {
    if (!editable || !list.url) return;
    setRefreshingListId(list.id);
    setIptvError(null);
    setIptvNotice(null);
    try {
      const mode = list.sourceType === 'provider' ? 'provider' : 'url';
      const { content, resolvedUrl } = await fetchM3uPlaylistFromServer({
        mode,
        url: list.url,
        username: list.username,
        password: list.password,
      });
      const parsed = parseM3uPlaylist(content, {
        fallbackTitle: list.name,
        sourceUrl: resolvedUrl || list.url,
      });
      await deleteIptvListChannels(list.id);
      const importedCount = await batchImportIptvChannels(list.id, parsed.channels);
      const liveTotal =
        parsed.counts.live_tv +
        parsed.counts.sports +
        parsed.counts.news +
        parsed.counts.kids +
        parsed.counts.music +
        parsed.counts.documentary +
        parsed.counts.other;
      await updateFamilyDoc('iptvLists', list.id, {
        channelCount: liveTotal,
        movieCount: parsed.counts.movie,
        seriesCount: parsed.counts.series,
        lastUpdated: new Date().toISOString().slice(0, 24),
      });
      setIptvNotice(`Lista "${list.name}" actualizada (${importedCount} elementos).`);
    } catch (err) {
      setIptvError(err instanceof Error ? err.message : 'No se pudo actualizar la lista IPTV.');
    } finally {
      setRefreshingListId(null);
    }
  };

  const handleToggleIptvFavorite = async (ch: FamilyIptvChannel) => {
    if (!editable) return;
    const nextFav = !ch.isFavorite;
    await updateFamilyDoc('iptvChannels', ch.id, { isFavorite: nextFav });
    if (playingChannel?.id === ch.id) {
      setPlayingChannel({ ...playingChannel, isFavorite: nextFav });
    }
  };

  const handleReclassifyChannel = async (
    ch: FamilyIptvChannel,
    nextCategory: FamilyIptvChannel['category']
  ) => {
    if (!editable) return;
    await updateFamilyDoc('iptvChannels', ch.id, { category: nextCategory });
  };

  const handleDeleteSingleList = async (list: FamilyIptvList) => {
    if (!editable) return;
    setDeletingListId(list.id);
    setIptvError(null);
    setIptvNotice(null);
    try {
      await deleteFamilyDoc('iptvLists', list.id);
      if (playingChannel?.listId === list.id) {
        setPlayingChannel(null);
      }
      setConfirmDeleteListId(null);
      setIptvNotice(`Lista "${list.name}" y todos sus canales fueron eliminados.`);
    } catch (err) {
      setIptvError(err instanceof Error ? err.message : 'No se pudo eliminar la lista IPTV.');
    } finally {
      setDeletingListId(null);
    }
  };

  const handleDeleteAllIptv = async () => {
    if (!editable) return;
    setDeletingAllIptv(true);
    setIptvError(null);
    setIptvNotice(null);
    try {
      const { listsDeleted, channelsDeleted } = await deleteAllIptvData();
      setPlayingChannel(null);
      setConfirmDeleteAllIptv(false);
      setConfirmDeleteListId(null);
      setIptvNotice(
        `Se eliminaron ${listsDeleted} listas y ${channelsDeleted} canales/contenidos IPTV.`
      );
    } catch (err) {
      setIptvError(err instanceof Error ? err.message : 'No se pudieron eliminar todas las listas IPTV.');
    } finally {
      setDeletingAllIptv(false);
    }
  };

  const handleDeleteSingleChannel = async (ch: FamilyIptvChannel) => {
    if (!editable) return;
    setDeletingChannelId(ch.id);
    setIptvError(null);
    try {
      await deleteFamilyDoc('iptvChannels', ch.id);
      if (playingChannel?.id === ch.id) {
        setPlayingChannel(null);
      }
      if (editingChannel?.id === ch.id) {
        setEditingChannel(null);
      }
    } catch (err) {
      setIptvError(err instanceof Error ? err.message : 'No se pudo eliminar el canal.');
    } finally {
      setDeletingChannelId(null);
    }
  };

  const openEditChannel = (ch: FamilyIptvChannel) => {
    setEditingChannel(ch);
    setEditChName(ch.name);
    setEditChUrl(ch.streamUrl);
    setEditChLogo(ch.logoUrl || '');
    setEditChGroup(ch.groupTitle || 'Canales individuales');
    setEditChCategory(ch.category);
    setEditChError(null);
  };

  const handleSaveEditChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable || !editingChannel) return;
    const cleanName = editChName.trim().slice(0, 140);
    const rawUrl = editChUrl.trim();
    if (!cleanName || !rawUrl) {
      setEditChError('Completa el nombre y la URL de transmisión.');
      return;
    }
    const normalizedUrl = /^(https?:|rtmp:|rtsp:)\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    if (normalizedUrl.length > 2000) {
      setEditChError('La URL supera el máximo permitido de 2000 caracteres.');
      return;
    }
    const cleanGroup = editChGroup.trim().slice(0, 80) || 'General';
    const cleanLogo = editChLogo.trim();
    if (cleanLogo && (!/^https?:\/\//i.test(cleanLogo) || cleanLogo.length > 800)) {
      setEditChError('El logo debe ser una URL http/https válida (máx. 800 caracteres).');
      return;
    }
    setSavingChEdit(true);
    setEditChError(null);
    try {
      await updateFamilyDoc('iptvChannels', editingChannel.id, {
        name: cleanName,
        streamUrl: normalizedUrl,
        groupTitle: cleanGroup,
        category: editChCategory,
        logoUrl: cleanLogo ? cleanLogo : deleteField(),
      });
      if (playingChannel?.id === editingChannel.id) {
        setPlayingChannel({
          ...playingChannel,
          name: cleanName,
          streamUrl: normalizedUrl,
          groupTitle: cleanGroup,
          category: editChCategory,
          logoUrl: cleanLogo || undefined,
        });
      }
      setEditingChannel(null);
    } catch (err) {
      setEditChError(err instanceof Error ? err.message : 'No se pudo actualizar el canal.');
    } finally {
      setSavingChEdit(false);
    }
  };

  const handleDeleteVisibleChannels = async (items: FamilyIptvChannel[]) => {
    if (!editable || items.length === 0) return;
    setDeletingVisibleChannels(true);
    setIptvError(null);
    setIptvNotice(null);
    try {
      const ids = items.map((c) => c.id);
      const removed = await deleteIptvChannelsBatch(ids);
      if (playingChannel && ids.includes(playingChannel.id)) {
        setPlayingChannel(null);
      }
      setConfirmDeleteVisibleChannels(false);
      setIptvNotice(`Se eliminaron ${removed} elementos IPTV seleccionados.`);
    } catch (err) {
      setIptvError(err instanceof Error ? err.message : 'No se pudieron eliminar los elementos.');
    } finally {
      setDeletingVisibleChannels(false);
    }
  };

  // Active navigation section
  const [activeSection, setActiveSection] = useState<SectionKey>('inicio');
  const { subNavRequest } = useUiPreferences();

  useEffect(() => {
    if (subNavRequest?.module === 'family_library') {
      setActiveSection(subNavRequest.subKey as SectionKey);
    }
  }, [subNavRequest]);

  // Weekly catalog state & automatic 7-day refresh
  const [catalogState, setCatalogState] = useState<WeeklyCatalogState | null>(() => loadCachedWeeklyCatalog());
  const [catalogLoading, setCatalogLoading] = useState<boolean>(() => !loadCachedWeeklyCatalog());
  const [catalogRefreshing, setCatalogRefreshing] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Subcategories for each category section
  const [movieSub, setMovieSub] = useState<string>('Todas');
  const [seriesSub, setSeriesSub] = useState<string>('Todas');
  const [animSub, setAnimSub] = useState<string>('Todos');
  const [animeSub, setAnimeSub] = useState<string>('Todos');
  const [docSub, setDocSub] = useState<string>('Todos');

  // Platform view state
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformKey>('netflix');
  const [platformItems, setPlatformItems] = useState<EntertainmentSummary[]>([]);
  const [platformLoading, setPlatformLoading] = useState(false);
  const [platformNote, setPlatformNote] = useState<string | null>(null);

  // Search & advanced combined filters
  const [filters, setFilters] = useState<SearchFilterState>(DEFAULT_FILTERS);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [remoteSearchResults, setRemoteSearchResults] = useState<EntertainmentSummary[] | null>(null);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [remoteSearchError, setRemoteSearchError] = useState<string | null>(null);

  // Personalized preferences
  const [prefs, setPrefs] = useState<EntertainmentPreferences>(() => loadPreferences());

  // Detail modal
  const [selectedDetailItem, setSelectedDetailItem] = useState<EntertainmentSummary | null>(null);

  // Mi lista & Libros/Ocio filters & CRUD state
  const [myListTab, setMyListTab] = useState<'all' | 'favorites' | 'pending' | 'in_progress' | 'completed'>('all');
  const [leisureFilter, setLeisureFilter] = useState<'all' | 'book' | 'game' | 'place'>('all');
  const [leisureSearch, setLeisureSearch] = useState('');
  const [bookQuery, setBookQuery] = useState('');
  const [bookResults, setBookResults] = useState<OpenLibraryBookResult[]>([]);
  const [searchingBooks, setSearchingBooks] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);

  // Random picker ("¿Qué elegimos hoy?")
  const [pickedItem, setPickedItem] = useState<FamilyLibraryItem | null>(null);
  const [pickEmptyNotice, setPickEmptyNotice] = useState<string | null>(null);

  // Manual CRUD form for Books, Games, Outings or custom entries
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<FamilyLibraryItem['mediaType']>('book');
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

  const loadWeekly = useCallback(async (force = false) => {
    setCatalogError(null);
    if (force) setCatalogRefreshing(true);
    else setCatalogLoading((prev) => prev || !loadCachedWeeklyCatalog());

    try {
      const next = await fetchWeeklyBillboard(force);
      setCatalogState(next);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'No se pudo cargar la cartelera.');
    } finally {
      setCatalogLoading(false);
      setCatalogRefreshing(false);
    }
  }, []);

  // Automatic weekly refresh check on mount
  useEffect(() => {
    const cached = loadCachedWeeklyCatalog();
    if (!cached || isWeeklyCacheStale(cached)) {
      void loadWeekly(true);
    } else {
      setCatalogState(cached);
      setCatalogLoading(false);
    }
  }, [loadWeekly]);

  // Load platform board when entering "Por plataformas" or changing selected platform
  useEffect(() => {
    if (activeSection !== 'plataformas') return;
    let active = true;
    setPlatformLoading(true);
    setPlatformNote(null);

    fetchPlatformCatalog(selectedPlatform)
      .then((res) => {
        if (!active) return;
        setPlatformItems(res.items || []);
        setPlatformNote(res.note || null);
      })
      .catch(() => {
        if (!active) return;
        const localFallback = (catalogState?.items || []).filter((i) =>
          i.platforms.some((p) => p.id === selectedPlatform)
        );
        setPlatformItems(localFallback);
      })
      .finally(() => {
        if (active) setPlatformLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeSection, selectedPlatform, catalogState?.items]);

  const catalog = catalogState?.items || [];

  // Map saved Firestore entries by external UID so poster cards reflect saved/favorite state immediately
  const savedByUid = useMemo(() => {
    const map = new Map<string, FamilyLibraryItem>();
    for (const item of familyLibrary) {
      const uid = uidForSavedItem(item);
      if (uid) map.set(uid, item);
    }
    return map;
  }, [familyLibrary]);

  // Save/update external item into Firestore familyLibrary
  const handleSaveExternalToList = async (
    item: EntertainmentSummary | EntertainmentDetail,
    overrides?: { status?: FamilyLibraryItem['status']; isFavorite?: boolean; rating?: number }
  ) => {
    if (!editable) return;
    const existing = savedByUid.get(item.uid);
    if (existing) {
      await updateFamilyDoc('familyLibrary', existing.id, {
        ...(overrides?.status ? { status: overrides.status } : {}),
        ...(typeof overrides?.isFavorite === 'boolean' ? { isFavorite: overrides.isFavorite } : {}),
        ...(typeof overrides?.rating === 'number' ? { rating: overrides.rating } : {}),
      });
      return;
    }

    const primaryPlatform = item.platforms[0]?.name || PLATFORM_MAP[item.platforms[0]?.id]?.name || '';
    await createFamilyDoc(
      'familyLibrary',
      {
        mediaType: 'movie',
        title: item.title.slice(0, 140),
        status: overrides?.status || 'pending',
        isFavorite: Boolean(overrides?.isFavorite),
        ...(typeof overrides?.rating === 'number' && overrides.rating > 0 ? { rating: overrides.rating } : {}),
        ...(primaryPlatform ? { platformOrLocation: primaryPlatform.slice(0, 80) } : {}),
        ...(item.genres.length > 0 ? { genresSummary: item.genres.slice(0, 3).join(' · ').slice(0, 140) } : {}),
        ...(item.year ? { releaseYear: String(item.year) } : {}),
        ...(item.posterUrl && item.posterUrl.startsWith('https://') ? { posterUrl: item.posterUrl.slice(0, 500) } : {}),
        externalSource: item.source,
        externalId: item.externalId,
        mediaSubtype: item.rawMediaType === 'tv' ? 'series' : item.kind,
        ...(currentMember?.displayName ? { recommendedBy: currentMember.displayName.slice(0, 80) } : {}),
        ...(item.overview ? { notes: item.overview.slice(0, 390) } : {}),
      },
      'lib'
    );
  };

  const handleQuickSave = (item: EntertainmentSummary) => {
    const existing = savedByUid.get(item.uid);
    if (existing) {
      setSelectedDetailItem(item);
      return;
    }
    void handleSaveExternalToList(item, { status: 'pending' });
  };

  const handleToggleFavorite = (item: EntertainmentSummary) => {
    const existing = savedByUid.get(item.uid);
    if (existing) {
      void updateFamilyDoc('familyLibrary', existing.id, { isFavorite: !existing.isFavorite });
    } else {
      void handleSaveExternalToList(item, { isFavorite: true, status: 'pending' });
    }
  };

  // Trigger external multi-API search
  const handleRunExternalSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = filters.query.trim();
    if (!q) {
      setRemoteSearchResults(null);
      return;
    }
    setSearchingRemote(true);
    setRemoteSearchError(null);
    try {
      const res = await searchEntertainmentCatalog({
        q,
        kind: filters.kind,
        platform: filters.platform,
        year: filters.year,
      });
      setRemoteSearchResults(res.items || []);
    } catch (err) {
      setRemoteSearchError(err instanceof Error ? err.message : 'Error al buscar en catálogos externos.');
    } finally {
      setSearchingRemote(false);
    }
  };

  const hasActiveSearchOrFilter = useMemo(() => {
    return (
      filters.query.trim() !== '' ||
      filters.kind !== 'all' ||
      filters.genre !== 'all' ||
      filters.year.trim() !== '' ||
      filters.platform !== 'all' ||
      filters.language !== 'all' ||
      filters.ageRating !== 'all' ||
      filters.duration !== 'all' ||
      filters.onlyNew
    );
  }, [filters]);

  const combinedSearchResults = useMemo(() => {
    const base = remoteSearchResults ?? catalog;
    return applyCatalogFilters(base, filters);
  }, [remoteSearchResults, catalog, filters]);

  // Buckets for Inicio & Cartelera de la semana
  const buckets = useMemo(() => {
    const hasCat = (item: EntertainmentSummary, cat: string) => item.categories.includes(cat);
    const weeklyReleases = catalog.filter((i) => hasCat(i, 'weekly_releases'));
    const upcoming = catalog.filter((i) => hasCat(i, 'upcoming'));
    const newMovies = catalog.filter((i) => i.kind === 'movie' && (hasCat(i, 'new_movies') || hasCat(i, 'weekly_releases')));
    const newSeries = catalog.filter((i) => i.rawMediaType === 'tv' && hasCat(i, 'new_series'));
    const newSeasons = catalog.filter((i) => i.rawMediaType === 'tv' && hasCat(i, 'new_seasons'));
    const popularMovies = catalog.filter((i) => i.kind === 'movie' && hasCat(i, 'popular_movies'));
    const popularSeries = catalog.filter((i) => i.rawMediaType === 'tv' && hasCat(i, 'popular_series'));
    const recommended = catalog.filter((i) => hasCat(i, 'recommended'));
    const trending = catalog.filter((i) => hasCat(i, 'trending'));
    const animationAndKids = catalog.filter((i) => i.kind === 'animation' || i.genres.includes('Familia'));
    const animeList = catalog.filter((i) => i.kind === 'anime');
    const documentaries = catalog.filter((i) => i.kind === 'documentary');

    const hero =
      trending.find((i) => i.backdropUrl && i.overview) ||
      weeklyReleases.find((i) => i.posterUrl && i.overview) ||
      catalog.find((i) => i.posterUrl) ||
      catalog[0] ||
      null;

    return {
      hero,
      weeklyReleases,
      upcoming,
      newMovies,
      newSeries,
      newSeasons,
      popularMovies,
      popularSeries,
      recommended,
      trending,
      animationAndKids,
      animeList,
      documentaries,
    };
  }, [catalog]);

  // Personalized recommendations
  const personalizedFeed = useMemo(
    () => buildPersonalizedFeed(catalog, prefs, familyLibrary),
    [catalog, prefs, familyLibrary]
  );

  // Category-scoped filtering for Películas, Series, Animación, Anime, Documentales
  const sectionItems = useMemo(() => {
    const currentYear = new Date().getFullYear();
    if (activeSection === 'estrenos') {
      return catalog.filter(
        (i) =>
          i.categories.includes('weekly_releases') ||
          i.categories.includes('upcoming') ||
          i.categories.includes('new_movies') ||
          i.categories.includes('new_series') ||
          (i.year && i.year >= currentYear)
      );
    }
    if (activeSection === 'peliculas') {
      const movies = catalog.filter((i) => i.kind === 'movie' || (movieSub === 'Animación' && i.rawMediaType === 'movie'));
      if (movieSub === 'Todas') return movies;
      if (movieSub === 'Clásicos del cine') {
        return movies.filter((i) => (i.year && i.year < 2005) || (i.rating || 0) >= 8.0);
      }
      return movies.filter((i) => i.genres.some((g) => g.toLowerCase() === movieSub.toLowerCase()));
    }
    if (activeSection === 'series') {
      const series = catalog.filter((i) => i.kind === 'series' || i.rawMediaType === 'tv');
      if (seriesSub === 'Todas') return series;
      if (seriesSub === 'Series nuevas') return series.filter((i) => i.categories.includes('new_series') || (i.year && i.year >= currentYear - 1));
      if (seriesSub === 'Series populares') return [...series].sort((a, b) => (b.popularity || b.rating || 0) - (a.popularity || a.rating || 0));
      if (seriesSub === 'Series finalizadas') return series.filter((i) => i.seriesStatus === 'ended');
      if (seriesSub === 'Series en emisión') return series.filter((i) => i.seriesStatus === 'returning' || i.categories.includes('new_seasons'));
      if (seriesSub === 'Series cortas') return series.filter((i) => i.runtimeMinutes && i.runtimeMinutes <= 35);
      if (seriesSub === 'Miniseries') return series.filter((i) => i.seasonsCount === 1 || (i.episodesCount && i.episodesCount <= 10));
      return series.filter((i) => i.genres.some((g) => g.toLowerCase() === seriesSub.toLowerCase()));
    }
    if (activeSection === 'animacion') {
      const anim = catalog.filter((i) => i.kind === 'animation' || i.genres.includes('Animación') || i.genres.includes('Infantil'));
      if (animSub === 'Todos') return anim;
      if (animSub === 'Dibujos animados infantiles') return anim.filter((i) => i.genres.includes('Infantil') || i.genres.includes('Familia'));
      if (animSub === 'Películas animadas') return anim.filter((i) => i.rawMediaType === 'movie');
      if (animSub === 'Series animadas') return anim.filter((i) => i.rawMediaType === 'tv');
      if (animSub === 'Contenido familiar') return anim.filter((i) => i.genres.includes('Familia'));
      if (animSub === 'Clásicos animados') return anim.filter((i) => i.year && i.year < 2012);
      return anim;
    }
    if (activeSection === 'anime') {
      const anime = catalog.filter((i) => i.kind === 'anime' || i.genres.includes('Anime'));
      if (animeSub === 'Todos') return anime;
      if (animeSub === 'Anime de estreno') return anime.filter((i) => i.categories.includes('weekly_releases') || i.seriesStatus === 'returning');
      if (animeSub === 'Series anime') return anime.filter((i) => i.rawMediaType === 'tv');
      if (animeSub === 'Películas anime') return anime.filter((i) => i.rawMediaType === 'movie');
      return anime.filter((i) => i.genres.some((g) => g.toLowerCase() === animeSub.toLowerCase()));
    }
    if (activeSection === 'documentales') {
      const docs = catalog.filter(
        (i) =>
          i.kind === 'documentary' ||
          i.genres.includes('Documental') ||
          i.genres.includes('Deportes') ||
          i.genres.includes('Naturaleza') ||
          i.genres.includes('Entretenimiento')
      );
      if (docSub === 'Todos') return docs;
      if (docSub === 'Documentales') return docs.filter((i) => i.genres.includes('Documental') || i.kind === 'documentary');
      if (docSub === 'Naturaleza') return docs.filter((i) => i.genres.includes('Naturaleza') || (i.overview || '').toLowerCase().includes('natur'));
      if (docSub === 'Deportes') return docs.filter((i) => i.genres.includes('Deportes'));
      if (docSub === 'Programas de entretenimiento') return docs.filter((i) => i.genres.includes('Entretenimiento'));
      if (docSub === 'Para toda la familia') return docs.filter((i) => i.genres.includes('Familia'));
      return docs;
    }
    return [];
  }, [activeSection, catalog, movieSub, seriesSub, animSub, animeSub, docSub]);

  // Mi lista (audiovisual + favorites)
  const myMediaList = useMemo(() => {
    const base = familyLibrary.filter((i) => i.mediaType === 'movie');
    if (myListTab === 'favorites') return base.filter((i) => i.isFavorite);
    if (myListTab === 'pending') return base.filter((i) => i.status === 'pending');
    if (myListTab === 'in_progress') return base.filter((i) => i.status === 'in_progress');
    if (myListTab === 'completed') return base.filter((i) => i.status === 'completed');
    return base;
  }, [familyLibrary, myListTab]);

  // Libros, Juegos y Salidas (ocio_libros)
  const myLeisureItems = useMemo(() => {
    const q = leisureSearch.trim().toLowerCase();
    return familyLibrary
      .filter((i) => i.mediaType !== 'movie')
      .filter((i) => leisureFilter === 'all' || i.mediaType === leisureFilter)
      .filter((i) => {
        if (!q) return true;
        return `${i.title} ${i.creatorOrAuthor || ''} ${i.platformOrLocation || ''} ${i.borrowedBy || ''} ${i.notes || ''}`
          .toLowerCase()
          .includes(q);
      });
  }, [familyLibrary, leisureFilter, leisureSearch]);

  const togglePrefGenre = (g: string) => {
    const exists = prefs.favoriteGenres.includes(g);
    const next: EntertainmentPreferences = {
      ...prefs,
      favoriteGenres: exists ? prefs.favoriteGenres.filter((x) => x !== g) : [...prefs.favoriteGenres, g],
    };
    setPrefs(next);
    savePreferences(next);
  };

  const togglePrefPlatform = (p: PlatformKey) => {
    const exists = prefs.favoritePlatforms.includes(p);
    const next: EntertainmentPreferences = {
      ...prefs,
      favoritePlatforms: exists
        ? prefs.favoritePlatforms.filter((x) => x !== p)
        : [...prefs.favoritePlatforms, p],
    };
    setPrefs(next);
    savePreferences(next);
  };

  const handleBookSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookQuery.trim()) return;
    setSearchingBooks(true);
    setBookError(null);
    try {
      const books = await searchOpenLibraryBooks(bookQuery.trim());
      setBookResults(books);
    } catch (err) {
      setBookError(err instanceof Error ? err.message : 'No se pudo buscar libros.');
    } finally {
      setSearchingBooks(false);
    }
  };

  const handleAddOpenLibraryBook = async (book: OpenLibraryBookResult) => {
    if (!editable) return;
    await createFamilyDoc(
      'familyLibrary',
      {
        mediaType: 'book',
        title: book.title.slice(0, 140),
        creatorOrAuthor: book.author.slice(0, 100),
        platformOrLocation: 'Open Library',
        status: 'pending',
        isFavorite: false,
        ...(book.year ? { releaseYear: String(book.year) } : {}),
        ...(book.coverUrl ? { posterUrl: book.coverUrl } : {}),
        externalSource: 'openlibrary',
        externalId: book.id.replace('/works/', '').slice(0, 64),
        mediaSubtype: 'book',
        ...(currentMember?.displayName ? { recommendedBy: currentMember.displayName.slice(0, 80) } : {}),
      },
      'lib'
    );
  };

  const handleRandomPick = (scope: 'movie' | 'leisure') => {
    setPickEmptyNotice(null);
    const base = familyLibrary.filter(
      (i) => i.status === 'pending' && (scope === 'movie' ? i.mediaType === 'movie' : i.mediaType !== 'movie')
    );
    const pool = base.length > 0 ? base : familyLibrary.filter((i) => i.status === 'pending');
    if (pool.length === 0) {
      setPickedItem(null);
      setPickEmptyNotice('No hay elementos pendientes en tu lista para sortear.');
      return;
    }
    let choice = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && pickedItem && choice.id === pickedItem.id) {
      const others = pool.filter((p) => p.id !== pickedItem.id);
      choice = others[Math.floor(Math.random() * others.length)];
    }
    setPickedItem(choice);
  };

  // Manual CRUD handlers for Books/Games/Outings or custom titles
  const resetForm = (defaultType: FamilyLibraryItem['mediaType'] = 'book') => {
    setEditingId(null);
    setMediaType(defaultType);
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

  const handleSubmitForm = async (e: React.FormEvent) => {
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

  const openSavedItemDetail = (saved: FamilyLibraryItem) => {
    const uid = uidForSavedItem(saved);
    if (uid && saved.externalSource && saved.externalSource !== 'openlibrary') {
      const fromCatalog = catalog.find((c) => c.uid === uid);
      if (fromCatalog) {
        setSelectedDetailItem(fromCatalog);
        return;
      }
      setSelectedDetailItem({
        uid,
        source: saved.externalSource as EntertainmentSummary['source'],
        externalId: saved.externalId || '',
        kind: (saved.mediaSubtype as EntertainmentSummary['kind']) || 'movie',
        rawMediaType: saved.mediaSubtype === 'series' ? 'tv' : 'movie',
        title: saved.title,
        year: saved.releaseYear ? Number(saved.releaseYear) : undefined,
        posterUrl: saved.posterUrl,
        overview: saved.notes,
        genres: saved.genresSummary ? saved.genresSummary.split('·').map((s) => s.trim()) : [],
        platforms: [],
        platformVerificationStatus: 'unverified',
        categories: [],
      });
      return;
    }
    openEdit(saved);
  };

  const activeLeisureMeta = LEISURE_TYPES.find((m) => m.id === mediaType) || LEISURE_TYPES[0];
  const selectedPlatformMeta = PLATFORM_MAP[selectedPlatform];

  return (
    <div className="space-y-5 overflow-x-clip">
      {/* TOP ENTERTAINMENT HEADER */}
      <header className="ui-surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl accent-bg text-white flex items-center justify-center shadow-sm shrink-0">
                <Film className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  Películas, Libros y Ocio
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Descubrí qué mirar esta semana · Cartelera verificada para Argentina
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {appMode === 'entertainment' && catalogState?.updatedAtMs && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 tabular-nums">
                <Calendar className="w-3.5 h-3.5 accent-text shrink-0" />
                Actualizada: {formatRelativeUpdateEs(catalogState.updatedAtMs)}
              </span>
            )}
            {appMode === 'entertainment' && (
              <button
                type="button"
                disabled={catalogRefreshing}
                onClick={() => void loadWeekly(true)}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 accent-text ${catalogRefreshing ? 'animate-spin' : ''}`} />
                {catalogRefreshing ? 'Actualizando...' : 'Actualizar cartelera'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowModoTv(true)}
              className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-sm transition whitespace-nowrap"
            >
              <Tv className="w-4 h-4" />
              MODO TV
            </button>
          </div>
        </div>

        {/* MODE SWITCHER: ENTERTAINMENT VS IPTV */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setAppMode('entertainment')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                appMode === 'entertainment'
                  ? 'accent-bg text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Modo Entretenimiento
            </button>
            <button
              type="button"
              onClick={() => setAppMode('iptv')}
              className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                appMode === 'iptv'
                  ? 'accent-bg text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Modo IPTV / Televisión ({iptvLists.length})</span>
            </button>
          </div>
        </div>

        {appMode === 'entertainment' && (
          <>
          {/* SEARCH BAR + FILTERS TOGGLE */}
        <form onSubmit={handleRunExternalSearch} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => {
                const v = e.target.value;
                setFilters((prev) => ({ ...prev, query: v }));
                if (!v.trim()) setRemoteSearchResults(null);
              }}
              placeholder="Buscar películas, series, dibujos animados, anime o documentales..."
              className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent-500)]"
            />
            {filters.query && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => {
                  setFilters((prev) => ({ ...prev, query: '' }));
                  setRemoteSearchResults(null);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={searchingRemote || !filters.query.trim()}
              className="min-h-[44px] px-4 rounded-xl accent-bg accent-bg-hover text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 transition"
            >
              {searchingRemote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Buscar en catálogos
            </button>

            <button
              type="button"
              onClick={() => setShowFiltersPanel((v) => !v)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                showFiltersPanel || hasActiveSearchOrFilter
                  ? 'border-[var(--accent-500)] bg-[var(--accent-50)] dark:bg-slate-800 accent-text'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filtros
            </button>
          </div>
        </form>

        {/* COMBINED MULTI-FILTERS PANEL */}
        {showFiltersPanel && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Tipo
              <select
                value={filters.kind}
                onChange={(e) => setFilters((p) => ({ ...p, kind: e.target.value as SearchFilterState['kind'] }))}
                className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">Todos los tipos</option>
                <option value="movie">Películas</option>
                <option value="series">Series</option>
                <option value="animation">Dibujos y animación</option>
                <option value="anime">Anime</option>
                <option value="documentary">Documentales</option>
              </select>
            </label>

            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Género
              <select
                value={filters.genre}
                onChange={(e) => setFilters((p) => ({ ...p, genre: e.target.value }))}
                className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">Todos los géneros</option>
                {ALL_GENRE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Plataforma (Argentina)
              <select
                value={filters.platform}
                onChange={(e) => setFilters((p) => ({ ...p, platform: e.target.value as SearchFilterState['platform'] }))}
                className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">Todas las plataformas</option>
                {ARGENTINA_PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Año
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={filters.year}
                onChange={(e) => setFilters((p) => ({ ...p, year: e.target.value.replace(/\D/g, '') }))}
                placeholder="Ej: 2025"
                className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white tabular-nums"
              />
            </label>

            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Idioma original
              <select
                value={filters.language}
                onChange={(e) => setFilters((p) => ({ ...p, language: e.target.value }))}
                className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">Cualquier idioma</option>
                <option value="es">Español</option>
                <option value="en">Inglés</option>
                <option value="ja">Japonés</option>
                <option value="ko">Coreano</option>
              </select>
            </label>

            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Público / Edad
              <select
                value={filters.ageRating}
                onChange={(e) => setFilters((p) => ({ ...p, ageRating: e.target.value as SearchFilterState['ageRating'] }))}
                className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">Todas las edades</option>
                <option value="family">Familiar / Infantil (ATP)</option>
                <option value="teen">Adolescentes (+13 / +16)</option>
                <option value="adult">Adultos (+16 / +18)</option>
              </select>
            </label>

            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Duración
              <select
                value={filters.duration}
                onChange={(e) => setFilters((p) => ({ ...p, duration: e.target.value as SearchFilterState['duration'] }))}
                className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">Cualquier duración</option>
                <option value="short">Corta (hasta 90 min)</option>
                <option value="medium">Media (90 – 130 min)</option>
                <option value="long">Larga (+130 min)</option>
              </select>
            </label>

            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Ordenar por
              <select
                value={filters.sortBy}
                onChange={(e) => setFilters((p) => ({ ...p, sortBy: e.target.value as SearchFilterState['sortBy'] }))}
                className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              >
                <option value="popular">Popularidad</option>
                <option value="rating">Mejor puntuación</option>
                <option value="newest">Más recientes</option>
              </select>
            </label>

            <div className="flex items-end">
              <label className="flex items-center gap-2 min-h-[38px] px-3 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.onlyNew}
                  onChange={(e) => setFilters((p) => ({ ...p, onlyNew: e.target.checked }))}
                  className="rounded accent-current"
                />
                Solo novedades
              </label>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => {
                  setFilters(DEFAULT_FILTERS);
                  setRemoteSearchResults(null);
                }}
                className="min-h-[38px] w-full px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Restablecer filtros
              </button>
            </div>
          </div>
        )}

        {/* 12-SECTION NAVIGATION BAR */}
        <nav aria-label="Secciones de ocio" className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {MENU_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.key && !hasActiveSearchOrFilter;
            const countBadge =
              sec.key === 'mi_lista'
                ? familyLibrary.filter((i) => i.mediaType === 'movie').length
                : sec.key === 'ocio_libros'
                ? familyLibrary.filter((i) => i.mediaType !== 'movie').length
                : null;
            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => {
                  setActiveSection(sec.key);
                  if (hasActiveSearchOrFilter) {
                    setFilters(DEFAULT_FILTERS);
                    setRemoteSearchResults(null);
                  }
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                  active
                    ? 'accent-bg text-white shadow-sm'
                    : 'bg-slate-100/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{sec.label}</span>
                {countBadge !== null && countBadge > 0 && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {countBadge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
          </>
        )}
      </header>

      {appMode === 'iptv' ? (
        <div className="space-y-6">
          {/* IPTV Sub-tabs */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[
              { key: 'lists', label: `Mis listas IPTV (${iptvLists.length})` },
              {
                key: 'live',
                label: `TV en vivo (${visibleIptvChannels.filter((c) => c.category !== 'movie' && c.category !== 'series').length})`,
              },
              {
                key: 'movies',
                label: `Películas IPTV (${visibleIptvChannels.filter((c) => c.category === 'movie').length})`,
              },
              {
                key: 'series',
                label: `Series IPTV (${visibleIptvChannels.filter((c) => c.category === 'series').length})`,
              },
              {
                key: 'favorites',
                label: `Favoritos (${visibleIptvChannels.filter((c) => c.isFavorite).length})`,
              },
              { key: 'guide', label: 'Guía de programación' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setIptvTab(t.key as typeof iptvTab);
                  setLiveCategoryFilter('all');
                  setConfirmDeleteVisibleChannels(false);
                }}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition ${
                  iptvTab === t.key
                    ? 'accent-bg text-white shadow-sm'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {iptvError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {iptvError}
            </div>
          )}

          {iptvNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
              {iptvNotice}
            </div>
          )}

          {/* TAB 1: MIS LISTAS IPTV */}
          {iptvTab === 'lists' && (
            <div className="space-y-6">
              {editable && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* A. Importar archivo .m3u / .m3u8 */}
                  <div className="ui-surface-card p-5 space-y-4 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[var(--accent-500)] transition text-center flex flex-col items-center justify-center">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 accent-text flex items-center justify-center">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Importar archivo (.M3U / .M3U8)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Seleccioná una lista compatible desde tu computadora o celular
                      </p>
                    </div>
                    <label className="min-h-[42px] px-4 py-2.5 rounded-xl accent-bg text-white text-xs font-bold cursor-pointer inline-flex items-center gap-2 hover:opacity-95 transition">
                      <input
                        type="file"
                        accept=".m3u,.m3u8,.txt"
                        onChange={handleFileUpload}
                        disabled={importingIptv}
                        className="hidden"
                      />
                      {importingIptv ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>Importar archivo</span>
                    </label>
                  </div>

                  {/* B & C. Agregar mediante URL, Canal directo, Proveedor o Texto */}
                  <form onSubmit={handleUrlOrProviderImport} className="ui-surface-card p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        {importSourceMode === 'provider' ? (
                          <KeyRound className="w-4 h-4 accent-text" />
                        ) : importSourceMode === 'channel' ? (
                          <Tv className="w-4 h-4 accent-text" />
                        ) : (
                          <Radio className="w-4 h-4 accent-text" />
                        )}
                        <span>
                          {importSourceMode === 'provider'
                            ? 'Configurar proveedor IPTV'
                            : importSourceMode === 'channel'
                            ? 'Agregar canal suelto (.m3u8 / stream)'
                            : importSourceMode === 'text'
                            ? 'Pegar lista o enlaces'
                            : 'Agregar lista mediante URL'}
                        </span>
                      </h3>
                      <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setImportSourceMode('url')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                            importSourceMode === 'url'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          URL / Pastebin
                        </button>
                        <button
                          type="button"
                          onClick={() => setImportSourceMode('channel')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                            importSourceMode === 'channel'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          Canal directo
                        </button>
                        <button
                          type="button"
                          onClick={() => setImportSourceMode('provider')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                            importSourceMode === 'provider'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          Proveedor
                        </button>
                        <button
                          type="button"
                          onClick={() => setImportSourceMode('text')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                            importSourceMode === 'text'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          Pegar texto
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={newListName}
                      onChange={(e) => setNewListName(e.target.value)}
                      placeholder={
                        importSourceMode === 'channel'
                          ? 'Nombre del canal o película (ej: Telefe, Canal 13, ESPN...)'
                          : 'Nombre de la lista (ej: TV Hogar, Deportes...)'
                      }
                      className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                      required
                    />
                    {importSourceMode === 'text' ? (
                      <textarea
                        value={newListRawText}
                        onChange={(e) => setNewListRawText(e.target.value)}
                        rows={4}
                        placeholder={'Pegá contenido #EXTM3U / #EXTINF, texto copiado de Pastebin, o una URL de transmisión por línea (ej: Canal 1, https://.../live.m3u8)'}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-900 dark:text-white"
                        required
                      />
                    ) : importSourceMode === 'channel' ? (
                      <>
                        <div className="space-y-1">
                          <input
                            type="text"
                            inputMode="url"
                            value={newListUrl}
                            onChange={(e) => setNewListUrl(e.target.value)}
                            placeholder="Pegá la URL directa del stream (.m3u8, .mp4, CDN con token...)"
                            className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono text-slate-900 dark:text-white"
                            required
                          />
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Ideal para enlaces HLS individuales (.m3u8 con parámetros/tokens) o videos directos (.mp4).
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            aria-label="Categoría del canal"
                            value={newChannelCategory}
                            onChange={(e) =>
                              setNewChannelCategory(e.target.value as FamilyIptvChannel['category'])
                            }
                            className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="live_tv">TV en vivo</option>
                            <option value="sports">Deportes</option>
                            <option value="news">Noticias</option>
                            <option value="movie">Película VOD</option>
                            <option value="series">Serie VOD</option>
                            <option value="kids">Infantiles</option>
                            <option value="music">Música</option>
                            <option value="documentary">Documentales</option>
                            <option value="other">Otros</option>
                          </select>
                          <input
                            type="text"
                            inputMode="url"
                            value={newChannelLogo}
                            onChange={(e) => setNewChannelLogo(e.target.value)}
                            placeholder="URL del logo (opcional)"
                            className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="space-y-1">
                          <input
                            type="text"
                            inputMode="url"
                            value={newListUrl}
                            onChange={(e) => setNewListUrl(e.target.value)}
                            placeholder={
                              importSourceMode === 'provider'
                                ? 'URL del servidor proveedor (ej: https://servidor.ejemplo.com:8080)'
                                : 'URL M3U/M3U8, bit.ly/..., pastebin.com/..., gist.github.com/...'
                            }
                            className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono text-slate-900 dark:text-white"
                            required
                          />
                          {importSourceMode === 'url' && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Compatible con M3U, M3U8, m3u_plus, acortadores (bit.ly, tinyurl) y pastes (Pastebin, GitHub Gist, Rentry, Dropbox).
                            </p>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={newListUser}
                            onChange={(e) => setNewListUser(e.target.value)}
                            placeholder={
                              importSourceMode === 'provider' ? 'Usuario (obligatorio)' : 'Usuario (opcional)'
                            }
                            required={importSourceMode === 'provider'}
                            className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            type="password"
                            value={newListPass}
                            onChange={(e) => setNewListPass(e.target.value)}
                            placeholder={
                              importSourceMode === 'provider' ? 'Contraseña (obligatoria)' : 'Contraseña (opcional)'
                            }
                            required={importSourceMode === 'provider'}
                            className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </>
                    )}
                    <button
                      type="submit"
                      disabled={importingIptv}
                      className="w-full min-h-[40px] rounded-xl accent-bg text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {importingIptv ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                      <span>
                        {importingIptv
                          ? 'Procesando...'
                          : importSourceMode === 'channel'
                          ? 'Agregar canal directo'
                          : 'Agregar y organizar lista'}
                      </span>
                    </button>
                  </form>
                </div>
              )}

              {/* D. Varias listas administradas por separado */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Listas IPTV cargadas ({iptvLists.length})
                  </h3>

                  {editable && (iptvLists.length > 0 || iptvChannels.length > 0) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {confirmDeleteAllIptv ? (
                        <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800">
                          <span className="text-xs font-semibold text-rose-700 dark:text-rose-200">
                            ¿Eliminar todas las listas ({iptvLists.length}) y canales ({iptvChannels.length})?
                          </span>
                          <button
                            type="button"
                            disabled={deletingAllIptv}
                            onClick={() => void handleDeleteAllIptv()}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-60"
                          >
                            {deletingAllIptv && <Loader2 className="w-3 h-3 animate-spin" />}
                            Sí, eliminar todo
                          </button>
                          <button
                            type="button"
                            disabled={deletingAllIptv}
                            onClick={() => setConfirmDeleteAllIptv(false)}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAllIptv(true)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-xs font-bold inline-flex items-center gap-1.5 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Eliminar todas las IPTV
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {iptvLists.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                    <Radio className="w-8 h-8 text-slate-400 mx-auto" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      Todavía no cargaste ninguna lista IPTV
                    </p>
                    <p className="text-xs text-slate-500">
                      Importá un archivo .M3U/.M3U8 o agregá una URL autorizada arriba para organizar tus canales, películas y series.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {iptvLists.map((list) => {
                      const listChannels = iptvChannels.filter((c) => c.listId === list.id);
                      const isEditingName = editingListId === list.id;
                      const isEnabled = list.enabled !== false;
                      return (
                        <div
                          key={list.id}
                          className={`ui-surface-card p-4 space-y-3 flex flex-col justify-between transition ${
                            !isEnabled ? 'opacity-65' : ''
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              {isEditingName ? (
                                <form
                                  onSubmit={async (e) => {
                                    e.preventDefault();
                                    if (!editingListName.trim()) return;
                                    await updateFamilyDoc('iptvLists', list.id, {
                                      name: editingListName.trim().slice(0, 100),
                                    });
                                    setEditingListId(null);
                                  }}
                                  className="flex items-center gap-1.5 flex-1"
                                >
                                  <input
                                    type="text"
                                    value={editingListName}
                                    onChange={(e) => setEditingListName(e.target.value)}
                                    className="flex-1 min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                                    autoFocus
                                  />
                                  <button
                                    type="submit"
                                    className="px-2.5 py-1 rounded-lg accent-bg text-white text-[11px] font-bold"
                                  >
                                    OK
                                  </button>
                                </form>
                              ) : (
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {list.name}
                                </h4>
                              )}
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase shrink-0">
                                {list.sourceType === 'file'
                                  ? 'Archivo'
                                  : list.sourceType === 'provider'
                                  ? 'Proveedor'
                                  : 'URL'}
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              <span
                                className={`px-2 py-0.5 rounded-md font-semibold ${
                                  isEnabled
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                }`}
                              >
                                {isEnabled ? 'Activa' : 'Desactivada'}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                                {iptvChannels.length < 590
                                  ? listChannels.filter((c) => c.category !== 'movie' && c.category !== 'series').length
                                  : (list.channelCount ?? listChannels.length)}{' '}
                                canales
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                                {iptvChannels.length < 590
                                  ? listChannels.filter((c) => c.category === 'movie').length
                                  : (list.movieCount ?? 0)}{' '}
                                películas
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                                {iptvChannels.length < 590
                                  ? listChannels.filter((c) => c.category === 'series').length
                                  : (list.seriesCount ?? 0)}{' '}
                                series
                              </span>
                            </div>

                            {list.lastUpdated && (
                              <p className="text-[11px] text-slate-400">
                                Última actualización: {new Date(list.lastUpdated).toLocaleDateString('es-AR')}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => setIptvTab('live')}
                              className="px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Abrir canales
                            </button>
                            {editable && (
                              <div className="flex items-center gap-1 flex-wrap justify-end">
                                {confirmDeleteListId === list.id ? (
                                  <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-2 py-1">
                                    <button
                                      type="button"
                                      disabled={deletingListId === list.id}
                                      onClick={() => void handleDeleteSingleList(list)}
                                      className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-60"
                                    >
                                      {deletingListId === list.id && (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      )}
                                      Eliminar
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingListId === list.id}
                                      onClick={() => setConfirmDeleteListId(null)}
                                      className="px-1.5 py-0.5 rounded text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    {list.url && (
                                      <button
                                        type="button"
                                        disabled={refreshingListId === list.id}
                                        onClick={() => void handleRefreshIptvList(list)}
                                        className="p-1.5 rounded-lg text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40"
                                        title="Actualizar desde URL"
                                      >
                                        <RotateCw
                                          className={`w-4 h-4 ${
                                            refreshingListId === list.id ? 'animate-spin' : ''
                                          }`}
                                        />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingListId(list.id);
                                        setEditingListName(list.name);
                                      }}
                                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                      title="Editar nombre"
                                    >
                                      <Pencil className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateFamilyDoc('iptvLists', list.id, { enabled: !isEnabled })
                                      }
                                      className={`p-1.5 rounded-lg ${
                                        isEnabled
                                          ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                          : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                                      }`}
                                      title={isEnabled ? 'Desactivar lista' : 'Activar lista'}
                                    >
                                      <Power className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteListId(list.id)}
                                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                      title="Eliminar lista"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2-6: CANALES / PELÍCULAS / SERIES / FAVORITOS / GUÍA */}
          {iptvTab !== 'lists' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={channelSearch}
                    onChange={(e) => {
                      setChannelSearch(e.target.value);
                      setConfirmDeleteVisibleChannels(false);
                    }}
                    placeholder="Buscar canal, grupo, película o serie..."
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                {iptvTab === 'live' && (
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all', label: 'Todos' },
                      { id: 'live_tv', label: 'Generales' },
                      { id: 'sports', label: 'Deportes' },
                      { id: 'news', label: 'Noticias' },
                      { id: 'kids', label: 'Infantiles' },
                      { id: 'music', label: 'Música' },
                      { id: 'documentary', label: 'Documentales' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setLiveCategoryFilter(cat.id);
                          setConfirmDeleteVisibleChannels(false);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                          liveCategoryFilter === cat.id
                            ? 'accent-bg text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {(() => {
                let base = visibleIptvChannels;
                if (iptvTab === 'live') {
                  base = base.filter((c) => c.category !== 'movie' && c.category !== 'series');
                  if (liveCategoryFilter !== 'all') {
                    base = base.filter((c) => c.category === liveCategoryFilter);
                  }
                } else if (iptvTab === 'movies') {
                  base = base.filter((c) => c.category === 'movie');
                } else if (iptvTab === 'series') {
                  base = base.filter((c) => c.category === 'series');
                } else if (iptvTab === 'favorites') {
                  base = base.filter((c) => c.isFavorite);
                }

                if (channelSearch.trim()) {
                  const q = channelSearch.trim().toLowerCase();
                  base = base.filter(
                    (c) => c.name.toLowerCase().includes(q) || c.groupTitle.toLowerCase().includes(q)
                  );
                }

                if (base.length === 0) {
                  return (
                    <div className="p-12 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                      <Tv className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                        No hay elementos para mostrar aquí
                      </p>
                      <p className="text-xs text-slate-500">
                        Importá una lista M3U en &laquo;Mis listas IPTV&raquo; o verificá que esté activada.
                      </p>
                    </div>
                  );
                }

                const bulkActionBar = editable && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                    <span className="text-xs text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                      Mostrando {base.length} elemento{base.length === 1 ? '' : 's'}
                    </span>
                    {confirmDeleteVisibleChannels ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-rose-600 dark:text-rose-300">
                          ¿Eliminar estos {base.length} elementos?
                        </span>
                        <button
                          type="button"
                          disabled={deletingVisibleChannels}
                          onClick={() => void handleDeleteVisibleChannels(base)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-60"
                        >
                          {deletingVisibleChannels && <Loader2 className="w-3 h-3 animate-spin" />}
                          Confirmar
                        </button>
                        <button
                          type="button"
                          disabled={deletingVisibleChannels}
                          onClick={() => setConfirmDeleteVisibleChannels(false)}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteVisibleChannels(true)}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-xs font-bold inline-flex items-center gap-1.5 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Eliminar mostrados ({base.length})
                      </button>
                    )}
                  </div>
                );

                if (iptvTab === 'guide') {
                  const byGroup = new Map<string, FamilyIptvChannel[]>();
                  for (const ch of base) {
                    const key = ch.groupTitle || 'General';
                    const arr = byGroup.get(key) || [];
                    arr.push(ch);
                    byGroup.set(key, arr);
                  }
                  return (
                    <div className="space-y-4">
                      {bulkActionBar}
                      {Array.from(byGroup.entries()).map(([groupName, groupChannels]) => (
                        <div key={groupName} className="ui-surface-card p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {groupName}
                            </h4>
                            <span className="text-xs text-slate-500 tabular-nums">
                              {groupChannels.length} canales
                            </span>
                          </div>
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {groupChannels.slice(0, 40).map((ch) => (
                              <div
                                key={ch.id}
                                className="py-2 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                                    {ch.logoUrl ? (
                                      <img
                                        src={ch.logoUrl}
                                        alt={ch.name}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-contain p-0.5"
                                      />
                                    ) : (
                                      <Tv className="w-4 h-4 text-slate-400" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                      {ch.name}
                                    </p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {ch.tvgId ? `EPG: ${ch.tvgId}` : 'Transmisión en vivo / VOD'}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {editable && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openEditChannel(ch)}
                                        title="Editar canal"
                                        className="p-1.5 rounded-lg text-slate-500 hover:text-[var(--accent-600)] hover:bg-slate-100 dark:hover:bg-slate-800"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={deletingChannelId === ch.id}
                                        onClick={() => void handleDeleteSingleChannel(ch)}
                                        title="Eliminar canal"
                                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                                      >
                                        {deletingChannelId === ch.id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Trash2 className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setPlayingChannel(ch)}
                                    className="px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                                  >
                                    <Play className="w-3 h-3 fill-current" />
                                    Ver
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    {bulkActionBar}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                      {base.map((ch) => (
                        <div
                          key={ch.id}
                          className="ui-surface-card p-3 rounded-2xl hover:border-[var(--accent-500)] transition flex flex-col justify-between gap-2 group relative"
                        >
                          {editable && (
                            <div className="absolute top-2 left-2 z-10 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditChannel(ch)}
                                aria-label="Editar canal"
                                title="Editar canal"
                                className="p-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[var(--accent-600)]"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={deletingChannelId === ch.id}
                                onClick={() => void handleDeleteSingleChannel(ch)}
                                aria-label="Eliminar canal"
                                title="Eliminar canal"
                                className="p-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 disabled:opacity-50"
                              >
                                {deletingChannelId === ch.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          )}

                          {editable && (
                            <button
                              type="button"
                              onClick={() => void handleToggleIptvFavorite(ch)}
                              aria-label="Favorito"
                              className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500"
                            >
                              <Heart
                                className={`w-3.5 h-3.5 ${
                                  ch.isFavorite ? 'fill-rose-500 text-rose-500' : ''
                                }`}
                              />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setPlayingChannel(ch)}
                            className="flex flex-col items-center text-center gap-2 w-full"
                          >
                            <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0 relative">
                              {ch.logoUrl ? (
                                <img
                                  src={ch.logoUrl}
                                  alt={ch.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-contain p-1"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = 'none';
                                  }}
                                />
                              ) : (
                                <Tv className="w-6 h-6 text-slate-400" />
                              )}
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                                <Play className="w-6 h-6 fill-white" />
                              </div>
                            </div>
                            <div className="min-w-0 w-full">
                              <p
                                className="text-xs font-bold text-slate-900 dark:text-white truncate"
                                title={ch.name}
                              >
                                {ch.name}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">{ch.groupTitle}</p>
                            </div>
                          </button>

                          {editable && (
                            <select
                              aria-label="Clasificación manual"
                              value={ch.category}
                              onChange={(e) =>
                                void handleReclassifyChannel(
                                  ch,
                                  e.target.value as FamilyIptvChannel['category']
                                )
                              }
                              className="w-full px-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[10px] text-slate-600 dark:text-slate-300"
                            >
                              <option value="live_tv">TV en vivo</option>
                              <option value="sports">Deportes</option>
                              <option value="news">Noticias</option>
                              <option value="movie">Película VOD</option>
                              <option value="series">Serie VOD</option>
                              <option value="kids">Infantiles</option>
                              <option value="music">Música</option>
                              <option value="documentary">Documentales</option>
                              <option value="other">Otros</option>
                            </select>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">

      {/* REAL DATA SOURCE NOTICE WHEN TMDB KEY IS ABSENT */}
      {catalogState && !catalogState.tmdbConfigured && (
        <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-sky-900 dark:text-sky-200">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Fuentes reales activas ahora: {catalogState.sources.join(' · ') || 'Apple TV AR · TVMaze · MyAnimeList · Open Library'}.
              </p>
              <p className="text-sky-700 dark:text-sky-300 mt-0.5">
                Para verificar automáticamente disponibilidad exacta en <strong>Netflix, Prime Video, Disney+, Max y Paramount+ en Argentina</strong> + sinopsis en español y tráilers oficiales de todas las películas/series, configurá <code className="px-1 py-0.5 rounded bg-sky-100 dark:bg-sky-900 font-mono">TMDB_API_KEY</code> en las variables del servidor. No mostramos plataformas sin verificar.
              </p>
            </div>
          </div>
          <a
            href="https://www.themoviedb.org/settings/api"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold whitespace-nowrap shrink-0 self-start sm:self-center hover:bg-sky-700"
          >
            Obtener clave TMDB
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {catalogError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
          {catalogError}
        </div>
      )}

      {/* COMBINED SEARCH & FILTER RESULTS VIEW */}
      {hasActiveSearchOrFilter ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Resultados de búsqueda y filtros ({combinedSearchResults.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {remoteSearchResults !== null
                  ? 'Resultados obtenidos en tiempo real desde los catálogos externos.'
                  : 'Filtrado sobre la cartelera cargada. Presioná "Buscar en catálogos" para consultar por nombre en las APIs externas.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFilters(DEFAULT_FILTERS);
                setRemoteSearchResults(null);
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Volver a la sección
            </button>
          </div>

          {remoteSearchError && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 text-xs text-amber-800 dark:text-amber-300">
              {remoteSearchError}
            </div>
          )}

          {searchingRemote ? (
            <div className="ui-surface-card p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin accent-text" />
              Consultando catálogos externos...
            </div>
          ) : combinedSearchResults.length === 0 ? (
            <div className="ui-surface-card p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No encontramos coincidencias exactas con esos filtros.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Probá buscar por título usando el botón &quot;Buscar en catálogos&quot; o relajá algún filtro.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {combinedSearchResults.map((item) => (
                <MediaPosterCard
                  key={item.uid}
                  item={item}
                  savedItem={savedByUid.get(item.uid)}
                  onOpen={setSelectedDetailItem}
                  onQuickSave={editable ? handleQuickSave : undefined}
                  onToggleFavorite={editable ? handleToggleFavorite : undefined}
                />
              ))}
            </div>
          )}
        </section>
      ) : catalogLoading && activeSection !== 'mi_lista' && activeSection !== 'ocio_libros' ? (
        <div className="ui-surface-card p-12 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin accent-text" />
          <p className="text-sm font-medium">Cargando cartelera semanal desde catálogos oficiales...</p>
        </div>
      ) : (
        <>
          {/* 1. INICIO */}
          {activeSection === 'inicio' && (
            <div className="space-y-7">
              {/* Featured Hero Spotlight */}
              {buckets.hero && (
                <section className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-900 text-white min-h-[280px] sm:min-h-[340px] flex items-end shadow-lg">
                  {(buckets.hero.backdropUrl || buckets.hero.posterUrl) && (
                    <img
                      src={buckets.hero.backdropUrl || buckets.hero.posterUrl}
                      alt={buckets.hero.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-55"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/65 to-transparent" />
                  <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/40 to-transparent" />

                  <div className="relative z-10 p-5 sm:p-8 max-w-2xl space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Flame className="w-4 h-4" />
                      Destacado de la semana · {kindLabelEs(buckets.hero.kind)}
                      {buckets.hero.year ? ` · ${buckets.hero.year}` : ''}
                    </p>
                    <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                      {buckets.hero.title}
                    </h2>
                    {buckets.hero.overview && (
                      <p className="text-xs sm:text-sm text-slate-200 line-clamp-3 leading-relaxed">
                        {buckets.hero.overview}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedDetailItem(buckets.hero)}
                        className="min-h-[42px] px-4 rounded-xl bg-white text-slate-900 font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 hover:bg-slate-100 transition"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        Ver ficha y dónde verla
                      </button>
                      {editable && (
                        <button
                          type="button"
                          onClick={() => handleQuickSave(buckets.hero!)}
                          className="min-h-[42px] px-4 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 border border-white/20 transition"
                        >
                          <Plus className="w-4 h-4" />
                          {savedByUid.has(buckets.hero.uid) ? 'En Mi lista' : 'Agregar a Mi lista'}
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Quick Platform Strip */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Plataformas en Argentina
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('plataformas')}
                    className="text-xs font-semibold accent-text hover:underline"
                  >
                    Explorar todas
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
                  {ARGENTINA_PLATFORMS.map((plat) => (
                    <button
                      key={plat.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlatform(plat.id);
                        setActiveSection('plataformas');
                      }}
                      className="ui-surface-card p-2.5 flex flex-col items-center gap-1.5 hover:border-[var(--accent-500)] transition text-center"
                    >
                      <PlatformBadgeIcon platformId={plat.id} size="md" />
                      <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate w-full">
                        {plat.shortName}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <CarouselRow
                title="Estrenos de esta semana"
                subtitle="Novedades recién incorporadas a cartelera"
                items={buckets.weeklyReleases}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
                onSeeAll={() => setActiveSection('cartelera')}
              />

              <CarouselRow
                title="Tendencias y lo más popular"
                subtitle="Lo que más está eligiendo el público"
                items={buckets.trending.length > 0 ? buckets.trending : buckets.popularMovies}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
                onSeeAll={() => setActiveSection('cartelera')}
              />

              <CarouselRow
                title="Películas destacadas"
                items={buckets.popularMovies}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
                onSeeAll={() => setActiveSection('peliculas')}
              />

              <CarouselRow
                title="Series y nuevas temporadas"
                items={buckets.popularSeries.length > 0 ? buckets.popularSeries : buckets.newSeasons}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
                onSeeAll={() => setActiveSection('series')}
              />

              <CarouselRow
                title="Dibujos animados y para ver en familia"
                items={buckets.animationAndKids}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
                onSeeAll={() => setActiveSection('animacion')}
              />

              <CarouselRow
                title="Anime en emisión y populares"
                items={buckets.animeList}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
                onSeeAll={() => setActiveSection('anime')}
              />
            </div>
          )}

          {/* 2. CARTELERA DE LA SEMANA */}
          {activeSection === 'cartelera' && (
            <div className="space-y-7">
              <div className="ui-surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Cartelera semanal — Argentina
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Se renueva automáticamente cada 7 días conservando títulos relevantes sin duplicados.
                  </p>
                </div>
                {catalogState?.updatedAt && (
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    Última renovación: {formatRelativeUpdateEs(catalogState.updatedAt)}
                  </span>
                )}
              </div>

              <CarouselRow
                title="Estrenos de esta semana"
                items={buckets.weeklyReleases}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
              <CarouselRow
                title="Próximos estrenos"
                items={buckets.upcoming}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
              <CarouselRow
                title="Películas nuevas"
                items={buckets.newMovies}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
              <CarouselRow
                title="Series nuevas"
                items={buckets.newSeries}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
              <CarouselRow
                title="Nuevas temporadas"
                items={buckets.newSeasons}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
              <CarouselRow
                title="Películas más populares"
                items={buckets.popularMovies}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
              <CarouselRow
                title="Series más populares"
                items={buckets.popularSeries}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
              <CarouselRow
                title="Recomendaciones de la semana"
                items={buckets.recommended}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
              <CarouselRow
                title="Contenido que está siendo tendencia"
                items={buckets.trending}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
            </div>
          )}

          {/* 3–8. ESTRENOS, PELÍCULAS, SERIES, ANIMACIÓN, ANIME, DOCUMENTALES */}
          {(activeSection === 'estrenos' ||
            activeSection === 'peliculas' ||
            activeSection === 'series' ||
            activeSection === 'animacion' ||
            activeSection === 'anime' ||
            activeSection === 'documentales') && (
            <section className="space-y-4">
              {activeSection === 'peliculas' && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {MOVIE_SUBCATEGORIES.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setMovieSub(sub)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                        movieSub === sub
                          ? 'accent-bg text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}

              {activeSection === 'series' && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {SERIES_SUBCATEGORIES.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSeriesSub(sub)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                        seriesSub === sub
                          ? 'accent-bg text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}

              {activeSection === 'animacion' && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {ANIMATION_SUBCATEGORIES.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setAnimSub(sub)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                        animSub === sub
                          ? 'accent-bg text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}

              {activeSection === 'anime' && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {ANIME_SUBCATEGORIES.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setAnimeSub(sub)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                        animeSub === sub
                          ? 'accent-bg text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}

              {activeSection === 'documentales' && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {DOCUMENTARY_SUBCATEGORIES.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setDocSub(sub)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                        docSub === sub
                          ? 'accent-bg text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}

              {sectionItems.length === 0 ? (
                <div className="ui-surface-card p-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    No hay títulos en esta subcategoría dentro de la cartelera actual.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Usá el buscador superior para consultar directamente en los catálogos externos.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {sectionItems.map((item) => (
                    <MediaPosterCard
                      key={item.uid}
                      item={item}
                      savedItem={savedByUid.get(item.uid)}
                      onOpen={setSelectedDetailItem}
                      onQuickSave={editable ? handleQuickSave : undefined}
                      onToggleFavorite={editable ? handleToggleFavorite : undefined}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 9. POR PLATAFORMAS */}
          {activeSection === 'plataformas' && (
            <section className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {ARGENTINA_PLATFORMS.map((plat) => {
                  const isSel = selectedPlatform === plat.id;
                  return (
                    <button
                      key={plat.id}
                      type="button"
                      onClick={() => setSelectedPlatform(plat.id)}
                      className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition ${
                        isSel
                          ? 'border-[var(--accent-500)] bg-[var(--accent-50)]/60 dark:bg-slate-800 shadow-sm'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80 hover:border-slate-300'
                      }`}
                    >
                      <PlatformBadgeIcon platformId={plat.id} size="md" />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {plat.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {plat.countryNote}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="ui-surface-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <PlatformBadgeIcon platformId={selectedPlatform} size="lg" />
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                      Novedades en {selectedPlatformMeta?.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {platformNote || selectedPlatformMeta?.countryNote}
                    </p>
                  </div>
                </div>
                <a
                  href={selectedPlatformMeta?.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-center"
                  style={{
                    backgroundColor: selectedPlatformMeta?.bgHex || '#0f172a',
                    color: selectedPlatformMeta?.textHex || '#ffffff',
                  }}
                >
                  Ir a {selectedPlatformMeta?.shortName}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {platformLoading ? (
                <div className="ui-surface-card p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin accent-text" />
                  Consultando cartelera de {selectedPlatformMeta?.name}...
                </div>
              ) : platformItems.length === 0 ? (
                <div className="ui-surface-card p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No se obtuvieron títulos verificados en Argentina para esta plataforma con la configuración actual.
                </div>
              ) : (
                <div className="space-y-7">
                  <CarouselRow
                    title={`Películas destacadas en ${selectedPlatformMeta?.shortName}`}
                    items={platformItems.filter((i) => i.rawMediaType === 'movie')}
                    savedByUid={savedByUid}
                    onOpen={setSelectedDetailItem}
                    onQuickSave={editable ? handleQuickSave : undefined}
                    onToggleFavorite={editable ? handleToggleFavorite : undefined}
                  />
                  <CarouselRow
                    title={`Series y temporadas en ${selectedPlatformMeta?.shortName}`}
                    items={platformItems.filter((i) => i.rawMediaType === 'tv')}
                    savedByUid={savedByUid}
                    onOpen={setSelectedDetailItem}
                    onQuickSave={editable ? handleQuickSave : undefined}
                    onToggleFavorite={editable ? handleToggleFavorite : undefined}
                  />
                  <CarouselRow
                    title={`Infantil y animación en ${selectedPlatformMeta?.shortName}`}
                    items={platformItems.filter(
                      (i) => i.kind === 'animation' || i.kind === 'anime' || i.genres.includes('Familia')
                    )}
                    savedByUid={savedByUid}
                    onOpen={setSelectedDetailItem}
                    onQuickSave={editable ? handleQuickSave : undefined}
                    onToggleFavorite={editable ? handleToggleFavorite : undefined}
                  />
                </div>
              )}
            </section>
          )}

          {/* 10. RECOMENDADOS PARA VOS */}
          {activeSection === 'recomendados' && (
            <div className="space-y-6">
              {/* Preference Selector */}
              <section className="ui-surface-card p-4 sm:p-5 space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Personalizá tus recomendaciones
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Elegí tus géneros y plataformas favoritas para priorizar sugerencias reales del catálogo.
                  </p>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                    Géneros favoritos
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_GENRE_OPTIONS.map((g) => {
                      const active = prefs.favoriteGenres.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => togglePrefGenre(g)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                            active
                              ? 'accent-bg text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                    Tus plataformas
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {ARGENTINA_PLATFORMS.map((p) => {
                      const active = prefs.favoritePlatforms.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => togglePrefPlatform(p.id)}
                          className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                            active
                              ? 'border-[var(--accent-500)] bg-[var(--accent-50)] dark:bg-slate-800 accent-text'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <PlatformBadgeIcon platformId={p.id} size="sm" />
                          {p.shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              <CarouselRow
                title="Qué mirar hoy"
                subtitle="Selección equilibrada con portada, sinopsis y mejor puntaje"
                items={personalizedFeed.watchToday}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />

              <CarouselRow
                title="Recomendaciones según tus géneros y favoritos"
                items={personalizedFeed.byPreferences}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />

              {personalizedFeed.favoriteAnchorTitle && (
                <CarouselRow
                  title={`Si te gustó "${personalizedFeed.favoriteAnchorTitle}", mirá estas otras`}
                  items={personalizedFeed.likeFavorites}
                  savedByUid={savedByUid}
                  onOpen={setSelectedDetailItem}
                  onQuickSave={editable ? handleQuickSave : undefined}
                  onToggleFavorite={editable ? handleToggleFavorite : undefined}
                />
              )}

              <CarouselRow
                title="Series parecidas a tus gustos"
                items={personalizedFeed.similarSeries}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />

              <CarouselRow
                title="Joyas ocultas y poco conocidas que valen la pena"
                subtitle="Títulos con excelente valoración sin saturación masiva"
                items={personalizedFeed.hiddenGems}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />

              <CarouselRow
                title="Lo más visto de la semana"
                items={personalizedFeed.topWeekly}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />

              <CarouselRow
                title="Recomendaciones para ver en familia"
                items={personalizedFeed.familyNight}
                savedByUid={savedByUid}
                onOpen={setSelectedDetailItem}
                onQuickSave={editable ? handleQuickSave : undefined}
                onToggleFavorite={editable ? handleToggleFavorite : undefined}
              />
            </div>
          )}

          {/* 11. MI LISTA (PERSISTENT FIRESTORE WATCHLIST & FAVORITES) */}
          {activeSection === 'mi_lista' && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'Todos'],
                      ['favorites', 'Favoritos'],
                      ['pending', 'Ver más tarde'],
                      ['in_progress', 'En curso'],
                      ['completed', 'Vistos'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMyListTab(key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                        myListTab === key
                          ? 'accent-bg text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRandomPick('movie')}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <Shuffle className="w-4 h-4 accent-text" />
                    ¿Qué miramos hoy?
                  </button>
                  {editable && (
                    <button
                      type="button"
                      onClick={() => {
                        resetForm('movie');
                        setShowForm(true);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Agregar manual
                    </button>
                  )}
                </div>
              </div>

              {pickEmptyNotice && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 text-xs text-amber-800 dark:text-amber-300">
                  {pickEmptyNotice}
                </div>
              )}
              {pickedItem && (
                <div className="p-4 rounded-2xl bg-[var(--accent-50)]/70 dark:bg-slate-800 border border-[var(--accent-300)] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold accent-text">Elección aleatoria para hoy:</p>
                    <p className="text-base font-extrabold text-slate-900 dark:text-white">{pickedItem.title}</p>
                    {pickedItem.platformOrLocation && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{pickedItem.platformOrLocation}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openSavedItemDetail(pickedItem)}
                      className="px-3 py-1.5 rounded-xl accent-bg text-white text-xs font-bold"
                    >
                      Abrir ficha
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickedItem(null)}
                      className="p-1.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {myMediaList.length === 0 ? (
                <div className="ui-surface-card p-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Todavía no tenés películas ni series guardadas en esta vista.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Explorá la cartelera semanal y tocá el botón &quot;+&quot; o &quot;Agregar a Mi lista&quot; dentro de cualquier título.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {myMediaList.map((item) => {
                    const stMeta = STATUS_META[item.status];
                    return (
                      <div
                        key={item.id}
                        className="ui-surface-card p-3.5 flex gap-3.5 items-start"
                      >
                        <button
                          type="button"
                          onClick={() => openSavedItemDetail(item)}
                          className="w-20 aspect-[2/3] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0 border border-slate-200 dark:border-slate-700"
                        >
                          {item.posterUrl ? (
                            <img
                              src={item.posterUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <Film className="w-6 h-6" />
                            </div>
                          )}
                        </button>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openSavedItemDetail(item)}
                              className="text-left"
                            >
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 hover:text-[var(--accent-600)]">
                                {item.title}
                              </h3>
                            </button>
                            {editable && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateFamilyDoc('familyLibrary', item.id, { isFavorite: !item.isFavorite })
                                }
                                className="p-1 shrink-0"
                                title="Favorito"
                              >
                                <Heart
                                  className={`w-4 h-4 ${
                                    item.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-slate-400'
                                  }`}
                                />
                              </button>
                            )}
                          </div>

                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {[item.releaseYear, item.genresSummary, item.platformOrLocation]
                              .filter(Boolean)
                              .join(' · ') || 'Título guardado'}
                          </p>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${stMeta.tone}`}>
                              {stMeta.label}
                            </span>
                            {typeof item.rating === 'number' && item.rating > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-500 tabular-nums">
                                <Star className="w-3.5 h-3.5 fill-amber-400" />
                                {item.rating}/5
                              </span>
                            )}
                          </div>

                          {editable && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void updateFamilyDoc('familyLibrary', item.id, { status: stMeta.next })
                                }
                                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                              >
                                {stMeta.nextLabel}
                              </button>
                              <button
                                type="button"
                                onClick={() => openSavedItemDetail(item)}
                                className="px-2.5 py-1 rounded-lg bg-[var(--accent-50)] dark:bg-slate-800 accent-text text-[11px] font-semibold"
                              >
                                Ficha
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(item)}
                                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                title="Editar"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteId === item.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void deleteFamilyDoc('familyLibrary', item.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                                >
                                  Confirmar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600"
                                  title="Eliminar"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 12. LIBROS Y OTROS CONTENIDOS DE OCIO */}
          {activeSection === 'ocio_libros' && (
            <div className="space-y-6">
              {/* Open Library Real Book Search */}
              <section className="ui-surface-card p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <BookOpen className="w-5 h-5 accent-text" />
                      Buscar libros reales en Open Library
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Consultá autores, años de publicación y portadas reales para sumarlos a tu lista familiar.
                    </p>
                  </div>
                  {editable && (
                    <button
                      type="button"
                      onClick={() => {
                        resetForm('book');
                        setShowForm(true);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl accent-bg text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-center"
                    >
                      <Plus className="w-4 h-4" />
                      Agregar libro, juego o salida
                    </button>
                  )}
                </div>

                <form onSubmit={handleBookSearch} className="flex gap-2">
                  <input
                    type="text"
                    value={bookQuery}
                    onChange={(e) => setBookQuery(e.target.value)}
                    placeholder="Ej: El Principito, Rayuela, Harry Potter, Gabriel García Márquez..."
                    className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={searchingBooks || !bookQuery.trim()}
                    className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                  >
                    {searchingBooks ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    Buscar libros
                  </button>
                </form>

                {bookError && <p className="text-xs text-rose-600">{bookError}</p>}

                {bookResults.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                    {bookResults.map((b) => (
                      <div
                        key={b.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex gap-3 items-start"
                      >
                        <div className="w-14 aspect-[2/3] rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-700 shrink-0">
                          {b.coverUrl ? (
                            <img
                              src={b.coverUrl}
                              alt={b.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <BookOpen className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">{b.title}</h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{b.author}</p>
                          <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                            {[b.year, b.pages ? `${b.pages} págs.` : null].filter(Boolean).join(' · ')}
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            {editable && (
                              <button
                                type="button"
                                onClick={() => void handleAddOpenLibraryBook(b)}
                                className="px-2.5 py-1 rounded-lg accent-bg text-white text-[11px] font-semibold"
                              >
                                + Guardar
                              </button>
                            )}
                            <a
                              href={b.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold text-slate-500 hover:underline inline-flex items-center gap-0.5"
                            >
                              Ver ficha <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Saved Books, Games, and Outings List */}
              <section className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['all', 'Todo'],
                        ['book', 'Libros'],
                        ['game', 'Juegos'],
                        ['place', 'Salidas y lugares'],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setLeisureFilter(k)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                          leisureFilter === k
                            ? 'accent-bg text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={leisureSearch}
                      onChange={(e) => setLeisureSearch(e.target.value)}
                      placeholder="Filtrar libros, juegos o lugares..."
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleRandomPick('leisure')}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Shuffle className="w-3.5 h-3.5 accent-text" />
                      Sortear
                    </button>
                  </div>
                </div>

                {myLeisureItems.length === 0 ? (
                  <div className="ui-surface-card p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    No hay libros, juegos ni salidas guardadas aún en esta categoría.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {myLeisureItems.map((item) => {
                      const typeMeta = LEISURE_TYPES.find((m) => m.id === item.mediaType) || LEISURE_TYPES[0];
                      const TypeIcon = typeMeta.icon;
                      const stMeta = STATUS_META[item.status];
                      return (
                        <div key={item.id} className="ui-surface-card p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                <TypeIcon className="w-4 h-4 accent-text" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {item.title}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {[typeMeta.singular, item.creatorOrAuthor, item.platformOrLocation]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </div>
                            </div>
                            {editable && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateFamilyDoc('familyLibrary', item.id, { isFavorite: !item.isFavorite })
                                }
                              >
                                <Heart
                                  className={`w-4 h-4 ${
                                    item.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-slate-400'
                                  }`}
                                />
                              </button>
                            )}
                          </div>

                          {item.borrowedBy && (
                            <p className="text-xs text-violet-700 dark:text-violet-300 flex items-center gap-1">
                              <UserCheck className="w-3.5 h-3.5" />
                              Prestado a: {item.borrowedBy}
                            </p>
                          )}
                          {item.notes && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{item.notes}</p>
                          )}

                          <div className="flex items-center justify-between pt-1">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${stMeta.tone}`}>
                              {stMeta.label}
                            </span>

                            {editable && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateFamilyDoc('familyLibrary', item.id, { status: stMeta.next })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                                >
                                  {stMeta.nextLabel}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEdit(item)}
                                  className="p-1 text-slate-400 hover:text-slate-700"
                                  title="Editar"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteId === item.id ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void deleteFamilyDoc('familyLibrary', item.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                                  >
                                    Confirmar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    className="p-1 text-slate-400 hover:text-rose-600"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {/* FULL STREAMING DETAIL SHEET MODAL */}
      {selectedDetailItem && (
        <MediaDetailModal
          initialItem={selectedDetailItem}
          savedItem={savedByUid.get(selectedDetailItem.uid)}
          canWrite={editable}
          onClose={() => setSelectedDetailItem(null)}
          onSelectRelated={(rel) => setSelectedDetailItem(rel)}
          onSaveToList={handleSaveExternalToList}
          onUpdateSavedItem={async (id, patch) => {
            await updateFamilyDoc('familyLibrary', id, patch);
          }}
          onRemoveSavedItem={async (id) => {
            await deleteFamilyDoc('familyLibrary', id);
          }}
        />
      )}

      {/* MANUAL ADD / EDIT MODAL (FOR BOOKS, GAMES, PLACES OR MANUAL MOVIES) */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowForm(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? 'Editar elemento' : 'Agregar a biblioteca familiar'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {LEISURE_TYPES.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMediaType(m.id)}
                      className={`p-2 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition ${
                        mediaType === m.id
                          ? 'border-[var(--accent-500)] bg-[var(--accent-50)] dark:bg-slate-800 accent-text'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {m.singular}
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Título *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {activeLeisureMeta.creatorLabel}
                  </label>
                  <input
                    type="text"
                    value={creatorOrAuthor}
                    onChange={(e) => setCreatorOrAuthor(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {activeLeisureMeta.locationLabel}
                  </label>
                  <input
                    type="text"
                    value={platformOrLocation}
                    onChange={(e) => setPlatformOrLocation(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Estado
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as FamilyLibraryItem['status'])}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="pending">Por ver / leer / hacer</option>
                    <option value="in_progress">En curso</option>
                    <option value="completed">Completado</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Sugerido por
                  </label>
                  <input
                    type="text"
                    list="family-members-list"
                    value={recommendedBy}
                    onChange={(e) => setRecommendedBy(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                  <datalist id="family-members-list">
                    {memberNames.map((n) => (
                      <option key={n} value={n} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Prestado a (si aplica)
                  </label>
                  <input
                    type="text"
                    value={borrowedBy}
                    onChange={(e) => setBorrowedBy(e.target.value)}
                    placeholder="Nombre de quien lo tiene"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Valoración (1–5)
                  </label>
                  <div className="flex items-center gap-1 min-h-[40px]">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(rating === n ? 0 : n)}
                        className="p-1"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            rating >= n ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Notas
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFavorite}
                  onChange={(e) => setIsFavorite(e.target.checked)}
                />
                Marcar como favorito familiar
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Agregar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </div>
      )}

      {/* MODO TV FULLSCREEN MODAL */}
      {showModoTv && (
        <ModoTvView
          iptvChannels={visibleIptvChannels}
          iptvLists={iptvLists}
          catalog={catalogState?.items || []}
          familyLibrary={familyLibrary}
          onExit={() => setShowModoTv(false)}
          onOpenMediaDetail={(item) => setSelectedDetailItem(item)}
          onToggleFavorite={editable ? handleToggleIptvFavorite : undefined}
        />
      )}

      {/* PLAYING CHANNEL MODAL */}
      {playingChannel && (
        <IptvPlayerModal
          channel={playingChannel}
          onClose={() => setPlayingChannel(null)}
          onToggleFavorite={editable ? handleToggleIptvFavorite : undefined}
        />
      )}

      {/* EDIT IPTV CHANNEL MODAL */}
      {editingChannel && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 accent-text" />
                Editar canal IPTV
              </h3>
              <button
                type="button"
                onClick={() => setEditingChannel(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditChannel} className="p-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nombre del canal *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={editChName}
                  onChange={(e) => setEditChName(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  URL de transmisión (.m3u8 / .mp4 / stream) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={2000}
                  value={editChUrl}
                  onChange={(e) => setEditChUrl(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Categoría
                  </label>
                  <select
                    value={editChCategory}
                    onChange={(e) =>
                      setEditChCategory(e.target.value as FamilyIptvChannel['category'])
                    }
                    className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="live_tv">TV en vivo</option>
                    <option value="sports">Deportes</option>
                    <option value="news">Noticias</option>
                    <option value="movie">Película VOD</option>
                    <option value="series">Serie VOD</option>
                    <option value="kids">Infantiles</option>
                    <option value="music">Música</option>
                    <option value="documentary">Documentales</option>
                    <option value="other">Otros</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Grupo / Carpeta
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={editChGroup}
                    onChange={(e) => setEditChGroup(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Logo URL (opcional)
                </label>
                <input
                  type="url"
                  maxLength={800}
                  value={editChLogo}
                  onChange={(e) => setEditChLogo(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {editChError && <p className="text-xs text-rose-600 font-medium">{editChError}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingChannel(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingChEdit}
                  className="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingChEdit ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
