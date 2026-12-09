/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js');

// Public Firebase Web App config (safe for client SW context; no secret keys)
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

if (swFirebaseConfig && swFirebaseConfig.apiKey && swFirebaseConfig.projectId) {
  firebase.initializeApp(swFirebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const title = (payload.notification && payload.notification.title) || data.title || 'NexoHogar';
    const body = (payload.notification && payload.notification.body) || data.body || 'Tienes un nuevo aviso familiar.';
    const targetUrl = data.url || '/';

    return self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: data.tag || 'nexohogar-push',
      renotify: true,
      vibrate: [180, 90, 180],
      data: { url: targetUrl },
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          return;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
