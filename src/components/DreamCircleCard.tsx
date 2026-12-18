import React, { useId, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Car,
  CheckCircle2,
  GraduationCap,
  Heart,
  Home,
  Laptop,
  PiggyBank,
  Plane,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { formatMoney, type CurrencyCode, type DreamCategory, type DreamRingColor } from '../types';
import { DREAM_RING_THEMES } from '../utils/dreamGallery';

export function getDreamCategoryIcon(category: DreamCategory): React.FC<{ className?: string }> {
  switch (category) {
    case 'Vehículos':
      return Car;
    case 'Hogar':
      return Home;
    case 'Viajes':
      return Plane;
    case 'Tecnología':
      return Laptop;
    case 'Educación':
      return GraduationCap;
    case 'Familia':
      return Heart;
    case 'Emprendimientos':
      return Briefcase;
    case 'Ahorro':
      return PiggyBank;
    default:
      return Sparkles;
  }
}

interface DreamCircleCardProps {
  title: string;
  category: DreamCategory;
  targetAmount: number;
  savedAmount: number;
  ringColor: DreamRingColor;
  photoUrl: string;
  currency?: CurrencyCode;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

export const DreamCircleCard: React.FC<DreamCircleCardProps> = ({
  title,
  category,
  targetAmount,
  savedAmount,
  ringColor,
  photoUrl,
  currency = 'ARS',
  size = 'md',
  onClick,
}) => {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);

  const theme = DREAM_RING_THEMES[ringColor] ?? DREAM_RING_THEMES.emerald;
  const CategoryIcon = getDreamCategoryIcon(category);

  const safeTarget = Math.max(1, Number(targetAmount) || 1);
  const safeSaved = Math.max(0, Number(savedAmount) || 0);
  const rawPct = (safeSaved / safeTarget) * 100;
  const clampedPct = Math.min(100, Math.max(0, rawPct));
  const displayPct = Math.round(clampedPct);
  const remaining = Math.max(0, safeTarget - safeSaved);
  const isCompleted = remaining === 0;

  const radius = 108;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedPct / 100);

  const gradId = `dreamGrad_${uid}`;
  const trackGradId = `dreamTrack_${uid}`;

  const sizeClasses =
    size === 'sm'
      ? 'max-w-[220px]'
      : size === 'lg'
      ? 'max-w-[400px]'
      : 'max-w-[330px]';

  const isCompact = size === 'sm';
  const isLarge = size === 'lg';

  const WrapperTag = onClick ? 'button' : 'div';

  return (
    <WrapperTag
      {...(onClick
        ? {
            type: 'button' as const,
            onClick,
            'aria-label': `Abrir detalle de ${title}`,
          }
        : {})}
      className={`group relative w-full ${sizeClasses} aspect-square mx-auto block rounded-full select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
        onClick ? 'cursor-pointer' : ''
      }`}
    >
      {/* Subtle ambient outer halo behind the ring */}
      <div
        className="absolute inset-2 rounded-full pointer-events-none opacity-65 group-hover:opacity-90 transition-opacity duration-500"
        style={{
          boxShadow: `0 0 36px -6px ${theme.glowRgba}, inset 0 0 24px rgba(5, 11, 24, 0.9)`,
        }}
      />

      {/* Deep navy circular base */}
      <div className="absolute inset-0 rounded-full bg-[#060f22] shadow-[0_20px_50px_rgba(2,6,18,0.85)]" />

      {/* Glowing SVG Circular Progress Ring */}
      <svg
        viewBox="0 0 240 240"
        className="relative z-10 w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={theme.startHex} />
            <stop offset="50%" stopColor={theme.midHex} />
            <stop offset="100%" stopColor={theme.endHex} />
          </linearGradient>
          <linearGradient id={trackGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1b2b49" />
            <stop offset="100%" stopColor="#101b33" />
          </linearGradient>
        </defs>

        {/* Subtle recessed outer & inner metallic bevels */}
        <circle
          cx="120"
          cy="120"
          r={radius + 6.8}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1"
        />
        <circle
          cx="120"
          cy="120"
          r={radius}
          fill="none"
          stroke={`url(#${trackGradId})`}
          strokeWidth="14"
        />

        {/* Progress Arc starting at 12 o'clock clockwise */}
        <circle
          cx="120"
          cy="120"
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeOpacity={clampedPct > 0 ? 1 : 0}
          transform="rotate(-90 120 120)"
          className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
          style={{
            filter: clampedPct > 0 ? `drop-shadow(0 0 8px ${theme.glowRgba})` : undefined,
          }}
        />
      </svg>

      {/* Centered Circular Photograph Viewport inside the ring */}
      <div className="absolute inset-[7.9%] z-20 rounded-full overflow-hidden bg-[#081326] border border-white/10 shadow-[inset_0_0_22px_rgba(2,6,18,0.8)]">
        {!imgFailed && photoUrl ? (
          <img
            src={photoUrl}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`w-full h-full object-cover object-center transition-transform duration-700 ease-out ${
              onClick ? 'group-hover:scale-[1.04]' : ''
            }`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0f2244] via-[#0a1730] to-[#060d1c]">
            <CategoryIcon className="w-16 h-16 text-white/30" />
          </div>
        )}

        {/* Top dark radial/linear gradient scrim for crisp percentage contrast */}
        <div className="absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-[#040a17]/90 via-[#040a17]/50 to-transparent pointer-events-none" />

        {/* Bottom dark radial/linear gradient scrim for goal details */}
        <div className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-[#030814] via-[#040b1a]/88 to-transparent pointer-events-none" />

        {/* TOP: Prominent Percentage & Avance */}
        <div className={`absolute inset-x-0 ${isCompact ? 'top-[6%]' : 'top-[5.5%]'} flex flex-col items-center text-center px-4 pointer-events-none`}>
          <span
            className={`${
              isCompact
                ? 'text-2xl'
                : isLarge
                ? 'text-4xl sm:text-5xl'
                : 'text-3xl sm:text-4xl'
            } font-extrabold tracking-tight leading-none text-white tabular-nums drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]`}
          >
            {displayPct}%
          </span>
          <span
            className={`${
              isCompact ? 'text-[10px]' : isLarge ? 'text-xs sm:text-sm' : 'text-xs'
            } font-semibold tracking-wide text-slate-200/95 mt-0.5 drop-shadow`}
          >
            Avance
          </span>
        </div>

        {/* BOTTOM: Translucent Title Bar + Saved/Target Metrics + Remaining Pill */}
        {!isCompact ? (
          <div className="absolute inset-x-0 bottom-[5%] flex flex-col items-center px-[7%] pointer-events-none">
            {/* Goal Title Bar */}
            <div className="w-[88%] rounded-full bg-[#091428]/88 border border-white/15 backdrop-blur-md px-3 py-1.5 flex items-center justify-center gap-1.5 shadow-lg">
              <CategoryIcon className={`${isLarge ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-4 h-4'} text-white shrink-0`} />
              <span
                className={`${
                  isLarge ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                } font-bold text-white truncate`}
              >
                {title || 'Nuevo sueño'}
              </span>
            </div>

            {/* Saved & Target Two-Column Strip */}
            <div className="mt-1.5 w-[90%] grid grid-cols-2 items-center">
              <div className="flex items-center justify-center gap-1.5 pr-1.5 border-r border-white/15 min-w-0">
                <Wallet className={`${isLarge ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-4 h-4'} ${theme.textClass} shrink-0`} />
                <div className="min-w-0 text-left">
                  <p
                    className={`${
                      isLarge ? 'text-xs sm:text-sm' : 'text-[11px] sm:text-xs'
                    } font-bold text-white tabular-nums truncate leading-tight`}
                  >
                    {formatMoney(safeSaved, currency)}
                  </p>
                  <p className="text-[10px] text-slate-300 leading-tight">Ahorrados</p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-1.5 pl-2 min-w-0">
                <Target className={`${isLarge ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-4 h-4'} text-slate-200 shrink-0`} />
                <div className="min-w-0 text-left">
                  <p
                    className={`${
                      isLarge ? 'text-xs sm:text-sm' : 'text-[11px] sm:text-xs'
                    } font-bold text-white tabular-nums truncate leading-tight`}
                  >
                    {formatMoney(safeTarget, currency)}
                  </p>
                  <p className="text-[10px] text-slate-300 leading-tight">Objetivo</p>
                </div>
              </div>
            </div>

            {/* Remaining / Completed Pill */}
            <div className="mt-1.5 max-w-[80%] rounded-full bg-[#081224]/95 border border-white/15 px-3 py-1 inline-flex items-center justify-center gap-1.5 shadow-md">
              {isCompleted ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-[10px] sm:text-[11px] font-bold text-emerald-300 truncate">
                    ¡Meta cumplida!
                  </span>
                </>
              ) : (
                <>
                  <Calendar className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  <span className="text-[10px] sm:text-[11px] font-semibold text-white/95 truncate tabular-nums">
                    Faltan: {formatMoney(remaining, currency)}
                  </span>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="absolute inset-x-0 bottom-[10%] flex flex-col items-center px-4 text-center pointer-events-none">
            <span className="text-[11px] font-bold text-white truncate max-w-[88%] px-2.5 py-0.5 rounded-full bg-[#091428]/85 border border-white/15">
              {title || 'Vista previa'}
            </span>
          </div>
        )}
      </div>
    </WrapperTag>
  );
};
