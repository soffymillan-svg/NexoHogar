import { handlePushConfigRequest } from '../_lib/pushConfig.js';
import type { VercelRequest, VercelResponse } from '../_lib/vercelTypes.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'Method not allowed' });
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const result = handlePushConfigRequest();
    return res.status(result.status).json(result.body);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error interno leyendo configuración push.';
    return res.status(500).json({ error: msg });
  }
}
