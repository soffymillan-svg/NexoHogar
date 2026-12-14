import dns from 'node:dns/promises';
import net from 'node:net';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import type { Request, Response as ExpressResponse } from 'express';

export interface IptvFetchResult {
  status: number;
  body: Record<string, unknown>;
}

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB max playlist size
const FETCH_TIMEOUT_MS = 18000;
const MAX_REDIRECTS = 8;

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }
  return true;
}

function ensureHttpScheme(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|:|\?|$)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

/**
 * Converts web-view URLs from Pastebin, GitHub, Gist, Rentry, Dpaste, Hastebin,
 * Paste.ee, GitLab, Dropbox, Google Drive, etc. into their raw text download URLs.
 */
function normalizePasteOrRawUrl(parsed: URL): string {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const path = parsed.pathname;

  // Pastebin: pastebin.com/AbCdEf -> pastebin.com/raw/AbCdEf
  if (host === 'pastebin.com') {
    const parts = path.split('/').filter(Boolean);
    if (parts.length === 1) {
      const reserved = new Set([
        'raw',
        'dl',
        'archive',
        'faq',
        'tools',
        'trends',
        'login',
        'signup',
        'api',
        'u',
        'search',
        'languages',
      ]);
      if (!reserved.has(parts[0].toLowerCase())) {
        return `https://pastebin.com/raw/${parts[0]}`;
      }
    }
    if (parts.length === 2 && ['dl', 'view', 'embed', 'print'].includes(parts[0].toLowerCase())) {
      return `https://pastebin.com/raw/${parts[1]}`;
    }
  }

  // Paste.ee: paste.ee/p/XXXX -> paste.ee/r/XXXX
  if (host === 'paste.ee') {
    const m = /^\/p\/([^/]+)/i.exec(path);
    if (m) return `https://paste.ee/r/${m[1]}`;
  }

  // Rentry: rentry.co/XXXX -> rentry.co/XXXX/raw
  if (host === 'rentry.co' || host === 'rentry.org') {
    const clean = path.replace(/\/+$/, '');
    if (clean && !clean.endsWith('/raw') && clean.split('/').filter(Boolean).length === 1) {
      return `${parsed.origin}${clean}/raw`;
    }
  }

  // dpaste.org: dpaste.org/XXXX -> dpaste.org/XXXX/raw
  if (host === 'dpaste.org') {
    const clean = path.replace(/\/+$/, '');
    if (clean && !clean.endsWith('/raw') && clean.split('/').filter(Boolean).length === 1) {
      return `https://dpaste.org${clean}/raw`;
    }
  }

  // dpaste.com: dpaste.com/XXXX -> dpaste.com/XXXX.txt
  if (host === 'dpaste.com') {
    const clean = path.replace(/\/+$/, '');
    if (clean && !clean.endsWith('.txt') && clean.split('/').filter(Boolean).length === 1) {
      return `https://dpaste.com${clean}.txt`;
    }
  }

  // hastebin.com: hastebin.com/share/XXXX or hastebin.com/XXXX -> hastebin.com/raw/XXXX
  if (host === 'hastebin.com') {
    const parts = path.split('/').filter(Boolean);
    if (parts.length === 1 && parts[0] !== 'raw') {
      return `https://hastebin.com/raw/${parts[0]}`;
    }
    if (parts.length === 2 && parts[0] === 'share') {
      return `https://hastebin.com/raw/${parts[1]}`;
    }
  }

  // GitHub Gist: gist.github.com/user/id -> gist.github.com/user/id/raw
  if (host === 'gist.github.com') {
    const clean = path.replace(/\/+$/, '');
    const parts = clean.split('/').filter(Boolean);
    if (parts.length === 2) {
      return `https://gist.github.com/${parts[0]}/${parts[1]}/raw`;
    }
  }

  // GitHub file blob -> raw.githubusercontent.com
  if (host === 'github.com') {
    const m = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(path);
    if (m) {
      return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`;
    }
  }

  // GitLab blob -> raw
  if (host === 'gitlab.com' && path.includes('/-/blob/')) {
    return `${parsed.origin}${path.replace('/-/blob/', '/-/raw/')}${parsed.search}`;
  }

  // Dropbox share link -> direct download
  if (host === 'dropbox.com' || host === 'dl.dropboxusercontent.com') {
    const copy = new URL(parsed.toString());
    if (copy.searchParams.get('dl') !== '1') {
      copy.searchParams.set('dl', '1');
      return copy.toString();
    }
  }

  // Google Drive share link -> uc?export=download&id=...
  if (host === 'drive.google.com') {
    const m = /^\/file\/d\/([^/]+)/.exec(path);
    if (m) {
      return `https://drive.google.com/uc?export=download&id=${m[1]}`;
    }
  }

  return parsed.toString();
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('La URL ingresada no tiene un formato válido.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se admiten direcciones http:// o https://.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('No se permiten direcciones locales o internas.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('No se permiten direcciones IP privadas o reservadas.');
    }
  } else {
    try {
      const records = await dns.lookup(host, { all: true });
      if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
        throw new Error('El dominio resuelve a una dirección no pública.');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('dirección no pública')) throw err;
      throw new Error('No se pudo resolver el dominio de la lista IPTV.');
    }
  }

  return parsed;
}

function decodeBasicHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

function extractMetaRefreshUrl(html: string, baseUrl: string): string | null {
  const m = /<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'\s>]+)/i.exec(html);
  if (!m?.[1]) return null;
  try {
    return new URL(decodeBasicHtmlEntities(m[1]), baseUrl).toString();
  } catch {
    return null;
  }
}

function extractPlaylistFromHtml(html: string): string | null {
  const textareaMatches = Array.from(html.matchAll(/<textarea[^>]*>([\s\S]*?)<\/textarea>/gi));
  for (const m of textareaMatches) {
    const inner = decodeBasicHtmlEntities(m[1] || '').trim();
    if (/#EXTM3U|#EXTINF:|https?:\/\//i.test(inner)) {
      return inner;
    }
  }
  const preMatches = Array.from(html.matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/gi));
  for (const m of preMatches) {
    const inner = decodeBasicHtmlEntities((m[1] || '').replace(/<[^>]+>/g, '')).trim();
    if (/#EXTM3U|#EXTINF:|https?:\/\/[^\s]+\.(m3u8?|mp4|ts)/i.test(inner)) {
      return inner;
    }
  }
  return null;
}

async function readLimitedText(res: Response): Promise<string> {
  const contentLength = Number(res.headers.get('content-length') || 0);
  if (contentLength > MAX_BYTES) {
    throw new Error('La lista supera el límite máximo permitido de 5 MB.');
  }

  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    return text.slice(0, MAX_BYTES);
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > MAX_BYTES) {
        reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function handleIptvFetchRequest(params: unknown): Promise<IptvFetchResult> {
  const input = (params && typeof params === 'object' ? params : {}) as Record<string, unknown>;
  const mode = typeof input.mode === 'string' ? input.mode : 'url';
  const rawInputUrl = typeof input.url === 'string' ? input.url.trim() : '';
  const username = typeof input.username === 'string' ? input.username.trim() : '';
  const password = typeof input.password === 'string' ? input.password.trim() : '';

  if (!rawInputUrl) {
    return { status: 400, body: { error: 'Debes indicar la URL de la lista o del servidor proveedor.' } };
  }

  const rawUrl = ensureHttpScheme(rawInputUrl);
  let targetUrl = rawUrl;

  if (mode === 'provider') {
    if (!username || !password) {
      return {
        status: 400,
        body: { error: 'Para conectar por proveedor se requiere usuario y contraseña.' },
      };
    }
    let baseParsed: URL;
    try {
      baseParsed = await assertSafePublicUrl(rawUrl);
    } catch (err) {
      return {
        status: 400,
        body: { error: err instanceof Error ? err.message : 'URL inválida.' },
      };
    }
    if (!baseParsed.pathname.includes('get.php') && !baseParsed.searchParams.has('username')) {
      const cleanOrigin = `${baseParsed.origin}${baseParsed.pathname.replace(/\/+$/, '')}`;
      targetUrl = `${cleanOrigin}/get.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&type=m3u_plus&output=m3u8`;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let currentUrl = targetUrl;
    let hops = 0;

    while (hops <= MAX_REDIRECTS) {
      let safeParsed: URL;
      try {
        safeParsed = await assertSafePublicUrl(currentUrl);
      } catch (err) {
        return {
          status: 400,
          body: { error: err instanceof Error ? err.message : 'URL inválida.' },
        };
      }

      if (mode !== 'provider') {
        const normalized = normalizePasteOrRawUrl(safeParsed);
        if (normalized !== safeParsed.toString()) {
          currentUrl = normalized;
          safeParsed = await assertSafePublicUrl(currentUrl);
        }
      }

      const headers: Record<string, string> = {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: 'text/plain,application/x-mpegURL,application/vnd.apple.mpegurl,*/*;q=0.8',
      };
      if (mode === 'url' && username && password) {
        const token = Buffer.from(`${username}:${password}`).toString('base64');
        headers.Authorization = `Basic ${token}`;
      }

      const res = await fetch(safeParsed.toString(), {
        method: 'GET',
        headers,
        signal: controller.signal,
        redirect: 'manual',
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          return {
            status: 502,
            body: { error: `El servidor devolvió una redirección sin destino (HTTP ${res.status}).` },
          };
        }
        currentUrl = new URL(location, safeParsed.toString()).toString();
        hops += 1;
        continue;
      }

      if (!res.ok) {
        return {
          status: 502,
          body: {
            error: `El servidor respondió con estado HTTP ${res.status}. Verificá que el enlace o paste siga activo y público.`,
          },
        };
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      let content = await readLimitedText(res);

      if (!content.trim()) {
        return {
          status: 422,
          body: { error: 'La lista descargada está vacía.' },
        };
      }

      const looksLikeHtml =
        contentType.includes('text/html') || /^\s*(<!doctype|<html)/i.test(content);

      if (looksLikeHtml) {
        const metaTarget = extractMetaRefreshUrl(content, safeParsed.toString());
        if (metaTarget && hops < MAX_REDIRECTS) {
          currentUrl = metaTarget;
          hops += 1;
          continue;
        }
        const extracted = extractPlaylistFromHtml(content);
        if (extracted) {
          content = extracted;
        } else {
          return {
            status: 422,
            body: {
              error:
                'El enlace devolvió una página web en lugar de texto M3U. Si usás Pastebin o un acortador, asegurate de que el paste sea público o probá copiar el enlace "raw".',
            },
          };
        }
      }

      return {
        status: 200,
        body: {
          content,
          resolvedUrl: safeParsed.toString(),
        },
      };
    }

    return {
      status: 502,
      body: { error: 'El enlace tiene demasiadas redirecciones seguidas.' },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      status: isAbort ? 504 : 502,
      body: {
        error: isAbort
          ? 'Tiempo de espera agotado al descargar la lista IPTV.'
          : err instanceof Error
          ? err.message
          : 'No se pudo descargar la lista IPTV.',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeHeaderUrl(candidate: string | null | undefined): string | null {
  if (!candidate) return null;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 1000 || /[\r\n]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return null;
    }
    if (net.isIP(host) && isPrivateOrReservedIp(host)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function buildProxiedStreamUrl(targetAbsoluteUrl: string, safeReferer: string | null): string {
  const refPart = safeReferer ? `&ref=${encodeURIComponent(safeReferer)}` : '';
  return `/api/iptv/stream?url=${encodeURIComponent(targetAbsoluteUrl)}${refPart}`;
}

function rewriteHlsPlaylist(
  playlistText: string,
  baseUrl: string,
  safeReferer: string | null
): string {
  const resolveAndProxy = (rawUri: string): string => {
    const trimmed = rawUri.trim();
    if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('skd:')) {
      return rawUri;
    }
    try {
      const abs = new URL(trimmed, baseUrl);
      if (abs.protocol !== 'http:' && abs.protocol !== 'https:') {
        return rawUri;
      }
      return buildProxiedStreamUrl(abs.toString(), safeReferer);
    } catch {
      return rawUri;
    }
  };

  return playlistText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        // Rewrite URI="..." or URI=... attributes inside HLS tags (#EXT-X-KEY, #EXT-X-MAP, #EXT-X-MEDIA, etc.)
        return line.replace(/URI="([^"]+)"/gi, (_m, uriVal: string) => {
          return `URI="${resolveAndProxy(uriVal)}"`;
        });
      }
      return resolveAndProxy(trimmed);
    })
    .join('\n');
}

function getSafeMediaContentType(upstreamType: string): string {
  const base = upstreamType.split(';')[0].trim().toLowerCase();
  if (
    base.startsWith('video/') ||
    base.startsWith('audio/') ||
    base === 'application/octet-stream' ||
    base === 'binary/octet-stream' ||
    base === 'application/mp4' ||
    base === 'application/dash+xml'
  ) {
    return upstreamType;
  }
  return 'application/octet-stream';
}

export async function handleIptvStreamProxyRequest(
  req: Request,
  res: ExpressResponse
): Promise<void> {
  const rawInputUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const explicitRef = typeof req.query.ref === 'string' ? req.query.ref.trim() : '';

  if (!rawInputUrl || rawInputUrl.length > 3000) {
    res.status(400).json({ error: 'Debes indicar una URL de transmisión válida.' });
    return;
  }

  const targetUrl = ensureHttpScheme(rawInputUrl);
  const controller = new AbortController();
  const headerTimer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  const onClientClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  req.on('close', onClientClose);

  try {
    let currentUrl = targetUrl;
    let hops = 0;
    let safeReferer = sanitizeHeaderUrl(explicitRef);

    while (hops <= MAX_REDIRECTS) {
      let safeParsed: URL;
      try {
        safeParsed = await assertSafePublicUrl(currentUrl);
      } catch (err) {
        clearTimeout(headerTimer);
        res.status(400).json({ error: err instanceof Error ? err.message : 'URL inválida.' });
        return;
      }

      if (!safeReferer) {
        safeReferer = sanitizeHeaderUrl(safeParsed.searchParams.get('ref'));
      }

      const headers: Record<string, string> = {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: '*/*',
      };
      if (safeReferer) {
        headers.Referer = safeReferer;
        headers.Origin = new URL(safeReferer).origin;
      }
      const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
      if (rangeHeader && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(rangeHeader)) {
        headers.Range = rangeHeader;
      }

      const upstreamRes = await fetch(safeParsed.toString(), {
        method: 'GET',
        headers,
        signal: controller.signal,
        redirect: 'manual',
      });

      if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
        const location = upstreamRes.headers.get('location');
        if (!location) {
          clearTimeout(headerTimer);
          res.status(502).json({
            error: `El servidor devolvió una redirección sin destino (HTTP ${upstreamRes.status}).`,
          });
          return;
        }
        currentUrl = new URL(location, safeParsed.toString()).toString();
        hops += 1;
        continue;
      }

      clearTimeout(headerTimer);

      if (!upstreamRes.ok) {
        const statusCode =
          upstreamRes.status >= 400 && upstreamRes.status < 500 ? upstreamRes.status : 502;
        res.status(statusCode).json({
          error: `El servidor de origen respondió HTTP ${upstreamRes.status}.`,
          upstreamStatus: upstreamRes.status,
        });
        return;
      }

      const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      if (
        contentType.includes('text/html') ||
        contentType.includes('xhtml') ||
        contentType.includes('svg') ||
        contentType.includes('javascript') ||
        contentType.includes('ecmascript')
      ) {
        res.status(422).json({
          error: 'La URL devolvió una página web en lugar de un flujo de video.',
        });
        return;
      }

      const lowerPath = safeParsed.pathname.toLowerCase();
      const isLikelyPlaylist =
        contentType.includes('mpegurl') ||
        contentType.includes('m3u') ||
        contentType.startsWith('text/plain') ||
        ((lowerPath.endsWith('.m3u8') || lowerPath.endsWith('.m3u')) &&
          !contentType.startsWith('video/') &&
          !contentType.startsWith('audio/mp4'));

      if (isLikelyPlaylist) {
        const text = await readLimitedText(upstreamRes);
        if (/^\s*(<!doctype|<html|<svg|<script)/i.test(text)) {
          res.status(422).json({
            error: 'La URL devolvió contenido web no válido para reproducción.',
          });
          return;
        }
        if (/#EXTM3U|#EXTINF:|#EXT-X-/i.test(text)) {
          const rewritten = rewriteHlsPlaylist(text, safeParsed.toString(), safeReferer);
          res.status(200);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'no-store');
          res.send(rewritten);
          return;
        }
        if (contentType.startsWith('text/plain')) {
          res.status(422).json({
            error: 'El enlace de texto recibido no es un manifiesto HLS válido.',
          });
          return;
        }
      }

      res.status(upstreamRes.status);
      res.setHeader('Content-Type', getSafeMediaContentType(contentType));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');

      const acceptRanges = upstreamRes.headers.get('accept-ranges');
      const contentRange = upstreamRes.headers.get('content-range');
      const contentLength = upstreamRes.headers.get('content-length');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      if (contentRange) res.setHeader('Content-Range', contentRange);
      if (contentLength) res.setHeader('Content-Length', contentLength);

      if (!upstreamRes.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstreamRes.body as unknown as NodeWebReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).json({ error: 'Se interrumpió la lectura del flujo multimedia.' });
        } else if (!res.writableEnded) {
          res.end();
        }
      });
      nodeStream.pipe(res);
      return;
    }

    clearTimeout(headerTimer);
    res.status(502).json({ error: 'El enlace de transmisión tiene demasiadas redirecciones.' });
  } catch (err) {
    clearTimeout(headerTimer);
    if (res.headersSent) {
      if (!res.writableEnded) res.end();
      return;
    }
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 502).json({
      error: isAbort
        ? 'Tiempo de espera agotado al conectar con la transmisión.'
        : err instanceof Error
        ? err.message
        : 'No se pudo conectar con la transmisión.',
    });
  } finally {
    req.off('close', onClientClose);
  }
}

