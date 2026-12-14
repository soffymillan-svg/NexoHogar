import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertCircle,
  Heart,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { FamilyIptvChannel } from '../../types';

interface IptvPlayerModalProps {
  channel: FamilyIptvChannel;
  onClose: () => void;
  onToggleFavorite?: (channel: FamilyIptvChannel) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const IptvPlayerModal: React.FC<IptvPlayerModalProps> = ({
  channel,
  onClose,
  onToggleFavorite,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [proxiedForUrl, setProxiedForUrl] = useState<string | null>(null);

  // Seek / VOD progress
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // HLS quality & audio tracks
  const [levels, setLevels] = useState<{ index: number; label: string }[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1);
  const [audioTracks, setAudioTracks] = useState<{ index: number; label: string }[]>([]);
  const [currentAudio, setCurrentAudio] = useState<number>(0);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    setLoading(true);
    setErrorState(null);
    setLevels([]);
    setAudioTracks([]);
    setCurrentLevel(-1);
    setCurrentTime(0);
    setDuration(0);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const rawUrl = channel.streamUrl;
    const isMixedContentHttp =
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      /^http:\/\//i.test(rawUrl);
    const usingProxy = isMixedContentHttp || proxiedForUrl === rawUrl;
    const effectiveUrl = usingProxy
      ? `/api/iptv/stream?url=${encodeURIComponent(rawUrl)}`
      : rawUrl;

    const isDirectVideoFile = /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(rawUrl);
    const isHlsLike =
      !isDirectVideoFile &&
      (/\.m3u8?(\?|$)/i.test(rawUrl) ||
        rawUrl.toLowerCase().includes('m3u8') ||
        rawUrl.toLowerCase().includes('/live/'));

    const startPlayback = () => {
      video
        .play()
        .then(() => {
          if (cancelled) return;
          setIsPlaying(true);
          setLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setIsPlaying(false);
          setLoading(false);
        });
    };

    if (isHlsLike && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
      });
      hlsRef.current = hls;
      let manifestLoaded = false;
      let networkRetries = 0;
      let mediaRetries = 0;

      hls.loadSource(effectiveUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        if (cancelled) return;
        manifestLoaded = true;
        networkRetries = 0;
        const parsedLevels = data.levels.map((lvl, idx) => ({
          index: idx,
          label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)} kbps`,
        }));
        setLevels(parsedLevels);
        startPlayback();
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_evt, data) => {
        if (cancelled) return;
        const tracks = data.audioTracks.map((t, idx) => ({
          index: idx,
          label: t.name || t.lang || `Audio ${idx + 1}`,
        }));
        setAudioTracks(tracks);
        setCurrentAudio(hls.audioTrack);
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (cancelled || !data.fatal) return;

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          if (manifestLoaded && networkRetries < 2) {
            networkRetries += 1;
            hls.startLoad();
            return;
          }
          if (!usingProxy) {
            hls.destroy();
            hlsRef.current = null;
            setProxiedForUrl(rawUrl);
            return;
          }
          const httpCode = data.response?.code;
          if (httpCode === 401 || httpCode === 403) {
            setLoading(false);
            setErrorState(
              `El servidor de origen rechazó el acceso (HTTP ${httpCode}). Es probable que el token del enlace haya vencido o tenga restricción de IP/región.`
            );
            return;
          }
          if (httpCode === 404 || httpCode === 410) {
            setLoading(false);
            setErrorState(`La señal ya no está disponible en esa URL (HTTP ${httpCode}).`);
            return;
          }
          if (httpCode === 422) {
            setLoading(false);
            setErrorState(
              'La URL devolvió una página web en lugar de una transmisión de video compatible.'
            );
            return;
          }
          if (video.canPlayType('application/vnd.apple.mpegurl')) {
            hls.destroy();
            hlsRef.current = null;
            video.src = effectiveUrl;
            startPlayback();
            return;
          }
          setLoading(false);
          setErrorState(
            'No se pudo cargar la transmisión (el enlace puede estar caído, expirado o bloqueado por el servidor de origen).'
          );
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          if (mediaRetries < 2) {
            mediaRetries += 1;
            hls.recoverMediaError();
          } else {
            setLoading(false);
            setErrorState('El navegador no pudo decodificar el formato de video o audio.');
          }
        } else {
          if (!usingProxy) {
            hls.destroy();
            hlsRef.current = null;
            setProxiedForUrl(rawUrl);
            return;
          }
          setLoading(false);
          setErrorState(
            'No se pudo reproducir la señal en este navegador (el token pudo haber vencido o el servidor bloquea la reproducción).'
          );
        }
      });
    } else {
      video.src = effectiveUrl;
      startPlayback();
    }

    const handleWaiting = () => {
      if (!cancelled) setLoading(true);
    };
    const handlePlaying = () => {
      if (cancelled) return;
      setLoading(false);
      setIsPlaying(true);
      setErrorState(null);
    };
    const handlePause = () => {
      if (!cancelled) setIsPlaying(false);
    };
    const handleTimeUpdate = () => {
      if (cancelled) return;
      setCurrentTime(video.currentTime || 0);
      if (Number.isFinite(video.duration)) setDuration(video.duration);
    };
    const handleError = () => {
      if (cancelled || hlsRef.current) return;
      if (!usingProxy) {
        setProxiedForUrl(rawUrl);
        return;
      }
      setLoading(false);
      setErrorState(
        'Error al cargar el flujo de video. Verificá que la URL siga activa, con token vigente y en formato compatible (HLS/MP4).'
      );
    };

    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('pause', handlePause);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('error', handleError);

    return () => {
      cancelled = true;
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('error', handleError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute('src');
      video.load();
    };
  }, [channel.streamUrl, reloadNonce, proxiedForUrl]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const handleVolumeChange = (nextVol: number) => {
    const video = videoRef.current;
    setVolume(nextVol);
    if (video) {
      video.volume = nextVol;
      video.muted = nextVol === 0;
      setIsMuted(nextVol === 0);
    }
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleLevelChange = (idx: number) => {
    setCurrentLevel(idx);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = idx;
    }
  };

  const handleAudioChange = (idx: number) => {
    setCurrentAudio(idx);
    if (hlsRef.current) {
      hlsRef.current.audioTrack = idx;
    }
  };

  const isVodSeekable = Number.isFinite(duration) && duration > 0 && duration < 86400;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md p-0 sm:p-5">
      <div
        ref={containerRef}
        className="relative w-full h-full sm:h-[85vh] sm:max-w-5xl flex flex-col bg-slate-950 sm:rounded-2xl overflow-hidden border border-slate-800 shadow-2xl"
      >
        {/* Top Header bar */}
        <div className="absolute inset-x-0 top-0 z-20 p-4 flex items-center justify-between bg-gradient-to-b from-black/85 via-black/45 to-transparent">
          <div className="flex items-center gap-3 min-w-0">
            {channel.logoUrl ? (
              <img
                src={channel.logoUrl}
                alt={channel.name}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-contain bg-black/50 p-1 border border-white/10 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-white shrink-0">
                <Tv className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                {channel.name}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {channel.groupTitle} · Reproductor IPTV
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(channel)}
                aria-label="Marcar favorito"
                className="w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition"
              >
                <Heart
                  className={`w-4 h-4 ${
                    channel.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-white'
                  }`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar reproductor"
              className="w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Video Canvas Container */}
        <div
          className="relative flex-1 w-full h-full flex items-center justify-center bg-black cursor-pointer"
          onClick={togglePlay}
        >
          <video ref={videoRef} playsInline className="w-full h-full object-contain" />

          {loading && !errorState && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/50 text-white pointer-events-none">
              <Loader2 className="w-9 h-9 animate-spin text-emerald-400" />
              <p className="text-xs font-semibold">Cargando transmisión...</p>
            </div>
          )}

          {errorState && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-slate-950/92 text-white"
            >
              <AlertCircle className="w-10 h-10 text-rose-500" />
              <p className="text-sm font-bold text-rose-300">Error de reproducción</p>
              <p className="text-xs text-slate-400 max-w-md">{errorState}</p>
              <button
                type="button"
                onClick={() => {
                  setProxiedForUrl(null);
                  setReloadNonce((n) => n + 1);
                }}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-slate-900 text-xs font-bold"
              >
                <RotateCcw className="w-4 h-4" />
                Reintentar transmisión
              </button>
            </div>
          )}
        </div>

        {/* Settings popover (Quality / Audio) */}
        {showSettingsMenu && (levels.length > 0 || audioTracks.length > 1) && (
          <div className="absolute right-4 bottom-20 z-30 w-60 rounded-2xl bg-slate-900/95 border border-slate-700 p-3 text-xs text-white shadow-2xl space-y-3">
            {levels.length > 0 && (
              <div className="space-y-1">
                <p className="font-bold text-slate-300 uppercase text-[10px]">Calidad de video</p>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => handleLevelChange(-1)}
                    className={`px-2 py-1 rounded-lg ${
                      currentLevel === -1 ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    Auto
                  </button>
                  {levels.map((lvl) => (
                    <button
                      key={lvl.index}
                      type="button"
                      onClick={() => handleLevelChange(lvl.index)}
                      className={`px-2 py-1 rounded-lg ${
                        currentLevel === lvl.index
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {audioTracks.length > 1 && (
              <div className="space-y-1">
                <p className="font-bold text-slate-300 uppercase text-[10px]">Pista de audio</p>
                <div className="flex flex-wrap gap-1">
                  {audioTracks.map((tr) => (
                    <button
                      key={tr.index}
                      type="button"
                      onClick={() => handleAudioChange(tr.index)}
                      className={`px-2 py-1 rounded-lg ${
                        currentAudio === tr.index
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {tr.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Bottom Control bar */}
        <div className="absolute inset-x-0 bottom-0 z-20 p-4 space-y-2 bg-gradient-to-t from-black/95 via-black/65 to-transparent">
          {isVodSeekable && (
            <div className="flex items-center gap-2 text-[11px] text-slate-300 font-mono">
              <span>{formatTime(currentTime)}</span>
              <input
                type="range"
                min={0}
                max={duration}
                value={currentTime}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  if (videoRef.current) videoRef.current.currentTime = t;
                  setCurrentTime(t);
                }}
                className="flex-1 accent-emerald-500 cursor-pointer"
              />
              <span>{formatTime(duration)}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-md transition"
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
              </button>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
                className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-md transition"
              >
                {isMuted ? (
                  <VolumeX className="w-5 h-5 text-rose-400" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volumen"
                className="hidden sm:block w-20 accent-emerald-500 cursor-pointer"
              />

              {!isVodSeekable && (
                <span className="px-2 py-0.5 rounded-md bg-rose-600/80 text-white text-[10px] font-extrabold tracking-wider uppercase">
                  EN VIVO
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {(levels.length > 0 || audioTracks.length > 1) && (
                <button
                  type="button"
                  onClick={() => setShowSettingsMenu((v) => !v)}
                  aria-label="Calidad y audio"
                  className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-md transition"
                >
                  <Settings2 className="w-5 h-5" />
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-md transition"
              >
                {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
