import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadAppletConfig(): FirebaseAppletConfig {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const candidates = [
    path.resolve(__dirname, '../../firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as FirebaseAppletConfig;
      if (parsed && parsed.projectId) {
        return parsed;
      }
    }
  }
  throw new Error('firebase-applet-config.json no encontrado.');
}

function getAdminServices(): { app: App; db: Firestore } {
  const config = loadAppletConfig();
  let app: App;
  if (getApps().length) {
    app = getApp();
  } else {
    const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (rawSa) {
      app = initializeApp({
        credential: cert(JSON.parse(rawSa) as Record<string, string>),
        projectId: config.projectId,
      });
    } else {
      app = initializeApp({ projectId: config.projectId });
    }
  }
  const db =
    config.firestoreDatabaseId && config.firestoreDatabaseId !== '(default)'
      ? getFirestore(app, config.firestoreDatabaseId)
      : getFirestore(app);
  return { app, db };
}

function canMemberReadModule(
  memberData: Record<string, unknown>,
  moduleKey?: string
): boolean {
  if (memberData.status !== 'active') return false;
  const role = String(memberData.role || '');
  if (role === 'primary_admin' || role === 'secondary_admin') return true;
  if (!moduleKey) return true;
  const perms = (memberData.permissions as Record<string, string> | undefined) || {};
  const level = perms[moduleKey];
  if (level === 'view' || level === 'edit' || level === 'admin') return true;
  if (!level && (moduleKey === 'board' || moduleKey === 'rewards') && (role === 'adult' || role === 'child')) {
    return true;
  }
  return false;
}

export interface PushNotifyPayload {
  familyId?: unknown;
  title?: unknown;
  message?: unknown;
  targetUid?: unknown;
  moduleKey?: unknown;
  url?: unknown;
  isTest?: unknown;
}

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

export async function handlePushNotifyRequest(
  authHeader: string | undefined,
  rawBody: unknown
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { status: 401, body: { error: 'Token de autenticación requerido.' } };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return { status: 401, body: { error: 'Token vacío.' } };
  }

  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as PushNotifyPayload;
  const familyId = typeof body.familyId === 'string' ? body.familyId.trim() : '';
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 400) : '';
  const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim().slice(0, 128) : 'all';
  const moduleKey = typeof body.moduleKey === 'string' ? body.moduleKey.trim().slice(0, 40) : undefined;
  const safeUrl = typeof body.url === 'string' && body.url.startsWith('/') ? body.url.slice(0, 200) : '/';
  const isTest = body.isTest === true;

  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(familyId) || !title || !message) {
    return { status: 400, body: { error: 'Datos inválidos para enviar notificación push.' } };
  }

  try {
    const { app, db } = getAdminServices();
    const decoded = await getAuth(app).verifyIdToken(idToken);
    const callerUid = decoded.uid;
    if (!callerUid || decoded.email_verified !== true) {
      return { status: 403, body: { error: 'Cuenta no verificada.' } };
    }

    // Enforce caller active membership in the target family (server-side authorization)
    const callerSnap = await db.doc(`families/${familyId}/members/${callerUid}`).get();
    if (!callerSnap.exists || callerSnap.data()?.status !== 'active') {
      return { status: 403, body: { error: 'No perteneces activamente a este espacio familiar.' } };
    }

    // Resolve recipient UIDs honoring permissions & targetUid
    const membersSnap = await db
      .collection(`families/${familyId}/members`)
      .where('status', '==', 'active')
      .get();

    const recipientUids: string[] = [];
    for (const mDoc of membersSnap.docs) {
      const mData = mDoc.data();
      const uid = mDoc.id;
      if (isTest) {
        if (uid !== callerUid) continue;
      } else {
        if (targetUid !== 'all' && uid !== targetUid) continue;
        if (uid === callerUid && targetUid === 'all') continue;
        if (!canMemberReadModule(mData, moduleKey)) continue;
      }
      recipientUids.push(uid);
    }

    if (recipientUids.length === 0) {
      return { status: 200, body: { ok: true, sent: 0, devices: 0 } };
    }

    // Collect enabled device tokens across recipients
    const tokenRecords: { uid: string; docId: string; token: string }[] = [];
    await Promise.all(
      recipientUids.map(async (uid) => {
        const tSnap = await db
          .collection(`users/${uid}/pushTokens`)
          .where('enabled', '==', true)
          .get();
        for (const tDoc of tSnap.docs) {
          const tok = tDoc.data()?.token;
          if (typeof tok === 'string' && tok.length >= 20) {
            tokenRecords.push({ uid, docId: tDoc.id, token: tok });
          }
        }
      })
    );

    if (tokenRecords.length === 0) {
      return { status: 200, body: { ok: true, sent: 0, devices: 0 } };
    }

    const messaging = getMessaging(app);
    const multicast = await messaging.sendEachForMulticast({
      tokens: tokenRecords.map((r) => r.token),
      notification: {
        title,
        body: message,
      },
      data: {
        title,
        body: message,
        url: safeUrl,
        tag: `nexohogar-${familyId}-${moduleKey || 'general'}`,
      },
      webpush: {
        notification: {
          title,
          body: message,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          requireInteraction: false,
        },
        fcmOptions: {
          link: safeUrl,
        },
      },
    });

    // Clean up expired / unregistered tokens automatically
    const cleanupPromises: Promise<unknown>[] = [];
    multicast.responses.forEach((resp, idx) => {
      if (!resp.success) {
        const code = resp.error?.code || '';
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token'
        ) {
          const rec = tokenRecords[idx];
          cleanupPromises.push(db.doc(`users/${rec.uid}/pushTokens/${rec.docId}`).delete().catch(() => {}));
        }
      }
    });
    if (cleanupPromises.length > 0) {
      await Promise.all(cleanupPromises);
    }

    return {
      status: 200,
      body: {
        ok: true,
        sent: multicast.successCount,
        failed: multicast.failureCount,
        devices: tokenRecords.length,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error enviando notificación push.';
    const isPermissionError = msg.includes('PERMISSION_DENIED') || msg.includes('7 PERMISSION_DENIED');
    return {
      status: isPermissionError ? 403 : 500,
      body: {
        error: isPermissionError
          ? 'El servidor aún no tiene permisos IAM en el proyecto Firebase (roles/datastore.user y Firebase Cloud Messaging).'
          : msg,
      },
    };
  }
}
