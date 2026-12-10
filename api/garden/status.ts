import { handleGardenStatusRequest } from '../_lib/gardenHandlers.js';
import type { VercelRequest, VercelResponse } from '../_lib/vercelTypes.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const result = handleGardenStatusRequest();
  return res.status(result.status).json(result.body);
}
