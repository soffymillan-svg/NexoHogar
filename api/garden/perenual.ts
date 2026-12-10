import { handlePerenualProxyRequest } from '../_lib/gardenHandlers.js';
import { parseJsonBody, type VercelRequest, type VercelResponse } from '../_lib/vercelTypes.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const params = req.method === 'POST' ? parseJsonBody(req.body) : req.query ?? {};
  const result = await handlePerenualProxyRequest(params);
  return res.status(result.status).json(result.body);
}
