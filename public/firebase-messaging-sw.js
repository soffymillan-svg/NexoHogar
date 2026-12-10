/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js');

// Fallback public Firebase Web App config for mobile cold-wake SW restarts (no secret keys)
const DEFAULT_SW_FIREBASE_CONFIG = {
  projectId: 'gen-lang-client-0657393125',
  appId: '1:830392263689:web:fd9f98aed1bb54937fc4d8',
  apiKey: 'AIzaSyDrBANqtjDSqbgE4gkhdyasz9H-ZoA_TBs',
  authDomain: 'gen-lang-client-0657393125.firebaseapp.com',
  storageBucket: 'gen-lang-client-0657393125.firebasestorage.app',
  messagingSenderId: '830392263689',
};

const urlParams = new URL(self.location.href).searchParams;
const configParam = urlParams.get('config');
let swFirebaseConfig = null;

if (configParam) {
  try {
    swFirebaseConfig = JSON.parse(decodeURIComponent(configParam));
  } catch {
    swFirebaseConfig = null;
  }
}

if (!swFirebaseConfig || !swFirebaseConfig.apiKey || !swFirebaseConfig.projectId) {
  swFirebaseConfig = DEFAULT_SW_FIREBASE_CONFIG;
}

if (swFirebaseConfig && swFirebaseConfig.apiKey && swFirebaseConfig.projectId) {
  if (!firebase.apps.length) {
    firebase.initializeApp(swFirebaseConfig);
  }
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const title = (payload.notification && payload.notification.title) || data.title || 'NexoHogar';
    const body =
      (payload.notification && payload.notification.body) || data.body || 'Tienes un nuevo aviso familiar.';
    const targetUrl = data.url || '/';

    return self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: data.tag || 'nexohogar-push',
      renotify: true,
      vibrate: [180, 90, 180],
      data: {
        url: targetUrl,
        moduleKey: data.moduleKey || 'notifications',
      },
    });
  });
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = event.notification.data || {};
  const fcmData = notifData.FCM_MSG && notifData.FCM_MSG.data ? notifData.FCM_MSG.data : {};
  const rawUrl = notifData.url || fcmData.url || '/';
  const targetUrl = rawUrl.startsWith('http') ? rawUrl : new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          try {
            client.postMessage({ type: 'NEXOHOGAR_NAVIGATE', url: rawUrl });
          } catch {
            // Ignore postMessage failure
          }
          if ('navigate' in client && rawUrl && rawUrl !== '/') {
            try {
              await client.navigate(targetUrl);
            } catch {
              // Some mobile WebViews handle postMessage instead of navigate
            }
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
