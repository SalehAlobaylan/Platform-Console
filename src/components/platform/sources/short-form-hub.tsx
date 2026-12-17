'use client';

import { useMemo } from 'react';
import Link from '@/lib/console-link';
import {
    AlertTriangle,
    BadgeCheck,
    Camera,
    ExternalLink,
    Film,
    Loader2,
    Pencil,
    Plus,
    Sparkles,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CreatorRadarCard } from '@/components/platform/sources/creator-radar-card';
import { ShortFormPolicyCard } from '@/components/platform/sources/short-form-policy-card';
import { ShortFormDecisionsCard } from '@/components/platform/sources/short-form-decisions-card';
import { SeriesStitchingCard } from '@/components/platform/sources/series-stitching-card';
import { StoryPerspectivesPolicyCard } from '@/components/platform/sources/story-perspectives-policy-card';
import { useApplyPlatformPreset } from '@/hooks/use-platform-monid-controls';
import { usePullingEnvironment } from '@/hooks/use-pulling-environment';
import { useShortFormDecisions, useShortFormPolicy, useUpdateShortFormPolicy } from '@/hooks/use-short-form-policy';
import { isShortFormSource } from '@/lib/sources/media';
import { cn } from '@/lib/utils';
import {
    NORMALIZATION_MODE_LABELS,
    SOURCE_TYPE_LABELS,
    type ContentSource,
} from '@/types/platform/source';

interface ShortFormHubProps {
    sources: ContentSource[];
    isLoading: boolean;
}

const SHORT_FORM_RETURN = '/platform/sources?tab=short-form';

/**
 * ShortFormHub — single control room for TikTok & Instagram creators,
 * intake routing decisions, and short-form/series/perspectives policies.
 */
export function ShortFormHub({ sources, isLoading }: ShortFormHubProps) {
    const pullingEnv = usePullingEnvironment();
    const shortFormPolicy = useShortFormPolicy();
    const updateShortForm = useUpdateShortFormPolicy();
    const applyPreset = useApplyPlatformPreset();
    const recentDecisions = useShortFormDecisions({ limit: 200 });
    const creators = useMemo(() => sources.filter(isShortFormSource), [sources]);
    const yieldBySourceId = useMemo(() => {
        const stats = new Map<string, { total: number; survived: number }>();
        for (const d of recentDecisions.data?.data ?? []) {
            const cur = stats.get(d.source_id) ?? { total: 0, survived: 0 };
            cur.total++;
            if (d.route_class !== 'visual_noise_drop') cur.survived++;
            stats.set(d.source_id, cur);
        }
        return stats;
    }, [recentDecisions.data]);
    const monidConnected = pullingEnv.data?.monid_configured;

    const tiktokRoute = pullingEnv.data?.routes.find((r) => r.source_type === 'TIKTOK');
    const instagramRoute = pullingEnv.data?.routes.find((r) => r.source_type === 'INSTAGRAM');
    const tiktokReady = tiktokRoute?.ready ?? true;
    const instagramReady = instagramRoute?.ready ?? true;
    const intakeEnabled = shortFormPolicy.data?.enabled ?? true;
    const needsQuickSetup =
        Boolean(monidConnected) && (!tiktokReady || !instagramReady || !intakeEnabled);

    return (
        <div className="space-y-6">
            {/* Top Action & Monid Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/60 px-4 py-3">
                <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">Short-Form Intake (TikTok &amp; Instagram)</span>
                        <Badge variant="outline" className="text-[11px]">
                            Hybrid · Auto-routed to News &amp; Pods
                        </Badge>
                        {monidConnected !== undefined && (
                            <Link
                                href="/platform/sources?tab=monid"
                                className={cn(
                                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-80',
                                    monidConnected
                                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                        : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                                )}
                            >
                                <Sparkles className="h-3 w-3" />
                                Monid: {monidConnected ? 'Connected' : 'Key missing'}
                                <ExternalLink className="h-2.5 w-2.5" />
                            </Link>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        Add TikTok or Instagram creators once; Wahb screens every post zero-byte and routes survivors to News Dispatches, Carousels, Long Pods, or Stitched Series.
                    </p>
                </div>
                <Button
                    size="sm"
                    render={
                        <Link
                            href={`/platform/sources/new?category=short-form&from=${encodeURIComponent(SHORT_FORM_RETURN)}`}
                        >
                            <Plus className="mr-1.5 h-4 w-4" />
                            Add TikTok / Instagram Creator
                        </Link>
                    }
                />
            </div>

            {/* One-Click Readiness Strip when TikTok, Instagram, or Intake is still off */}
            {needsQuickSetup && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/[0.06] px-4 py-3">
                    <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                        <div className="space-y-0.5">
                            <div className="text-xs font-semibold text-foreground">
                                Finish one-click setup to start pulling creators
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {!tiktokReady && !instagramReady
                                    ? 'TikTok (Tier 2 · $0.00015/call) and Instagram (Tier 1 Free) are currently off in Monid.'
                                    : !tiktokReady
                                      ? 'TikTok profile feeds require Monid Tier 2 ($0.00015/call) before creators can pull.'
                                      : !instagramReady
                                        ? 'Instagram Reels & carousels can run on Monid Tier 1 Free ($0/call).'
                                        : 'Monid routes are ready, but Short-Form Intake is still in Safe-Off mode.'}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {!tiktokReady && (
                            <Button
                                type="button"
                                size="sm"
                                disabled={applyPreset.isPending}
                                onClick={() =>
                                    applyPreset.mutate({
                                        platform: 'tiktok',
                                        mode: 'paid',
                                        enableShortFormIntake: !intakeEnabled,
                                    })
                                }
                            >
                                {applyPreset.isPending && (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                )}
                                Enable TikTok ($0.00015/call)
                            </Button>
                        )}
                        {!instagramReady && (
                            <Button
                                type="button"
                                size="sm"
                                variant={tiktokReady ? 'default' : 'outline'}
                                disabled={applyPreset.isPending}
                                onClick={() =>
                                    applyPreset.mutate({
                                        platform: 'instagram',
                                        mode: 'free',
                                        enableShortFormIntake: !intakeEnabled,
                                    })
                                }
                            >
                                Enable Instagram (Free)
                            </Button>
                        )}
                        {tiktokReady && instagramReady && !intakeEnabled && (
                            <Button
                                type="button"
                                size="sm"
                                disabled={updateShortForm.isPending}
                                onClick={() => updateShortForm.mutate({ enabled: true })}
                            >
                                Turn On Short-Form Intake
                            </Button>
                        )}
                    </div>
                </div>
            )}

            {/* Active Creator Roster */}
            <Card>
                <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                        <div>
                            <CardTitle className="text-base">
                                Short-Form Creators ({creators.length})
                            </CardTitle>
                            <CardDescription>
                                Active TikTok and Instagram profiles feeding the intake router.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLoading && creators.length === 0 ? (
                        <div className="space-y-2">
                            <Skeleton className="h-12 w-full" />
                            <Skeleton className="h-12 w-full" />
                        </div>
                    ) : creators.length === 0 ? (
                        <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed py-8 text-center">
                            <p className="text-sm font-medium">No TikTok or Instagram creators added yet</p>
                            <p className="max-w-md text-xs text-muted-foreground">
                                Add a public creator profile to start screening Reels, TikToks, and photo carousels through the short-form intake router.
                            </p>
                            <Button
                                size="sm"
                                variant="outline"
                                className="mt-1"
                                render={
                                    <Link
                                        href={`/platform/sources/new?category=short-form&from=${encodeURIComponent(SHORT_FORM_RETURN)}`}
                                    >
                                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                                        Add first creator
                                    </Link>
                                }
                            />
                        </div>
                    ) : (
                        <div className="divide-y rounded-md border">
                            {creators.map((creator) => {
                                const Icon = creator.type === 'TIKTOK' ? Film : Camera;
                                const modeLabel = creator.normalization_mode
                                    ? NORMALIZATION_MODE_LABELS[creator.normalization_mode]
                                    : NORMALIZATION_MODE_LABELS.auto_route;
                                return (
                                    <div
                                        key={creator.id}
                                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                                    >
                                        <div className="min-w-0 flex-1 space-y-0.5">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                                <span className="truncate font-medium" dir="auto">
                                                    {creator.name}
                                                </span>
                                                <Badge variant="outline" className="text-[10px]">
                                                    {SOURCE_TYPE_LABELS[creator.type]}
                                                </Badge>
                                                <Badge
                                                    variant={creator.is_active ? 'success' : 'secondary'}
                                                    className="text-[10px]"
                                                >
                                                    {creator.is_active ? 'Active' : 'Paused'}
                                                </Badge>
                                                {creator.is_verified_official && (
                                                    <Badge variant="info" className="gap-1 text-[10px]">
                                                        <BadgeCheck className="h-3 w-3" />
                                                        Verified Official
                                                    </Badge>
                                                )}
                                                {(() => {
                                                    const st = yieldBySourceId.get(creator.id);
                                                    if (!st || st.total < 10) return null;
                                                    const pct = Math.round((st.survived / st.total) * 100);
                                                    if (pct >= 15) return null;
                                                    return (
                                                        <Badge
                                                            variant="outline"
                                                            className="gap-1 border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-200"
                                                        >
                                                            <AlertTriangle className="h-3 w-3" />
                                                            Low yield ({pct}%)
                                                        </Badge>
                                                    );
                                                })()}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                                <span>{modeLabel}</span>
                                                {creator.feed_url && (
                                                    <span className="truncate font-mono text-[11px]" dir="ltr">
                                                        · {creator.feed_url}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="h-7 px-2.5 text-xs"
                                            render={
                                                <Link
                                                    href={`/platform/sources/${creator.id}?from=${encodeURIComponent(SHORT_FORM_RETURN)}`}
                                                >
                                                    <Pencil className="mr-1 h-3 w-3" />
                                                    Edit
                                                </Link>
                                            }
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Short-Form Creator Radar (Discover Worthy Creators & One-Off Posts) */}
            <CreatorRadarCard />

            {/* Live Intake Decisions Audit Log */}
            <ShortFormDecisionsCard />

            {/* Grouped Policy Controls */}
            <div className="space-y-4">
                <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                        Short-Form &amp; Normalization Policies
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        Global thresholds and kill switches controlling intake, OCR carousels, series stitching, and story perspectives.
                    </p>
                </div>
                <ShortFormPolicyCard />
                <SeriesStitchingCard />
                <StoryPerspectivesPolicyCard />
            </div>
        </div>
    );
}
