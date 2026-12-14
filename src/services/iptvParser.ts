import type { FamilyIptvChannel } from '../types';

export type ParsedIptvChannel = Omit<FamilyIptvChannel, 'id' | 'familyId' | 'listId' | 'createdByUid'>;

export interface ParsedM3uSummary {
  channels: ParsedIptvChannel[];
  counts: {
    live_tv: number;
    movie: number;
    series: number;
    sports: number;
    news: number;
    kids: number;
    music: number;
    documentary: number;
    other: number;
  };
  totalFound: number;
}

export interface ParseM3uOptions {
  fallbackTitle?: string;
  sourceUrl?: string;
}

function clampStr(val: string | undefined, max: number): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, max);
}

function clampUrl(val: string | undefined, max: number): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > max) return undefined;
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  return trimmed;
}

function cleanStreamUrl(raw: string): string {
  return raw.trim().replace(/&amp;/gi, '&');
}

function isSupportedStreamUrl(url: string): boolean {
  return (
    url.length > 0 &&
    url.length <= 2000 &&
    /^(https?:|rtmp:|rtsp:)\/\//i.test(url)
  );
}

function inferTitleFromUrl(streamUrl: string, fallbackIndex: number): string {
  try {
    const parsed = new URL(streamUrl);
    const refParam = parsed.searchParams.get('ref');
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1] || parsed.hostname;
    const withoutExt = decodeURIComponent(last).replace(/\.(m3u8?|mp4|mkv|avi|ts)$/i, '');
    const cleaned = withoutExt.replace(/[_-]+/g, ' ').trim();
    const looksOpaque =
      !cleaned ||
      cleaned.toLowerCase() === 'index' ||
      cleaned.toLowerCase() === 'playlist' ||
      cleaned.toLowerCase() === 'master' ||
      /^\d+$/.test(cleaned) ||
      /^[0-9a-f]{12,}$/i.test(cleaned);
    if (!looksOpaque) {
      return cleaned.slice(0, 140);
    }
    if (refParam) {
      try {
        const refHost = new URL(refParam).hostname.replace(/^www\./, '');
        if (refHost) return refHost.slice(0, 140);
      } catch {
        // ignore invalid ref URL
      }
    }
    if (segments.length >= 2) {
      const parent = decodeURIComponent(segments[segments.length - 2]).replace(/[_-]+/g, ' ').trim();
      if (parent && !/^\d+$/.test(parent) && !/^[0-9a-f]{12,}$/i.test(parent)) {
        return parent.slice(0, 140);
      }
    }
    return parsed.hostname.slice(0, 140) || `Canal #${fallbackIndex}`;
  } catch {
    return `Canal #${fallbackIndex}`;
  }
}

function extractInlineNameAndUrl(line: string): { inlineName?: string; streamUrl: string } | null {
  const cleanedLine = cleanStreamUrl(line);
  if (isSupportedStreamUrl(cleanedLine) && !/\s/.test(cleanedLine)) {
    return { streamUrl: cleanedLine };
  }

  // Support "Channel Name, http://...", "Channel Name | http://...", "Channel Name - http://...", "Channel Name\thttp://..."
  const match = /^(.*?)(?:\s*[,|\t]\s*|\s+-\s+|\s+)(https?:\/\/\S+|rtmp:\/\/\S+|rtsp:\/\/\S+)$/i.exec(
    cleanedLine
  );
  if (match && isSupportedStreamUrl(match[2])) {
    const candidateName = match[1].replace(/[:\-|,\s]+$/, '').trim();
    return {
      inlineName: candidateName || undefined,
      streamUrl: match[2],
    };
  }
  return null;
}

function detectCategory(
  name: string,
  groupTitle: string,
  streamUrl: string
): FamilyIptvChannel['category'] {
  const g = groupTitle.toLowerCase();
  const n = name.toLowerCase();
  const u = streamUrl.toLowerCase();

  // Series detection (VOD series, episodes, seasons)
  const hasEpisodePattern = /\b(s\d{1,2}\s*e\d{1,2}|t\d{1,2}\s*e\d{1,2}|temporada|cap[ií]tulo|episodio)\b/i.test(name);
  if (
    u.includes('/series/') ||
    g.includes('serie') ||
    g.includes('novela') ||
    g.includes('telenovela') ||
    g.includes('temporada') ||
    hasEpisodePattern
  ) {
    return 'series';
  }

  // VOD Movie detection
  const isVodFile = /\.(mp4|mkv|avi|mov|wmv)(\?|$)/i.test(u);
  const isVodPath = u.includes('/movie/') || u.includes('/movies/') || u.includes('/vod/');
  if (
    isVodPath ||
    isVodFile ||
    g.includes('pelic') ||
    g.includes('pelíc') ||
    g.includes('movie') ||
    g.includes('vod') ||
    g.includes('estreno') ||
    (g.includes('cine') && !g.includes('tv'))
  ) {
    return 'movie';
  }

  // Sports
  if (
    g.includes('sport') ||
    g.includes('deport') ||
    g.includes('fútbol') ||
    g.includes('futbol') ||
    n.includes('espn') ||
    n.includes('tyc sports') ||
    n.includes('fox sports') ||
    n.includes('tnt sports') ||
    n.includes('dsports') ||
    n.includes('directv sports') ||
    n.includes('bein') ||
    n.includes('dazn')
  ) {
    return 'sports';
  }

  // News
  if (
    g.includes('news') ||
    g.includes('noticia') ||
    g.includes('informativ') ||
    n === 'tn' ||
    n.startsWith('tn ') ||
    n.includes('todo noticias') ||
    n.includes('c5n') ||
    n.includes('ln+') ||
    n.includes('la nacion') ||
    n.includes('crónica') ||
    n.includes('cronica tv') ||
    n.includes('a24') ||
    n.includes('cnn') ||
    n.includes('bbc news') ||
    n.includes('euronews') ||
    n.includes('dw ')
  ) {
    return 'news';
  }

  // Kids / Animation
  if (
    g.includes('infantil') ||
    g.includes('kids') ||
    g.includes('niñ') ||
    g.includes('dibujos') ||
    g.includes('anime') ||
    n.includes('cartoon network') ||
    n.includes('discovery kids') ||
    n.includes('disney channel') ||
    n.includes('disney jr') ||
    n.includes('nickelodeon') ||
    n.includes('nick jr') ||
    n.includes('pakapaka') ||
    n.includes('paka paka') ||
    n.includes('tooncast')
  ) {
    return 'kids';
  }

  // Music
  if (
    g.includes('music') ||
    g.includes('música') ||
    g.includes('musica') ||
    g.includes('radio') ||
    n.includes('mtv') ||
    n.includes('vh1') ||
    n.includes('quiero música') ||
    n.includes('cm tv') ||
    n.includes('htv')
  ) {
    return 'music';
  }

  // Documentary / Culture
  if (
    g.includes('documental') ||
    g.includes('cultura') ||
    g.includes('ciencia') ||
    g.includes('historia') ||
    g.includes('naturaleza') ||
    n.includes('discovery') ||
    n.includes('natgeo') ||
    n.includes('national geographic') ||
    n.includes('history') ||
    n.includes('animal planet') ||
    n.includes('encuentro')
  ) {
    return 'documentary';
  }

  return 'live_tv';
}

export function parseM3uPlaylist(content: string, options?: ParseM3uOptions): ParsedM3uSummary {
  const normalizedContent = content.replace(/^\uFEFF/, '');
  const lines = normalizedContent.split(/\r?\n/);
  const channels: ParsedIptvChannel[] = [];
  const counts = {
    live_tv: 0,
    movie: 0,
    series: 0,
    sports: 0,
    news: 0,
    kids: 0,
    music: 0,
    documentary: 0,
    other: 0,
  };

  let currentTitle = '';
  let currentLogo = '';
  let currentGroup = '';
  let currentTvgId = '';
  let currentTvgName = '';
  let seenAnyExtInf = false;
  let seenHlsStreamInf = false;
  let seenHlsMediaTag = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      seenHlsStreamInf = true;
      continue;
    }

    if (
      line.startsWith('#EXT-X-TARGETDURATION:') ||
      line.startsWith('#EXT-X-MEDIA-SEQUENCE:') ||
      line.startsWith('#EXT-X-PLAYLIST-TYPE:') ||
      line.startsWith('#EXT-X-KEY:') ||
      line.startsWith('#EXT-X-MAP:') ||
      line === '#EXT-X-ENDLIST'
    ) {
      seenHlsMediaTag = true;
      continue;
    }

    if (line.startsWith('#EXTINF:')) {
      seenAnyExtInf = true;
      // Split header attributes and display title carefully (commas may appear inside quotes)
      let commaIdx = -1;
      let inQuotes = false;
      for (let c = 8; c < line.length; c++) {
        const ch = line[c];
        if (ch === '"') inQuotes = !inQuotes;
        else if (ch === ',' && !inQuotes) {
          commaIdx = c;
          break;
        }
      }

      if (commaIdx !== -1) {
        currentTitle = line.slice(commaIdx + 1).trim();
      } else {
        currentTitle = '';
      }

      const attrStr = line.slice(8, commaIdx !== -1 ? commaIdx : undefined);
      const getAttr = (attrName: string): string => {
        const quoted = new RegExp(`${attrName}="([^"]*)"`, 'i').exec(attrStr);
        if (quoted && quoted[1]) return quoted[1].trim();
        const unquoted = new RegExp(`${attrName}=([^\\s,]+)`, 'i').exec(attrStr);
        return unquoted && unquoted[1] ? unquoted[1].replace(/["']/g, '').trim() : '';
      };

      currentLogo = getAttr('tvg-logo');
      currentGroup = getAttr('group-title') || currentGroup || 'General';
      currentTvgId = getAttr('tvg-id');
      currentTvgName = getAttr('tvg-name');
    } else if (line.startsWith('#EXTGRP:')) {
      const grp = line.slice(8).trim();
      if (grp) currentGroup = grp;
    } else if (!line.startsWith('#')) {
      const extracted = extractInlineNameAndUrl(line);
      if (extracted) {
        const { inlineName, streamUrl } = extracted;
        const rawName =
          currentTitle ||
          currentTvgName ||
          inlineName ||
          inferTitleFromUrl(streamUrl, channels.length + 1);
        const name = clampStr(rawName, 140) || `Canal #${channels.length + 1}`;
        const groupTitle = clampStr(currentGroup, 80) || 'General';
        const category = detectCategory(name, groupTitle, streamUrl);
        counts[category]++;

        channels.push({
          name,
          streamUrl,
          logoUrl: clampUrl(currentLogo, 800),
          groupTitle,
          category,
          tvgId: clampStr(currentTvgId, 80),
          tvgName: clampStr(currentTvgName, 100),
          isFavorite: false,
        });
      }
      currentTitle = '';
      currentLogo = '';
      currentGroup = '';
      currentTvgId = '';
      currentTvgName = '';
    }
  }

  // If the link pointed directly to a single-stream HLS master or media playlist (.m3u8)
  if (
    channels.length === 0 &&
    (seenHlsStreamInf || seenHlsMediaTag) &&
    options?.sourceUrl &&
    isSupportedStreamUrl(options.sourceUrl)
  ) {
    const fallbackName =
      clampStr(options.fallbackTitle, 140) || inferTitleFromUrl(options.sourceUrl, 1);
    const category = detectCategory(fallbackName, 'Stream directo', options.sourceUrl);
    counts[category]++;
    channels.push({
      name: fallbackName,
      streamUrl: options.sourceUrl.slice(0, 2000),
      groupTitle: 'Stream directo',
      category,
      isFavorite: false,
    });
  }

  if (channels.length === 0) {
    throw new Error(
      seenAnyExtInf
        ? 'Se detectó formato M3U pero no se encontraron enlaces de reproducción válidos.'
        : 'El archivo o enlace no contiene canales ni enlaces IPTV válidos (M3U, M3U8, Pastebin o lista de URLs).'
    );
  }

  return {
    channels,
    counts,
    totalFound: channels.length,
  };
}

export async function fetchM3uPlaylistFromServer(params: {
  mode: 'url' | 'provider';
  url: string;
  username?: string;
  password?: string;
}): Promise<{ content: string; resolvedUrl: string }> {
  const res = await fetch('/api/iptv/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as {
    content?: string;
    resolvedUrl?: string;
    error?: string;
  };
  if (!res.ok || typeof data.content !== 'string') {
    throw new Error(data.error || 'No se pudo descargar la lista IPTV desde esa dirección.');
  }
  return {
    content: data.content,
    resolvedUrl: data.resolvedUrl || params.url,
  };
}
