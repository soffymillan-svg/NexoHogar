import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { handleAssistantRequest, handleScanReceiptRequest } from './api/_lib/geminiHandlers';
import { handlePushConfigRequest } from './api/_lib/pushConfig';
import { handlePushNotifyRequest } from './api/_lib/pushHandlers';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// 28 & 30: Asistente Inteligente Familiar & Comandos de Voz
app.post('/api/gemini/assistant', async (req, res) => {
  const result = await handleAssistantRequest(req.body);
  return res.status(result.status).json(result.body);
});

// 29: Escáner OCR de Tickets y Facturas
app.post('/api/gemini/scan-receipt', async (req, res) => {
  const result = await handleScanReceiptRequest(req.body);
  return res.status(result.status).json(result.body);
});

// 31: Notificaciones Push reales (FCM)
app.get('/api/push/config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const result = handlePushConfigRequest();
  return res.status(result.status).json(result.body);
});

app.post('/api/push/notify', async (req, res) => {
  const originHeader =
    typeof req.headers.origin === 'string'
      ? req.headers.origin
      : typeof req.headers['x-forwarded-host'] === 'string'
      ? `${typeof req.headers['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'] : 'https'}://${req.headers['x-forwarded-host']}`
      : undefined;
  const result = await handlePushNotifyRequest(req.headers.authorization, req.body, originHeader);
  return res.status(result.status).json(result.body);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NexoHogar server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
