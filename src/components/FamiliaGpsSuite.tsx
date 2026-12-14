import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  ChevronDown,
  ChevronUp,
  Crosshair,
  LayoutGrid,
  LocateFixed,
  Lock,
  MapPin,
  Maximize2,
  Navigation,
  Radio,
  Shield,
  Square,
  Ticket,
  User,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import {
  parseLocationTimestampMs,
  useFamilyGeolocation,
} from '../hooks/useFamilyGeolocation';
import type { FamilyLocation } from '../types';
import { FamiliaGpsMap, type MapCameraCommand } from './familiaGps/FamiliaGpsMap';
import {
  GpsInvitesModal,
  GpsMembersModal,
  GpsPrivacyModal,
  GpsProfileModal,
  GpsSafeZonesModal,
  LocationConsentModal,
  type GpsModalType,
} from './familiaGps/FamiliaGpsModals';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';

interface FamiliaGpsSuiteProps {
  fullScreenMode?: boolean;
  onSwitchToNexoHogar?: () => void;
  onOpenFamilyOnboarding?: () => void;
}

function getInitials(name: string): string {
  const parts = (name || 'F').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
  }
  return (name || 'F').slice(0, 2).toUpperCase();
}

function formatClock(ms: number | null): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRelative(ms: number | null, nowMs: number): string {
  if (!ms) return 'Sin registro';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 15) return 'Ahora';
  if (diffSec < 60) return `Hace ${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Hace ${hrs} h`;
  return new Date(ms).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
}

export const FamiliaGpsSuite: React.FC<FamiliaGpsSuiteProps> = ({
  fullScreenMode = true,
  onSwitchToNexoHogar,
  onOpenFamilyOnboarding,
}) => {
  const {
    authUser,
    activeFamily,
    activeFamilyId,
    memberships,
    members,
    currentMember,
    userProfile,
    switchFamily,
    updateSelfLocationPrivacy,
  } = useApp();
  const { familyLocations, safeZones } = useFamilyData();

  const {
    isSharing,
    status,
    errorMessage,
    myCoords,
    permissionState,
    platform,
    isSecureHttps,
    hasConsent,
    safeZoneAlerts,
    startSharing,
    stopSharing,
    revokeConsentAndStop,
    dismissAlert,
  } = useFamilyGeolocation();

  const [activeModal, setActiveModal] = useState<GpsModalType>(null);
  const [selectedMemberUid, setSelectedMemberUid] = useState<string | null>(null);
  const [cameraCommand, setCameraCommand] = useState<MapCameraCommand | null>(null);
  const [panelExpanded, setPanelExpanded] = useState(true);
  const [pickZoneMode, setPickZoneMode] = useState(false);
  const [pickedZoneCoords, setPickedZoneCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const cameraNonceRef = useRef(1);
  const autoCenteredOnceRef = useRef<string | null>(null);

  const myUid = authUser?.uid || '';

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const locByUid = useMemo(() => {
    const map: Record<string, FamilyLocation> = {};
    familyLocations.forEach((l) => {
      if (l.sharing) map[l.uid] = l;
    });
    return map;
  }, [familyLocations]);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members]
  );

  const sharingLocations = useMemo(
    () => familyLocations.filter((l) => l.sharing && Number.isFinite(l.lat) && Number.isFinite(l.lng)),
    [familyLocations]
  );

  const issueCamera = (cmd: Omit<MapCameraCommand, 'nonce'>) => {
    cameraNonceRef.current += 1;
    setCameraCommand({ ...cmd, nonce: cameraNonceRef.current });
  };

  // Auto-center once on family or self when entering a family if real locations exist
  useEffect(() => {
    if (!activeFamilyId) return;
    if (autoCenteredOnceRef.current === activeFamilyId) return;
    if (myCoords) {
      autoCenteredOnceRef.current = activeFamilyId;
      issueCamera({ lat: myCoords.lat, lng: myCoords.lng, zoom: 16 });
    } else if (sharingLocations.length === 1) {
      autoCenteredOnceRef.current = activeFamilyId;
      issueCamera({ lat: sharingLocations[0].lat, lng: sharingLocations[0].lng, zoom: 15 });
    } else if (sharingLocations.length > 1) {
      autoCenteredOnceRef.current = activeFamilyId;
      issueCamera({
        lat: sharingLocations[0].lat,
        lng: sharingLocations[0].lng,
        boundsPoints: sharingLocations.map((l) => ({ lat: l.lat, lng: l.lng })),
      });
    }
  }, [activeFamilyId, myCoords, sharingLocations]);

  const handleCenterMap = () => {
    const myLoc = locByUid[myUid];
    if (myCoords) {
      issueCamera({ lat: myCoords.lat, lng: myCoords.lng, zoom: 16 });
      setSelectedMemberUid(myUid);
      return;
    }
    if (myLoc) {
      issueCamera({ lat: myLoc.lat, lng: myLoc.lng, zoom: 16 });
      setSelectedMemberUid(myUid);
      return;
    }
    if (sharingLocations.length === 1) {
      issueCamera({ lat: sharingLocations[0].lat, lng: sharingLocations[0].lng, zoom: 15 });
      setSelectedMemberUid(sharingLocations[0].uid);
      return;
    }
    if (sharingLocations.length > 1) {
      issueCamera({
        lat: sharingLocations[0].lat,
        lng: sharingLocations[0].lng,
        boundsPoints: sharingLocations.map((l) => ({ lat: l.lat, lng: l.lng })),
      });
      return;
    }
    if (safeZones.length > 0) {
      issueCamera({ lat: safeZones[0].lat, lng: safeZones[0].lng, zoom: 15 });
    }
  };

  const handleFitAllFamily = () => {
    const pts = sharingLocations.map((l) => ({ lat: l.lat, lng: l.lng }));
    if (myCoords && !locByUid[myUid]) {
      pts.push({ lat: myCoords.lat, lng: myCoords.lng });
    }
    if (pts.length === 1) {
      issueCamera({ lat: pts[0].lat, lng: pts[0].lng, zoom: 16 });
    } else if (pts.length > 1) {
      issueCamera({ lat: pts[0].lat, lng: pts[0].lng, boundsPoints: pts });
    }
  };

  const handlePrimaryShareClick = async () => {
    const res = await startSharing(false);
    if (res === 'needs_consent') {
      setActiveModal('consent');
    }
  };

  const handleSelectMember = (uid: string | null) => {
    setSelectedMemberUid(uid);
    if (!uid) return;
    const target = locByUid[uid];
    if (target) {
      issueCamera({ lat: target.lat, lng: target.lng, zoom: 16 });
    } else if (uid === myUid && myCoords) {
      issueCamera({ lat: myCoords.lat, lng: myCoords.lng, zoom: 16 });
    }
  };

  const containerClass = fullScreenMode
    ? 'flex-1 min-h-[100dvh] sm:min-h-0 w-full relative flex flex-col overflow-hidden bg-slate-950'
    : 'w-full h-[calc(100dvh-8.5rem)] min-h-[540px] relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 shadow-sm';

  return (
    <div className={containerClass}>
      {/* Full-Screen Google Maps Layer */}
      <div className="flex-1 min-h-[320px] w-full relative">
        <div className="absolute inset-0">
          <FamiliaGpsMap
            locations={familyLocations}
            safeZones={safeZones}
            myUid={myUid}
            myCoords={myCoords}
            selectedMemberUid={selectedMemberUid}
            onSelectMember={handleSelectMember}
            cameraCommand={cameraCommand}
            pickZoneMode={pickZoneMode}
            onPickZoneCoords={(lat, lng) => {
              setPickedZoneCoords({ lat, lng });
              setPickZoneMode(false);
              setActiveModal('zones');
            }}
          />
        </div>

        {/* Top Floating App Bar */}
        <header className="pointer-events-none absolute top-0 inset-x-0 z-20 p-2.5 sm:p-4 flex flex-col gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 py-2 shadow-lg">
            {/* Left: Brand & Family Selector */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Navigation className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                    FAMILIA GPS
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    · {sharingLocations.length} compartiendo
                  </span>
                </div>

                {activeFamily && (
                  <div className="relative inline-flex items-center max-w-[200px]">
                    <select
                      value={activeFamilyId || ''}
                      onChange={(e) => {
                        if (e.target.value === '__new__') {
                          onOpenFamilyOnboarding?.();
                        } else {
                          void switchFamily(e.target.value);
                        }
                      }}
                      className="appearance-none bg-transparent border-0 p-0 pr-4 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate max-w-full outline-none cursor-pointer"
                      aria-label="Cambiar familia"
                    >
                      {memberships.map((m) => (
                        <option key={m.familyId} value={m.familyId}>
                          {m.familyName}
                        </option>
                      ))}
                      {onOpenFamilyOnboarding && (
                        <option value="__new__">+ Crear / Unirse a familia...</option>
                      )}
                    </select>
                    <ChevronDown className="w-3 h-3 text-slate-400 shrink-0 -ml-3.5 pointer-events-none" />
                  </div>
                )}
              </div>
            </div>

            {/* Right: Navigation Screens & PWA */}
            <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setActiveModal('zones')}
                className="relative min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                title="Zonas seguras y alertas"
              >
                <Shield className="w-3.5 h-3.5 text-teal-600" />
                <span className="hidden md:inline">Zonas</span>
                {safeZoneAlerts.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('invites')}
                className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                title="Invitaciones privadas"
              >
                <Ticket className="w-3.5 h-3.5 text-teal-600" />
                <span className="hidden md:inline">Invitar</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('members')}
                className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                title="Integrantes"
              >
                <Users className="w-3.5 h-3.5 text-teal-600" />
                <span className="hidden md:inline">Integrantes</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('privacy')}
                className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                title="Configuración de privacidad"
              >
                <Lock className="w-3.5 h-3.5 text-teal-600" />
                <span className="hidden lg:inline">Privacidad</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('profile')}
                className="min-h-[36px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                title="Mi perfil"
              >
                {currentMember?.photoURL || userProfile?.photoURL ? (
                  <img
                    src={currentMember?.photoURL || userProfile?.photoURL}
                    alt="Perfil"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-slate-600" />
                )}
              </button>

              <PWAInstallButton compact />

              {fullScreenMode && onSwitchToNexoHogar && (
                <button
                  type="button"
                  onClick={onSwitchToNexoHogar}
                  className="min-h-[36px] px-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  title="Ir al panel completo de NexoHogar"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">NexoHogar</span>
                </button>
              )}
            </div>
          </div>

          {/* Pick Safe Zone Coordinates Banner */}
          {pickZoneMode && (
            <div className="pointer-events-auto mx-auto rounded-xl bg-sky-600 text-white px-4 py-2.5 shadow-lg flex items-center gap-3 text-xs font-semibold">
              <MapPin className="w-4 h-4 shrink-0" />
              <span>Toca cualquier punto del mapa para fijar tu zona segura</span>
              <button
                type="button"
                onClick={() => {
                  setPickZoneMode(false);
                  setActiveModal('zones');
                }}
                className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30"
              >
                Cancelar
              </button>
            </div>
          )}

          {/* Safe Zone Live Arrival/Departure Toasts */}
          {safeZoneAlerts.slice(0, 2).map((al) => (
            <div
              key={al.id}
              className="pointer-events-auto max-w-md mx-auto w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/95 dark:bg-slate-900/95 backdrop-blur px-3.5 py-2.5 shadow-lg flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-amber-600 shrink-0" />
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">
                    {al.eventType === 'enter'
                      ? `${al.memberName} llegó a ${al.zoneName}`
                      : `${al.memberName} salió de ${al.zoneName}`}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {new Date(al.occurredAtMs).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} · {al.distanceMeters} m
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissAlert(al.id)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Descartar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {/* Geolocation Warning / Permission / HTTPS Error Banner */}
          {errorMessage && (
            <div className="pointer-events-auto max-w-lg mx-auto w-full rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/95 dark:bg-rose-950/95 px-3.5 py-2.5 shadow-lg flex items-start justify-between gap-2 text-xs text-rose-800 dark:text-rose-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('privacy')}
                className="underline font-semibold shrink-0"
              >
                Ayuda GPS
              </button>
            </div>
          )}
        </header>

        {/* Map Right Floating Camera Buttons */}
        <div
          className={`pointer-events-auto absolute right-3 z-20 flex flex-col gap-2 transition-all ${
            panelExpanded ? 'bottom-[275px] sm:bottom-[260px]' : 'bottom-[138px]'
          }`}
        >
          <button
            type="button"
            onClick={handleCenterMap}
            className="w-11 h-11 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 shadow-lg flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
            title="Centrar mapa en mi ubicación"
            aria-label="Centrar mapa"
          >
            <Crosshair className="w-5 h-5 text-teal-600" />
          </button>
          {sharingLocations.length > 1 && (
            <button
              type="button"
              onClick={handleFitAllFamily}
              className="w-11 h-11 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 shadow-lg flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
              title="Ver a toda la familia"
              aria-label="Ver a toda la familia"
            >
              <Maximize2 className="w-4 h-4 text-sky-600" />
            </button>
          )}
        </div>

        {/* Bottom Floating Control & Family Members Panel */}
        <section className="pointer-events-auto absolute bottom-0 inset-x-0 z-20 p-2 sm:p-4 max-w-4xl mx-auto">
          <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-2xl overflow-hidden">
            {/* Primary Controls Header */}
            <div className="p-3 sm:p-4 space-y-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrimaryShareClick}
                  disabled={isSharing && status === 'active'}
                  className={`flex-1 min-w-[175px] min-h-[46px] px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors ${
                    isSharing
                      ? 'bg-emerald-600 text-white opacity-95'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  <Radio className={`w-4 h-4 shrink-0 ${isSharing && status === 'active' ? 'animate-pulse' : ''}`} />
                  <span>
                    {isSharing
                      ? status === 'requesting'
                        ? 'OBTENIENDO GPS...'
                        : 'COMPARTIENDO MI UBICACIÓN'
                      : 'COMPARTIR MI UBICACIÓN'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void stopSharing()}
                  disabled={!isSharing && !locByUid[myUid]}
                  className={`min-h-[46px] px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    isSharing || locByUid[myUid]
                      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>DEJAR DE COMPARTIR</span>
                </button>

                <button
                  type="button"
                  onClick={handleCenterMap}
                  className="min-h-[46px] px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5"
                  title="Centrar mapa"
                >
                  <LocateFixed className="w-4 h-4 text-teal-600" />
                  <span className="hidden sm:inline">Centrar</span>
                </button>
              </div>

              {/* Status Strip & Panel Toggle */}
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 min-w-0 truncate">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      status === 'active'
                        ? 'bg-emerald-500 animate-pulse'
                        : status === 'requesting'
                        ? 'bg-sky-500 animate-pulse'
                        : status === 'paused_hidden'
                        ? 'bg-amber-500'
                        : 'bg-slate-400'
                    }`}
                  />
                  <span className="truncate">
                    {status === 'active' && myCoords
                      ? `GPS activo (solo app abierta) · Precisión ±${myCoords.accuracy} m`
                      : status === 'requesting'
                      ? 'Solicitando señal GPS real del dispositivo...'
                      : status === 'paused_hidden'
                      ? 'En pausa (app oculta, sin rastreo en segundo plano)'
                      : hasConsent
                      ? 'GPS detenido · Presiona Compartir para enviar tu ubicación'
                      : 'Requiere tu autorización expresa para compartir GPS'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setPanelExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-400 shrink-0 px-2 py-0.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span>Familia ({activeMembers.length})</span>
                  {panelExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Family Members Horizontal / Scrollable List */}
            {panelExpanded && (
              <div className="max-h-[175px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 px-2 sm:px-3 py-1">
                {activeMembers.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    Invita a tus familiares para verlos aquí en el mapa.
                  </p>
                ) : (
                  activeMembers.map((member) => {
                    const liveLoc = locByUid[member.uid];
                    const isMe = member.uid === myUid;
                    const updatedMs = liveLoc ? parseLocationTimestampMs(liveLoc.updatedAt) : null;
                    const stoppedMs = parseLocationTimestampMs(member.locationStoppedAt);
                    const isFresh = updatedMs ? nowMs - updatedMs <= 120_000 : false;
                    const selected = selectedMemberUid === member.uid;

                    return (
                      <button
                        key={member.uid}
                        type="button"
                        onClick={() => {
                          if (liveLoc || (isMe && myCoords)) {
                            handleSelectMember(member.uid);
                          }
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors ${
                          selected
                            ? 'bg-sky-50 dark:bg-sky-950/40'
                            : liveLoc
                            ? 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            : 'opacity-80 hover:bg-slate-50/50 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            {member.photoURL ? (
                              <img
                                src={member.photoURL}
                                alt={member.displayName}
                                className={`w-10 h-10 rounded-full object-cover border-2 ${
                                  liveLoc
                                    ? isFresh
                                      ? 'border-emerald-500'
                                      : 'border-amber-500'
                                    : 'border-slate-300 dark:border-slate-700'
                                }`}
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center">
                                {getInitials(member.displayName)}
                              </div>
                            )}
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 ${
                                liveLoc
                                  ? isFresh
                                    ? 'bg-emerald-500'
                                    : 'bg-amber-500'
                                  : 'bg-slate-400'
                              }`}
                            />
                          </div>

                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                              {member.displayName} {isMe ? '(Vos)' : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {liveLoc ? (
                                <>
                                  <span
                                    className={
                                      isFresh
                                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                        : 'text-amber-600 dark:text-amber-400 font-semibold'
                                    }
                                  >
                                    {isFresh ? 'Actualizada' : 'Desactualizada'}
                                  </span>
                                  {' · '}
                                  {formatRelative(updatedMs, nowMs)}
                                </>
                              ) : stoppedMs ? (
                                <span>Dejó de compartir · {formatRelative(stoppedMs, nowMs)}</span>
                              ) : (
                                <span>Sin compartir ubicación</span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 space-y-0.5">
                          <p className="text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                            {liveLoc
                              ? formatClock(updatedMs)
                              : stoppedMs
                              ? formatClock(stoppedMs)
                              : '—'}
                          </p>
                          {liveLoc && (
                            <p className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold">
                              Centrar
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Modals for Consent, Invites, Members, Safe Zones, Profile, Privacy */}
      <LocationConsentModal
        open={activeModal === 'consent'}
        familyName={activeFamily?.name || 'tu familia'}
        onAccept={async () => {
          setActiveModal(null);
          await startSharing(true);
        }}
        onClose={() => setActiveModal(null)}
      />

      {activeModal === 'invites' && (
        <GpsInvitesModal
          onClose={() => setActiveModal(null)}
          onOpenOnboarding={() => onOpenFamilyOnboarding?.()}
        />
      )}

      {activeModal === 'members' && (
        <GpsMembersModal
          locations={familyLocations}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'zones' && (
        <GpsSafeZonesModal
          myCoords={myCoords}
          pickedCoords={pickedZoneCoords}
          safeZoneAlerts={safeZoneAlerts}
          onStartPickOnMap={() => {
            setActiveModal(null);
            setPickZoneMode(true);
          }}
          onDismissAlert={dismissAlert}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'profile' && (
        <GpsProfileModal onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'privacy' && (
        <GpsPrivacyModal
          hasConsent={hasConsent}
          isSharing={isSharing}
          platform={platform}
          isSecureHttps={isSecureHttps}
          permissionState={permissionState}
          onRevokeAndStop={revokeConsentAndStop}
          onGrantConsent={async () => {
            await updateSelfLocationPrivacy({ locationConsent: true });
          }}
          onStopNow={stopSharing}
          onClose={() => setActiveModal(null)}
        />
      )}

      {fullScreenMode && <OfflineIndicator />}
    </div>
  );
};
