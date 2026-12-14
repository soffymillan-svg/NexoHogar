import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { handleAssistantRequest, handleScanReceiptRequest } from './api/_lib/geminiHandlers';
import {
  handleGardenStatusRequest,
  handleGbifProxyRequest,
  handleINaturalistProxyRequest,
  handleOpenMeteoWeatherRequest,
  handlePerenualProxyRequest,
  handlePlantNetIdentifyRequest,
} from './api/_lib/gardenHandlers';
import { handlePushConfigRequest } from './api/_lib/pushConfig';
import { handlePushNotifyRequest } from './api/_lib/pushHandlers';
import {
  handleBooksSearchRequest,
  handleEntertainmentDetailRequest,
  handleEntertainmentSearchRequest,
  handleEntertainmentStatusRequest,
  handlePlatformCatalogRequest,
  handleWeeklyBillboardRequest,
} from './api/_lib/entertainmentHandlers';
import { handleIptvFetchRequest, handleIptvStreamProxyRequest } from './api/_lib/iptvHandlers';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '12mb' }));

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

// Módulo Jardín y Botánica (Pl@ntNet, Perenual, GBIF, iNaturalist, Open-Meteo — cero IA)
app.get('/api/garden/status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const result = handleGardenStatusRequest();
  return res.status(result.status).json(result.body);
});

app.post('/api/garden/identify', async (req, res) => {
  const result = await handlePlantNetIdentifyRequest(req.body);
  return res.status(result.status).json(result.body);
});

app.all('/api/garden/perenual', async (req, res) => {
  const params = req.method === 'POST' ? req.body : req.query;
  const result = await handlePerenualProxyRequest(params);
  return res.status(result.status).json(result.body);
});

app.all('/api/garden/gbif', async (req, res) => {
  const params = req.method === 'POST' ? req.body : req.query;
  const result = await handleGbifProxyRequest(params);
  return res.status(result.status).json(result.body);
});

app.all('/api/garden/inaturalist', async (req, res) => {
  const params = req.method === 'POST' ? req.body : req.query;
  const result = await handleINaturalistProxyRequest(params);
  return res.status(result.status).json(result.body);
});

app.all('/api/garden/weather', async (req, res) => {
  const params = req.method === 'POST' ? req.body : req.query;
  const result = await handleOpenMeteoWeatherRequest(params);
  return res.status(result.status).json(result.body);
});

// Películas, Series, Anime, Documentales y Libros (TMDB AR, TVMaze, Jikan, iTunes AR, Open Library — cero IA)
app.get('/api/entertainment/status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const result = handleEntertainmentStatusRequest();
  return res.status(result.status).json(result.body);
});

app.get('/api/entertainment/weekly', async (req, res) => {
  const force = req.query.force === '1' || req.query.force === 'true';
  const result = await handleWeeklyBillboardRequest(force);
  return res.status(result.status).json(result.body);
});

app.all('/api/entertainment/platform', async (req, res) => {
  const params = req.method === 'POST' ? req.body : req.query;
  const result = await handlePlatformCatalogRequest(params);
  return res.status(result.status).json(result.body);
});

app.all('/api/entertainment/search', async (req, res) => {
  const params = req.method === 'POST' ? req.body : req.query;
  const result = await handleEntertainmentSearchRequest(params);
  return res.status(result.status).json(result.body);
});

app.all('/api/entertainment/detail', async (req, res) => {
  const params = req.method === 'POST' ? req.body : req.query;
  const result = await handleEntertainmentDetailRequest(params);
  return res.status(result.status).json(result.body);
});

app.all('/api/entertainment/books', async (req, res) => {
  const params = req.method === 'POST' ? req.body : req.query;
  const result = await handleBooksSearchRequest(params);
  return res.status(result.status).json(result.body);
});

// IPTV M3U / M3U8 playlist fetch proxy & HLS/media stream proxy
app.post('/api/iptv/fetch', async (req, res) => {
  const result = await handleIptvFetchRequest(req.body);
  return res.status(result.status).json(result.body);
});

app.get('/api/iptv/stream', async (req, res) => {
  await handleIptvStreamProxyRequest(req, res);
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
