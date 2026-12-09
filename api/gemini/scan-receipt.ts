import { handleScanReceiptRequest } from '../_lib/geminiHandlers';
import { parseJsonBody, type VercelRequest, type VercelResponse } from '../_lib/vercelTypes';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const result = await handleScanReceiptRequest(parseJsonBody(req.body));
  return res.status(result.status).json(result.body);
}
