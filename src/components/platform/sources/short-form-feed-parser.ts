import type {
    ImportedShortFormCreatorInput,
    ImportedShortFormPostSample,
    ShortFormSuggestedEdgeInput,
} from '@/lib/api/cms/short-form-radar';

export interface ParsedShortFormCreator extends ImportedShortFormCreatorInput {
    key: string;
    profileUrl: string;
    sourceHint: string;
    bio?: string | null;
    verified?: boolean;
    suggestedBy?: string | null;
}

export interface ShortFormParseSummary {
    creators: ParsedShortFormCreator[];
    detectedFormat: string;
    suggestedEdges: ShortFormSuggestedEdgeInput[];
}

const IG_RESERVED = new Set([
    'reel',
    'reels',
    'p',
    'explore',
    'tv',
    'stories',
    'accounts',
    'direct',
    'about',
    'legal',
    'developer',
    'privacy',
    'terms',
    'tags',
    'locations',
    'audio',
]);

function normalizeHandle(raw: string): string {
    return raw
        .trim()
        .replace(/^@+/, '')
        .replace(/\/.*$/, '')
        .toLowerCase();
}

function isValidHandle(h: string): boolean {
    return /^[a-z0-9._]{2,30}$/.test(h);
}

function isNoiseDisplayName(raw: string | null | undefined): boolean {
    const s = (raw ?? '').trim();
    if (!s || s.length <= 1) return true;
    // Filter out TikTok/IG view counts (162.5K, 3.7M, 20K, 1,234), timestamps (01:23), or pure punctuation
    if (/^[\d,._\s]+[kmb%]?$/i.test(s)) return true;
    if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(s)) return true;
    return false;
}

function cleanDisplayName(raw: string | null | undefined, handle: string): string {
    const s = (raw ?? '').trim();
    if (!s || isNoiseDisplayName(s)) return `@${handle}`;
    return s;
}

export function buildProfileUrl(platform: 'TIKTOK' | 'INSTAGRAM', handle: string): string {
    const clean = normalizeHandle(handle);
    return platform === 'TIKTOK'
        ? `https://www.tiktok.com/@${clean}`
        : `https://www.instagram.com/${clean}/`;
}

export function canonicalCreatorKey(platform: 'TIKTOK' | 'INSTAGRAM', handle: string): string {
    return `${platform === 'TIKTOK' ? 'tt' : 'ig'}:@${normalizeHandle(handle)}`;
}

function extractIgHandle(url: string): string | null {
    const trimmed = url.trim();
    if (!trimmed) return null;
    try {
        const parsed = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
        if (!parsed.hostname.toLowerCase().includes('instagram.com')) return null;
        const segments = parsed.pathname.split('/').filter(Boolean);
        if (segments.length === 0) return null;
        const first = normalizeHandle(segments[0]!);
        if (!first || IG_RESERVED.has(first) || !isValidHandle(first)) return null;
        return first;
    } catch {
        return null;
    }
}

function toIsoFromUnix(raw: unknown): string | null {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
        const ms = raw > 1e12 ? raw : raw * 1000;
        return new Date(ms).toISOString();
    }
    if (typeof raw === 'string' && raw.trim()) {
        const num = Number(raw);
        if (Number.isFinite(num) && num > 0) {
            const ms = num > 1e12 ? num : num * 1000;
            return new Date(ms).toISOString();
        }
        const dt = Date.parse(raw);
        if (Number.isFinite(dt)) return new Date(dt).toISOString();
    }
    return null;
}

function asNum(v: unknown): number | undefined {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '') {
        const n = Number(v);
        if (Number.isFinite(n)) return n;
    }
    return undefined;
}

function upsertCreator(
    map: Map<string, ParsedShortFormCreator>,
    entry: {
        platform: 'TIKTOK' | 'INSTAGRAM';
        handle: string;
        displayName?: string | null;
        avatarUrl?: string | null;
        followers?: number | null;
        bio?: string | null;
        verified?: boolean;
        samplePost?: ImportedShortFormPostSample;
        sourceHint: string;
    },
) {
    const handle = normalizeHandle(entry.handle);
    if (!handle || !isValidHandle(handle)) return;
    if (entry.platform === 'INSTAGRAM' && IG_RESERVED.has(handle)) return;

    const key = canonicalCreatorKey(entry.platform, handle);
    const existing = map.get(key);
    const resolvedName = cleanDisplayName(entry.displayName, handle);
    const resolvedBio = entry.bio?.trim() ? entry.bio.trim().slice(0, 220) : null;
    if (!existing) {
        map.set(key, {
            key,
            platform: entry.platform,
            handle,
            displayName: resolvedName,
            avatarUrl: entry.avatarUrl ?? null,
            followers: typeof entry.followers === 'number' && entry.followers > 0 ? entry.followers : null,
            bio: resolvedBio,
            verified: Boolean(entry.verified),
            profileUrl: buildProfileUrl(entry.platform, handle),
            samplePosts: entry.samplePost ? [entry.samplePost] : [],
            sourceHint: entry.sourceHint,
        });
        return;
    }

    if (resolvedName !== `@${handle}` && existing.displayName === `@${handle}`) {
        existing.displayName = resolvedName;
    }
    if (!existing.avatarUrl && entry.avatarUrl) {
        existing.avatarUrl = entry.avatarUrl;
    }
    if (typeof entry.followers === 'number' && entry.followers > (existing.followers ?? 0)) {
        existing.followers = entry.followers;
    }
    if (!existing.bio && resolvedBio) {
        existing.bio = resolvedBio;
    }
    if (entry.verified) {
        existing.verified = true;
    }
    if (entry.samplePost) {
        const posts = existing.samplePosts ?? [];
        if (posts.length < 10 && !posts.some((p) => p.id === entry.samplePost!.id)) {
            posts.push(entry.samplePost);
            existing.samplePosts = posts;
        }
    }
}

function ingestTikTokItemObject(
    map: Map<string, ParsedShortFormCreator>,
    item: Record<string, unknown>,
    sourceHint: string,
) {
    const author = (item.author ?? item.authorInfo) as Record<string, unknown> | undefined;
    if (!author || typeof author !== 'object') return;
    const uniqueId =
        typeof author.uniqueId === 'string'
            ? author.uniqueId
            : typeof author.unique_id === 'string'
              ? author.unique_id
              : '';
    const handle = normalizeHandle(uniqueId);
    if (!handle || !isValidHandle(handle)) return;

    const displayName =
        (typeof author.nickname === 'string' && author.nickname.trim()) || `@${handle}`;
    const avatarUrl =
        (typeof author.avatarLarger === 'string' && author.avatarLarger) ||
        (typeof author.avatarMedium === 'string' && author.avatarMedium) ||
        (typeof author.avatarThumb === 'string' && author.avatarThumb) ||
        null;

    const authorStats = (item.authorStats ?? item.authorStatsV2) as Record<string, unknown> | undefined;
    const followers = asNum(authorStats?.followerCount) ?? null;

    const video = item.video as Record<string, unknown> | undefined;
    const stats = (item.stats ?? item.statsV2) as Record<string, unknown> | undefined;
    const imagePost = item.imagePost as { images?: unknown[] } | undefined;
    const slideCount = Array.isArray(imagePost?.images) ? imagePost.images.length : 0;

    const itemId = typeof item.id === 'string' || typeof item.id === 'number' ? String(item.id) : '';
    const coverImageUrl =
        (typeof video?.originCover === 'string' && video.originCover) ||
        (typeof video?.cover === 'string' && video.cover) ||
        null;

    const samplePost: ImportedShortFormPostSample | undefined = itemId
        ? {
              id: itemId,
              platform: 'TIKTOK',
              url: `https://www.tiktok.com/@${handle}/video/${encodeURIComponent(itemId)}`,
              authorHandle: handle,
              authorName: displayName,
              authorAvatarUrl: avatarUrl,
              caption: typeof item.desc === 'string' ? item.desc : '',
              postKind: slideCount >= 2 ? 'carousel' : 'video',
              durationSec: asNum(video?.duration) ?? null,
              slideCount,
              views: asNum(stats?.playCount),
              likes: asNum(stats?.diggCount),
              comments: asNum(stats?.commentCount),
              shares: asNum(stats?.shareCount),
              publishedAt: toIsoFromUnix(item.createTime),
              coverImageUrl,
          }
        : undefined;

    upsertCreator(map, {
        platform: 'TIKTOK',
        handle,
        displayName,
        avatarUrl,
        followers,
        samplePost,
        sourceHint,
    });
}

function parseJsonObject(
    parsed: unknown,
    map: Map<string, ParsedShortFormCreator>,
    suggestedEdges: ShortFormSuggestedEdgeInput[],
): string | null {
    if (!parsed || typeof parsed !== 'object') return null;

    // 1. Direct array (snippet output or raw creator/item list)
    if (Array.isArray(parsed)) {
        let matched = false;
        for (const el of parsed) {
            if (!el || typeof el !== 'object') continue;
            const obj = el as Record<string, unknown>;
            if (typeof obj.handle === 'string') {
                const platform =
                    String(obj.platform ?? 'TIKTOK').toUpperCase() === 'INSTAGRAM'
                        ? 'INSTAGRAM'
                        : 'TIKTOK';
                upsertCreator(map, {
                    platform,
                    handle: obj.handle,
                    displayName: typeof obj.displayName === 'string' ? obj.displayName : undefined,
                    avatarUrl: typeof obj.avatarUrl === 'string' ? obj.avatarUrl : undefined,
                    followers: asNum(obj.followers) ?? null,
                    sourceHint: 'Browser snippet',
                });
                if (Array.isArray(obj.samplePosts)) {
                    const existing = map.get(canonicalCreatorKey(platform, obj.handle));
                    if (existing) {
                        existing.samplePosts = obj.samplePosts.slice(0, 10) as ImportedShortFormPostSample[];
                    }
                }
                matched = true;
            } else if (obj.author) {
                ingestTikTokItemObject(map, obj, 'TikTok API JSON');
                matched = true;
            }
        }
        return matched ? 'Extracted Creator List' : null;
    }

    const root = parsed as Record<string, unknown>;

    // 2. Wahb browser snippet format: { source: 'wahb-short-form-snippet', creators: [...], suggestedEdges?: [...] }
    if (Array.isArray(root.creators) || Array.isArray(root.suggestedEdges)) {
        for (const c of Array.isArray(root.creators) ? root.creators : []) {
            if (!c || typeof c !== 'object') continue;
            const obj = c as Record<string, unknown>;
            if (typeof obj.handle !== 'string') continue;
            const platform =
                String(obj.platform ?? 'TIKTOK').toUpperCase() === 'INSTAGRAM'
                    ? 'INSTAGRAM'
                    : 'TIKTOK';
            upsertCreator(map, {
                platform,
                handle: obj.handle,
                displayName: typeof obj.displayName === 'string' ? obj.displayName : undefined,
                avatarUrl: typeof obj.avatarUrl === 'string' ? obj.avatarUrl : undefined,
                followers: asNum(obj.followers) ?? null,
                bio: typeof obj.bio === 'string' ? obj.bio : undefined,
                verified: Boolean(obj.verified),
                sourceHint: 'Browser snippet',
            });
            if (Array.isArray(obj.samplePosts)) {
                const existing = map.get(canonicalCreatorKey(platform, obj.handle));
                if (existing) {
                    existing.samplePosts = obj.samplePosts.slice(0, 10) as ImportedShortFormPostSample[];
                }
            }
        }
        if (Array.isArray(root.suggestedEdges)) {
            const seenEdges = new Set<string>();
            for (const rawEdge of root.suggestedEdges) {
                if (!rawEdge || typeof rawEdge !== 'object') continue;
                const e = rawEdge as Record<string, unknown>;
                const fromPlatform: 'TIKTOK' | 'INSTAGRAM' =
                    String(e.fromPlatform ?? 'TIKTOK').toUpperCase() === 'INSTAGRAM'
                        ? 'INSTAGRAM'
                        : 'TIKTOK';
                const toPlatform: 'TIKTOK' | 'INSTAGRAM' =
                    String(e.toPlatform ?? fromPlatform).toUpperCase() === 'INSTAGRAM'
                        ? 'INSTAGRAM'
                        : 'TIKTOK';
                const fromHandle = normalizeHandle(String(e.fromHandle ?? ''));
                const toHandle = normalizeHandle(String(e.toHandle ?? ''));
                if (!fromHandle || !toHandle || !isValidHandle(fromHandle) || !isValidHandle(toHandle)) continue;
                if (fromPlatform === toPlatform && fromHandle === toHandle) continue;
                if (fromPlatform === 'INSTAGRAM' && IG_RESERVED.has(fromHandle)) continue;
                if (toPlatform === 'INSTAGRAM' && IG_RESERVED.has(toHandle)) continue;
                const edgeKey = `${fromPlatform}:${fromHandle}->${toPlatform}:${toHandle}`;
                if (seenEdges.has(edgeKey)) continue;
                seenEdges.add(edgeKey);
                suggestedEdges.push({ fromPlatform, fromHandle, toPlatform, toHandle });
                const targetKey = canonicalCreatorKey(toPlatform, toHandle);
                if (!map.has(targetKey)) {
                    upsertCreator(map, {
                        platform: toPlatform,
                        handle: toHandle,
                        sourceHint: `Suggested on @${fromHandle}`,
                    });
                }
                const target = map.get(targetKey);
                if (target && !target.suggestedBy) {
                    target.suggestedBy = fromHandle;
                }
            }
        }
        if (map.size > 0 || suggestedEdges.length > 0) return 'Wahb Browser Snippet';
    }

    // 3. TikTok Web API: /api/favorite/item_list/, /api/recommend/item_list/, /api/user/collect/item_list/, /api/post/item_list/
    if (Array.isArray(root.itemList)) {
        for (const item of root.itemList) {
            if (item && typeof item === 'object') {
                ingestTikTokItemObject(map, item as Record<string, unknown>, 'TikTok itemList API');
            }
        }
        if (map.size > 0) return 'TikTok API (itemList)';
    }

    // 4. TikTok Following List API: /api/user/list/ -> { userList: [{ user, stats }] }
    if (Array.isArray(root.userList)) {
        for (const entry of root.userList) {
            if (!entry || typeof entry !== 'object') continue;
            const rec = entry as Record<string, unknown>;
            const user = (rec.user ?? rec) as Record<string, unknown>;
            const stats = rec.stats as Record<string, unknown> | undefined;
            const handle = typeof user.uniqueId === 'string' ? user.uniqueId : '';
            if (!handle) continue;
            upsertCreator(map, {
                platform: 'TIKTOK',
                handle,
                displayName: typeof user.nickname === 'string' ? user.nickname : undefined,
                avatarUrl:
                    (typeof user.avatarLarger === 'string' && user.avatarLarger) ||
                    (typeof user.avatarMedium === 'string' && user.avatarMedium) ||
                    (typeof user.avatarThumb === 'string' && user.avatarThumb) ||
                    null,
                followers: asNum(stats?.followerCount) ?? null,
                sourceHint: 'TikTok Following API',
            });
        }
        if (map.size > 0) return 'TikTok API (userList)';
    }

    // 5. TikTok Search (/api/search/general/full/) or Webcast LIVE (/webcast/feed/) -> { data: [...] }
    if (Array.isArray(root.data)) {
        let formatLabel = 'TikTok API (data)';
        for (const entry of root.data) {
            if (!entry || typeof entry !== 'object') continue;
            const rec = entry as Record<string, unknown>;
            // Search general full: entry.item
            if (rec.item && typeof rec.item === 'object') {
                ingestTikTokItemObject(map, rec.item as Record<string, unknown>, 'TikTok Search API');
                formatLabel = 'TikTok Search API';
                continue;
            }
            // Webcast feed: entry.data.owner
            const inner = rec.data as Record<string, unknown> | undefined;
            const owner = inner?.owner as Record<string, unknown> | undefined;
            if (owner && typeof owner.display_id === 'string') {
                const avatarObj = (owner.avatar_medium ?? owner.avatar_thumb) as
                    | { url_list?: string[] }
                    | undefined;
                const followInfo = owner.follow_info as { follower_count?: number } | undefined;
                upsertCreator(map, {
                    platform: 'TIKTOK',
                    handle: owner.display_id,
                    displayName: typeof owner.nickname === 'string' ? owner.nickname : undefined,
                    avatarUrl: avatarObj?.url_list?.[0] ?? null,
                    followers: asNum(followInfo?.follower_count) ?? null,
                    sourceHint: 'TikTok LIVE feed',
                });
                formatLabel = 'TikTok Webcast Feed';
            }
        }
        if (map.size > 0) return formatLabel;
    }

    // 6. TikTok Data Export (user_data_tiktok.json)
    const activity = root.Activity as Record<string, unknown> | undefined;
    if (activity && typeof activity === 'object') {
        const followingObj = (activity['Following List'] ?? activity.Following) as
            | { Following?: Array<{ UserName?: string }> }
            | undefined;
        for (const f of followingObj?.Following ?? []) {
            if (typeof f?.UserName === 'string') {
                upsertCreator(map, {
                    platform: 'TIKTOK',
                    handle: f.UserName,
                    sourceHint: 'TikTok Data Export (Following)',
                });
            }
        }
        const likeObj = activity['Like List'] as
            | { ItemFavoriteList?: Array<{ Link?: string; link?: string }> }
            | undefined;
        for (const item of likeObj?.ItemFavoriteList ?? []) {
            const link = item?.Link ?? item?.link ?? '';
            const m = link.match(/tiktok\.com\/@([a-z0-9._]{2,30})/i);
            if (m?.[1]) {
                upsertCreator(map, {
                    platform: 'TIKTOK',
                    handle: m[1],
                    sourceHint: 'TikTok Data Export (Likes)',
                });
            }
        }
        if (map.size > 0) return 'TikTok Data Export';
    }

    // 7. Instagram Data Export (following.json -> relationships_following)
    if (Array.isArray(root.relationships_following)) {
        for (const entry of root.relationships_following) {
            const list = (entry as { string_list_data?: Array<{ value?: string; href?: string }> })
                ?.string_list_data;
            for (const item of list ?? []) {
                const handle = item?.value || (item?.href ? extractIgHandle(item.href) : null);
                if (handle) {
                    upsertCreator(map, {
                        platform: 'INSTAGRAM',
                        handle,
                        sourceHint: 'Instagram Data Export',
                    });
                }
            }
        }
        if (map.size > 0) return 'Instagram Data Export';
    }

    // 8. Instagram Feed / Reels JSON (items[].user or items[].media.user)
    if (Array.isArray(root.items)) {
        for (const rawItem of root.items) {
            if (!rawItem || typeof rawItem !== 'object') continue;
            const rec = rawItem as Record<string, unknown>;
            const media = (rec.media ?? rec) as Record<string, unknown>;
            const user = (media.user ?? media.owner) as Record<string, unknown> | undefined;
            const username = typeof user?.username === 'string' ? user.username : '';
            if (!username) continue;
            const captionObj = media.caption as { text?: string } | undefined;
            const code = typeof media.code === 'string' ? media.code : '';
            const imageVersions = media.image_versions2 as
                | { candidates?: Array<{ url?: string }> }
                | undefined;
            const samplePost: ImportedShortFormPostSample | undefined = code
                ? {
                      id: code,
                      platform: 'INSTAGRAM',
                      url: `https://www.instagram.com/reel/${code}/`,
                      authorHandle: normalizeHandle(username),
                      authorName: typeof user?.full_name === 'string' ? user.full_name : `@${username}`,
                      authorAvatarUrl:
                          typeof user?.profile_pic_url === 'string' ? user.profile_pic_url : null,
                      caption: captionObj?.text ?? '',
                      postKind: 'reel',
                      durationSec: asNum(media.video_duration) ?? null,
                      views: asNum(media.play_count) ?? asNum(media.view_count),
                      likes: asNum(media.like_count),
                      comments: asNum(media.comment_count),
                      publishedAt: toIsoFromUnix(media.taken_at),
                      coverImageUrl: imageVersions?.candidates?.[0]?.url ?? null,
                  }
                : undefined;

            upsertCreator(map, {
                platform: 'INSTAGRAM',
                handle: username,
                displayName: typeof user?.full_name === 'string' ? user.full_name : undefined,
                avatarUrl: typeof user?.profile_pic_url === 'string' ? user.profile_pic_url : null,
                samplePost,
                sourceHint: 'Instagram API JSON',
            });
        }
        if (map.size > 0) return 'Instagram API JSON';
    }

    return null;
}

/**
 * Parses a pasted JSON payload (TikTok/Instagram API JSON, browser snippet output,
 * official data exports) OR raw text containing TikTok/Instagram links & @handles.
 */
export function parseShortFormPayload(rawText: string): ShortFormParseSummary {
    const trimmed = rawText.trim();
    if (!trimmed) return { creators: [], detectedFormat: '', suggestedEdges: [] };

    const map = new Map<string, ParsedShortFormCreator>();
    const suggestedEdges: ShortFormSuggestedEdgeInput[] = [];

    // Try JSON first
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
            const parsed = JSON.parse(trimmed);
            const format = parseJsonObject(parsed, map, suggestedEdges);
            if (format && (map.size > 0 || suggestedEdges.length > 0)) {
                return {
                    creators: Array.from(map.values()),
                    detectedFormat: format,
                    suggestedEdges,
                };
            }
        } catch {
            // Fall through to regex/line scanning
        }
    }

    // Fallback: scan URLs and explicit handles in free text
    const ttMatches = trimmed.matchAll(/tiktok\.com\/@([a-z0-9._]{2,30})/gi);
    for (const m of ttMatches) {
        if (m[1]) {
            upsertCreator(map, {
                platform: 'TIKTOK',
                handle: m[1],
                sourceHint: 'TikTok URL',
            });
        }
    }

    const igMatches = trimmed.matchAll(/instagram\.com\/([a-z0-9._]{2,30})/gi);
    for (const m of igMatches) {
        if (m[1] && !IG_RESERVED.has(m[1].toLowerCase())) {
            upsertCreator(map, {
                platform: 'INSTAGRAM',
                handle: m[1],
                sourceHint: 'Instagram URL',
            });
        }
    }

    // Also parse line-by-line prefixed or bare @handles
    for (const line of trimmed.split(/[\r\n,،]+/)) {
        const clean = line.trim();
        if (!clean || clean.includes('http')) continue;
        const prefixMatch = clean.match(/^(tiktok|tt|instagram|ig):\s*@?([a-z0-9._]{2,30})$/i);
        if (prefixMatch?.[1] && prefixMatch[2]) {
            const p = prefixMatch[1].toLowerCase();
            upsertCreator(map, {
                platform: p === 'ig' || p === 'instagram' ? 'INSTAGRAM' : 'TIKTOK',
                handle: prefixMatch[2],
                sourceHint: 'Manual handle',
            });
            continue;
        }
        const bareMatch = clean.match(/^@([a-z0-9._]{2,30})$/i);
        if (bareMatch?.[1]) {
            upsertCreator(map, {
                platform: 'TIKTOK',
                handle: bareMatch[1],
                sourceHint: 'Manual @handle',
            });
        }
    }

    return {
        creators: Array.from(map.values()),
        detectedFormat: map.size > 0 ? 'Links & @handles' : '',
        suggestedEdges,
    };
}

/**
 * 1-click browser DevTools console snippet that extracts visible TikTok or
 * Instagram creators (plus Suggested / Similar account links when run on a
 * creator profile page) and copies clean JSON to the clipboard. Zero
 * credentials leave the browser.
 */
export const SHORT_FORM_EXTRACTOR_SNIPPET = `(() => {
  const host = location.hostname.toLowerCase();
  const isIG = host.includes('instagram.com');
  const isTT = host.includes('tiktok.com');
  const reserved = new Set(['reel','reels','p','explore','tv','stories','accounts','direct','about','legal','privacy','terms','tags','locations','audio']);
  const isNoise = (s) => !s || s.length <= 1 || /^[\\d,._\\s]+[kmb%]?$/i.test(s) || /^\\d{1,2}:\\d{2}(?::\\d{2})?$/.test(s);
  const path = location.pathname || '/';
  let profileOwner = null;
  if (isTT) {
    const pm = path.match(/^\\/@([a-z0-9._]{2,30})\\/?$/i);
    if (pm) profileOwner = { platform: 'TIKTOK', handle: pm[1].toLowerCase() };
  } else if (isIG) {
    const pm = path.match(/^\\/([a-z0-9._]{2,30})\\/?$/i);
    if (pm && !reserved.has(pm[1].toLowerCase())) profileOwner = { platform: 'INSTAGRAM', handle: pm[1].toLowerCase() };
  }
  const map = new Map();
  const suggestedMap = new Map();
  const addSuggested = (fromPlatform, fromHandle, toPlatform, toHandle) => {
    const fh = String(fromHandle || '').trim().replace(/^@+/, '').toLowerCase();
    const th = String(toHandle || '').trim().replace(/^@+/, '').toLowerCase();
    if (!fh || !th || fh === th) return;
    if (!/^[a-z0-9._]{2,30}$/.test(fh) || !/^[a-z0-9._]{2,30}$/.test(th)) return;
    if (toPlatform === 'INSTAGRAM' && reserved.has(th)) return;
    const ek = fromPlatform + ':' + fh + '->' + toPlatform + ':' + th;
    if (!suggestedMap.has(ek)) suggestedMap.set(ek, { fromPlatform, fromHandle: fh, toPlatform, toHandle: th });
  };
  const isInsideSuggested = (el) => {
    let cur = el;
    for (let i = 0; i < 8 && cur; i++) {
      const e2e = (cur.getAttribute?.('data-e2e') || '').toLowerCase();
      const cls = typeof cur.className === 'string' ? cur.className.toLowerCase() : '';
      const role = (cur.getAttribute?.('role') || '').toLowerCase();
      if (/suggest|recommend|similar/.test(e2e) || /suggest|similar/.test(cls) || role === 'dialog') return true;
      const hdr = cur.querySelector?.('h1,h2,h3,h4,span,div');
      const hdrTxt = (hdr?.textContent || '').trim().slice(0, 60);
      if (hdrTxt && /(suggested|similar|related|مقترح|مشابه)/i.test(hdrTxt) && cur.querySelectorAll('a[href]').length <= 40) return true;
      cur = cur.parentElement;
    }
    return false;
  };
  const add = (platform, handle, opts = {}) => {
    const h = String(handle || '').trim().replace(/^@+/, '').toLowerCase();
    if (!h || !/^[a-z0-9._]{2,30}$/.test(h)) return;
    if (platform === 'INSTAGRAM' && reserved.has(h)) return;
    const key = platform + ':' + h;
    const prev = map.get(key);
    const rawName = String(opts.displayName || '').trim();
    const name = !isNoise(rawName) && !rawName.startsWith('@') ? rawName.slice(0, 60) : '';
    const f = typeof opts.followers === 'number' && Number.isFinite(opts.followers) && opts.followers > 0 ? opts.followers : null;
    const bio = typeof opts.bio === 'string' && opts.bio.trim() ? opts.bio.trim().slice(0, 200) : null;
    if (!prev) {
      map.set(key, {
        platform, handle: h, displayName: name || '@' + h,
        avatarUrl: opts.avatarUrl || null,
        ...(f ? { followers: f } : {}),
        ...(bio ? { bio } : {}),
        ...(opts.verified ? { verified: true } : {}),
        ...(opts.samplePost ? { samplePosts: [opts.samplePost] } : {}),
      });
    } else {
      if (!prev.avatarUrl && opts.avatarUrl) prev.avatarUrl = opts.avatarUrl;
      if (name && prev.displayName === '@' + h) prev.displayName = name;
      if (f && (!prev.followers || f > prev.followers)) prev.followers = f;
      if (!prev.bio && bio) prev.bio = bio;
      if (opts.verified) prev.verified = true;
      if (opts.samplePost) {
        prev.samplePosts = prev.samplePosts || [];
        if (prev.samplePosts.length < 3 && !prev.samplePosts.some((p) => p.id === opts.samplePost.id)) prev.samplePosts.push(opts.samplePost);
      }
    }
  };
  for (const a of document.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href') || '';
    const imgEl = a.querySelector('img');
    const img = imgEl?.src || null;
    const imgAlt = (imgEl?.getAttribute('alt') || '').trim();
    const text = (a.textContent || '').trim();
    if (isTT || href.includes('tiktok.com/@')) {
      const m = href.match(/\\/@([a-z0-9._]{2,30})/i);
      if (m) {
        const isVideoLink = href.includes('/video/');
        const samplePost = isVideoLink && imgAlt && !isNoise(imgAlt) ? {
          id: href.split('/video/')[1]?.split('?')[0] || href,
          platform: 'TIKTOK', url: href.startsWith('http') ? href : location.origin + href,
          authorHandle: m[1].toLowerCase(), caption: imgAlt.slice(0, 180),
          postKind: 'video', coverImageUrl: img,
        } : null;
        add('TIKTOK', m[1], {
          displayName: isVideoLink ? '' : text,
          avatarUrl: isVideoLink ? null : img,
          samplePost,
        });
        if (profileOwner && !isVideoLink && m[1].toLowerCase() !== profileOwner.handle && isInsideSuggested(a)) {
          addSuggested(profileOwner.platform, profileOwner.handle, 'TIKTOK', m[1]);
        }
      }
    } else if (isIG || href.includes('instagram.com/')) {
      const m = href.match(/^(?:https?:\\/\\/(?:www\\.)?instagram\\.com)?\\/([a-z0-9._]{2,30})\\/?(?:$|\\?)/i);
      if (m) {
        add('INSTAGRAM', m[1], { displayName: text, avatarUrl: img });
        if (profileOwner && m[1].toLowerCase() !== profileOwner.handle && isInsideSuggested(a)) {
          addSuggested(profileOwner.platform, profileOwner.handle, 'INSTAGRAM', m[1]);
        }
      }
    }
  }
  if (isTT) {
    const scanState = (node, depth = 0, budget = { n: 0 }, inSuggested = false) => {
      if (!node || typeof node !== 'object' || depth > 10 || budget.n > 8000) return;
      budget.n++;
      if (Array.isArray(node)) { for (const el of node) scanState(el, depth + 1, budget, inSuggested); return; }
      if (typeof node.uniqueId === 'string' && (typeof node.nickname === 'string' || typeof node.avatarThumb === 'string' || typeof node.avatarLarger === 'string')) {
        add('TIKTOK', node.uniqueId, {
          displayName: node.nickname, bio: node.signature, verified: Boolean(node.verified),
          avatarUrl: node.avatarLarger || node.avatarMedium || node.avatarThumb || null,
        });
        if (inSuggested && profileOwner && node.uniqueId.toLowerCase() !== profileOwner.handle) {
          addSuggested(profileOwner.platform, profileOwner.handle, 'TIKTOK', node.uniqueId);
        }
      }
      if (node.author && typeof node.author === 'object' && typeof node.author.uniqueId === 'string') {
        const st = node.authorStats || node.authorStatsV2;
        const v = node.video || {}; const vs = node.stats || node.statsV2 || {};
        const id = node.id ? String(node.id) : '';
        const samplePost = id ? {
          id, platform: 'TIKTOK', url: location.origin + '/@' + node.author.uniqueId + '/video/' + id,
          authorHandle: node.author.uniqueId.toLowerCase(), caption: String(node.desc || '').slice(0, 200),
          postKind: 'video', durationSec: Number(v.duration) || null,
          views: Number(vs.playCount) || undefined, likes: Number(vs.diggCount) || undefined,
          coverImageUrl: v.originCover || v.cover || null,
        } : null;
        add('TIKTOK', node.author.uniqueId, {
          displayName: node.author.nickname, bio: node.author.signature, verified: Boolean(node.author.verified),
          avatarUrl: node.author.avatarLarger || node.author.avatarMedium || node.author.avatarThumb || null,
          followers: Number(st?.followerCount), samplePost,
        });
      }
      for (const k of Object.keys(node)) {
        const nextSuggested = inSuggested || /suggest|recommend|similar|related/i.test(k);
        scanState(node[k], depth + 1, budget, nextSuggested);
      }
    };
    for (const id of ['__UNIVERSAL_DATA_FOR_REHYDRATION__', 'SIGI_STATE']) {
      const el = document.getElementById(id);
      if (el?.textContent) { try { scanState(JSON.parse(el.textContent)); } catch {} }
    }
  }
  const creators = Array.from(map.values());
  const suggestedEdges = Array.from(suggestedMap.values());
  const payload = JSON.stringify({
    source: 'wahb-short-form-snippet',
    page: location.href,
    ...(profileOwner ? { profileOwner } : {}),
    creators,
    ...(suggestedEdges.length ? { suggestedEdges } : {}),
  }, null, 2);
  let autoCopied = false;
  try { if (typeof copy === 'function') { copy(payload); autoCopied = true; } } catch {}
  document.getElementById('__wahb_extractor_bar')?.remove();
  const bar = document.createElement('div');
  bar.id = '__wahb_extractor_bar';
  Object.assign(bar.style, {
    position: 'fixed', bottom: '20px', right: '20px', zIndex: '2147483647',
    display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px',
    borderRadius: '12px', background: '#0b1220', color: '#f8fafc',
    border: '1px solid rgba(56,189,248,0.45)', boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
    fontFamily: 'system-ui, -apple-system, sans-serif', fontSize: '13px',
  });
  const label = document.createElement('span');
  const sugSuffix = suggestedEdges.length && profileOwner ? ' (+' + suggestedEdges.length + ' suggested from @' + profileOwner.handle + ')' : '';
  label.textContent = 'Wahb · Found ' + creators.length + ' creator' + (creators.length === 1 ? '' : 's') + sugSuffix + (autoCopied ? ' (copied)' : '');
  label.style.fontWeight = '600';
  const mkBtn = (txt, bg, fg) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = txt;
    Object.assign(b.style, { padding: '5px 10px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontWeight: '600', fontSize: '12px', background: bg, color: fg });
    return b;
  };
  const copyBtn = mkBtn(autoCopied ? 'Copied!' : 'Copy JSON', '#2563eb', '#ffffff');
  copyBtn.onclick = async () => {
    try { await navigator.clipboard.writeText(payload); }
    catch {
      const ta = document.createElement('textarea');
      ta.value = payload; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    copyBtn.textContent = 'Copied!'; copyBtn.style.background = '#10b981';
  };
  const dlBtn = mkBtn('Download .json', '#1e293b', '#e2e8f0');
  dlBtn.onclick = () => {
    const blob = new Blob([payload], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'wahb-creators.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };
  const closeBtn = mkBtn('×', 'transparent', '#94a3b8');
  closeBtn.style.padding = '2px 6px'; closeBtn.style.fontSize = '16px';
  closeBtn.onclick = () => bar.remove();
  bar.append(label, copyBtn, dlBtn, closeBtn);
  document.body.appendChild(bar);
  console.log('%c✅ Wahb extracted ' + creators.length + ' creators' + sugSuffix + ' — click Copy JSON or Download .json in the bottom-right bar', 'background:#0f172a;color:#38bdf8;font-weight:700;padding:4px 8px;border-radius:4px;');
  return creators.length;
})();`;
