import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
} from 'firebase/messaging';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, firebaseApp } from '../firebase';

const LOCAL_DEVICE_ID_KEY = 'nexohogar_push_device_id';
const LOCAL_PUSH_OPTED_IN_KEY = 'nexohogar_push_opted_in';

export interface PushDeviceRecord {
  id: string;
  deviceLabel: string;
  platform: string;
  enabled: boolean;
  isCurrentDevice: boolean;
}

export interface PushCapabilities {
  supported: boolean;
  configured: boolean;
  permission: NotificationPermission | 'unsupported';
  deviceId: string;
  isIOS: boolean;
  isAndroid: boolean;
  isStandalone: boolean;
}

export interface PushNotifyResult {
  ok: boolean;
  sent: number;
  failed?: number;
  devices: number;
  warning?: string;
  error?: string;
}

let cachedRuntimeVapidKey: string | null = null;

export function getPushVapidKey(): string {
  return String(import.meta.env.VITE_FIREBASE_VAPID_KEY || cachedRuntimeVapidKey || '').trim();
}

export async function resolvePushVapidKey(): Promise<string> {
  const buildTime = String(import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
  if (buildTime) return buildTime;
  if (cachedRuntimeVapidKey) return cachedRuntimeVapidKey;

  try {
    const res = await fetch('/api/push/config', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { vapidKey?: unknown };
      if (typeof data.vapidKey === 'string' && data.vapidKey.trim()) {
        cachedRuntimeVapidKey = data.vapidKey.trim();
        return cachedRuntimeVapidKey;
      }
    }
  } catch {
    // Ignore runtime config fetch failure
  }
  return '';
}

export function isPushConfigured(): boolean {
  return getPushVapidKey().length > 0;
}

export function getOrCreateLocalDeviceId(): string {
  if (typeof window === 'undefined') return 'dev_ssr';
  try {
    const existing = window.localStorage.getItem(LOCAL_DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,120}$/.test(existing)) {
      return existing;
    }
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`.replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    );
    window.localStorage.setItem(LOCAL_DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function detectEnvironmentFlags(): {
  isIOS: boolean;
  isAndroid: boolean;
  isStandalone: boolean;
} {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return { isIOS: false, isAndroid: false, isStandalone: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isStandalone = Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
  );
  return { isIOS, isAndroid, isStandalone };
}

export function detectPlatformAndLabel(): { platform: string; deviceLabel: string } {
  if (typeof navigator === 'undefined') {
    return { platform: 'web', deviceLabel: 'Navegador web' };
  }
  const ua = navigator.userAgent || '';
  const { isIOS, isAndroid, isStandalone } = detectEnvironmentFlags();

  let os = 'PC';
  if (isAndroid) os = 'Android';
  else if (isIOS) os = 'iOS';
  else if (/Mac OS X/i.test(ua)) os = 'Mac';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Navegador';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/SamsungBrowser\//i.test(ua)) browser = 'Samsung Internet';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  const platform = `${os}-${isStandalone ? 'pwa' : 'web'}`.slice(0, 40);
  const deviceLabel = `${os} · ${browser}${isStandalone ? ' (App instalada)' : ''}`.slice(0, 120);
  return { platform, deviceLabel };
}

export async function checkPushCapabilities(): Promise<PushCapabilities> {
  const deviceId = getOrCreateLocalDeviceId();
  const vapidKey = await resolvePushVapidKey();
  const configured = vapidKey.length > 0;
  const { isIOS, isAndroid, isStandalone } = detectEnvironmentFlags();

  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return {
      supported: false,
      configured,
      permission: 'unsupported',
      deviceId,
      isIOS,
      isAndroid,
      isStandalone,
    };
  }
  let supported = false;
  try {
    supported = await isSupported();
  } catch {
    supported = false;
  }
  return {
    supported,
    configured,
    permission: Notification.permission,
    deviceId,
    isIOS,
    isAndroid,
    isStandalone,
  };
}

async function waitForServiceWorkerActivated(worker: ServiceWorker | null): Promise<void> {
  if (!worker || worker.state === 'activated') return;
  await new Promise<void>((resolve) => {
    const onState = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        worker.removeEventListener('statechange', onState);
        resolve();
      }
    };
    worker.addEventListener('statechange', onState);
    setTimeout(resolve, 6000);
  });
}

async function getPushServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  const swUrl = `/firebase-messaging-sw.js?config=${encodeURIComponent(JSON.stringify(firebaseConfig))}`;
  const scope = '/firebase-cloud-messaging-push-scope';
  const reg = await navigator.serviceWorker.register(swUrl, { scope });

  // Trigger SW update check silently in case SW script updated on mobile
  void reg.update().catch(() => {});

  if (reg.installing) {
    await waitForServiceWorkerActivated(reg.installing);
  } else if (reg.waiting) {
    await waitForServiceWorkerActivated(reg.waiting);
  } else if (reg.active && reg.active.state !== 'activated') {
    await waitForServiceWorkerActivated(reg.active);
  }

  return reg;
}

async function upsertDevicePushTokenDoc(uid: string, fcmToken: string): Promise<{
  deviceId: string;
  deviceLabel: string;
  platform: string;
}> {
  const deviceId = getOrCreateLocalDeviceId();
  const { platform, deviceLabel } = detectPlatformAndLabel();
  const ref = doc(db, 'users', uid, 'pushTokens', deviceId);
  const existing = await getDoc(ref);

  if (existing.exists()) {
    await updateDoc(ref, {
      token: fcmToken,
      deviceLabel,
      platform,
      enabled: true,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      uid,
      token: fcmToken,
      deviceLabel,
      platform,
      enabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    window.localStorage.setItem(LOCAL_PUSH_OPTED_IN_KEY, '1');
  } catch {
    // Ignore storage restriction
  }

  return { deviceId, deviceLabel, platform };
}

export async function registerDevicePushToken(uid: string): Promise<{
  deviceId: string;
  deviceLabel: string;
  platform: string;
}> {
  if (!uid) {
    throw new Error('Debes iniciar sesión para activar las alertas push.');
  }
  const vapidKey = await resolvePushVapidKey();
  if (!vapidKey) {
    throw new Error(
      'Falta configurar la clave pública Web Push (VITE_FIREBASE_VAPID_KEY) en las variables de entorno.'
    );
  }
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error('Este navegador no admite notificaciones Web Push.');
  }
  const { isIOS, isStandalone } = detectEnvironmentFlags();
  const supported = await isSupported().catch(() => false);
  if (!supported) {
    throw new Error(
      isIOS && !isStandalone
        ? 'En iPhone/iPad debes abrir Safari -> Compartir -> "Agregar a pantalla de inicio" y abrir la app instalada para activar notificaciones.'
        : 'Tu navegador actual no soporta Firebase Cloud Messaging (en iOS, instala primero la app en Pantalla de inicio).'
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      'No se otorgó permiso de notificaciones. Habilita las notificaciones para este sitio en los ajustes del navegador o sistema.'
    );
  }

  const swRegistration = await getPushServiceWorkerRegistration();
  const messaging = getMessaging(firebaseApp);
  const fcmToken = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: swRegistration,
  });

  if (!fcmToken || fcmToken.length < 20 || fcmToken.length > 512) {
    throw new Error('No se pudo obtener un token push válido desde Firebase Cloud Messaging.');
  }

  return upsertDevicePushTokenDoc(uid, fcmToken);
}

export async function syncDevicePushTokenIfGranted(uid: string): Promise<boolean> {
  if (
    !uid ||
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }

  let optedIn = false;
  try {
    optedIn = window.localStorage.getItem(LOCAL_PUSH_OPTED_IN_KEY) === '1';
  } catch {
    optedIn = false;
  }

  try {
    const deviceId = getOrCreateLocalDeviceId();
    if (!optedIn) {
      const snap = await getDoc(doc(db, 'users', uid, 'pushTokens', deviceId));
      if (!snap.exists() || snap.data()?.enabled === false) return false;
      window.localStorage.setItem(LOCAL_PUSH_OPTED_IN_KEY, '1');
    }

    const vapidKey = await resolvePushVapidKey();
    if (!vapidKey) return false;
    const supported = await isSupported().catch(() => false);
    if (!supported) return false;

    const swRegistration = await getPushServiceWorkerRegistration();
    const messaging = getMessaging(firebaseApp);
    const fcmToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    });
    if (!fcmToken || fcmToken.length < 20 || fcmToken.length > 512) return false;
    await upsertDevicePushTokenDoc(uid, fcmToken);
    return true;
  } catch {
    return false;
  }
}

export async function disableDevicePushToken(uid: string): Promise<void> {
  if (!uid) return;
  try {
    window.localStorage.removeItem(LOCAL_PUSH_OPTED_IN_KEY);
  } catch {
    // Ignore storage error
  }
  const deviceId = getOrCreateLocalDeviceId();
  const ref = doc(db, 'users', uid, 'pushTokens', deviceId);
  await deleteDoc(ref).catch(() => {});

  const supported = await isSupported().catch(() => false);
  if (supported) {
    try {
      const messaging = getMessaging(firebaseApp);
      await deleteToken(messaging);
    } catch {
      // Ignore if token was already absent
    }
  }
}

export async function removePushDeviceById(uid: string, deviceDocId: string): Promise<void> {
  if (!uid || !deviceDocId) return;
  const currentId = getOrCreateLocalDeviceId();
  if (deviceDocId === currentId) {
    await disableDevicePushToken(uid);
    return;
  }
  await deleteDoc(doc(db, 'users', uid, 'pushTokens', deviceDocId));
}

export async function getMyPushDevices(uid: string): Promise<PushDeviceRecord[]> {
  if (!uid) return [];
  const currentId = getOrCreateLocalDeviceId();
  const q = query(collection(db, 'users', uid, 'pushTokens'), where('uid', '==', uid));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      deviceLabel: typeof data.deviceLabel === 'string' && data.deviceLabel ? data.deviceLabel : 'Dispositivo registrado',
      platform: typeof data.platform === 'string' && data.platform ? data.platform : 'web',
      enabled: data.enabled !== false,
      isCurrentDevice: d.id === currentId,
    };
  });
}

export function mapModuleLabelToKey(label?: string): string {
  if (!label) return 'notifications';
  const normalized = label.trim().toLowerCase();
  const map: Record<string, string> = {
    recordatorio: 'notifications',
    notificaciones: 'notifications',
    notifications: 'notifications',
    vehículos: 'vehicles',
    vehiculos: 'vehicles',
    vehicles: 'vehicles',
    hogar: 'chores',
    tareas: 'chores',
    chores: 'chores',
    jardín: 'garden',
    jardin: 'garden',
    garden: 'garden',
    mascotas: 'pets',
    pets: 'pets',
    garantías: 'warranties',
    garantias: 'warranties',
    warranties: 'warranties',
    mantenimiento: 'maintenance',
    maintenance: 'maintenance',
    agenda: 'calendar',
    calendario: 'calendar',
    calendar: 'calendar',
    compras: 'shopping',
    shopping: 'shopping',
    finanzas: 'finances',
    finances: 'finances',
    facturas: 'bills',
    bills: 'bills',
    servicios: 'utilities',
    utilities: 'utilities',
    salud: 'health',
    health: 'health',
    chat: 'chat',
    mensajes: 'chat',
    'gastos compartidos': 'expenses_split',
    expenses_split: 'expenses_split',
    rutinas: 'routines',
    routines: 'routines',
    crecimiento: 'child_growth',
    child_growth: 'child_growth',
    ocio: 'family_library',
    family_library: 'family_library',
    'guía del hogar': 'guest_guide',
    'guia del hogar': 'guest_guide',
    guest_guide: 'guest_guide',
    turnos: 'family_turns',
    ruleta: 'family_turns',
    family_turns: 'family_turns',
    precios: 'price_compare',
    ofertas: 'price_compare',
    price_compare: 'price_compare',
    tramites: 'procedures',
    reclamos: 'procedures',
    procedures: 'procedures',
    recuerdos: 'family_memories',
    capsula: 'family_memories',
    family_memories: 'family_memories',
  };
  return map[normalized] || 'notifications';
}

export async function sendFamilyPushNotification(params: {
  familyId: string;
  title: string;
  message: string;
  targetUid?: string;
  moduleKey?: string;
  url?: string;
  excludeSelfUid?: boolean;
  isTest?: boolean;
}): Promise<PushNotifyResult> {
  try {
    const user = auth.currentUser;
    if (!user) {
      return { ok: false, sent: 0, devices: 0, error: 'Sesión no iniciada.' };
    }
    const idToken = await user.getIdToken();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const senderDeviceId = getOrCreateLocalDeviceId();

    const res = await fetch('/api/push/notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        familyId: params.familyId,
        title: params.title,
        message: params.message,
        targetUid: params.targetUid || 'all',
        moduleKey: params.moduleKey,
        url: params.url || '/',
        origin,
        senderDeviceId,
        excludeSelfUid: Boolean(params.excludeSelfUid),
        isTest: Boolean(params.isTest),
      }),
    });

    const rawText = await res.text();
    let data: {
      ok?: boolean;
      sent?: number;
      failed?: number;
      devices?: number;
      warning?: string;
      error?: string;
    } = {};
    try {
      data = JSON.parse(rawText) as typeof data;
    } catch {
      // Non-JSON server response
    }

    if (!res.ok) {
      const textHint = !data.error && rawText ? ` (${rawText.replace(/<[^>]+>/g, ' ').trim().slice(0, 120)})` : '';
      return {
        ok: false,
        sent: Number(data.sent || 0),
        failed: Number(data.failed || 0),
        devices: Number(data.devices || 0),
        error: data.error || `Error HTTP ${res.status} al enviar push${textHint}.`,
      };
    }

    return {
      ok: Boolean(data.ok),
      sent: Number(data.sent || 0),
      failed: Number(data.failed || 0),
      devices: Number(data.devices || 0),
      ...(data.warning ? { warning: data.warning } : {}),
    };
  } catch (err) {
    return {
      ok: false,
      sent: 0,
      devices: 0,
      error: err instanceof Error ? err.message : 'No se pudo conectar con el servicio de alertas push.',
    };
  }
}

export function subscribeForegroundPush(
  onPayload: (payload: { title: string; body: string; moduleKey?: string }) => void
): () => void {
  let cancelled = false;
  let unsub: (() => void) | undefined;

  void (async () => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }
    const vapidKey = await resolvePushVapidKey();
    if (!vapidKey || cancelled) return;
    const supported = await isSupported().catch(() => false);
    if (!supported || cancelled) return;

    try {
      const messaging = getMessaging(firebaseApp);
      unsub = onMessage(messaging, (payload: MessagePayload) => {
        if (cancelled) return;
        const title = payload.notification?.title || payload.data?.title || 'NexoHogar';
        const body = payload.notification?.body || payload.data?.body || 'Tienes una nueva notificación familiar.';
        const moduleKey = payload.data?.moduleKey;
        onPayload({ title, body, moduleKey });
      });
    } catch {
      // Ignore on unsupported SW/messaging states
    }
  })();

  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
}
