import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

interface ServiceAccountJson {
  type?: string;
  project_id?: string;
  private_key_id?: string;
  private_key?: string;
  client_email?: string;
  token_uri?: string;
}

const DEFAULT_APPLET_CONFIG: FirebaseAppletConfig = {
  projectId: 'gen-lang-client-0657393125',
  firestoreDatabaseId: 'ai-studio-nexohogar-56dc8d82-cf5c-4dee-95d6-1223bc1f9eb6',
};

const SECURE_TOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { map: Record<string, string>; expiresAtMs: number } | null = null;
let cachedOAuthToken: { token: string; expiresAtMs: number; keyFingerprint: string } | null = null;

class HttpStatusError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function loadAppletConfig(): FirebaseAppletConfig {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const candidates = [
      path.resolve(__dirname, '../../firebase-applet-config.json'),
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as Partial<FirebaseAppletConfig>;
        if (parsed && typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
          return {
            projectId: parsed.projectId.trim(),
            firestoreDatabaseId: parsed.firestoreDatabaseId || DEFAULT_APPLET_CONFIG.firestoreDatabaseId,
          };
        }
      }
    }
  } catch {
    // Fallback to bundled project defaults in serverless environments
  }
  return DEFAULT_APPLET_CONFIG;
}

function decodeBase64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

function encodeBase64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && cachedCerts.expiresAtMs > now) {
    return cachedCerts.map;
  }
  const res = await fetch(SECURE_TOKEN_CERTS_URL);
  if (!res.ok) {
    throw new HttpStatusError(502, `No se pudieron obtener certificados de Firebase Auth (${res.status}).`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const map = (await res.json()) as Record<string, string>;
  cachedCerts = {
    map,
    expiresAtMs: now + Math.max(60, maxAgeSec) * 1000,
  };
  return map;
}

interface VerifiedFirebaseToken {
  uid: string;
  email_verified: boolean;
}

async function verifyFirebaseIdToken(idToken: string, projectId: string): Promise<VerifiedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new HttpStatusError(401, 'Token de autenticación con formato inválido.');
  }
  const [headerB64, payloadB64, sigB64] = parts;

  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email_verified?: boolean;
  };
  try {
    header = JSON.parse(decodeBase64UrlToBuffer(headerB64).toString('utf8'));
    payload = JSON.parse(decodeBase64UrlToBuffer(payloadB64).toString('utf8'));
  } catch {
    throw new HttpStatusError(401, 'No se pudo leer el token de sesión.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new HttpStatusError(401, 'Algoritmo o clave de token no válida.');
  }

  let certs = await fetchGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new HttpStatusError(401, 'Certificado del token de sesión no reconocido.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(certPem, decodeBase64UrlToBuffer(sigB64));
  if (!isValidSig) {
    throw new HttpStatusError(401, 'Firma del token de autenticación inválida.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 60) {
    throw new HttpStatusError(401, 'Tu sesión expiró. Recarga la app e intenta nuevamente.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new HttpStatusError(401, 'Marca temporal de token inválida.');
  }
  if (payload.aud !== projectId) {
    throw new HttpStatusError(401, 'El token no corresponde a este proyecto Firebase.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new HttpStatusError(401, 'Emisor de token no válido.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new HttpStatusError(401, 'Usuario del token no válido.');
  }

  return {
    uid: payload.sub,
    email_verified: payload.email_verified === true,
  };
}

function parseServiceAccountFromEnv(): ServiceAccountJson | null {
  const candidates = [
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
    process.env.FIREBASE_SERVICE_ACCOUNT,
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON,
  ];
  let raw = '';
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) {
      raw = c.trim();
      break;
    }
  }
  if (!raw) return null;

  // Strip accidental surrounding quotes from dashboard paste
  if (
    (raw.startsWith("'") && raw.endsWith("'") && raw.length > 2) ||
    (raw.startsWith('"') && raw.endsWith('"') && raw.length > 2 && !raw.startsWith('{"'))
  ) {
    raw = raw.slice(1, -1).trim();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
    if (typeof parsed === 'string') {
      parsed = JSON.parse(parsed);
    }
  } catch {
    throw new HttpStatusError(
      500,
      'FIREBASE_SERVICE_ACCOUNT_JSON no tiene formato JSON válido. Pega el contenido completo del archivo .json descargado desde Firebase Console.'
    );
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new HttpStatusError(500, 'FIREBASE_SERVICE_ACCOUNT_JSON debe ser un objeto JSON de cuenta de servicio.');
  }

  const sa = parsed as ServiceAccountJson;
  if (typeof sa.private_key === 'string') {
    sa.private_key = sa.private_key.replace(/\\n/g, '\n');
  }
  if (!sa.client_email || !sa.private_key) {
    throw new HttpStatusError(
      500,
      'FIREBASE_SERVICE_ACCOUNT_JSON incompleto: faltan client_email o private_key.'
    );
  }
  return sa;
}

async function getGoogleAccessToken(sa: ServiceAccountJson | null): Promise<string> {
  if (!sa) {
    // Fallback to GCE/Cloud Run metadata server (when running on Google Cloud without explicit SA JSON)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1400);
      const metaRes = await fetch(
        'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
        {
          headers: { 'Metadata-Flavor': 'Google' },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (metaRes.ok) {
        const metaJson = (await metaRes.json()) as { access_token?: string };
        if (metaJson.access_token) return metaJson.access_token;
      }
    } catch {
      // Not on GCE metadata network
    }
    throw new HttpStatusError(
      503,
      'Falta configurar la variable FIREBASE_SERVICE_ACCOUNT_JSON en Vercel (Configuración -> Variables de entorno) para enviar notificaciones push.'
    );
  }

  const fingerprint = `${sa.client_email}:${sa.private_key_id || ''}`;
  const nowMs = Date.now();
  if (
    cachedOAuthToken &&
    cachedOAuthToken.keyFingerprint === fingerprint &&
    cachedOAuthToken.expiresAtMs > nowMs + 60_000
  ) {
    return cachedOAuthToken.token;
  }

  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const nowSec = Math.floor(nowMs / 1000);
  const headerB64 = encodeBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimB64 = encodeBase64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope:
        'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',
      aud: tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const unsignedJwt = `${headerB64}.${claimB64}`;

  let signatureB64: string;
  try {
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsignedJwt);
    signer.end();
    signatureB64 = encodeBase64Url(signer.sign(sa.private_key!));
  } catch {
    throw new HttpStatusError(
      500,
      'No se pudo firmar con la clave privada de FIREBASE_SERVICE_ACCOUNT_JSON. Verifica que el JSON esté completo sin recortes.'
    );
  }

  const assertion = `${unsignedJwt}.${signatureB64}`;
  const tokenRes = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  const tokenData = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!tokenRes.ok || !tokenData.access_token) {
    throw new HttpStatusError(
      502,
      tokenData.error_description ||
        tokenData.error ||
        `No se pudo autenticar la cuenta de servicio con Google (${tokenRes.status}).`
    );
  }

  const expiresInSec = typeof tokenData.expires_in === 'number' ? tokenData.expires_in : 3600;
  cachedOAuthToken = {
    token: tokenData.access_token,
    expiresAtMs: nowMs + expiresInSec * 1000,
    keyFingerprint: fingerprint,
  };
  return tokenData.access_token;
}

type FirestoreValue = {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  mapValue?: { fields?: Record<string, FirestoreValue> };
  arrayValue?: { values?: FirestoreValue[] };
};

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((v) => decodeFirestoreValue(v));
  }
  return undefined;
}

function decodeFirestoreDoc(doc: { name?: string; fields?: Record<string, FirestoreValue> }): {
  id: string;
  data: Record<string, unknown>;
} {
  const fullName = doc.name || '';
  const id = fullName.split('/').pop() || '';
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    data[k] = decodeFirestoreValue(v);
  }
  return { id, data };
}

function canMemberReadModule(memberData: Record<string, unknown>, moduleKey?: string): boolean {
  if (memberData.status !== 'active') return false;
  const role = String(memberData.role || '');
  if (role === 'primary_admin' || role === 'secondary_admin') return true;
  if (!moduleKey) return true;
  const perms = (memberData.permissions as Record<string, string> | undefined) || {};
  const level = perms[moduleKey];
  if (level === 'view' || level === 'edit' || level === 'admin') return true;
  if (
    !level &&
    (moduleKey === 'board' || moduleKey === 'rewards' || moduleKey === 'chat') &&
    (role === 'adult' || role === 'child')
  ) {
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
  origin?: unknown;
  senderDeviceId?: unknown;
  excludeSelfUid?: unknown;
  isTest?: unknown;
}

function sanitizeHttpsOrigin(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export async function handlePushNotifyRequest(
  authHeader: string | undefined,
  rawBody: unknown,
  fallbackOrigin?: string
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
  const httpsOrigin = sanitizeHttpsOrigin(body.origin) || sanitizeHttpsOrigin(fallbackOrigin);
  const senderDeviceId =
    typeof body.senderDeviceId === 'string' ? body.senderDeviceId.trim().slice(0, 120) : '';
  const excludeSelfUid = body.excludeSelfUid === true;
  const isTest = body.isTest === true;

  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(familyId) || !title || !message) {
    return { status: 400, body: { error: 'Datos inválidos para enviar notificación push.' } };
  }

  try {
    const config = loadAppletConfig();
    const decoded = await verifyFirebaseIdToken(idToken, config.projectId);
    const callerUid = decoded.uid;
    if (!callerUid || decoded.email_verified !== true) {
      return { status: 403, body: { error: 'Cuenta no verificada.' } };
    }

    const sa = parseServiceAccountFromEnv();
    const accessToken = await getGoogleAccessToken(sa);
    const databaseId = config.firestoreDatabaseId || '(default)';
    const firestoreBaseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      config.projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents`;
    const fcmProjectId = sa?.project_id || config.projectId;

    // 1. Verify caller is an active member of target family
    const callerRes = await fetch(
      `${firestoreBaseUrl}/families/${encodeURIComponent(familyId)}/members/${encodeURIComponent(callerUid)}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (callerRes.status === 404) {
      return { status: 403, body: { error: 'No perteneces activamente a este espacio familiar.' } };
    }
    if (callerRes.status === 403) {
      return {
        status: 403,
        body: {
          error:
            'La cuenta de servicio no tiene permiso IAM en Firestore/FCM. Verifica FIREBASE_SERVICE_ACCOUNT_JSON y que la cuenta tenga acceso de Firebase Admin / Cloud Datastore + Cloud Messaging.',
        },
      };
    }
    if (!callerRes.ok) {
      const errTxt = await callerRes.text().catch(() => '');
      throw new HttpStatusError(502, `Error consultando membresía (${callerRes.status}): ${errTxt.slice(0, 140)}`);
    }

    const callerDoc = decodeFirestoreDoc(
      (await callerRes.json()) as { name?: string; fields?: Record<string, FirestoreValue> }
    );
    if (callerDoc.data.status !== 'active') {
      return { status: 403, body: { error: 'No perteneces activamente a este espacio familiar.' } };
    }

    // 2. Query active members in the family
    const membersRes = await fetch(
      `${firestoreBaseUrl}/families/${encodeURIComponent(familyId)}:runQuery`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'members' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'active' },
              },
            },
          },
        }),
      }
    );

    if (!membersRes.ok) {
      const errTxt = await membersRes.text().catch(() => '');
      throw new HttpStatusError(502, `Error listando integrantes (${membersRes.status}): ${errTxt.slice(0, 140)}`);
    }

    const memberRows = (await membersRes.json()) as Array<{
      document?: { name?: string; fields?: Record<string, FirestoreValue> };
    }>;

    const recipientUids: string[] = [];
    for (const row of memberRows) {
      if (!row.document) continue;
      const { id: uid, data: mData } = decodeFirestoreDoc(row.document);
      if (!uid) continue;
      if (isTest) {
        if (uid !== callerUid) continue;
      } else {
        if (targetUid !== 'all' && uid !== targetUid) continue;
        if (excludeSelfUid && uid === callerUid && targetUid === 'all') continue;
        if (!canMemberReadModule(mData, moduleKey)) continue;
      }
      recipientUids.push(uid);
    }

    if (recipientUids.length === 0) {
      return { status: 200, body: { ok: true, sent: 0, failed: 0, devices: 0 } };
    }

    // 3. Collect enabled device push tokens across recipients
    const tokenRecords: { uid: string; docId: string; token: string }[] = [];
    const seenTokens = new Set<string>();
    await Promise.all(
      recipientUids.map(async (uid) => {
        const tRes = await fetch(`${firestoreBaseUrl}/users/${encodeURIComponent(uid)}:runQuery`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'pushTokens' }],
              where: {
                fieldFilter: {
                  field: { fieldPath: 'enabled' },
                  op: 'EQUAL',
                  value: { booleanValue: true },
                },
              },
            },
          }),
        });
        if (!tRes.ok) return;
        const rows = (await tRes.json()) as Array<{
          document?: { name?: string; fields?: Record<string, FirestoreValue> };
        }>;
        for (const r of rows) {
          if (!r.document) continue;
          const { id: docId, data: tData } = decodeFirestoreDoc(r.document);
          if (typeof tData.token === 'string' && tData.token.length >= 20 && docId) {
            if (!isTest && senderDeviceId && uid === callerUid && docId === senderDeviceId && targetUid === 'all') {
              continue;
            }
            if (seenTokens.has(tData.token)) continue;
            seenTokens.add(tData.token);
            tokenRecords.push({ uid, docId, token: tData.token });
          }
        }
      })
    );

    if (tokenRecords.length === 0) {
      return { status: 200, body: { ok: true, sent: 0, failed: 0, devices: 0 } };
    }

    // 4. Send push via FCM HTTP v1 API & cleanup unregistered tokens
    const fcmUrl = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(fcmProjectId)}/messages:send`;
    const pushTag = `nexohogar-${familyId}-${moduleKey || 'general'}`;
    const iconUrl = httpsOrigin ? `${httpsOrigin}/pwa-192x192.png` : '/pwa-192x192.png';
    const absoluteTargetLink = httpsOrigin ? `${httpsOrigin}${safeUrl}` : undefined;

    let sentCount = 0;
    let failedCount = 0;
    let lastErrorDetail = '';
    const cleanupPromises: Promise<unknown>[] = [];

    await Promise.all(
      tokenRecords.map(async (rec) => {
        const webpushConfig: Record<string, unknown> = {
          headers: {
            Urgency: 'high',
            TTL: '86400',
          },
          notification: {
            title,
            body: message,
            icon: iconUrl,
            badge: iconUrl,
            tag: pushTag,
            renotify: true,
          },
        };
        if (absoluteTargetLink) {
          webpushConfig.fcm_options = { link: absoluteTargetLink };
        }

        const fcmRes = await fetch(fcmUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token: rec.token,
              notification: {
                title,
                body: message,
              },
              data: {
                title,
                body: message,
                url: safeUrl,
                moduleKey: moduleKey || 'notifications',
                tag: pushTag,
              },
              webpush: webpushConfig,
            },
          }),
        });

        if (fcmRes.ok) {
          sentCount += 1;
          return;
        }

        failedCount += 1;
        const errPayload = (await fcmRes.json().catch(() => ({}))) as {
          error?: {
            message?: string;
            status?: string;
            details?: Array<{ errorCode?: string }>;
          };
        };
        const fcmErrCode = errPayload.error?.details?.find((d) => d.errorCode)?.errorCode || '';
        lastErrorDetail = errPayload.error?.message || errPayload.error?.status || `FCM ${fcmRes.status}`;

        if (
          fcmErrCode === 'UNREGISTERED' ||
          fcmRes.status === 404 ||
          (fcmErrCode === 'INVALID_ARGUMENT' && lastErrorDetail.toLowerCase().includes('registration token'))
        ) {
          cleanupPromises.push(
            fetch(
              `${firestoreBaseUrl}/users/${encodeURIComponent(rec.uid)}/pushTokens/${encodeURIComponent(rec.docId)}`,
              {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${accessToken}` },
              }
            ).catch(() => {})
          );
        }
      })
    );

    if (cleanupPromises.length > 0) {
      await Promise.all(cleanupPromises);
    }

    if (sentCount === 0 && failedCount > 0 && lastErrorDetail) {
      if (lastErrorDetail.toLowerCase().includes('permission') || lastErrorDetail.includes('PERMISSION_DENIED')) {
        return {
          status: 403,
          body: {
            error: `Firebase Cloud Messaging rechazó el envío por permisos: ${lastErrorDetail}`,
          },
        };
      }
      return {
        status: 502,
        body: {
          error: `FCM no pudo entregar la notificación (${failedCount} fallo/s): ${lastErrorDetail}`,
          sent: 0,
          failed: failedCount,
          devices: tokenRecords.length,
        },
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        sent: sentCount,
        failed: failedCount,
        devices: tokenRecords.length,
        ...(sentCount === 0 && lastErrorDetail ? { warning: lastErrorDetail } : {}),
      },
    };
  } catch (err) {
    if (err instanceof HttpStatusError) {
      return { status: err.status, body: { error: err.message } };
    }
    const msg = err instanceof Error ? err.message : 'Error enviando notificación push.';
    return { status: 500, body: { error: msg } };
  }
}
