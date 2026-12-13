import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  BookmarkPlus,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Globe,
  Heart,
  Loader2,
  Play,
  ShieldCheck,
  Star,
  Trash2,
  Tv,
  Users,
  X,
} from 'lucide-react';
import {
  ACCESS_TYPE_LABELS,
  type EntertainmentDetail,
  type EntertainmentSummary,
  PLATFORM_MAP,
  fetchEntertainmentDetail,
  kindLabelEs,
} from '../../services/entertainmentApi';
import type { FamilyLibraryItem } from '../../types';
import { PlatformBadgeIcon } from './PlatformBrand';

interface MediaDetailModalProps {
  initialItem: EntertainmentSummary;
  savedItem?: FamilyLibraryItem;
  canWrite: boolean;
  onClose: () => void;
  onSelectRelated: (item: EntertainmentSummary) => void;
  onSaveToList: (
    item: EntertainmentSummary | EntertainmentDetail,
    overrides?: { status?: FamilyLibraryItem['status']; isFavorite?: boolean; rating?: number }
  ) => Promise<void>;
  onUpdateSavedItem?: (id: string, patch: Partial<FamilyLibraryItem>) => Promise<void>;
  onRemoveSavedItem?: (id: string) => Promise<void>;
}

export const MediaDetailModal: React.FC<MediaDetailModalProps> = ({
  initialItem,
  savedItem,
  canWrite,
  onClose,
  onSelectRelated,
  onSaveToList,
  onUpdateSavedItem,
  onRemoveSavedItem,
}) => {
  const [detail, setDetail] = useState<EntertainmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTrailerPlayer, setShowTrailerPlayer] = useState(false);
  const [savingAction, setSavingAction] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setShowTrailerPlayer(false);
    setDetail(null);

    fetchEntertainmentDetail(initialItem.uid)
      .then((res) => {
        if (!active) return;
        setDetail(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'No se pudo cargar la ficha completa.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialItem.uid]);

  const current: EntertainmentSummary & Partial<EntertainmentDetail> = detail ?? initialItem;
  const heroImage = current.backdropUrl || current.posterUrl;
  const durationLabel = current.runtimeMinutes
    ? `${current.runtimeMinutes} min`
    : current.seasonsCount
    ? `${current.seasonsCount} temp.${current.episodesCount ? ` · ${current.episodesCount} ep.` : ''}`
    : current.episodesCount
    ? `${current.episodesCount} episodios`
    : undefined;

  const handleSetStatus = async (status: FamilyLibraryItem['status']) => {
    if (!canWrite || savingAction) return;
    setSavingAction(true);
    try {
      if (savedItem && onUpdateSavedItem) {
        await onUpdateSavedItem(savedItem.id, { status });
      } else {
        await onSaveToList(current, { status });
      }
    } finally {
      setSavingAction(false);
    }
  };

  const handleToggleFav = async () => {
    if (!canWrite || savingAction) return;
    setSavingAction(true);
    try {
      if (savedItem && onUpdateSavedItem) {
        await onUpdateSavedItem(savedItem.id, { isFavorite: !savedItem.isFavorite });
      } else {
        await onSaveToList(current, { isFavorite: true });
      }
    } finally {
      setSavingAction(false);
    }
  };

  const handleSetRating = async (stars: number) => {
    if (!canWrite || savingAction) return;
    setSavingAction(true);
    try {
      if (savedItem && onUpdateSavedItem) {
        await onUpdateSavedItem(savedItem.id, { rating: stars });
      } else {
        await onSaveToList(current, { rating: stars, status: 'completed' });
      }
    } finally {
      setSavingAction(false);
    }
  };

  const handleRemove = async () => {
    if (!savedItem || !onRemoveSavedItem || !canWrite || savingAction) return;
    setSavingAction(true);
    try {
      await onRemoveSavedItem(savedItem.id);
    } finally {
      setSavingAction(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[94dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ficha"
          className="sticky top-3 float-right mr-3 z-20 w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center backdrop-blur-md transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Backdrop header */}
        <div className="relative h-52 sm:h-72 w-full bg-slate-900 overflow-hidden">
          {heroImage ? (
            <img
              src={heroImage}
              alt={current.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-80"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-white via-white/35 to-black/30 dark:from-slate-900 dark:via-slate-900/45 dark:to-black/30" />
        </div>

        <div className="px-4 sm:px-7 pb-8 -mt-24 sm:-mt-28 relative z-10">
          <div className="flex flex-col sm:flex-row gap-5 items-start">
            {/* Poster */}
            <div className="w-28 sm:w-40 aspect-[2/3] rounded-xl overflow-hidden shadow-xl border-2 border-white dark:border-slate-800 bg-slate-800 shrink-0">
              {current.posterUrl ? (
                <img
                  src={current.posterUrl}
                  alt={current.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  {current.rawMediaType === 'tv' ? <Tv className="w-9 h-9" /> : <Film className="w-9 h-9" />}
                </div>
              )}
            </div>

            {/* Primary heading & meta */}
            <div className="flex-1 min-w-0 pt-2 sm:pt-10">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--accent-600)] dark:text-[var(--accent-400)]">
                <span>{kindLabelEs(current.kind)}</span>
                {current.year && (
                  <>
                    <span>·</span>
                    <span className="tabular-nums">{current.year}</span>
                  </>
                )}
                {durationLabel && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      {durationLabel}
                    </span>
                  </>
                )}
                {current.ageRating && (
                  <>
                    <span>·</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                      {current.ageRating}
                    </span>
                  </>
                )}
              </div>

              <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
                {current.title}
              </h2>
              {current.originalTitle && current.originalTitle !== current.title && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Título original: {current.originalTitle}
                </p>
              )}

              {/* Genres & Ratings */}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
                {typeof current.rating === 'number' && current.rating > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white tabular-nums">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                    {current.rating.toFixed(1)} / 10
                    {current.voteCount ? (
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        ({current.voteCount.toLocaleString('es-AR')} votos)
                      </span>
                    ) : null}
                  </span>
                )}
                {current.country && (
                  <span className="inline-flex items-center gap-1 text-xs">
                    <Globe className="w-3.5 h-3.5 text-slate-400" />
                    {current.country}
                  </span>
                )}
                {current.releaseDate && (
                  <span className="inline-flex items-center gap-1 text-xs tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {current.releaseDate}
                  </span>
                )}
              </div>

              {current.genres.length > 0 && (
                <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {current.genres.join(' · ')}
                </p>
              )}

              {/* User action toolbar (Mi lista & Trailer) */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {canWrite && (
                  <>
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => handleSetStatus(savedItem?.status === 'pending' ? 'in_progress' : 'pending')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                        savedItem
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-[var(--accent-600)] hover:bg-[var(--accent-700)] text-white shadow-sm'
                      }`}
                    >
                      {savedItem ? <BookmarkCheck className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
                      {savedItem
                        ? savedItem.status === 'completed'
                          ? 'Vista'
                          : savedItem.status === 'in_progress'
                          ? 'Viendo ahora'
                          : 'En Mi lista'
                        : 'Agregar a Mi lista'}
                    </button>

                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={handleToggleFav}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                        savedItem?.isFavorite
                          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-600 dark:text-rose-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${savedItem?.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                      Favorito
                    </button>

                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => handleSetStatus('completed')}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition whitespace-nowrap ${
                        savedItem?.status === 'completed'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Marcar vista
                    </button>

                    {savedItem && onRemoveSavedItem && (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={handleRemove}
                        title="Quitar de Mi lista"
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-300 transition whitespace-nowrap"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </>
                )}

                {current.youtubeKey && (
                  <button
                    type="button"
                    onClick={() => setShowTrailerPlayer((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {showTrailerPlayer ? 'Ocultar tráiler' : 'Ver tráiler oficial'}
                  </button>
                )}

                {!current.youtubeKey && current.trailerUrl && (
                  <a
                    href={current.trailerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Tráiler oficial
                  </a>
                )}
              </div>

              {/* Personal family rating */}
              {canWrite && (
                <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Tu puntuación:</span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => handleSetRating(n)}
                        className="p-0.5 hover:scale-110 transition"
                        title={`${n} estrella${n > 1 ? 's' : ''}`}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            (savedItem?.rating || 0) >= n
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {loading && (
            <div className="mt-6 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              Consultando ficha oficial, reparto y disponibilidad en Argentina...
            </div>
          )}
          {error && (
            <div className="mt-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Embedded Official YouTube Trailer */}
          {showTrailerPlayer && current.youtubeKey && (
            <div className="mt-6 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-black aspect-video">
              <iframe
                src={`https://www.youtube.com/embed/${encodeURIComponent(current.youtubeKey)}?autoplay=1`}
                title={`Tráiler oficial de ${current.title}`}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}

          {/* ¿DÓNDE PUEDO VERLA? (ARGENTINA) */}
          <section className="mt-6 p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ¿Dónde puedo verla? (Argentina)
                </h3>
                {current.platformVerificationNote && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {current.platformVerificationNote}
                  </p>
                )}
              </div>
              {current.watchProvidersLink && (
                <a
                  href={current.watchProvidersLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[var(--accent-600)] dark:text-[var(--accent-400)] hover:underline inline-flex items-center gap-1"
                >
                  Ver ficha en TMDB / JustWatch AR
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {current.platforms.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {current.platforms.map((plat) => {
                  const meta = PLATFORM_MAP[plat.id];
                  const accessBadges = plat.accessTypes.map((a) => ACCESS_TYPE_LABELS[a]?.short || a).join(' · ');
                  return (
                    <div
                      key={plat.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlatformBadgeIcon platformId={plat.id} logoUrl={plat.logoUrl} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {plat.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {accessBadges}
                            {plat.verifiedInAR ? ' · Verificado en AR' : ' · Según catálogo origen'}
                          </p>
                        </div>
                      </div>
                      <a
                        href={plat.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition hover:opacity-90"
                        style={{
                          backgroundColor: meta?.bgHex || '#0f172a',
                          color: meta?.textHex || '#ffffff',
                        }}
                      >
                        Ver en {meta?.shortName || plat.name}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                No pudimos confirmar una plataforma de streaming activa en Argentina para este título con los datos disponibles. No mostramos plataformas sin verificar.
              </div>
            )}
          </section>

          {/* Sinopsis sin spoilers */}
          <section className="mt-6">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Sinopsis
            </h3>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {current.overview || 'Sin sinopsis oficial disponible en este catálogo.'}
            </p>
          </section>

          {/* Director / Creador y Reparto */}
          {(detail?.creators?.length || detail?.cast?.length) ? (
            <section className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
              {detail?.creators && detail.creators.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    {current.rawMediaType === 'tv' ? 'Creación / Estudio' : 'Dirección'}
                  </h3>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {detail.creators.join(', ')}
                  </p>
                </div>
              )}

              {detail?.cast && detail.cast.length > 0 && (
                <div className={detail.creators?.length ? 'md:col-span-2' : 'md:col-span-3'}>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    Reparto principal
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {detail.cast.slice(0, 6).map((person, idx) => (
                      <div
                        key={`${person.name}-${idx}`}
                        className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60"
                      >
                        {person.photoUrl ? (
                          <img
                            src={person.photoUrl}
                            alt={person.name}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover shrink-0 bg-slate-200 dark:bg-slate-700"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300 shrink-0">
                            {person.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {person.name}
                          </p>
                          {person.character && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {person.character}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* Títulos similares / Recomendados reales */}
          {detail && (detail.recommendations.length > 0 || detail.similar.length > 0) && (
            <section className="mt-7 pt-5 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-3">
                Similares y recomendadas
              </h3>
              <div className="flex gap-3 overflow-x-auto pb-2">
                {(detail.recommendations.length > 0 ? detail.recommendations : detail.similar)
                  .slice(0, 10)
                  .map((rel) => (
                    <button
                      key={rel.uid}
                      type="button"
                      onClick={() => onSelectRelated(rel)}
                      className="w-28 shrink-0 text-left group"
                    >
                      <div className="aspect-[2/3] rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        {rel.posterUrl ? (
                          <img
                            src={rel.posterUrl}
                            alt={rel.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center p-2 text-[11px] text-center text-slate-400">
                            {rel.title}
                          </div>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 line-clamp-2 group-hover:text-[var(--accent-600)]">
                        {rel.title}
                      </p>
                    </button>
                  ))}
              </div>
            </section>
          )}

          {detail?.sourceUrl && (
            <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>Fuente verificada: {current.source.toUpperCase()}</span>
              <a
                href={detail.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-200"
              >
                Ver página original
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
