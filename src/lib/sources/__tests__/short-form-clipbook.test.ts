import {
    buildAutoClipTitle,
    createClipFromRaw,
    exportClipbookJson,
    hashClipContent,
    mergeParsedClips,
    parseClipbookBackupJson,
} from '@/lib/sources/short-form-clipbook';
import { parseShortFormPayload } from '@/components/platform/sources/short-form-feed-parser';

describe('short-form-clipbook', () => {
    it('hashes identical trimmed payloads consistently for deduplication', () => {
        const a = hashClipContent('  {"creators":[{"handle":"alpha"}]}  ');
        const b = hashClipContent('{"creators":[{"handle":"alpha"}]}');
        const c = hashClipContent('{"creators":[{"handle":"beta"}]}');
        expect(a).toBe(b);
        expect(a).not.toBe(c);
    });

    it('builds descriptive auto titles from profileOwner and suggestedEdges', () => {
        const raw = JSON.stringify({
            source: 'wahb-short-form-snippet',
            page: 'https://www.tiktok.com/@asakari.4',
            profileOwner: { platform: 'TIKTOK', handle: 'asakari.4' },
            creators: [
                { platform: 'TIKTOK', handle: 'atlassaqr', displayName: 'Atlas Saqr' },
                { platform: 'TIKTOK', handle: 'defense_ar', displayName: 'Defense AR' },
            ],
            suggestedEdges: [
                {
                    fromPlatform: 'TIKTOK',
                    fromHandle: 'asakari.4',
                    toPlatform: 'TIKTOK',
                    toHandle: 'atlassaqr',
                },
            ],
        });
        const summary = parseShortFormPayload(raw);
        expect(buildAutoClipTitle(raw, summary)).toBe('TikTok · @asakari.4 (+1 suggested)');
    });

    it('merges multiple clips, computes seenInClips frequency, and stacks suggestedEdges', () => {
        const raw1 = JSON.stringify({
            source: 'wahb-short-form-snippet',
            page: 'https://www.tiktok.com/@asakari.4',
            profileOwner: { platform: 'TIKTOK', handle: 'asakari.4' },
            creators: [
                { platform: 'TIKTOK', handle: 'atlassaqr', displayName: 'Atlas Saqr', followers: 12000 },
                { platform: 'TIKTOK', handle: 'unique_one', displayName: 'Unique One' },
            ],
            suggestedEdges: [
                {
                    fromPlatform: 'TIKTOK',
                    fromHandle: 'asakari.4',
                    toPlatform: 'TIKTOK',
                    toHandle: 'atlassaqr',
                },
            ],
        });

        const raw2 = JSON.stringify({
            source: 'wahb-short-form-snippet',
            page: 'https://www.tiktok.com/@elma3refa_online',
            profileOwner: { platform: 'TIKTOK', handle: 'elma3refa_online' },
            creators: [
                {
                    platform: 'TIKTOK',
                    handle: 'atlassaqr',
                    displayName: 'Atlas Saqr',
                    followers: 15000,
                    bio: 'Geopolitics & Defense maps',
                },
                { platform: 'TIKTOK', handle: 'unique_two', displayName: 'Unique Two' },
            ],
            suggestedEdges: [
                {
                    fromPlatform: 'TIKTOK',
                    fromHandle: 'elma3refa_online',
                    toPlatform: 'TIKTOK',
                    toHandle: 'atlassaqr',
                },
            ],
        });

        const c1 = createClipFromRaw(raw1, 'Defense')!.clip;
        const c2 = createClipFromRaw(raw2, 'Defense')!.clip;
        const merged = mergeParsedClips([c1, c2]);

        expect(merged.sourceClipCount).toBe(2);
        expect(merged.suggestedEdges).toHaveLength(2);

        const atlas = merged.creators.find((c) => c.handle === 'atlassaqr');
        expect(atlas?.seenInClips).toBe(2);
        expect(atlas?.followers).toBe(15000);
        expect(atlas?.bio).toBe('Geopolitics & Defense maps');

        const uniqueOne = merged.creators.find((c) => c.handle === 'unique_one');
        expect(uniqueOne?.seenInClips).toBe(1);
    });

    it('exports and restores a Clipbook backup JSON round-trip', () => {
        const entry = createClipFromRaw('@alpha_creator\n@beta_creator', 'News')!;
        const json = exportClipbookJson([entry.clip], {
            starred: {
                'tt:@alpha_creator': {
                    ...entry.summary.creators[0]!,
                    starredAt: '2026-12-24T10:00:00.000Z',
                },
            },
            dismissed: {
                'tt:@beta_creator': {
                    key: 'tt:@beta_creator',
                    handle: 'beta_creator',
                    platform: 'TIKTOK',
                    dismissedAt: '2026-12-24T10:05:00.000Z',
                },
            },
        });

        const restored = parseClipbookBackupJson(json);
        expect(restored).not.toBeNull();
        expect(restored?.clips).toHaveLength(1);
        expect(restored?.clips[0]?.topic).toBe('News');
        expect(Object.keys(restored?.triage.starred ?? {})).toEqual(['tt:@alpha_creator']);
        expect(Object.keys(restored?.triage.dismissed ?? {})).toEqual(['tt:@beta_creator']);
    });
});
