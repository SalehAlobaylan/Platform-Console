import { buildPlatformPresetPatches } from '../use-platform-monid-controls';

describe('buildPlatformPresetPatches', () => {
    it('enables TikTok profile_videos on Tier 2 Paid and supporting capabilities on Tier 1 Free', () => {
        const patches = buildPlatformPresetPatches('tiktok', 'paid');
        expect(patches).toEqual([
            { capability: 'tiktok.profile_videos', tier1_free_enabled: false, tier2_paid_enabled: true },
            { capability: 'tiktok.transcript', tier1_free_enabled: true, tier2_paid_enabled: false },
            { capability: 'tiktok.comments', tier1_free_enabled: true, tier2_paid_enabled: false },
            { capability: 'tiktok.search', tier1_free_enabled: true, tier2_paid_enabled: false },
        ]);
    });

    it('disables all TikTok capabilities when mode is off', () => {
        const patches = buildPlatformPresetPatches('tiktok', 'off');
        expect(patches.every((p) => !p.tier1_free_enabled && !p.tier2_paid_enabled)).toBe(true);
        expect(patches).toHaveLength(4);
    });

    it('enables Instagram Free Tier with zero paid capabilities', () => {
        const patches = buildPlatformPresetPatches('instagram', 'free');
        expect(patches).toEqual([
            { capability: 'instagram.reels', tier1_free_enabled: true, tier2_paid_enabled: false },
            { capability: 'instagram.profile_posts', tier1_free_enabled: true, tier2_paid_enabled: false },
            { capability: 'instagram.reel_transcript', tier1_free_enabled: false, tier2_paid_enabled: false },
            { capability: 'instagram.audio_reels', tier1_free_enabled: false, tier2_paid_enabled: false },
        ]);
    });

    it('enables Instagram Free + Paid overflow including reel_transcript and audio_reels', () => {
        const patches = buildPlatformPresetPatches('instagram', 'free_plus_paid');
        expect(patches).toEqual([
            { capability: 'instagram.reels', tier1_free_enabled: true, tier2_paid_enabled: true },
            { capability: 'instagram.profile_posts', tier1_free_enabled: true, tier2_paid_enabled: false },
            { capability: 'instagram.reel_transcript', tier1_free_enabled: false, tier2_paid_enabled: true },
            { capability: 'instagram.audio_reels', tier1_free_enabled: false, tier2_paid_enabled: true },
        ]);
    });

    it('enables Telegram Monid Paid fallback cleanly', () => {
        expect(buildPlatformPresetPatches('telegram', 'paid')).toEqual([
            { capability: 'telegram.channel_posts', tier1_free_enabled: false, tier2_paid_enabled: true },
        ]);
    });
});
