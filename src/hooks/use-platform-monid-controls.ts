'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    listExternalProviderPolicies,
    updateExternalProviderPolicy,
    type ExternalProviderPolicy,
} from '@/lib/api/cms/external-providers';
import { updateShortFormPolicy } from '@/lib/api/cms/short-form';
import { pullingEnvKeys } from '@/hooks/use-pulling-environment';
import { shortFormKeys } from '@/hooks/use-short-form-policy';
import { toast } from '@/components/ui/toast';

export type ManagedPlatformId =
    | 'tiktok'
    | 'instagram'
    | 'reddit'
    | 'telegram'
    | 'youtube'
    | 'twitter';

export type PlatformPresetMode = 'off' | 'free' | 'paid' | 'free_plus_paid';

export interface CapabilityPatch {
    capability: string;
    tier1_free_enabled: boolean;
    tier2_paid_enabled: boolean;
}

export interface PlatformPresetRequest {
    platform: ManagedPlatformId;
    mode: PlatformPresetMode;
    /** When enabling TikTok or Instagram, also turn on tenant Short-Form Intake if Safe-Off. */
    enableShortFormIntake?: boolean;
}

export const EXTERNAL_PROVIDER_POLICIES_KEY = ['external-provider-policies'] as const;

export function useExternalProviderPolicies() {
    return useQuery({
        queryKey: EXTERNAL_PROVIDER_POLICIES_KEY,
        queryFn: listExternalProviderPolicies,
        staleTime: 15_000,
    });
}

/**
 * Computes the exact capability tier patches for a high-level platform preset.
 * Grounded in Aggregation-Service's registered Monid adapters:
 * - TikTok: profile_videos is Tier 2 Paid ($0.00015/call); transcript, comments, search are Tier 1 Free.
 * - Instagram: reels & profile_posts have Tier 1 Free; reels overflow, reel_transcript & audio_reels are Tier 2 Paid.
 * - Reddit: subreddit_posts has Tier 1 Free.
 * - Telegram: channel_posts has Tier 2 Paid ($0.00015/call).
 * - YouTube: channel_videos, transcript, comments have Tier 1 Free; channel_videos & comments have Tier 2 Paid.
 * - Twitter/X: user_tweets has Tier 2 Paid ($0.0005/call).
 */
export function buildPlatformPresetPatches(
    platform: ManagedPlatformId,
    mode: PlatformPresetMode,
): CapabilityPatch[] {
    switch (platform) {
        case 'tiktok':
            if (mode === 'off') {
                return [
                    { capability: 'tiktok.profile_videos', tier1_free_enabled: false, tier2_paid_enabled: false },
                    { capability: 'tiktok.transcript', tier1_free_enabled: false, tier2_paid_enabled: false },
                    { capability: 'tiktok.comments', tier1_free_enabled: false, tier2_paid_enabled: false },
                    { capability: 'tiktok.search', tier1_free_enabled: false, tier2_paid_enabled: false },
                ];
            }
            return [
                { capability: 'tiktok.profile_videos', tier1_free_enabled: false, tier2_paid_enabled: true },
                { capability: 'tiktok.transcript', tier1_free_enabled: true, tier2_paid_enabled: false },
                { capability: 'tiktok.comments', tier1_free_enabled: true, tier2_paid_enabled: mode === 'free_plus_paid' },
                { capability: 'tiktok.search', tier1_free_enabled: true, tier2_paid_enabled: false },
            ];

        case 'instagram':
            if (mode === 'off') {
                return [
                    { capability: 'instagram.reels', tier1_free_enabled: false, tier2_paid_enabled: false },
                    { capability: 'instagram.profile_posts', tier1_free_enabled: false, tier2_paid_enabled: false },
                    { capability: 'instagram.reel_transcript', tier1_free_enabled: false, tier2_paid_enabled: false },
                    { capability: 'instagram.audio_reels', tier1_free_enabled: false, tier2_paid_enabled: false },
                ];
            }
            if (mode === 'free') {
                return [
                    { capability: 'instagram.reels', tier1_free_enabled: true, tier2_paid_enabled: false },
                    { capability: 'instagram.profile_posts', tier1_free_enabled: true, tier2_paid_enabled: false },
                    { capability: 'instagram.reel_transcript', tier1_free_enabled: false, tier2_paid_enabled: false },
                    { capability: 'instagram.audio_reels', tier1_free_enabled: false, tier2_paid_enabled: false },
                ];
            }
            return [
                { capability: 'instagram.reels', tier1_free_enabled: true, tier2_paid_enabled: true },
                { capability: 'instagram.profile_posts', tier1_free_enabled: true, tier2_paid_enabled: false },
                { capability: 'instagram.reel_transcript', tier1_free_enabled: false, tier2_paid_enabled: true },
                { capability: 'instagram.audio_reels', tier1_free_enabled: false, tier2_paid_enabled: true },
            ];

        case 'reddit':
            return [
                {
                    capability: 'reddit.subreddit_posts',
                    tier1_free_enabled: mode !== 'off',
                    tier2_paid_enabled: false,
                },
            ];

        case 'telegram':
            return [
                {
                    capability: 'telegram.channel_posts',
                    tier1_free_enabled: false,
                    tier2_paid_enabled: mode !== 'off',
                },
            ];

        case 'youtube':
            if (mode === 'off') {
                return [
                    { capability: 'youtube.channel_videos', tier1_free_enabled: false, tier2_paid_enabled: false },
                    { capability: 'youtube.transcript', tier1_free_enabled: false, tier2_paid_enabled: false },
                    { capability: 'youtube.comments', tier1_free_enabled: false, tier2_paid_enabled: false },
                ];
            }
            return [
                { capability: 'youtube.channel_videos', tier1_free_enabled: true, tier2_paid_enabled: mode === 'free_plus_paid' },
                { capability: 'youtube.transcript', tier1_free_enabled: true, tier2_paid_enabled: false },
                { capability: 'youtube.comments', tier1_free_enabled: true, tier2_paid_enabled: mode === 'free_plus_paid' },
            ];

        case 'twitter':
            return [
                {
                    capability: 'x.user_tweets',
                    tier1_free_enabled: false,
                    tier2_paid_enabled: mode !== 'off',
                },
            ];
    }
}

const PLATFORM_LABELS: Record<ManagedPlatformId, string> = {
    tiktok: 'TikTok',
    instagram: 'Instagram',
    reddit: 'Reddit',
    telegram: 'Telegram',
    youtube: 'YouTube',
    twitter: 'Twitter / X',
};

export function useApplyPlatformPreset() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (req: PlatformPresetRequest) => {
            const latest = await listExternalProviderPolicies();
            if (!latest.schema_ready) {
                throw new Error('External provider policy schema is not migrated yet.');
            }
            const byCap = new Map<string, ExternalProviderPolicy>(
                latest.policies.map((p) => [p.capability, p]),
            );
            const patches = buildPlatformPresetPatches(req.platform, req.mode);

            const updates = patches
                .map((patch) => {
                    const current = byCap.get(patch.capability);
                    if (!current) return null;
                    if (
                        current.tier1_free_enabled === patch.tier1_free_enabled &&
                        current.tier2_paid_enabled === patch.tier2_paid_enabled
                    ) {
                        return null;
                    }
                    return updateExternalProviderPolicy(current.capability, {
                        expected_version: current.version,
                        tier0_enabled: current.tier0_enabled,
                        tier1_free_enabled: patch.tier1_free_enabled,
                        tier2_paid_enabled: patch.tier2_paid_enabled,
                        tier3_official_enabled: current.tier3_official_enabled,
                        pinned_adapters: Array.isArray(current.pinned_adapters)
                            ? current.pinned_adapters
                            : [],
                        max_cost_per_call_usd: current.max_cost_per_call_usd,
                        daily_free_soft_cap: current.daily_free_soft_cap,
                        raw_cache_ttl_sec: current.raw_cache_ttl_sec,
                        breaker_fail_threshold: current.breaker_fail_threshold,
                        breaker_cooldown_sec: current.breaker_cooldown_sec,
                    });
                })
                .filter((p): p is Promise<ExternalProviderPolicy> => p !== null);

            await Promise.all(updates);

            let enabledIntake = false;
            if (req.enableShortFormIntake && req.mode !== 'off') {
                await updateShortFormPolicy({ enabled: true });
                enabledIntake = true;
            }

            return { updatedCount: updates.length, enabledIntake, req };
        },
        onSuccess: ({ enabledIntake, req }) => {
            void queryClient.invalidateQueries({ queryKey: EXTERNAL_PROVIDER_POLICIES_KEY });
            void queryClient.invalidateQueries({ queryKey: pullingEnvKeys.all });
            if (enabledIntake) {
                void queryClient.invalidateQueries({ queryKey: shortFormKeys.policy() });
            }

            const label = PLATFORM_LABELS[req.platform];
            if (req.mode === 'off') {
                toast({
                    title: `${label} Monid routing turned off`,
                    description: 'Related capability tiers were disabled and saved.',
                });
            } else {
                const intakeNote = enabledIntake
                    ? ' Short-Form Intake was also turned on.'
                    : '';
                toast({
                    title: `${label} enabled`,
                    description: `Monid routing is now active for ${label}.${intakeNote}`,
                    variant: 'success',
                });
            }
        },
        onError: (err) => {
            toast({
                title: 'Could not update platform routing',
                description: err instanceof Error ? err.message : 'Unknown error',
                variant: 'destructive',
            });
        },
    });
}
