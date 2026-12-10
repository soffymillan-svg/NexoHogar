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

    const result = await handlePushNotifyRequest(authHeader, parseJsonBody(req.body));
    return res.status(result.status).json(result.body);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error interno procesando la notificación push.';
    return res.status(500).json({ error: msg });
  }
}
