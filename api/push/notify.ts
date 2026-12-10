import { handlePushNotifyRequest } from '../_lib/pushHandlers.js';
import { parseJsonBody, type VercelRequest, type VercelResponse } from '../_lib/vercelTypes.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const authHeader =
      typeof req.headers?.authorization === 'string'
        ? req.headers.authorization
        : Array.isArray(req.headers?.authorization)
        ? req.headers.authorization[0]
        : undefined;

    const originHeader =
      typeof req.headers?.origin === 'string'
        ? req.headers.origin
        : typeof req.headers?.['x-forwarded-host'] === 'string'
        ? `${typeof req.headers?.['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'] : 'https'}://${req.headers['x-forwarded-host']}`
        : undefined;

    const result = await handlePushNotifyRequest(authHeader, parseJsonBody(req.body), originHeader);
    return res.status(result.status).json(result.body);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error interno procesando la notificación push.';
    return res.status(500).json({ error: msg });
  }
}
