import React, { useEffect, useState, useMemo } from 'react';
import {
  ArrowLeft,
  Award,
  ChevronRight,
  Compass,
  Film,
  Flame,
  Globe,
  Heart,
  Layers,
  Play,
  Radio,
  Search,
  Sparkles,
  Star,
  Tv,
  Video,
  X,
} from 'lucide-react';
import type { FamilyIptvChannel, FamilyIptvList, FamilyLibraryItem } from '../../types';
import { IptvPlayerModal } from './IptvPlayerModal';
import { MediaPosterCard } from './PlatformBrand';
import type { EntertainmentSummary } from '../../services/entertainmentApi';

interface ModoTvViewProps {
  iptvChannels: FamilyIptvChannel[];
  iptvLists: FamilyIptvList[];
  catalog: EntertainmentSummary[];
  familyLibrary: FamilyLibraryItem[];
  onExit: () => void;
  onOpenMediaDetail: (item: EntertainmentSummary) => void;
  onToggleFavorite?: (channel: FamilyIptvChannel) => void;
}

export const ModoTvView: React.FC<ModoTvViewProps> = ({
  iptvChannels,
  iptvLists,
  onExit,
  onToggleFavorite,
}) => {
  const [selectedChannel, setSelectedChannel] = useState<FamilyIptvChannel | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'live' | 'movies' | 'series' | 'favorites'>('home');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Keyboard navigation listener for Smart TV remote simulation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedChannel) {
          setSelectedChannel(null);
        } else {
          onExit();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedChannel, onExit]);

  const enabledListIds = useMemo(
    () => new Set(iptvLists.filter((l) => l.enabled !== false).map((l) => l.id)),
    [iptvLists]
  );

  const activeChannels = useMemo(
    () => iptvChannels.filter((c) => enabledListIds.size === 0 || enabledListIds.has(c.listId)),
    [iptvChannels, enabledListIds]
  );

  const liveChannels = useMemo(
    () => activeChannels.filter((c: FamilyIptvChannel) => c.category !== 'movie' && c.category !== 'series'),
    [activeChannels]
  );

  const vodMovies = useMemo(
    () => activeChannels.filter((c: FamilyIptvChannel) => c.category === 'movie'),
    [activeChannels]
  );

  const vodSeries = useMemo(
    () => activeChannels.filter((c: FamilyIptvChannel) => c.category === 'series'),
    [activeChannels]
  );

  const favoriteChannels = useMemo(
    () => activeChannels.filter((c: FamilyIptvChannel) => c.isFavorite),
    [activeChannels]
  );

  const filteredChannels = useMemo(() => {
    let base = liveChannels;
    if (activeTab === 'movies') base = vodMovies;
    if (activeTab === 'series') base = vodSeries;
    if (activeTab === 'favorites') base = favoriteChannels;
    if (categoryFilter !== 'all') {
      base = base.filter(
        (c: FamilyIptvChannel) =>
          c.category === categoryFilter || c.groupTitle.toLowerCase() === categoryFilter.toLowerCase()
      );
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      base = base.filter(
        (c: FamilyIptvChannel) =>
          c.name.toLowerCase().includes(q) || c.groupTitle.toLowerCase().includes(q)
      );
    }
    return base;
  }, [liveChannels, vodMovies, vodSeries, favoriteChannels, activeTab, categoryFilter, searchQuery]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white overflow-y-auto flex flex-col font-sans select-none">
      {/* MODO TV TOP BAR */}
      <header className="sticky top-0 z-40 px-6 py-4 flex items-center justify-between bg-gradient-to-b from-slate-950 via-slate-950/90 to-transparent backdrop-blur-md">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-2 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Salir de Modo TV (Esc)
          </button>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--accent-600)]/30 border border-[var(--accent-500)]/40 text-xs font-extrabold tracking-wide text-[var(--accent-300)]">
            <Tv className="w-4 h-4" />
            MODO TV INTELIGENTE
          </div>
        </div>

        <nav className="flex items-center gap-2 overflow-x-auto">
          {[
            { key: 'home' as const, label: 'Inicio', Icon: Sparkles },
            { key: 'live' as const, label: 'Televisión en vivo', Icon: Radio },
            { key: 'movies' as const, label: 'Películas IPTV', Icon: Film },
            { key: 'series' as const, label: 'Series IPTV', Icon: Tv },
            { key: 'favorites' as const, label: 'Favoritos', Icon: Heart },
          ].map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveTab(key);
                  setCategoryFilter('all');
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                  active ? 'bg-white text-slate-950 shadow-lg' : 'bg-white/5 hover:bg-white/10 text-white/80'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* MODO TV MAIN CONTENT */}
      <main className="flex-1 px-6 py-4 space-y-8 max-w-[1600px] w-full mx-auto">
        {activeTab === 'home' && (
          <div className="space-y-8">
            {/* Hero spotlight */}
            <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-slate-900 via-slate-900/80 to-transparent p-8 sm:p-12 border border-slate-800 shadow-2xl min-h-[320px] flex flex-col justify-end">
              <div className="max-w-xl space-y-3">
                <span className="px-3 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold uppercase tracking-wider border border-amber-500/30">
                  Centro Multimedia Familiar
                </span>
                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
                  Disfrutá TV, Cine y Series en Pantalla Grande
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Cargá tus listas IPTV M3U, navega canales en vivo, reproduce contenido VOD y gestiona tus favoritos con calidad profesional.
                </p>
                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('live')}
                    className="px-6 py-3 rounded-2xl bg-white text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 hover:bg-slate-200 transition shadow-xl"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Ver canales en vivo ({liveChannels.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('movies')}
                    className="px-6 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm inline-flex items-center gap-2 border border-white/20 transition"
                  >
                    <Film className="w-4 h-4" />
                    Películas ({vodMovies.length})
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Live Channels Carousel */}
            {liveChannels.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold tracking-tight">Canales en vivo destacados</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('live')}
                    className="text-xs font-semibold text-[var(--accent-400)] hover:underline"
                  >
                    Ver todos
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                  {liveChannels.slice(0, 16).map((channel) => (
                    <button
                      key={channel.id}
                      type="button"
                      onClick={() => setSelectedChannel(channel)}
                      className="group p-3 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-[var(--accent-500)] flex flex-col items-center text-center gap-2 transition hover:scale-105"
                    >
                      <div className="w-14 h-14 rounded-xl bg-slate-950 flex items-center justify-center p-2 border border-slate-800 overflow-hidden shrink-0">
                        {channel.logoUrl ? (
                          <img
                            src={channel.logoUrl}
                            alt={channel.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Tv className="w-6 h-6 text-slate-500" />
                        )}
                      </div>
                      <span className="text-xs font-bold text-white line-clamp-1 w-full">{channel.name}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* VOD Movies Carousel */}
            {vodMovies.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold tracking-tight">Películas IPTV disponibles</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('movies')}
                    className="text-xs font-semibold text-[var(--accent-400)] hover:underline"
                  >
                    Ver todas
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {vodMovies.slice(0, 12).map((channel) => (
                    <button
                      key={channel.id}
                      type="button"
                      onClick={() => setSelectedChannel(channel)}
                      className="group text-left space-y-2"
                    >
                      <div className="aspect-[2/3] rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 group-hover:border-[var(--accent-500)] transition">
                        {channel.logoUrl ? (
                          <img
                            src={channel.logoUrl}
                            alt={channel.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center p-3 text-center text-slate-500 text-xs">
                            {channel.name}
                          </div>
                        )}
                      </div>
                      <p className="text-xs font-bold text-white line-clamp-1">{channel.name}</p>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Channels / Movies / Series grid view */}
        {activeTab !== 'home' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-extrabold capitalize">
                  {activeTab === 'live'
                    ? 'Televisión en Vivo'
                    : activeTab === 'movies'
                    ? 'Películas IPTV'
                    : activeTab === 'series'
                    ? 'Series IPTV'
                    : 'Mis Favoritos'}
                </h2>
                <p className="text-xs text-slate-400">
                  {filteredChannels.length} elementos encontrados en tus listas IPTV
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeTab === 'live' && (
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all', label: 'Todos' },
                      { id: 'live_tv', label: 'En vivo' },
                      { id: 'sports', label: 'Deportes' },
                      { id: 'news', label: 'Noticias' },
                      { id: 'kids', label: 'Infantiles' },
                      { id: 'music', label: 'Música' },
                      { id: 'documentary', label: 'Documentales' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                          categoryFilter === cat.id
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar canal o película..."
                  className="px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-900 text-xs text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent-500)]"
                />
              </div>
            </div>

            {filteredChannels.length === 0 ? (
              <div className="p-16 rounded-3xl bg-slate-950 border border-slate-800 text-center space-y-3">
                <Tv className="w-12 h-12 text-slate-600 mx-auto" />
                <h3 className="text-base font-bold">No hay contenido en esta sección</h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Agregá listas IPTV con formato M3U o M3U8 en la sección correspondiente de la aplicación para comenzar a transmitir.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {filteredChannels.map((channel) => (
                  <button
                    key={channel.id}
                    type="button"
                    onClick={() => setSelectedChannel(channel)}
                    className="group p-3 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-[var(--accent-500)] flex flex-col items-center text-center gap-2.5 transition hover:scale-105"
                  >
                    <div className="w-16 h-16 rounded-xl bg-slate-950 flex items-center justify-center p-2 border border-slate-800 overflow-hidden shrink-0">
                      {channel.logoUrl ? (
                        <img
                          src={channel.logoUrl}
                          alt={channel.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Tv className="w-7 h-7 text-slate-500" />
                      )}
                    </div>
                    <div className="min-w-0 w-full">
                      <p className="text-xs font-bold text-white line-clamp-1">{channel.name}</p>
                      <p className="text-[10px] text-slate-400 truncate mt-0.5">{channel.groupTitle}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* IPTV Stream Player Modal */}
      {selectedChannel && (
        <IptvPlayerModal
          channel={selectedChannel}
          onClose={() => setSelectedChannel(null)}
          onToggleFavorite={onToggleFavorite}
        />
      )}
    </div>
  );
};
