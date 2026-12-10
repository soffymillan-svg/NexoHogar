export function handlePushConfigRequest(): { status: number; body: Record<string, unknown> } {
  const vapidKey = String(
    process.env.VITE_FIREBASE_VAPID_KEY ||
      process.env.FIREBASE_VAPID_KEY ||
      process.env['vite-firebase-vapid-key'] ||
      ''
  ).trim();

  return {
    status: 200,
    body: {
      configured: vapidKey.length > 0,
      vapidKey,
    },
  };
}
