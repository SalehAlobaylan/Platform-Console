/**
 * Client-side parsers for YouTube channel seed imports:
 *  - Raw `youtubei/v1` JSON (Home, Subscriptions, Podcasts, Trending, Search)
 *  - Compact `{ channels: [...] }` JSON (from our 1-click browser snippet)
 *  - Google Takeout `subscriptions.csv`
 *  - Podcast / YouTube `.opml` files
 *
 * Parsing in the browser avoids uploading 1–5 MB raw InnerTube blobs across
 * Console → CMS → Aggregation → Enrichment and gives instant channel preview +
 * selective import before any backend enrichment runs.
 */

export interface ParsedYouTubeChannel {
    channel_id: string;
    title: string | null;
    handle: string | null;
    is_podcast: boolean;
    episode_count: number;
    subscribers: number;
    mention_count: number;
}

const UC_EXACT = /^UC[0-9A-Za-z_-]{22}$/;
const UC_ANY = /UC[0-9A-Za-z_-]{22}/;
const EP_RE = /(\d[\d,]*)\s*(?:حلقة|حلقات|episodes?)/i;

function isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function findAll(obj: unknown, key: string, out: unknown[], depth = 0): void {
    if (depth > 22 || obj === null || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
        for (const item of obj) findAll(item, key, out, depth + 1);
        return;
    }
    const rec = obj as Record<string, unknown>;
    for (const [k, v] of Object.entries(rec)) {
        if (k === key) {
            out.push(v);
        } else {
            findAll(v, key, out, depth + 1);
        }
    }
}

function findFirst(obj: unknown, key: string, depth = 0): unknown {
    if (depth > 22 || obj === null || typeof obj !== 'object') return undefined;
    if (Array.isArray(obj)) {
        for (const item of obj) {
            const hit = findFirst(item, key, depth + 1);
            if (hit !== undefined) return hit;
        }
        return undefined;
    }
    const rec = obj as Record<string, unknown>;
    for (const [k, v] of Object.entries(rec)) {
        if (k === key) return v;
        const hit = findFirst(v, key, depth + 1);
        if (hit !== undefined) return hit;
    }
    return undefined;
}

function channelIdIn(node: unknown): { channelId: string | null; handle: string | null } {
    const endpoints: unknown[] = [];
    findAll(node, 'browseEndpoint', endpoints);
    for (const ep of endpoints) {
        if (!isRecord(ep)) continue;
        const bid = typeof ep.browseId === 'string' ? ep.browseId : '';
        if (UC_EXACT.test(bid)) {
            const cbu = typeof ep.canonicalBaseUrl === 'string' ? ep.canonicalBaseUrl : '';
            const handle = cbu.startsWith('/@') ? cbu.slice(1) : null;
            return { channelId: bid, handle };
        }
    }
    return { channelId: null, handle: null };
}

function channelTitleForLockup(lv: Record<string, unknown>, cid: string): string | null {
    const rowsets: unknown[] = [];
    findAll(lv, 'metadataRows', rowsets);
    for (const rowset of rowsets) {
        if (!Array.isArray(rowset)) continue;
        for (const row of rowset) {
            if (!isRecord(row) || !Array.isArray(row.metadataParts)) continue;
            for (const part of row.metadataParts) {
                if (!isRecord(part) || !isRecord(part.text)) continue;
                const content = typeof part.text.content === 'string' ? part.text.content.trim() : '';
                if (!content) continue;
                const runs = Array.isArray(part.text.commandRuns) ? part.text.commandRuns : [];
                for (const run of runs) {
                    if (!isRecord(run) || !isRecord(run.onTap)) continue;
                    const cmd = isRecord(run.onTap.innertubeCommand) ? run.onTap.innertubeCommand : null;
                    const be = cmd && isRecord(cmd.browseEndpoint) ? cmd.browseEndpoint : null;
                    if (be && be.browseId === cid) return content;
                }
            }
        }
    }
    const a11y = findFirst(lv, 'a11yLabel');
    if (typeof a11y === 'string') {
        const m = a11y.match(/["“](.+?)["”]/);
        if (m?.[1]) return m[1].trim();
    }
    return null;
}

function episodeCountForLockup(lv: Record<string, unknown>): number {
    const badges: unknown[] = [];
    findAll(lv, 'thumbnailBadgeViewModel', badges);
    for (const badge of badges) {
        if (!isRecord(badge) || typeof badge.text !== 'string') continue;
        const m = badge.text.match(EP_RE);
        if (m?.[1]) {
            const n = Number(m[1].replace(/,/g, ''));
            if (Number.isFinite(n)) return n;
        }
    }
    return 0;
}

function videoOwner(vr: Record<string, unknown>): { channelId: string | null; handle: string | null; name: string | null } {
    const by = (isRecord(vr.ownerText) ? vr.ownerText : null)
        ?? (isRecord(vr.longBylineText) ? vr.longBylineText : null)
        ?? (isRecord(vr.shortBylineText) ? vr.shortBylineText : null);
    if (!by || !Array.isArray(by.runs)) return { channelId: null, handle: null, name: null };
    for (const run of by.runs) {
        if (!isRecord(run)) continue;
        const nav = isRecord(run.navigationEndpoint) ? run.navigationEndpoint : null;
        const be = nav && isRecord(nav.browseEndpoint) ? nav.browseEndpoint : null;
        const bid = be && typeof be.browseId === 'string' ? be.browseId : '';
        if (UC_EXACT.test(bid)) {
            const cbu = be && typeof be.canonicalBaseUrl === 'string' ? be.canonicalBaseUrl : '';
            const handle = cbu.startsWith('/@') ? cbu.slice(1) : null;
            const name = typeof run.text === 'string' ? run.text.trim() || null : null;
            return { channelId: bid, handle, name };
        }
    }
    return { channelId: null, handle: null, name: null };
}

function upsertChannel(
    map: Map<string, ParsedYouTubeChannel>,
    next: Partial<ParsedYouTubeChannel> & { channel_id: string },
): void {
    const cid = next.channel_id.trim();
    if (!UC_EXACT.test(cid)) return;
    const existing = map.get(cid);
    const inc = Math.max(1, next.mention_count ?? 1);
    if (existing) {
        existing.mention_count += inc;
        if (next.is_podcast) existing.is_podcast = true;
        if (next.episode_count && !existing.episode_count) existing.episode_count = next.episode_count;
        if (next.subscribers && !existing.subscribers) existing.subscribers = next.subscribers;
        if (next.title && !existing.title) existing.title = next.title.trim();
        if (next.handle && !existing.handle) existing.handle = next.handle.trim();
        return;
    }
    map.set(cid, {
        channel_id: cid,
        title: next.title?.trim() || null,
        handle: next.handle?.trim() || null,
        is_podcast: Boolean(next.is_podcast),
        episode_count: next.episode_count ?? 0,
        subscribers: next.subscribers ?? 0,
        mention_count: inc,
    });
}

function sortChannels(channels: ParsedYouTubeChannel[]): ParsedYouTubeChannel[] {
    return [...channels].sort((a, b) => {
        if (a.is_podcast !== b.is_podcast) return a.is_podcast ? -1 : 1;
        if (b.mention_count !== a.mention_count) return b.mention_count - a.mention_count;
        return (a.title ?? a.channel_id).localeCompare(b.title ?? b.channel_id);
    });
}

/**
 * Parse either a compact `{ channels: [...] }` / `[...]` array or a full
 * `youtubei/v1` response object into distinct channels.
 */
export function parseYouTubeJsonPayload(raw: unknown): ParsedYouTubeChannel[] {
    const out = new Map<string, ParsedYouTubeChannel>();

    // 1. Compact format (from our 1-click snippet or Live Browse).
    const compactList = Array.isArray(raw)
        ? raw
        : isRecord(raw) && Array.isArray(raw.channels)
            ? raw.channels
            : null;
    if (compactList) {
        for (const item of compactList) {
            if (!isRecord(item)) continue;
            const cid = String(item.channel_id ?? item.channelId ?? '').trim();
            if (!UC_EXACT.test(cid)) continue;
            upsertChannel(out, {
                channel_id: cid,
                title: typeof item.title === 'string' ? item.title : null,
                handle: typeof item.handle === 'string' ? item.handle : null,
                is_podcast: Boolean(item.is_podcast ?? item.isPodcast),
                episode_count: Number(item.episode_count ?? item.episodeCount ?? 0) || 0,
                subscribers: Number(item.subscribers ?? 0) || 0,
                mention_count: Number(item.mention_count ?? item.mentionCount ?? 1) || 1,
            });
        }
        if (out.size > 0) return sortChannels(Array.from(out.values()));
    }

    if (!isRecord(raw)) return [];

    // 2. InnerTube lockupViewModels (Home, Podcasts, Watch-next, Subscriptions).
    const lockups: unknown[] = [];
    findAll(raw, 'lockupViewModel', lockups);
    for (const lv of lockups) {
        if (!isRecord(lv)) continue;
        const isPodcast = lv.contentType === 'LOCKUP_CONTENT_TYPE_PODCAST';
        const { channelId, handle } = channelIdIn(lv);
        if (!channelId) continue;
        upsertChannel(out, {
            channel_id: channelId,
            title: channelTitleForLockup(lv, channelId),
            handle,
            is_podcast: isPodcast,
            episode_count: isPodcast ? episodeCountForLockup(lv) : 0,
            mention_count: 1,
        });
    }

    // 3. Plain channelRenderers.
    const crs: unknown[] = [];
    findAll(raw, 'channelRenderer', crs);
    for (const cr of crs) {
        if (!isRecord(cr) || typeof cr.channelId !== 'string') continue;
        const titleObj = isRecord(cr.title) ? cr.title : null;
        const title = titleObj && typeof titleObj.simpleText === 'string' ? titleObj.simpleText : null;
        upsertChannel(out, { channel_id: cr.channelId, title, mention_count: 1 });
    }

    // 4. Video / playlist / grid / compact video renderers.
    for (const key of ['videoRenderer', 'playlistVideoRenderer', 'gridVideoRenderer', 'compactVideoRenderer']) {
        const vrs: unknown[] = [];
        findAll(raw, key, vrs);
        for (const vr of vrs) {
            if (!isRecord(vr)) continue;
            const { channelId, handle, name } = videoOwner(vr);
            if (!channelId) continue;
            upsertChannel(out, { channel_id: channelId, title: name, handle, mention_count: 1 });
        }
    }

    // 5. Fallback: any browseEndpoint carrying a UC... channel id (future-proof).
    if (out.size === 0) {
        const endpoints: unknown[] = [];
        findAll(raw, 'browseEndpoint', endpoints);
        for (const ep of endpoints) {
            if (!isRecord(ep) || typeof ep.browseId !== 'string') continue;
            if (!UC_EXACT.test(ep.browseId)) continue;
            const cbu = typeof ep.canonicalBaseUrl === 'string' ? ep.canonicalBaseUrl : '';
            const handle = cbu.startsWith('/@') ? cbu.slice(1) : null;
            upsertChannel(out, { channel_id: ep.browseId, handle, mention_count: 1 });
        }
    }

    return sortChannels(Array.from(out.values()));
}

function splitCsvRow(line: string): string[] {
    const cols: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                cur += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            cols.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    cols.push(cur.trim());
    return cols;
}

/**
 * Parse Google Takeout `subscriptions.csv` (`Channel Id,Channel Url,Channel Title`).
 */
export function parseYouTubeTakeoutCsv(csvText: string): ParsedYouTubeChannel[] {
    const cleaned = csvText.replace(/^\uFEFF/, '');
    const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = new Map<string, ParsedYouTubeChannel>();
    for (let i = 0; i < lines.length; i++) {
        const cols = splitCsvRow(lines[i]);
        if (cols.length === 0) continue;
        const cidCol = cols.find((c) => UC_ANY.test(c));
        if (!cidCol) continue;
        const m = cidCol.match(UC_ANY);
        if (!m) continue;
        const title = cols.length >= 3 ? cols[2] : cols.length === 2 && !cols[1].includes('youtube.com') ? cols[1] : null;
        upsertChannel(out, { channel_id: m[0], title, mention_count: 1 });
    }
    return sortChannels(Array.from(out.values()));
}

/**
 * Parse a YouTube or podcast `.opml` file for YouTube channel feeds (`channel_id=UC...`).
 */
export function parseYouTubeOpml(xmlText: string): ParsedYouTubeChannel[] {
    const out = new Map<string, ParsedYouTubeChannel>();
    const outlineRe = /<outline\b([^>]+?)\/?>/gi;
    let match: RegExpExecArray | null;
    while ((match = outlineRe.exec(xmlText)) !== null) {
        const attrs = match[1];
        const cidMatch = attrs.match(UC_ANY);
        if (!cidMatch) continue;
        const titleMatch = attrs.match(/\b(?:title|text)="([^"]+)"/i);
        upsertChannel(out, {
            channel_id: cidMatch[0],
            title: titleMatch?.[1] ?? null,
            mention_count: 1,
        });
    }
    return sortChannels(Array.from(out.values()));
}

/**
 * Auto-detect file/text format (JSON, Google Takeout CSV, or OPML) and extract channels.
 */
export function parseYouTubeSeedText(
    text: string,
    fileName?: string,
): { format: 'json' | 'csv' | 'opml'; channels: ParsedYouTubeChannel[] } {
    const trimmed = text.trim();
    const lower = (fileName ?? '').toLowerCase();
    if (lower.endsWith('.opml') || lower.endsWith('.xml') || trimmed.startsWith('<opml') || trimmed.startsWith('<?xml')) {
        return { format: 'opml', channels: parseYouTubeOpml(trimmed) };
    }
    if (lower.endsWith('.csv') || (!trimmed.startsWith('{') && !trimmed.startsWith('[') && trimmed.includes(','))) {
        const csvChans = parseYouTubeTakeoutCsv(trimmed);
        if (csvChans.length > 0) return { format: 'csv', channels: csvChans };
    }
    const parsed = JSON.parse(trimmed);
    return { format: 'json', channels: parseYouTubeJsonPayload(parsed) };
}

/**
 * 1-click browser console snippet: run on YouTube Home, Subscriptions, Podcasts,
 * or Trending to copy a tiny ~3 KB JSON payload of all visible channels straight
 * to your clipboard (no DevTools Network digging, no 2 MB paste).
 */
export const YOUTUBE_EXTRACTOR_SNIPPET = `(()=>{const m=new Map(),uc=/^UC[\\w-]{22}$/;const add=(id,t,h,p)=>{if(!uc.test(id))return;const e=m.get(id);if(e){e.mention_count++;if(p)e.is_podcast=true;if(t&&!e.title)e.title=t;if(h&&!e.handle)e.handle=h;}else m.set(id,{channel_id:id,title:t||null,handle:h||null,is_podcast:!!p,mention_count:1});};const walk=(o,d=0)=>{if(!o||typeof o!=='object'||d>20)return;if(Array.isArray(o))return o.forEach(x=>walk(x,d+1));if(o.browseEndpoint&&uc.test(o.browseEndpoint.browseId||'')){const h=(o.browseEndpoint.canonicalBaseUrl||'').startsWith('/@')?o.browseEndpoint.canonicalBaseUrl.slice(1):null;add(o.browseEndpoint.browseId,o.text||o.simpleText||null,h,false);}if(o.channelRenderer&&uc.test(o.channelRenderer.channelId||''))add(o.channelRenderer.channelId,o.channelRenderer.title?.simpleText,null,false);Object.values(o).forEach(v=>walk(v,d+1));};walk(window.ytInitialData);document.querySelectorAll('a[href*="/channel/UC"]').forEach(a=>{const x=a.href.match(/UC[\\w-]{22}/);if(x)add(x[0],a.textContent?.trim(),null,false);});const out=JSON.stringify({channels:[...m.values()]});copy?copy(out):navigator.clipboard.writeText(out);console.log('Copied '+m.size+' YouTube channels — paste into Wahb Import!');})();`;
