'use client';

import { useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    ChevronDown,
    ChevronRight,
    Clock,
    Compass,
    Download,
    Layers,
    Loader2,
    Radar,
    RotateCcw,
    SlidersHorizontal,
    Sparkles,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useBuildGraph, useUpdateDiscoveryConfig } from '@/hooks/use-discovery';
import { useMediaAcquisitionConfig } from '@/hooks/use-media-acquisition';
import { cn } from '@/lib/utils';
import type { DiscoveryConfig } from '@/types/platform/discovery';

type ProviderKey =
    | 'youtube_discovery_enabled'
    | 'podcast_discovery_enabled'
    | 'youtube_related_enabled'
    | 'apple_related_enabled'
    | 'spotify_discovery_enabled'
    | 'short_form_bridge_enabled'
    | 'reddit_discovery_enabled';

const GRAPH_PROVIDERS: {
    key: ProviderKey;
    label: string;
    hint: string;
    badge: string;
    recommended?: boolean;
}[] = [
    {
        key: 'youtube_discovery_enabled',
        label: 'YouTube (InnerTube)',
        hint: 'Watch-next channel graph discovered via guest InnerTube',
        badge: 'Free · No quota',
        recommended: true,
    },
    {
        key: 'podcast_discovery_enabled',
        label: 'Podcasts (iTunes/RSS)',
        hint: 'Topical podcast search, RSS adjacency, and show-notes links',
        badge: 'RSS',
        recommended: true,
    },
    {
        key: 'apple_related_enabled',
        label: 'Apple “also subscribed”',
        hint: 'Co-listen podcast graph from Apple Podcasts listener shelves',
        badge: 'Co-listen',
        recommended: true,
    },
    {
        key: 'youtube_related_enabled',
        label: 'YouTube featured channels',
        hint: 'Owner-curated featured and related channels on creator pages',
        badge: 'Curated',
    },
    {
        key: 'spotify_discovery_enabled',
        label: 'Spotify podcasts',
        hint: 'Discover Spotify shows and resolve playable RSS feeds via iTunes',
        badge: 'Spotify → RSS',
    },
    {
        key: 'short_form_bridge_enabled',
        label: 'Short-form podcast bridge',
        hint: 'Resolve viral TikTok and Reels clips back to parent YouTube/RSS shows',
        badge: 'Bridge',
    },
    {
        key: 'reddit_discovery_enabled',
        label: 'Reddit graph',
        hint: 'Mine Arabic subreddit citations into PageRank channel authority',
        badge: 'Community',
    },
];

interface PolicyDraft {
    intelligence_enabled: boolean;
    youtube_discovery_enabled: boolean;
    podcast_discovery_enabled: boolean;
    youtube_related_enabled: boolean;
    apple_related_enabled: boolean;
    spotify_discovery_enabled: boolean;
    short_form_bridge_enabled: boolean;
    reddit_discovery_enabled: boolean;
    automation_enabled: boolean;
    sweep_interval_hours: string;
    graph_build_interval_hours: string;
    max_candidates_per_profile: string;
    recency_window_days: string;
    promotion_threshold: string;
    min_confidence: string;
    min_relevance: string;
    media_initial_max_episodes: string;
    media_initial_backfill_strategy: 'newest_only' | 'hybrid_outlier';
    media_initial_newest_count: string;
    media_initial_outlier_count: string;
    weight_outlier: string;
    outlier_min_multiplier: string;
    outlier_min_sample_size: string;
}

const RECOMMENDED_DEFAULTS: PolicyDraft = {
    intelligence_enabled: true,
    youtube_discovery_enabled: true,
    podcast_discovery_enabled: true,
    youtube_related_enabled: false,
    apple_related_enabled: true,
    spotify_discovery_enabled: false,
    short_form_bridge_enabled: false,
    reddit_discovery_enabled: false,
    automation_enabled: false,
    sweep_interval_hours: '24',
    graph_build_interval_hours: '24',
    max_candidates_per_profile: '15',
    recency_window_days: '30',
    promotion_threshold: '0.30',
    min_confidence: '0.15',
    min_relevance: '0.10',
    media_initial_max_episodes: '5',
    media_initial_backfill_strategy: 'newest_only',
    media_initial_newest_count: '2',
    media_initial_outlier_count: '3',
    weight_outlier: '0',
    outlier_min_multiplier: '2',
    outlier_min_sample_size: '5',
};

function draftFromConfig(config: DiscoveryConfig): PolicyDraft {
    return {
        intelligence_enabled: Boolean(config.intelligence_enabled),
        youtube_discovery_enabled: Boolean(config.youtube_discovery_enabled),
        podcast_discovery_enabled: Boolean(config.podcast_discovery_enabled),
        youtube_related_enabled: Boolean(config.youtube_related_enabled),
        apple_related_enabled: Boolean(config.apple_related_enabled),
        spotify_discovery_enabled: Boolean(config.spotify_discovery_enabled),
        short_form_bridge_enabled: Boolean(config.short_form_bridge_enabled),
        reddit_discovery_enabled: Boolean(config.reddit_discovery_enabled),
        automation_enabled: Boolean(config.automation_enabled),
        sweep_interval_hours: String(config.sweep_interval_hours ?? 24),
        graph_build_interval_hours: String(config.graph_build_interval_hours ?? 24),
        max_candidates_per_profile: String(config.max_candidates_per_profile ?? 15),
        recency_window_days: String(config.recency_window_days ?? 30),
        promotion_threshold: String(config.promotion_threshold ?? 0.3),
        min_confidence: String(config.min_confidence ?? 0.15),
        min_relevance: String(config.min_relevance ?? 0.1),
        media_initial_max_episodes: String(config.media_initial_max_episodes ?? 5),
        media_initial_backfill_strategy:
            config.media_initial_backfill_strategy === 'hybrid_outlier' ? 'hybrid_outlier' : 'newest_only',
        media_initial_newest_count: String(config.media_initial_newest_count ?? 2),
        media_initial_outlier_count: String(config.media_initial_outlier_count ?? 3),
        weight_outlier: String(config.weight_outlier ?? 0),
        outlier_min_multiplier: String(config.outlier_min_multiplier ?? 2),
        outlier_min_sample_size: String(config.outlier_min_sample_size ?? 5),
    };
}

function countEnabledProviders(obj: Pick<PolicyDraft, ProviderKey>): number {
    return GRAPH_PROVIDERS.reduce((acc, p) => acc + (obj[p.key] ? 1 : 0), 0);
}

function parseIntInRange(raw: string, min: number, max: number): number | null {
    if (raw.trim() === '') return null;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) return null;
    return n;
}

function parseFloatInRange(raw: string, min: number, max: number): number | null {
    if (raw.trim() === '') return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < min || n > max) return null;
    return n;
}

export function MediaPolicyPostureStrip({ config }: { config?: DiscoveryConfig }) {
    const acquisition = useMediaAcquisitionConfig();
    const acqMode = acquisition.data?.default_mode;
    const acqLimit = acquisition.data?.pods_source_run_item_limit;

    const providerCount = config
        ? GRAPH_PROVIDERS.reduce((acc, p) => acc + (config[p.key] ? 1 : 0), 0)
        : 0;
    const graphIdleTrap = Boolean(config?.intelligence_enabled && providerCount === 0);

    const maxEps = config?.media_initial_max_episodes ?? 5;
    const strategy = config?.media_initial_backfill_strategy ?? 'newest_only';
    const newest = config?.media_initial_newest_count ?? 2;
    const outliers = config?.media_initial_outlier_count ?? 3;

    const backfillLabel =
        maxEps === 0
            ? 'Uncapped'
            : strategy === 'hybrid_outlier'
              ? `${maxEps} eps · ${newest} new + ${outliers} out`
              : `${maxEps} eps · Newest only`;

    return (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="flex items-start gap-3 rounded-xl border border-border/80 bg-card px-3.5 py-3">
                <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#2CBAC6]" />
                <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Ongoing checks
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                        {acqMode ? (acqMode === 'automatic' ? 'Automatic' : 'By request') : 'Loading…'}
                        {acqLimit ? ` · ${acqLimit}/run` : ''}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">Default for live sources</p>
                </div>
            </div>

            <div
                className={cn(
                    'flex items-start gap-3 rounded-xl border bg-card px-3.5 py-3',
                    graphIdleTrap ? 'border-amber-500/50 bg-amber-500/[0.04]' : 'border-border/80',
                )}
            >
                <Compass
                    className={cn(
                        'mt-0.5 h-4 w-4 shrink-0',
                        graphIdleTrap ? 'text-amber-500' : 'text-[#2CBAC6]',
                    )}
                />
                <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Discovery graph
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-foreground">
                            {!config
                                ? 'Loading…'
                                : !config.intelligence_enabled
                                  ? 'Disabled'
                                  : `${providerCount} / ${GRAPH_PROVIDERS.length} active`}
                        </p>
                        {graphIdleTrap && (
                            <Badge variant="warning" className="h-4 px-1.5 text-[10px]">
                                Idle
                            </Badge>
                        )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {graphIdleTrap
                            ? 'Graph is ON with 0 providers'
                            : config?.intelligence_enabled
                              ? 'Relation-based discovery live'
                              : 'Manual runs & imports only'}
                    </p>
                </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-border/80 bg-card px-3.5 py-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#2CBAC6]" />
                <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Automation
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                        {!config
                            ? 'Loading…'
                            : config.automation_enabled
                              ? `Every ${config.sweep_interval_hours || 24}h`
                              : 'Manual only'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {config
                            ? `${config.max_candidates_per_profile || 15} max/interest · ${config.recency_window_days || 30}d window`
                            : 'Scheduled sweep cadence'}
                    </p>
                </div>
            </div>

            <div
                className={cn(
                    'flex items-start gap-3 rounded-xl border bg-card px-3.5 py-3',
                    config && maxEps === 0 ? 'border-amber-500/50 bg-amber-500/[0.04]' : 'border-border/80',
                )}
            >
                <Layers
                    className={cn(
                        'mt-0.5 h-4 w-4 shrink-0',
                        config && maxEps === 0 ? 'text-amber-500' : 'text-[#2CBAC6]',
                    )}
                />
                <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Approval backfill
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                        {config ? backfillLabel : 'Loading…'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Initial pull on new source approval
                    </p>
                </div>
            </div>
        </div>
    );
}

export function MediaDiscoveryPolicyPanel({ config }: { config: DiscoveryConfig }) {
    const update = useUpdateDiscoveryConfig();
    const buildGraph = useBuildGraph();
    const savedDraft = useMemo(() => draftFromConfig(config), [config]);
    const [draft, setDraft] = useState<PolicyDraft>(savedDraft);
    const [showAdvancedGates, setShowAdvancedGates] = useState(false);

    const dirty = useMemo(() => {
        return (Object.keys(savedDraft) as (keyof PolicyDraft)[]).some(
            (key) => draft[key] !== savedDraft[key],
        );
    }, [draft, savedDraft]);

    useEffect(() => {
        if (!dirty) {
            setDraft(savedDraft);
        }
    }, [savedDraft, dirty]);

    const activeProviders = countEnabledProviders(draft);
    const savedActiveProviders = countEnabledProviders(savedDraft);
    const graphIdleWarning = draft.intelligence_enabled && activeProviders === 0;

    const validation = useMemo(() => {
        const sweepInterval = parseIntInRange(draft.sweep_interval_hours, 1, 168);
        const graphInterval = parseIntInRange(draft.graph_build_interval_hours, 1, 168);
        const maxCandidates = parseIntInRange(draft.max_candidates_per_profile, 1, 100);
        const recencyDays = parseIntInRange(draft.recency_window_days, 1, 365);
        const promotionThreshold = parseFloatInRange(draft.promotion_threshold, 0, 1);
        const minConfidence = parseFloatInRange(draft.min_confidence, 0, 1);
        const minRelevance = parseFloatInRange(draft.min_relevance, 0, 1);
        const maxEpisodes = parseIntInRange(draft.media_initial_max_episodes, 0, 100);
        const newestCount = parseIntInRange(draft.media_initial_newest_count, 0, 50);
        const outlierCount = parseIntInRange(draft.media_initial_outlier_count, 0, 50);
        const weightOutlier = parseFloatInRange(draft.weight_outlier, 0, 1);
        const outlierMultiplier = parseFloatInRange(draft.outlier_min_multiplier, 1, 20);
        const outlierSample = parseIntInRange(draft.outlier_min_sample_size, 3, 50);

        const errors: string[] = [];
        if (sweepInterval === null) errors.push('Sweep interval must be 1–168 hours.');
        if (graphInterval === null) errors.push('Graph rebuild interval must be 1–168 hours.');
        if (maxCandidates === null) errors.push('Max candidates per interest must be 1–100.');
        if (recencyDays === null) errors.push('Recency window must be 1–365 days.');
        if (promotionThreshold === null) errors.push('Promotion threshold must be 0.00–1.00.');
        if (minConfidence === null) errors.push('Min confidence must be 0.00–1.00.');
        if (minRelevance === null) errors.push('Min relevance must be 0.00–1.00.');
        if (maxEpisodes === null) errors.push('Episodes pulled on approve must be 0–100.');
        if (newestCount === null) errors.push('Newest count must be 0–50.');
        if (outlierCount === null) errors.push('Outlier count must be 0–50.');
        if (weightOutlier === null) errors.push('Graph outlier weight must be 0.00–1.00.');
        if (outlierMultiplier === null) errors.push('Outlier multiplier floor must be 1.0–20.0.');
        if (outlierSample === null) errors.push('Outlier min sample size must be 3–50.');

        return {
            valid: errors.length === 0,
            errors,
            parsed: {
                sweepInterval: sweepInterval ?? 24,
                graphInterval: graphInterval ?? 24,
                maxCandidates: maxCandidates ?? 15,
                recencyDays: recencyDays ?? 30,
                promotionThreshold: promotionThreshold ?? 0.3,
                minConfidence: minConfidence ?? 0.15,
                minRelevance: minRelevance ?? 0.1,
                maxEpisodes: maxEpisodes ?? 5,
                newestCount: newestCount ?? 2,
                outlierCount: outlierCount ?? 3,
                weightOutlier: weightOutlier ?? 0,
                outlierMultiplier: outlierMultiplier ?? 2,
                outlierSample: outlierSample ?? 5,
            },
        };
    }, [draft]);

    const hybridSumExceedsCap =
        draft.media_initial_backfill_strategy === 'hybrid_outlier' &&
        validation.parsed.maxEpisodes > 0 &&
        validation.parsed.newestCount + validation.parsed.outlierCount > validation.parsed.maxEpisodes;

    const patch = (next: Partial<PolicyDraft>) => {
        setDraft((prev) => ({ ...prev, ...next }));
    };

    const enableRecommendedStack = () => {
        patch({
            intelligence_enabled: true,
            youtube_discovery_enabled: true,
            podcast_discovery_enabled: true,
            apple_related_enabled: true,
        });
    };

    const resetToDefaults = () => {
        setDraft(RECOMMENDED_DEFAULTS);
    };

    const discard = () => {
        setDraft(savedDraft);
    };

    const handleSave = () => {
        if (!validation.valid || !dirty || update.isPending) return;
        const p = validation.parsed;
        update.mutate({
            ...config,
            intelligence_enabled: draft.intelligence_enabled,
            youtube_discovery_enabled: draft.youtube_discovery_enabled,
            podcast_discovery_enabled: draft.podcast_discovery_enabled,
            youtube_related_enabled: draft.youtube_related_enabled,
            apple_related_enabled: draft.apple_related_enabled,
            spotify_discovery_enabled: draft.spotify_discovery_enabled,
            short_form_bridge_enabled: draft.short_form_bridge_enabled,
            reddit_discovery_enabled: draft.reddit_discovery_enabled,
            automation_enabled: draft.automation_enabled,
            sweep_interval_hours: p.sweepInterval,
            graph_build_interval_hours: p.graphInterval,
            max_candidates_per_profile: p.maxCandidates,
            recency_window_days: p.recencyDays,
            promotion_threshold: p.promotionThreshold,
            min_confidence: p.minConfidence,
            min_relevance: p.minRelevance,
            media_initial_max_episodes: p.maxEpisodes,
            media_initial_backfill_strategy: draft.media_initial_backfill_strategy,
            media_initial_newest_count: p.newestCount,
            media_initial_outlier_count: p.outlierCount,
            weight_outlier: p.weightOutlier,
            outlier_min_multiplier: p.outlierMultiplier,
            outlier_min_sample_size: p.outlierSample,
        });
    };

    return (
        <section className="flex flex-col justify-between overflow-hidden rounded-xl border border-border/80 bg-card">
            {/* Header matching MediaAcquisitionSettingsCard */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                <div className="flex items-center gap-2">
                    <Compass className="h-4 w-4 text-[#2CBAC6]" />
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">
                            Discovery, automation &amp; approval backfill
                        </h2>
                        <p className="text-[11px] text-muted-foreground">
                            Controls how new media channels are discovered, scheduled, and initially backfilled when approved.
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-1.5">
                    <Badge
                        variant={
                            graphIdleWarning
                                ? 'warning'
                                : draft.intelligence_enabled
                                  ? 'info'
                                  : 'secondary'
                        }
                        className="h-5 whitespace-nowrap px-2 text-[10px]"
                    >
                        {draft.intelligence_enabled
                            ? `Graph: ${activeProviders}/${GRAPH_PROVIDERS.length}`
                            : 'Graph off'}
                    </Badge>
                    <Badge
                        variant={draft.automation_enabled ? 'success' : 'secondary'}
                        className="h-5 whitespace-nowrap px-2 text-[10px]"
                    >
                        {draft.automation_enabled ? `Every ${draft.sweep_interval_hours || '24'}h` : 'Manual sweeps'}
                    </Badge>
                </div>
            </div>

            <div className="divide-y divide-border/60">
                {/* Section A: Discovery Graph & Providers */}
                <div className="space-y-3.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Discovery graph &amp; providers
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Master switch for relation-based discovery across YouTube, podcast directories, and social bridges.
                            </p>
                        </div>
                        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border/70 bg-background/50 px-3 py-1.5">
                            <span className="text-xs font-semibold text-foreground">Source graph</span>
                            <Switch
                                checked={draft.intelligence_enabled}
                                onCheckedChange={(v) => patch({ intelligence_enabled: v })}
                            />
                        </label>
                    </div>

                    {graphIdleWarning && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                            <div className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                                <div>
                                    <p className="font-semibold text-foreground">
                                        Source graph is ON, but 0 providers are enabled
                                    </p>
                                    <p className="mt-0.5 text-muted-foreground">
                                        Graph builds will return no new candidates until at least one provider below is turned on.
                                    </p>
                                </div>
                            </div>
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-7 border-amber-500/40 bg-background/80 text-xs hover:bg-background"
                                onClick={enableRecommendedStack}
                            >
                                <Sparkles className="mr-1.5 h-3.5 w-3.5 text-amber-500" />
                                Enable recommended stack
                            </Button>
                        </div>
                    )}

                    {!draft.intelligence_enabled && (
                        <p className="text-xs text-muted-foreground">
                            Turn on <span className="font-medium text-foreground">Source graph</span> above to activate relation-based providers. Manual interest sweeps and YouTube imports still work while the graph is off.
                        </p>
                    )}

                    <div
                        className={cn(
                            'grid gap-2.5 sm:grid-cols-2 transition-opacity',
                            !draft.intelligence_enabled && 'opacity-55',
                        )}
                    >
                        {GRAPH_PROVIDERS.map((provider) => {
                            const checked = draft[provider.key];
                            return (
                                <label
                                    key={provider.key}
                                    className={cn(
                                        'flex items-start justify-between gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                                        draft.intelligence_enabled ? 'cursor-pointer' : 'cursor-not-allowed',
                                        checked && draft.intelligence_enabled
                                            ? 'border-[#2CBAC6]/50 bg-[#2CBAC6]/[0.06]'
                                            : 'border-border/70 bg-background/40 hover:border-border',
                                    )}
                                >
                                    <div className="min-w-0 space-y-0.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-xs font-semibold text-foreground">
                                                {provider.label}
                                            </span>
                                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                                {provider.badge}
                                            </span>
                                        </div>
                                        <p className="text-[11px] leading-snug text-muted-foreground">
                                            {provider.hint}
                                        </p>
                                    </div>
                                    <Switch
                                        className="mt-0.5 shrink-0"
                                        disabled={!draft.intelligence_enabled}
                                        checked={checked}
                                        onCheckedChange={(v) => patch({ [provider.key]: v } as Partial<PolicyDraft>)}
                                    />
                                </label>
                            );
                        })}
                    </div>
                </div>

                {/* Section B: Automation & Sweep Cadence */}
                <div className="space-y-3.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Automation &amp; sweep cadence
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Schedule background discovery sweeps and configure candidate limits for both scheduled and manual runs.
                            </p>
                        </div>
                        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border/70 bg-background/50 px-3 py-1.5">
                            <span className="text-xs font-semibold text-foreground">Scheduled sweeps</span>
                            <Switch
                                checked={draft.automation_enabled}
                                onCheckedChange={(v) => patch({ automation_enabled: v })}
                            />
                        </label>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div
                            className={cn(
                                'space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3 transition-opacity',
                                !draft.automation_enabled && 'opacity-60',
                            )}
                        >
                            <label htmlFor="policy-sweep-interval" className="block text-xs font-semibold text-foreground">
                                Sweep interval (hrs)
                            </label>
                            <Input
                                id="policy-sweep-interval"
                                type="number"
                                min={1}
                                max={168}
                                value={draft.sweep_interval_hours}
                                onChange={(e) => patch({ sweep_interval_hours: e.target.value })}
                                className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Hours between automated interest sweeps (1–168).
                            </p>
                        </div>

                        <div
                            className={cn(
                                'space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3 transition-opacity',
                                (!draft.automation_enabled || !draft.intelligence_enabled) && 'opacity-60',
                            )}
                        >
                            <label htmlFor="policy-graph-interval" className="block text-xs font-semibold text-foreground">
                                Graph rebuild (hrs)
                            </label>
                            <Input
                                id="policy-graph-interval"
                                type="number"
                                min={1}
                                max={168}
                                value={draft.graph_build_interval_hours}
                                onChange={(e) => patch({ graph_build_interval_hours: e.target.value })}
                                className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Hours between automated source-graph rebuilds.
                            </p>
                        </div>

                        <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3">
                            <label htmlFor="policy-max-candidates" className="block text-xs font-semibold text-foreground">
                                Max candidates / interest
                            </label>
                            <Input
                                id="policy-max-candidates"
                                type="number"
                                min={1}
                                max={100}
                                value={draft.max_candidates_per_profile}
                                onChange={(e) => patch({ max_candidates_per_profile: e.target.value })}
                                className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Cap per interest run (scheduled &amp; manual).
                            </p>
                        </div>

                        <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3">
                            <label htmlFor="policy-recency-days" className="block text-xs font-semibold text-foreground">
                                Recency window (days)
                            </label>
                            <Input
                                id="policy-recency-days"
                                type="number"
                                min={1}
                                max={365}
                                value={draft.recency_window_days}
                                onChange={(e) => patch({ recency_window_days: e.target.value })}
                                className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                How recent sampled uploads should be.
                            </p>
                        </div>
                    </div>

                    {/* Collapsible Advanced Quality Gates */}
                    <div className="rounded-lg border border-border/70 bg-background/30">
                        <button
                            type="button"
                            onClick={() => setShowAdvancedGates((v) => !v)}
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                        >
                            <span className="inline-flex items-center gap-1.5">
                                <SlidersHorizontal className="h-3.5 w-3.5 text-[#2CBAC6]" />
                                Advanced quality gates
                                <span className="font-mono text-[11px] opacity-75">
                                    (promotion {draft.promotion_threshold} · conf {draft.min_confidence} · rel {draft.min_relevance})
                                </span>
                            </span>
                            {showAdvancedGates ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                            )}
                        </button>
                        {showAdvancedGates && (
                            <div className="grid gap-3 border-t border-border/60 p-3 sm:grid-cols-3">
                                <div className="space-y-1">
                                    <label htmlFor="policy-promotion-threshold" className="block text-xs font-semibold text-foreground">
                                        Promotion threshold
                                    </label>
                                    <Input
                                        id="policy-promotion-threshold"
                                        type="number"
                                        min={0}
                                        max={1}
                                        step={0.05}
                                        value={draft.promotion_threshold}
                                        onChange={(e) => patch({ promotion_threshold: e.target.value })}
                                        className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                                    />
                                    <p className="text-[11px] text-muted-foreground">
                                        Min composite score to promote graph nodes into Finding (0–1).
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="policy-min-confidence" className="block text-xs font-semibold text-foreground">
                                        Min confidence
                                    </label>
                                    <Input
                                        id="policy-min-confidence"
                                        type="number"
                                        min={0}
                                        max={1}
                                        step={0.05}
                                        value={draft.min_confidence}
                                        onChange={(e) => patch({ min_confidence: e.target.value })}
                                        className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                                    />
                                    <p className="text-[11px] text-muted-foreground">
                                        Floor for candidate quality/health confidence (0–1).
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="policy-min-relevance" className="block text-xs font-semibold text-foreground">
                                        Min relevance
                                    </label>
                                    <Input
                                        id="policy-min-relevance"
                                        type="number"
                                        min={0}
                                        max={1}
                                        step={0.05}
                                        value={draft.min_relevance}
                                        onChange={(e) => patch({ min_relevance: e.target.value })}
                                        className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                                    />
                                    <p className="text-[11px] text-muted-foreground">
                                        Floor for semantic topic match to an interest (0–1).
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Section C: Approval Backfill & Outlier Scoring */}
                <div className="space-y-4 p-4">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Approval backfill &amp; outlier scoring
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Governs the initial episode pull when you approve a newly discovered channel. Ongoing source checks use the run limit in the card above.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/40 px-3.5 py-3">
                        <div className="min-w-0 flex-1">
                            <label htmlFor="policy-max-episodes" className="block text-xs font-semibold text-foreground">
                                Episodes pulled on approve
                            </label>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                                Caps the first fetch on a newly approved channel so deep back-catalogs don&apos;t flood storage.
                            </p>
                            {validation.parsed.maxEpisodes === 0 && (
                                <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-500">
                                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                    0 = uncapped (pulls full back-catalog — not recommended).
                                </p>
                            )}
                        </div>
                        <Input
                            id="policy-max-episodes"
                            type="number"
                            min={0}
                            max={100}
                            value={draft.media_initial_max_episodes}
                            onChange={(e) => patch({ media_initial_max_episodes: e.target.value })}
                            className="h-8 w-20 bg-background/80 font-mono text-xs tabular-nums"
                        />
                    </div>

                    <div className="space-y-2.5">
                        <p className="text-xs font-semibold text-foreground">Initial backfill strategy</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {(
                                [
                                    {
                                        value: 'newest_only',
                                        title: 'Newest only',
                                        desc: `Pulls the ${validation.parsed.maxEpisodes || 'all'} most-recent episodes chronologically.`,
                                    },
                                    {
                                        value: 'hybrid_outlier',
                                        title: 'Hybrid (newest + top outliers)',
                                        desc: `Pulls ${validation.parsed.newestCount} newest + top ${validation.parsed.outlierCount} outlier episodes (≥ ${validation.parsed.outlierMultiplier}× channel median).`,
                                    },
                                ] as const
                            ).map((opt) => {
                                const selected = draft.media_initial_backfill_strategy === opt.value;
                                return (
                                    <label
                                        key={opt.value}
                                        className={cn(
                                            'flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition-colors',
                                            selected
                                                ? 'border-[#2CBAC6]/60 bg-[#2CBAC6]/[0.08]'
                                                : 'border-border/70 bg-background/40 hover:border-border hover:bg-muted/20',
                                        )}
                                    >
                                        <input
                                            type="radio"
                                            name="media-initial-backfill-strategy"
                                            value={opt.value}
                                            checked={selected}
                                            onChange={() => patch({ media_initial_backfill_strategy: opt.value })}
                                            className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#2CBAC6] [color-scheme:light] dark:[color-scheme:dark]"
                                        />
                                        <span className="min-w-0">
                                            <span className="block font-semibold text-foreground">{opt.title}</span>
                                            <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                                                {opt.desc}
                                            </span>
                                        </span>
                                    </label>
                                );
                            })}
                        </div>

                        {draft.media_initial_backfill_strategy === 'hybrid_outlier' && (
                            <div className="space-y-2.5 rounded-lg border border-[#2CBAC6]/30 bg-[#2CBAC6]/[0.04] p-3">
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <label htmlFor="policy-newest-count" className="block text-xs font-semibold text-foreground">
                                                Newest episodes
                                            </label>
                                            <p className="text-[11px] text-muted-foreground">Always pull latest N uploads</p>
                                        </div>
                                        <Input
                                            id="policy-newest-count"
                                            type="number"
                                            min={0}
                                            max={50}
                                            value={draft.media_initial_newest_count}
                                            onChange={(e) => patch({ media_initial_newest_count: e.target.value })}
                                            className="h-8 w-20 bg-background/80 font-mono text-xs tabular-nums"
                                        />
                                    </div>
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <label htmlFor="policy-outlier-count" className="block text-xs font-semibold text-foreground">
                                                Top outlier episodes
                                            </label>
                                            <p className="text-[11px] text-muted-foreground">Highest views ÷ median</p>
                                        </div>
                                        <Input
                                            id="policy-outlier-count"
                                            type="number"
                                            min={0}
                                            max={50}
                                            value={draft.media_initial_outlier_count}
                                            onChange={(e) => patch({ media_initial_outlier_count: e.target.value })}
                                            className="h-8 w-20 bg-background/80 font-mono text-xs tabular-nums"
                                        />
                                    </div>
                                </div>
                                {hybridSumExceedsCap && (
                                    <p className="flex items-center gap-1.5 text-[11px] text-amber-500">
                                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                        {validation.parsed.newestCount} newest + {validation.parsed.outlierCount} outliers exceeds the {validation.parsed.maxEpisodes}-episode cap — outliers will be clamped to {Math.max(0, validation.parsed.maxEpisodes - validation.parsed.newestCount)} on approval.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3">
                            <label htmlFor="policy-weight-outlier" className="block text-xs font-semibold text-foreground">
                                Graph outlier weight
                            </label>
                            <Input
                                id="policy-weight-outlier"
                                type="number"
                                min={0}
                                max={1}
                                step={0.05}
                                value={draft.weight_outlier}
                                onChange={(e) => patch({ weight_outlier: e.target.value })}
                                className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Weight for breakout momentum in graph promotion (0–1).
                            </p>
                        </div>

                        <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3">
                            <label htmlFor="policy-outlier-multiplier" className="block text-xs font-semibold text-foreground">
                                Outlier multiplier floor
                            </label>
                            <Input
                                id="policy-outlier-multiplier"
                                type="number"
                                min={1}
                                max={20}
                                step={0.5}
                                value={draft.outlier_min_multiplier}
                                onChange={(e) => patch({ outlier_min_multiplier: e.target.value })}
                                className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Min views ÷ channel median to count as an outlier (×).
                            </p>
                        </div>

                        <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3">
                            <label htmlFor="policy-outlier-sample" className="block text-xs font-semibold text-foreground">
                                Outlier min sample size
                            </label>
                            <Input
                                id="policy-outlier-sample"
                                type="number"
                                min={3}
                                max={50}
                                value={draft.outlier_min_sample_size}
                                onChange={(e) => patch({ outlier_min_sample_size: e.target.value })}
                                className="h-8 bg-background/80 font-mono text-xs tabular-nums"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Minimum sampled episodes before computing median (≥ 3).
                            </p>
                        </div>
                    </div>

                    {!validation.valid && (
                        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                            {validation.errors[0]}
                        </div>
                    )}
                </div>
            </div>

            {/* Unified Footer matching MediaAcquisitionSettingsCard */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-muted/15 px-4 py-2.5">
                <span className={cn('text-[11px]', dirty ? 'font-medium text-amber-500' : 'text-muted-foreground')}>
                    {dirty
                        ? 'Unsaved discovery policy changes'
                        : config.updated_at
                          ? `Saved · Updated ${new Date(config.updated_at).toLocaleString()}`
                          : 'Saved discovery policy'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                    {config.intelligence_enabled && savedActiveProviders > 0 && !dirty && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            disabled={buildGraph.isPending}
                            onClick={() => buildGraph.mutate()}
                        >
                            {buildGraph.isPending ? (
                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Radar className="mr-1.5 h-3.5 w-3.5 text-[#2CBAC6]" />
                            )}
                            Build graph now
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs text-muted-foreground"
                        disabled={update.isPending}
                        onClick={resetToDefaults}
                        title="Load recommended defaults into draft"
                    >
                        <RotateCcw className="mr-1 h-3 w-3" />
                        Reset defaults
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        disabled={!dirty || update.isPending}
                        onClick={discard}
                    >
                        Discard changes
                    </Button>
                    <Button
                        size="sm"
                        className="h-7 text-xs"
                        disabled={!dirty || !validation.valid || update.isPending}
                        onClick={handleSave}
                    >
                        {update.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Save policy
                    </Button>
                </div>
            </div>
        </section>
    );
}
