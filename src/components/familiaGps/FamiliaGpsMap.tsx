import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import { Briefcase, GraduationCap, Home, MapPin, Navigation, Shield } from 'lucide-react';
import type { MyLiveCoords } from '../../hooks/useFamilyGeolocation';
import { parseLocationTimestampMs } from '../../hooks/useFamilyGeolocation';
import type { FamilyLocation, FamilySafeZone } from '../../types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
const MAPS_MAP_ID = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || 'DEMO_MAP_ID';

export interface MapCameraCommand {
  lat: number;
  lng: number;
  zoom?: number;
  boundsPoints?: Array<{ lat: number; lng: number }>;
  nonce: number;
}

interface FamiliaGpsMapProps {
  locations: FamilyLocation[];
  safeZones: FamilySafeZone[];
  myUid: string;
  myCoords: MyLiveCoords | null;
  selectedMemberUid: string | null;
  onSelectMember: (uid: string | null) => void;
  cameraCommand: MapCameraCommand | null;
  pickZoneMode: boolean;
  onPickZoneCoords?: (lat: number, lng: number) => void;
}

function getInitials(name: string): string {
  const parts = (name || 'F').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
  }
  return (name || 'F').slice(0, 2).toUpperCase();
}

function formatExactTime(ms: number | null): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatRelativeSeconds(ms: number | null, nowMs: number): string {
  if (!ms) return 'Sin datos';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 15) return 'Ahora mismo';
  if (diffSec < 60) return `Hace ${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  return `Hace ${hrs} h`;
}

const ZONE_COLOR_MAP: Record<FamilySafeZone['zoneType'], string> = {
  home: '#059669',
  school: '#2563eb',
  work: '#d97706',
  other: '#7c3aed',
};

const CameraAndOverlayController: React.FC<{
  cameraCommand: MapCameraCommand | null;
  safeZones: FamilySafeZone[];
  myCoords: MyLiveCoords | null;
  myLocationActive: boolean;
}> = ({ cameraCommand, safeZones, myCoords, myLocationActive }) => {
  const map = useMap();
  const zoneCirclesRef = useRef<Record<string, google.maps.Circle>>({});
  const myAccuracyCircleRef = useRef<google.maps.Circle | null>(null);
  const lastHandledNonceRef = useRef<number>(0);

  // Camera commands (center on member / center on self / fit all)
  useEffect(() => {
    if (!map || !cameraCommand) return;
    if (cameraCommand.nonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = cameraCommand.nonce;

    if (cameraCommand.boundsPoints && cameraCommand.boundsPoints.length > 1 && typeof google !== 'undefined') {
      const bounds = new google.maps.LatLngBounds();
      cameraCommand.boundsPoints.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, 72);
      return;
    }

    map.panTo({ lat: cameraCommand.lat, lng: cameraCommand.lng });
    if (typeof cameraCommand.zoom === 'number') {
      map.setZoom(cameraCommand.zoom);
    }
  }, [map, cameraCommand]);

  // Imperative google.maps.Circle overlays for active Safe Zones (stored in useRef)
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.Circle) return;
    const currentCircles = zoneCirclesRef.current;
    const activeIds: Record<string, boolean> = {};

    for (const zone of safeZones) {
      if (!zone.active) continue;
      activeIds[zone.id] = true;
      const stroke = ZONE_COLOR_MAP[zone.zoneType] || '#0f766e';
      const existing = currentCircles[zone.id];
      if (existing) {
        existing.setCenter({ lat: zone.lat, lng: zone.lng });
        existing.setRadius(zone.radiusMeters);
        existing.setOptions({ strokeColor: stroke, fillColor: stroke });
      } else {
        currentCircles[zone.id] = new google.maps.Circle({
          map,
          center: { lat: zone.lat, lng: zone.lng },
          radius: zone.radiusMeters,
          strokeColor: stroke,
          strokeOpacity: 0.8,
          strokeWeight: 2,
          fillColor: stroke,
          fillOpacity: 0.12,
          clickable: false,
        });
      }
    }

    for (const existingId of Object.keys(currentCircles)) {
      if (!activeIds[existingId]) {
        currentCircles[existingId].setMap(null);
        delete currentCircles[existingId];
      }
    }
  }, [map, safeZones]);

  // Clean up all zone circles on unmount
  useEffect(() => {
    const circles = zoneCirclesRef.current;
    return () => {
      for (const key of Object.keys(circles)) {
        circles[key].setMap(null);
        delete circles[key];
      }
    };
  }, []);

  // Imperative GPS accuracy halo around user's real live position
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.Circle) return;
    if (!myCoords || !myLocationActive || myCoords.accuracy <= 0) {
      if (myAccuracyCircleRef.current) {
        myAccuracyCircleRef.current.setMap(null);
        myAccuracyCircleRef.current = null;
      }
      return;
    }

    const radius = Math.min(800, Math.max(8, myCoords.accuracy));
    if (myAccuracyCircleRef.current) {
      myAccuracyCircleRef.current.setCenter({ lat: myCoords.lat, lng: myCoords.lng });
      myAccuracyCircleRef.current.setRadius(radius);
    } else {
      myAccuracyCircleRef.current = new google.maps.Circle({
        map,
        center: { lat: myCoords.lat, lng: myCoords.lng },
        radius,
        strokeColor: '#0ea5e9',
        strokeOpacity: 0.45,
        strokeWeight: 1.5,
        fillColor: '#0ea5e9',
        fillOpacity: 0.12,
        clickable: false,
      });
    }
  }, [map, myCoords, myLocationActive]);

  useEffect(() => {
    return () => {
      if (myAccuracyCircleRef.current) {
        myAccuracyCircleRef.current.setMap(null);
        myAccuracyCircleRef.current = null;
      }
    };
  }, []);

  return null;
};

const MemberMarkerPin: React.FC<{
  location: FamilyLocation;
  isMe: boolean;
  isSelected: boolean;
  nowMs: number;
  onSelect: () => void;
}> = ({ location, isMe, isSelected, nowMs, onSelect }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const updatedMs = parseLocationTimestampMs(location.updatedAt);
  const ageSec = updatedMs ? Math.max(0, Math.floor((nowMs - updatedMs) / 1000)) : 9999;
  const isFresh = ageSec <= 120;

  const ringColor = isSelected
    ? 'border-sky-500 ring-4 ring-sky-400/40'
    : isMe
    ? 'border-sky-600 ring-2 ring-sky-400/30'
    : isFresh
    ? 'border-emerald-500 ring-2 ring-emerald-400/25'
    : 'border-amber-500 ring-2 ring-amber-400/25';

  const statusDot = isFresh ? 'bg-emerald-500' : 'bg-amber-500';

  return (
    <AdvancedMarker
      position={{ lat: location.lat, lng: location.lng }}
      title={location.memberName}
      zIndex={isSelected ? 50 : isMe ? 40 : 20}
      onClick={onSelect}
    >
      <div className="flex flex-col items-center cursor-pointer select-none group -translate-y-1">
        <div className="relative">
          <div
            className={`w-11 h-11 rounded-full border-[3px] bg-slate-900 overflow-hidden shadow-lg flex items-center justify-center transition-transform group-hover:scale-105 ${ringColor}`}
          >
            {location.photoURL && !imgFailed ? (
              <img
                src={location.photoURL}
                alt={location.memberName}
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-bold text-white tracking-wide">
                {getInitials(location.memberName)}
              </span>
            )}
          </div>
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${statusDot}`}
          />
        </div>

        <div className="mt-1 px-2 py-0.5 rounded-md bg-slate-900/90 text-white text-[11px] font-semibold shadow-md whitespace-nowrap max-w-[130px] truncate border border-white/15">
          {isMe ? `${location.memberName} (Vos)` : location.memberName}
        </div>
      </div>
    </AdvancedMarker>
  );
};

export const FamiliaGpsMap: React.FC<FamiliaGpsMapProps> = ({
  locations,
  safeZones,
  myUid,
  myCoords,
  selectedMemberUid,
  onSelectMember,
  cameraCommand,
  pickZoneMode,
  onPickZoneCoords,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mapLoadError, setMapLoadError] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const activeLocations = useMemo(
    () => locations.filter((l) => l.sharing && Number.isFinite(l.lat) && Number.isFinite(l.lng)),
    [locations]
  );

  const selectedLocation = useMemo(
    () => activeLocations.find((l) => l.uid === selectedMemberUid) || null,
    [activeLocations, selectedMemberUid]
  );

  // Neutral initial camera position ONLY when no real member coordinates exist yet (no fake pins rendered)
  const initialCenter = useMemo(() => {
    if (myCoords) return { lat: myCoords.lat, lng: myCoords.lng };
    if (activeLocations.length > 0) return { lat: activeLocations[0].lat, lng: activeLocations[0].lng };
    if (safeZones.length > 0) return { lat: safeZones[0].lat, lng: safeZones[0].lng };
    return { lat: -34.6037, lng: -58.3816 };
  }, []);

  const initialZoom = myCoords || activeLocations.length > 0 || safeZones.length > 0 ? 15 : 4;

  const hasMySyncedLocation = activeLocations.some((l) => l.uid === myUid);

  if (!MAPS_API_KEY) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-950 text-slate-200 p-6">
        <div className="max-w-md rounded-2xl border border-amber-500/40 bg-slate-900 p-6 space-y-3 text-center">
          <MapPin className="w-8 h-8 text-amber-400 mx-auto" />
          <h2 className="text-base font-bold text-white">Configuración de Google Maps requerida</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Falta la variable de entorno <code className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">VITE_GOOGLE_MAPS_API_KEY</code> para renderizar el mapa interactivo de FAMILIA GPS.
          </p>
        </div>
      </div>
    );
  }

  if (mapLoadError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-950 text-slate-200 p-6">
        <div className="max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-6 space-y-3 text-center">
          <MapPin className="w-8 h-8 text-rose-400 mx-auto" />
          <h2 className="text-base font-bold text-white">No se pudo cargar Google Maps</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Verifica la clave <code className="px-1 py-0.5 rounded bg-slate-800">VITE_GOOGLE_MAPS_API_KEY</code>, la conexión a internet o las restricciones de dominio en Google Cloud.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative">
      <APIProvider
        apiKey={MAPS_API_KEY}
        onError={() => setMapLoadError(true)}
      >
        <GoogleMap
          mapId={MAPS_MAP_ID}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={initialCenter}
          defaultZoom={initialZoom}
          gestureHandling="greedy"
          disableDefaultUI={false}
          zoomControl={true}
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={false}
          onClick={(e) => {
            if (pickZoneMode && e.detail.latLng && onPickZoneCoords) {
              onPickZoneCoords(e.detail.latLng.lat, e.detail.latLng.lng);
              return;
            }
            if (selectedMemberUid) {
              onSelectMember(null);
            }
          }}
          className="w-full h-full"
        >
          <CameraAndOverlayController
            cameraCommand={cameraCommand}
            safeZones={safeZones}
            myCoords={myCoords}
            myLocationActive={Boolean(myCoords)}
          />

          {/* Active Safe Zone Markers */}
          {safeZones
            .filter((z) => z.active)
            .map((zone) => {
              const Icon =
                zone.zoneType === 'home'
                  ? Home
                  : zone.zoneType === 'school'
                  ? GraduationCap
                  : zone.zoneType === 'work'
                  ? Briefcase
                  : Shield;
              const bg =
                zone.zoneType === 'home'
                  ? 'bg-emerald-600'
                  : zone.zoneType === 'school'
                  ? 'bg-blue-600'
                  : zone.zoneType === 'work'
                  ? 'bg-amber-600'
                  : 'bg-violet-600';

              return (
                <AdvancedMarker
                  key={zone.id}
                  position={{ lat: zone.lat, lng: zone.lng }}
                  title={`${zone.name} (${zone.radiusMeters} m)`}
                  zIndex={10}
                >
                  <div className="flex flex-col items-center select-none">
                    <div className={`w-7 h-7 rounded-lg ${bg} text-white flex items-center justify-center shadow-md border border-white/80`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="mt-0.5 px-1.5 py-0.5 rounded bg-white/95 text-slate-900 text-[10px] font-semibold shadow border border-slate-200 max-w-[110px] truncate">
                      {zone.name}
                    </span>
                  </div>
                </AdvancedMarker>
              );
            })}

          {/* Local Self Marker while first Firestore write is still in flight or before remote echo */}
          {myCoords && !hasMySyncedLocation && (
            <AdvancedMarker
              position={{ lat: myCoords.lat, lng: myCoords.lng }}
              title="Tu ubicación actual"
              zIndex={45}
            >
              <div className="flex flex-col items-center select-none">
                <div className="w-6 h-6 rounded-full bg-sky-500 border-[3px] border-white shadow-lg flex items-center justify-center">
                  <Navigation className="w-3 h-3 text-white" />
                </div>
                <span className="mt-1 px-2 py-0.5 rounded bg-sky-950/90 text-white text-[10px] font-semibold shadow">
                  Tu GPS
                </span>
              </div>
            </AdvancedMarker>
          )}

          {/* Real-Time Family Members Sharing Location */}
          {activeLocations.map((loc) => (
            <MemberMarkerPin
              key={loc.uid}
              location={loc}
              isMe={loc.uid === myUid}
              isSelected={loc.uid === selectedMemberUid}
              nowMs={nowMs}
              onSelect={() => onSelectMember(loc.uid)}
            />
          ))}

          {selectedLocation && (
            <InfoWindow
              position={{ lat: selectedLocation.lat, lng: selectedLocation.lng }}
              pixelOffset={[0, -56]}
              onCloseClick={() => onSelectMember(null)}
            >
              <div className="p-1 min-w-[190px] text-slate-900 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-sm leading-tight">
                    {selectedLocation.uid === myUid
                      ? `${selectedLocation.memberName} (Vos)`
                      : selectedLocation.memberName}
                  </p>
                  {(() => {
                    const ms = parseLocationTimestampMs(selectedLocation.updatedAt);
                    const fresh = ms ? nowMs - ms <= 120_000 : false;
                    return (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          fresh ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {fresh ? 'Actualizada' : 'Desactualizada'}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-xs text-slate-600">
                  Última actualización:{' '}
                  <span className="font-semibold text-slate-800">
                    {formatRelativeSeconds(parseLocationTimestampMs(selectedLocation.updatedAt), nowMs)}
                  </span>{' '}
                  ({formatExactTime(parseLocationTimestampMs(selectedLocation.updatedAt))})
                </p>
                <p className="text-[11px] text-slate-500">
                  Precisión GPS: ±{selectedLocation.accuracy} m ·{' '}
                  {selectedLocation.platform === 'ios'
                    ? 'iPhone / iOS'
                    : selectedLocation.platform === 'android'
                    ? 'Android'
                    : 'Navegador'}
                </p>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${selectedLocation.lat},${selectedLocation.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline pt-0.5"
                >
                  <Navigation className="w-3 h-3" />
                  Abrir ruta en Google Maps
                </a>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </APIProvider>
    </div>
  );
};
