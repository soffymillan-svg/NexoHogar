import React, { useState } from 'react';
import { Check, Film, Heart, Plus, Star, Tv } from 'lucide-react';
import {
  type EntertainmentSummary,
  PLATFORM_MAP,
  type PlatformKey,
  kindLabelEs,
} from '../../services/entertainmentApi';
import type { FamilyLibraryItem } from '../../types';

export const PlatformBadgeIcon: React.FC<{
  platformId: PlatformKey;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ platformId, logoUrl, size = 'md' }) => {
  const [imgErr, setImgErr] = useState(false);
  const meta = PLATFORM_MAP[platformId];
  const dims =
    size === 'sm'
      ? 'w-6 h-6 text-[10px]'
      : size === 'lg'
      ? 'w-11 h-11 text-sm'
      : 'w-8 h-8 text-xs';

  if (logoUrl && !imgErr) {
    return (
      <img
        src={logoUrl}
        alt={meta?.name || platformId}
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
        className={`${dims} rounded-lg object-cover shrink-0 border border-black/10 dark:border-white/10`}
      />
    );
  }

  return (
    <span
      className={`${dims} rounded-lg font-extrabold tracking-tight flex items-center justify-center shrink-0 shadow-sm border border-black/10 dark:border-white/10 select-none`}
      style={{
        backgroundColor: meta?.bgHex || '#1e293b',
        color: meta?.textHex || '#ffffff',
      }}
      aria-hidden="true"
    >
      {meta?.badgeText || platformId.slice(0, 2).toUpperCase()}
    </span>
  );
};

interface MediaPosterCardProps {
  item: EntertainmentSummary;
  savedItem?: FamilyLibraryItem;
  onOpen: (item: EntertainmentSummary) => void;
  onQuickSave?: (item: EntertainmentSummary) => void;
  onToggleFavorite?: (item: EntertainmentSummary) => void;
  compact?: boolean;
}

export const MediaPosterCard: React.FC<MediaPosterCardProps> = ({
  item,
  savedItem,
  onOpen,
  onQuickSave,
  onToggleFavorite,
  compact = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const primaryPlatform = item.platforms[0];
  const platformMeta = primaryPlatform ? PLATFORM_MAP[primaryPlatform.id] : null;

  return (
    <article
      className={`group relative flex flex-col shrink-0 ${
        compact ? 'w-[144px] sm:w-[164px]' : 'w-full'
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(item);
          }
        }}
        className="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 shadow-sm hover:shadow-xl transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-500)]"
      >
        {item.posterUrl && !imgFailed ? (
          <img
            src={item.posterUrl}
            alt={item.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 text-white">
            {item.rawMediaType === 'tv' ? (
              <Tv className="w-7 h-7 text-slate-400 mb-2" />
            ) : (
              <Film className="w-7 h-7 text-slate-400 mb-2" />
            )}
            <span className="text-xs font-semibold line-clamp-3">{item.title}</span>
          </div>
        )}

        {/* Top gradient & verified rating */}
        <div className="absolute inset-x-0 top-0 p-2 flex items-start justify-between gap-1 bg-gradient-to-b from-black/75 via-black/30 to-transparent">
          {typeof item.rating === 'number' && item.rating > 0 ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-amber-300 text-[11px] font-bold tabular-nums">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              {item.rating.toFixed(1)}
            </span>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1">
            {onToggleFavorite && (
              <button
                type="button"
                title={savedItem?.isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(item);
                }}
                className={`w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-sm transition ${
                  savedItem?.isFavorite
                    ? 'bg-rose-600 text-white'
                    : 'bg-black/55 text-white/85 hover:bg-black/80'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${savedItem?.isFavorite ? 'fill-white' : ''}`} />
              </button>
            )}
            {onQuickSave && (
              <button
                type="button"
                title={savedItem ? 'En Mi lista' : 'Agregar a Mi lista'}
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickSave(item);
                }}
                className={`w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-sm transition ${
                  savedItem
                    ? 'bg-emerald-600 text-white'
                    : 'bg-black/55 text-white/85 hover:bg-black/80'
                }`}
              >
                {savedItem ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>

        {/* Bottom platform indicator if known */}
        {platformMeta && (
          <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center justify-between gap-1.5">
            <span
              className="px-1.5 py-0.5 rounded text-[10px] font-bold tracking-tight truncate max-w-[115px]"
              style={{ backgroundColor: platformMeta.bgHex, color: platformMeta.textHex }}
            >
              {platformMeta.shortName}
            </span>
            {primaryPlatform?.verifiedInAR && (
              <span className="text-[10px] font-medium text-emerald-300 shrink-0">AR</span>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onOpen(item)}
        className="mt-2 text-left focus:outline-none group-hover:text-[var(--accent-600)] dark:group-hover:text-[var(--accent-400)] transition-colors"
      >
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-1">
          {item.title}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5 tabular-nums">
          {[kindLabelEs(item.kind), item.year, item.genres[0]].filter(Boolean).join(' · ')}
        </p>
      </button>
    </article>
  );
};
