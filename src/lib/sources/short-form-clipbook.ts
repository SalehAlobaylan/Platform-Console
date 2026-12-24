import {
    canonicalCreatorKey,
    parseShortFormPayload,
    type ParsedShortFormCreator,
} from '@/components/platform/sources/short-form-feed-parser';
import type { ShortFormSuggestedEdgeInput } from '@/lib/api/cms/short-form-radar';

export interface ClipbookClip {
    id: string;
    contentHash: string;
    title: string;
    topic: string;
    detectedFormat: string;
    pageUrl: string | null;
    profileOwnerHandle: string | null;
    createdAt: string;
    creatorCount: number;
    suggestedEdgeCount: number;
    previewCount: number;
    rawText: string;
}

export interface StarredCreatorEntry extends ParsedShortFormCreator {
    starredAt: string;
    topic?: string;
}

export interface DismissedCreatorEntry {
    key: string;
    handle: string;
    platform: 'TIKTOK' | 'INSTAGRAM';
    dismissedAt: string;
}

export interface ClipbookTriageState {
    starred: Record<string, StarredCreatorEntry>;
    dismissed: Record<string, DismissedCreatorEntry>;
}

export interface ClipbookBackupPayload {
    version: 1;
    exportedAt: string;
    clips: ClipbookClip[];
    triage: ClipbookTriageState;
}

export interface MergedCreator extends ParsedShortFormCreator {
    seenInClips: number;
    seenInClipIds: string[];
}

export interface MergedClipsResult {
    creators: MergedCreator[];
    suggestedEdges: ShortFormSuggestedEdgeInput[];
    sourceClipCount: number;
}

export const DEFAULT_TRIAGE_STATE: ClipbookTriageState = {
    starred: {},
    dismissed: {},
};

export const SUGGESTED_TOPICS = [
    'Defense',
    'Geopolitics',
    'AI & Tech',
    'Saudi Economy',
    'News',
    'Podcasts',
] as const;

const DB_NAME = 'wahb_sources_clipbook_v1';
const DB_VERSION = 1;
const CLIPS_STORE = 'clips';
const META_STORE = 'meta';
const TRIAGE_KEY = 'triage';
const LS_FALLBACK_KEY = 'wahb_sources_clipbook_fallback_v1';

/** Fast deterministic FNV-1a 64-bit-ish hex hash for deduplicating pasted captures. */
export function hashClipContent(rawText: string): string {
    const str = rawText.trim();
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= c + (i & 0xff);
        h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function extractClipMetadataFromRaw(rawText: string): {
    pageUrl: string | null;
    profileOwnerHandle: string | null;
} {
    const trimmed = rawText.trim();
    if (!trimmed.startsWith('{')) return { pageUrl: null, profileOwnerHandle: null };
    try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        const pageUrl = typeof parsed.page === 'string' ? parsed.page : null;
        const ownerObj = parsed.profileOwner as { handle?: unknown } | undefined;
        let profileOwnerHandle =
            typeof ownerObj?.handle === 'string' && ownerObj.handle.trim()
                ? ownerObj.handle.trim().replace(/^@+/, '').toLowerCase()
                : null;
        if (!profileOwnerHandle && pageUrl) {
            const ttProfile = pageUrl.match(/tiktok\.com\/@([a-z0-9._]{2,30})\/?(?:\?|$)/i);
            if (ttProfile?.[1]) profileOwnerHandle = ttProfile[1].toLowerCase();
        }
        return { pageUrl, profileOwnerHandle };
    } catch {
        return { pageUrl: null, profileOwnerHandle: null };
    }
}

export function buildAutoClipTitle(
    rawText: string,
    summary: {
        creators: ParsedShortFormCreator[];
        detectedFormat: string;
        suggestedEdges: ShortFormSuggestedEdgeInput[];
    },
): string {
    const { pageUrl, profileOwnerHandle } = extractClipMetadataFromRaw(rawText);
    const owner = profileOwnerHandle ?? summary.suggestedEdges[0]?.fromHandle ?? null;
    const isIG =
        pageUrl?.toLowerCase().includes('instagram.com') ||
        (summary.creators.length > 0 && summary.creators.every((c) => c.platform === 'INSTAGRAM'));
    const platformLabel = isIG ? 'Instagram' : 'TikTok';

    if (owner) {
        return summary.suggestedEdges.length > 0
            ? `${platformLabel} · @${owner} (+${summary.suggestedEdges.length} suggested)`
            : `${platformLabel} · @${owner} profile`;
    }

    if (pageUrl) {
        try {
            const u = new URL(pageUrl);
            const q = u.searchParams.get('q');
            if (q) return `${platformLabel} Search · "${q.slice(0, 28)}"`;
            const path = u.pathname.toLowerCase();
            if (path.includes('/foryou') || path === '/') return `${platformLabel} · For You`;
            if (path.includes('/following')) return `${platformLabel} · Following`;
            if (path.includes('/explore')) return `${platformLabel} · Explore`;
            if (path.includes('/reels')) return `${platformLabel} · Reels`;
        } catch {
            // ignore URL parse error
        }
    }

    const fmt = summary.detectedFormat || 'Capture';
    return `${fmt} (${summary.creators.length})`;
}

export function createClipFromRaw(
    rawText: string,
    topic = '',
): { clip: ClipbookClip; summary: ReturnType<typeof parseShortFormPayload> } | null {
    const trimmed = rawText.trim();
    if (!trimmed) return null;
    const summary = parseShortFormPayload(trimmed);
    if (summary.creators.length === 0 && summary.suggestedEdges.length === 0) return null;

    const { pageUrl, profileOwnerHandle } = extractClipMetadataFromRaw(trimmed);
    const previewCount = summary.creators.filter(
        (c) => Boolean(c.bio?.trim() || (c.samplePosts && c.samplePosts.length > 0)),
    ).length;

    const clip: ClipbookClip = {
        id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        contentHash: hashClipContent(trimmed),
        title: buildAutoClipTitle(trimmed, summary),
        topic: topic.trim(),
        detectedFormat: summary.detectedFormat || 'Capture',
        pageUrl,
        profileOwnerHandle: profileOwnerHandle ?? summary.suggestedEdges[0]?.fromHandle ?? null,
        createdAt: new Date().toISOString(),
        creatorCount: summary.creators.length,
        suggestedEdgeCount: summary.suggestedEdges.length,
        previewCount,
        rawText: trimmed,
    };

    return { clip, summary };
}

/**
 * Merges 1 or more clips into a deduplicated creator pool with cross-clip
 * occurrence counts ("Seen in N clips") and stacked suggestedEdges.
 */
export function mergeParsedClips(clips: ClipbookClip[]): MergedClipsResult {
    const creatorMap = new Map<string, MergedCreator>();
    const edgeSeen = new Set<string>();
    const suggestedEdges: ShortFormSuggestedEdgeInput[] = [];

    for (const clip of clips) {
        const parsed = parseShortFormPayload(clip.rawText);
        const seenInThisClip = new Set<string>();

        for (const c of parsed.creators) {
            const key = c.key || canonicalCreatorKey(c.platform, c.handle);
            const existing = creatorMap.get(key);
            if (!existing) {
                creatorMap.set(key, {
                    ...c,
                    key,
                    samplePosts: c.samplePosts ? [...c.samplePosts] : [],
                    seenInClips: 1,
                    seenInClipIds: [clip.id],
                });
                seenInThisClip.add(key);
                continue;
            }

            if (!seenInThisClip.has(key)) {
                existing.seenInClips += 1;
                existing.seenInClipIds.push(clip.id);
                seenInThisClip.add(key);
            }
            if (
                c.displayName &&
                c.displayName !== `@${c.handle}` &&
                existing.displayName === `@${c.handle}`
            ) {
                existing.displayName = c.displayName;
            }
            if (!existing.avatarUrl && c.avatarUrl) existing.avatarUrl = c.avatarUrl;
            if ((c.followers ?? 0) > (existing.followers ?? 0)) existing.followers = c.followers;
            if (!existing.bio && c.bio) existing.bio = c.bio;
            if (c.verified) existing.verified = true;
            if (!existing.suggestedBy && c.suggestedBy) existing.suggestedBy = c.suggestedBy;
            if (c.samplePosts?.length) {
                const posts = existing.samplePosts ?? [];
                for (const p of c.samplePosts) {
                    if (posts.length >= 10) break;
                    if (!posts.some((ep) => ep.id === p.id)) posts.push(p);
                }
                existing.samplePosts = posts;
            }
        }

        for (const edge of parsed.suggestedEdges) {
            const ek = `${edge.fromPlatform}:${edge.fromHandle}->${edge.toPlatform}:${edge.toHandle}`;
            if (edgeSeen.has(ek)) continue;
            edgeSeen.add(ek);
            suggestedEdges.push(edge);
        }
    }

    return {
        creators: Array.from(creatorMap.values()),
        suggestedEdges,
        sourceClipCount: clips.length,
    };
}

export function exportClipbookJson(clips: ClipbookClip[], triage: ClipbookTriageState): string {
    const payload: ClipbookBackupPayload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        clips,
        triage,
    };
    return JSON.stringify(payload, null, 2);
}

export function parseClipbookBackupJson(raw: string): ClipbookBackupPayload | null {
    try {
        const parsed = JSON.parse(raw) as Partial<ClipbookBackupPayload>;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.clips)) return null;
        const validClips = parsed.clips.filter(
            (c): c is ClipbookClip =>
                Boolean(c && typeof c === 'object' && typeof c.id === 'string' && typeof c.rawText === 'string'),
        );
        const triage: ClipbookTriageState = {
            starred:
                parsed.triage && typeof parsed.triage.starred === 'object' && parsed.triage.starred
                    ? parsed.triage.starred
                    : {},
            dismissed:
                parsed.triage && typeof parsed.triage.dismissed === 'object' && parsed.triage.dismissed
                    ? parsed.triage.dismissed
                    : {},
        };
        return {
            version: 1,
            exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
            clips: validClips,
            triage,
        };
    } catch {
        return null;
    }
}

// ---------------------------------------------------------------------------
// IndexedDB Persistence Layer (with graceful localStorage fallback)
// ---------------------------------------------------------------------------

function hasIndexedDb(): boolean {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(CLIPS_STORE)) {
                db.createObjectStore(CLIPS_STORE, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(META_STORE)) {
                db.createObjectStore(META_STORE, { keyPath: 'key' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Failed to open Clipbook IndexedDB'));
    });
}

function readLocalFallback(): { clips: ClipbookClip[]; triage: ClipbookTriageState } {
    if (typeof window === 'undefined' || !window.localStorage) {
        return { clips: [], triage: { starred: {}, dismissed: {} } };
    }
    try {
        const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
        if (!raw) return { clips: [], triage: { starred: {}, dismissed: {} } };
        const parsed = parseClipbookBackupJson(raw);
        if (!parsed) return { clips: [], triage: { starred: {}, dismissed: {} } };
        return { clips: parsed.clips, triage: parsed.triage };
    } catch {
        return { clips: [], triage: { starred: {}, dismissed: {} } };
    }
}

function writeLocalFallback(clips: ClipbookClip[], triage: ClipbookTriageState): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
        window.localStorage.setItem(LS_FALLBACK_KEY, exportClipbookJson(clips, triage));
    } catch {
        // Ignore quota errors in fallback mode
    }
}

export async function loadClipbook(): Promise<{
    clips: ClipbookClip[];
    triage: ClipbookTriageState;
}> {
    if (!hasIndexedDb()) {
        return readLocalFallback();
    }
    try {
        const db = await openDb();
        const clips = await new Promise<ClipbookClip[]>((resolve, reject) => {
            const tx = db.transaction(CLIPS_STORE, 'readonly');
            const req = tx.objectStore(CLIPS_STORE).getAll();
            req.onsuccess = () => resolve((req.result as ClipbookClip[]) ?? []);
            req.onerror = () => reject(req.error);
        });
        const triage = await new Promise<ClipbookTriageState>((resolve) => {
            const tx = db.transaction(META_STORE, 'readonly');
            const req = tx.objectStore(META_STORE).get(TRIAGE_KEY);
            req.onsuccess = () => {
                const row = req.result as { key: string; value?: ClipbookTriageState } | undefined;
                resolve(row?.value ?? { starred: {}, dismissed: {} });
            };
            req.onerror = () => resolve({ starred: {}, dismissed: {} });
        });
        db.close();
        clips.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return { clips, triage };
    } catch {
        return readLocalFallback();
    }
}

export async function saveClipToDb(clip: ClipbookClip): Promise<void> {
    if (!hasIndexedDb()) {
        const cur = readLocalFallback();
        const next = [clip, ...cur.clips.filter((c) => c.id !== clip.id)];
        writeLocalFallback(next, cur.triage);
        return;
    }
    try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(CLIPS_STORE, 'readwrite');
            tx.objectStore(CLIPS_STORE).put(clip);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch {
        // Fallback silently
    }
}

export async function deleteClipFromDb(clipId: string): Promise<void> {
    if (!hasIndexedDb()) {
        const cur = readLocalFallback();
        writeLocalFallback(
            cur.clips.filter((c) => c.id !== clipId),
            cur.triage,
        );
        return;
    }
    try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(CLIPS_STORE, 'readwrite');
            tx.objectStore(CLIPS_STORE).delete(clipId);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch {
        // ignore
    }
}

export async function clearClipsInDb(): Promise<void> {
    if (!hasIndexedDb()) {
        const cur = readLocalFallback();
        writeLocalFallback([], cur.triage);
        return;
    }
    try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(CLIPS_STORE, 'readwrite');
            tx.objectStore(CLIPS_STORE).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch {
        // ignore
    }
}

export async function saveTriageToDb(triage: ClipbookTriageState): Promise<void> {
    if (!hasIndexedDb()) {
        const cur = readLocalFallback();
        writeLocalFallback(cur.clips, triage);
        return;
    }
    try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(META_STORE, 'readwrite');
            tx.objectStore(META_STORE).put({ key: TRIAGE_KEY, value: triage });
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch {
        // ignore
    }
}

export async function replaceClipbookInDb(
    clips: ClipbookClip[],
    triage: ClipbookTriageState,
): Promise<void> {
    if (!hasIndexedDb()) {
        writeLocalFallback(clips, triage);
        return;
    }
    try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction([CLIPS_STORE, META_STORE], 'readwrite');
            const clipStore = tx.objectStore(CLIPS_STORE);
            clipStore.clear();
            for (const c of clips) clipStore.put(c);
            tx.objectStore(META_STORE).put({ key: TRIAGE_KEY, value: triage });
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch {
        // ignore
    }
}
