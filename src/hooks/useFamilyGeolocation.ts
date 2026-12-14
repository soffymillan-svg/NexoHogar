import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import type { FamilyLocation, FamilySafeZone } from '../types';

export type GpsShareStatus =
  | 'idle'
  | 'consent_required'
  | 'requesting'
  | 'active'
  | 'paused_hidden'
  | 'denied'
  | 'error';

export interface MyLiveCoords {
  lat: number;
  lng: number;
  accuracy: number;
  heading?: number;
  speed?: number;
  timestampMs: number;
}

export interface SafeZoneAlertEvent {
  id: string;
  zoneId: string;
  zoneName: string;
  zoneType: FamilySafeZone['zoneType'];
  memberUid: string;
  memberName: string;
  eventType: 'enter' | 'exit';
  occurredAtMs: number;
  distanceMeters: number;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function detectGpsPlatform(): 'android' | 'ios' | 'web' {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'web';
}

export function parseLocationTimestampMs(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof ts === 'object') {
    const obj = ts as { toDate?: () => Date; seconds?: number };
    if (typeof obj.toDate === 'function') return obj.toDate().getTime();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return null;
}

export function useFamilyGeolocation() {
  const { authUser, activeFamilyId, currentMember, updateSelfLocationPrivacy } = useApp();
  const { familyLocations, safeZones, publishLiveLocation, stopLiveLocationSharing } = useFamilyData();

  const [wantsToShare, setWantsToShare] = useState(false);
  const [status, setStatus] = useState<GpsShareStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [myCoords, setMyCoords] = useState<MyLiveCoords | null>(null);
  const [lastSentAtMs, setLastSentAtMs] = useState<number | null>(null);
  const [permissionState, setPermissionState] = useState<'granted' | 'prompt' | 'denied' | 'unknown'>('unknown');
  const [safeZoneAlerts, setSafeZoneAlerts] = useState<SafeZoneAlertEvent[]>([]);

  const watchIdRef = useRef<number | null>(null);
  const lastWriteRef = useRef<{ lat: number; lng: number; timeMs: number; accuracy: number } | null>(null);
  const publishRef = useRef(publishLiveLocation);
  publishRef.current = publishLiveLocation;

  const stopRef = useRef(stopLiveLocationSharing);
  stopRef.current = stopLiveLocationSharing;

  const platform = detectGpsPlatform();
  const isSecureHttps = typeof window !== 'undefined' ? window.isSecureContext : true;
  const hasConsent = currentMember?.locationConsent === true;
  const myUid = authUser?.uid || '';

  // Monitor browser geolocation permission state where supported (Chrome/Android)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('permissions' in navigator)) return;
    let active = true;
    let permObj: PermissionStatus | null = null;
    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((res) => {
        if (!active) return;
        permObj = res;
        setPermissionState(res.state);
        res.onchange = () => {
          if (active) setPermissionState(res.state);
        };
      })
      .catch(() => {
        // Safari on iOS may not implement permissions.query('geolocation') cleanly
        if (active) setPermissionState('unknown');
      });
    return () => {
      active = false;
      if (permObj) permObj.onchange = null;
    };
  }, []);

  const clearActiveWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const beginWatch = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('error');
      setErrorMessage('Tu navegador o dispositivo no soporta la API de geolocalización GPS.');
      return;
    }
    if (!window.isSecureContext) {
      setStatus('error');
      setErrorMessage('El acceso al GPS requiere una conexión segura HTTPS.');
      return;
    }

    clearActiveWatch();
    setStatus('requesting');
    setErrorMessage(null);

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy, heading, speed } = position.coords;
        const now = Date.now();
        const nextCoords: MyLiveCoords = {
          lat: latitude,
          lng: longitude,
          accuracy: Math.round(accuracy || 0),
          heading: typeof heading === 'number' && !Number.isNaN(heading) ? heading : undefined,
          speed: typeof speed === 'number' && !Number.isNaN(speed) ? speed : undefined,
          timestampMs: now,
        };
        setMyCoords(nextCoords);
        setStatus('active');
        setPermissionState('granted');
        setErrorMessage(null);

        const prev = lastWriteRef.current;
        const elapsedMs = prev ? now - prev.timeMs : Infinity;
        const movedMeters = prev ? haversineDistanceMeters(prev.lat, prev.lng, latitude, longitude) : Infinity;
        const accuracyImproved = prev ? prev.accuracy - nextCoords.accuracy >= 25 : false;

        if (!prev || elapsedMs >= 4500 || movedMeters >= 8 || accuracyImproved) {
          lastWriteRef.current = {
            lat: latitude,
            lng: longitude,
            timeMs: now,
            accuracy: nextCoords.accuracy,
          };
          void publishRef
            .current({
              lat: latitude,
              lng: longitude,
              accuracy: nextCoords.accuracy,
              heading: nextCoords.heading,
              speed: nextCoords.speed,
              platform,
            })
            .then(() => {
              setLastSentAtMs(Date.now());
            })
            .catch((err) => {
              console.warn('Error sincronizando ubicación en Firestore:', err);
            });
        }
      },
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          clearActiveWatch();
          setWantsToShare(false);
          setStatus('denied');
          setPermissionState('denied');
          setErrorMessage(
            platform === 'ios'
              ? 'Permiso de ubicación denegado en iPhone. Abre Ajustes > Privacidad y seguridad > Localización > Safari y selecciona "Al usar la app".'
              : 'Permiso de ubicación denegado. Toca el ícono de candado/ajustes junto a la barra de dirección y habilita Ubicación.'
          );
        } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
          setStatus('error');
          setErrorMessage('No pudimos obtener señal GPS en este momento. Verifica que el GPS esté encendido.');
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setStatus('error');
          setErrorMessage('Tiempo de espera agotado buscando señal GPS. Acércate a una ventana o intenta nuevamente.');
        } else {
          setStatus('error');
          setErrorMessage('Error inesperado al leer tu ubicación GPS.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );

    watchIdRef.current = watchId;
  }, [clearActiveWatch, platform]);

  // Foreground-only enforcement: stop GPS watch whenever app goes to background or closes
  useEffect(() => {
    if (!wantsToShare || !hasConsent || !activeFamilyId || !myUid) {
      clearActiveWatch();
      return;
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        clearActiveWatch();
        setStatus('paused_hidden');
      } else if (document.visibilityState === 'visible') {
        beginWatch();
      }
    };

    if (document.visibilityState === 'visible') {
      beginWatch();
    } else {
      setStatus('paused_hidden');
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      clearActiveWatch();
    };
  }, [wantsToShare, hasConsent, activeFamilyId, myUid, beginWatch, clearActiveWatch]);

  // Reset sharing state if family switches or user loses consent
  useEffect(() => {
    if (!hasConsent && wantsToShare) {
      clearActiveWatch();
      setWantsToShare(false);
      setStatus('idle');
      void stopRef.current();
    }
  }, [hasConsent, wantsToShare, clearActiveWatch]);

  useEffect(() => {
    clearActiveWatch();
    setWantsToShare(false);
    setStatus('idle');
    lastWriteRef.current = null;
  }, [activeFamilyId, clearActiveWatch]);

  const startSharing = useCallback(async (grantConsentNow = false): Promise<'started' | 'needs_consent' | 'error'> => {
    if (!activeFamilyId || !myUid) {
      setErrorMessage('Selecciona o crea una familia primero.');
      return 'error';
    }
    if (!isSecureHttps) {
      setStatus('error');
      setErrorMessage('El GPS del navegador solo funciona bajo HTTPS.');
      return 'error';
    }

    if (!hasConsent && !grantConsentNow) {
      setStatus('consent_required');
      return 'needs_consent';
    }

    if (!hasConsent && grantConsentNow) {
      await updateSelfLocationPrivacy({ locationConsent: true });
    }

    lastWriteRef.current = null;
    setErrorMessage(null);
    setWantsToShare(true);
    return 'started';
  }, [activeFamilyId, myUid, isSecureHttps, hasConsent, updateSelfLocationPrivacy]);

  const stopSharing = useCallback(async () => {
    clearActiveWatch();
    setWantsToShare(false);
    setStatus('idle');
    setMyCoords(null);
    setErrorMessage(null);
    lastWriteRef.current = null;
    await stopRef.current();
  }, [clearActiveWatch]);

  const revokeConsentAndStop = useCallback(async () => {
    clearActiveWatch();
    setWantsToShare(false);
    setStatus('idle');
    setMyCoords(null);
    setErrorMessage(null);
    lastWriteRef.current = null;
    await stopRef.current();
    await updateSelfLocationPrivacy({ locationConsent: false, markStoppedNow: true });
  }, [clearActiveWatch, updateSelfLocationPrivacy]);

  // Client-side foreground Safe Zone geofence monitor (no background tracking)
  const zonePresenceRef = useRef<Record<string, boolean>>({});
  const seededZonesRef = useRef<boolean>(false);

  useEffect(() => {
    seededZonesRef.current = false;
    zonePresenceRef.current = {};
    setSafeZoneAlerts([]);
  }, [activeFamilyId]);

  useEffect(() => {
    if (!activeFamilyId || currentMember?.locationAlertsEnabled === false) return;
    if (safeZones.length === 0 || familyLocations.length === 0) return;

    const activeZones = safeZones.filter((z) => z.active);
    const locMap: Record<string, FamilyLocation> = {};
    familyLocations.forEach((loc) => {
      if (loc.sharing) locMap[loc.uid] = loc;
    });

    const newAlerts: SafeZoneAlertEvent[] = [];

    for (const zone of activeZones) {
      const watchAll = !zone.watchedMemberUids || zone.watchedMemberUids.length === 0;
      for (const loc of Object.values(locMap)) {
        if (!watchAll && !zone.watchedMemberUids.includes(loc.uid)) continue;
        const key = `${zone.id}__${loc.uid}`;
        const dist = haversineDistanceMeters(loc.lat, loc.lng, zone.lat, zone.lng);
        const isInside = dist <= zone.radiusMeters;
        const prevInside = zonePresenceRef.current[key];

        if (prevInside === undefined) {
          zonePresenceRef.current[key] = isInside;
        } else if (prevInside !== isInside) {
          zonePresenceRef.current[key] = isInside;
          const eventType = isInside ? 'enter' : 'exit';
          const shouldAlert =
            seededZonesRef.current &&
            ((eventType === 'enter' && zone.alertOnEnter) ||
              (eventType === 'exit' && zone.alertOnExit));
          if (shouldAlert) {
            newAlerts.push({
              id: `${key}_${Date.now()}`,
              zoneId: zone.id,
              zoneName: zone.name,
              zoneType: zone.zoneType,
              memberUid: loc.uid,
              memberName: loc.memberName,
              eventType,
              occurredAtMs: Date.now(),
              distanceMeters: Math.round(dist),
            });
          }
        }
      }
    }

    seededZonesRef.current = true;

    if (newAlerts.length > 0) {
      setSafeZoneAlerts((prev) => [...newAlerts, ...prev].slice(0, 20));
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        newAlerts.forEach((al) => {
          try {
            new Notification(
              al.eventType === 'enter'
                ? `${al.memberName} llegó a ${al.zoneName}`
                : `${al.memberName} salió de ${al.zoneName}`,
              {
                body:
                  al.eventType === 'enter'
                    ? `Ingreso detectado dentro del radio de ${al.zoneName}.`
                    : `Salida detectada del perímetro de ${al.zoneName}.`,
                icon: '/pwa-192x192.png',
              }
            );
          } catch {
            // Some iOS standalone contexts require SW registration for Notification constructor
          }
        });
      }
    }
  }, [activeFamilyId, currentMember?.locationAlertsEnabled, safeZones, familyLocations]);

  const dismissAlert = useCallback((alertId: string) => {
    setSafeZoneAlerts((prev) => prev.filter((a) => a.id !== alertId));
  }, []);

  return {
    isSharing: wantsToShare,
    status,
    errorMessage,
    myCoords,
    lastSentAtMs,
    permissionState,
    platform,
    isSecureHttps,
    hasConsent,
    safeZoneAlerts,
    startSharing,
    stopSharing,
    revokeConsentAndStop,
    dismissAlert,
  };
}
