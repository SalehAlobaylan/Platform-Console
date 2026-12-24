'use client';

import { useMemo } from 'react';
import Link from '@/lib/console-link';
import { usePathname, useRouter, useSearchParams } from '@/lib/navigation';
import {
    AlertTriangle,
    ArrowRight,
    BadgeCheck,
    Camera,
    ExternalLink,
    Film,
    Filter,
    Headphones,
    Loader2,
    Newspaper,
    Pencil,
    Plus,
    Radar,
    Settings2,
    Sparkles,
    Upload,
    Users,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CreatorRadarCard } from '@/components/platform/sources/creator-radar-card';
import { ShortFormImportPanel } from '@/components/platform/sources/short-form-import-panel';
import { ShortFormPolicyCard } from '@/components/platform/sources/short-form-policy-card';
import { ShortFormDecisionsCard } from '@/components/platform/sources/short-form-decisions-card';
import { SeriesStitchingCard } from '@/components/platform/sources/series-stitching-card';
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
const SUB_TABS = ['creators', 'radar', 'import', 'log', 'policy'] as const;
type ShortFormSubTab = (typeof SUB_TABS)[number];

function readSubTab(raw: string | null): ShortFormSubTab {
    return SUB_TABS.includes(raw as ShortFormSubTab) ? (raw as ShortFormSubTab) : 'creators';
}

/**
 * ShortFormHub — structured hybrid intake workspace for TikTok & Instagram creators,
 * organized into 5 focused sub-tabs:
 * Creators | Radar | Import | Routing Log | Policy.
 */
export function ShortFormHub({ sources, isLoading }: ShortFormHubProps) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const subTab = readSubTab(searchParams.get('sub'));
    const setSubTab = (next: ShortFormSubTab) => {
        const params = new URLSearchParams(searchParams);
        params.set('tab', 'short-form');
        if (next === 'creators') params.delete('sub');
        else params.set('sub', next);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    };

    const pullingEnv = usePullingEnvironment();
    const shortFormPolicy = useShortFormPolicy();
    const updateShortForm = useUpdateShortFormPolicy();
    const applyPreset = useApplyPlatformPreset();
    const recentDecisions = useShortFormDecisions({ limit: 200 });
    const creators = useMemo(() => sources.filter(isShortFormSource), [sources]);

    const yieldBySourceId = useMemo(() => {
        const stats = new Map<
            string,
            { total: number; survived: number; news: number; pods: number; clips: number }
        >();
        for (const d of recentDecisions.data?.data ?? []) {
            const cur = stats.get(d.source_id) ?? {
                total: 0,
                survived: 0,
                news: 0,
                pods: 0,
                clips: 0,
            };
            cur.total++;
            if (d.route_class !== 'visual_noise_drop') cur.survived++;
            if (d.route_class === 'spoken_news_dispatch' || d.route_class === 'carousel_explainer') {
                cur.news++;
            } else if (d.route_class === 'long_spoken_pod' || d.route_class === 'multi_part_series') {
                cur.pods++;
            } else if (d.route_class === 'podcast_clip_pointer') {
                cur.clips++;
            }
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
        <div className="space-y-5">
            {/* Top Action & Monid Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/60 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-0.5">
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
                                        : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200',
                                )}
                            >
                                <Sparkles className="h-3 w-3" />
                                Providers: {monidConnected ? 'Monid Connected' : 'Key missing'}
                                <ExternalLink className="h-2.5 w-2.5" />
                            </Link>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        Follow a creator once; Wahb screens every post zero-byte and fans out survivors to News, Pods, or Media Finding.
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

            {/* Compact Dual-Lane Fan-Out Legend (Creators overview only to keep Radar/Import/Log/Policy uncluttered) */}
            {subTab === 'creators' && (
                <div className="grid gap-2 rounded-lg border border-border/70 bg-muted/15 px-3.5 py-2.5 text-xs md:grid-cols-3">
                    <div className="flex items-start gap-2">
                        <Newspaper className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
                        <div className="min-w-0">
                            <span className="font-semibold text-foreground">News lane</span>
                            <p className="text-[11px] text-muted-foreground">
                                Short spoken clips &amp; photo carousels → Dispatches, OCR articles &amp; optional companion audio.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-2">
                        <Headphones className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2CBAC6]" />
                        <div className="min-w-0">
                            <span className="font-semibold text-foreground">Pods lane</span>
                            <p className="text-[11px] text-muted-foreground">
                                Long spoken videos (≥ 270s) &amp; stitched Part 1..N series → audio-first Pods episodes.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-2">
                        <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <div className="min-w-0">
                            <span className="font-semibold text-foreground">Media Finding bridge</span>
                            <p className="text-[11px] text-muted-foreground">
                                Viral podcast clips resolve back to parent YouTube/RSS shows in{' '}
                                <Link
                                    href="/platform/media/sources?tab=finding"
                                    className="font-medium text-primary underline underline-offset-4"
                                >
                                    Media Sources
                                </Link>
                                .
                            </p>
                        </div>
                    </div>
                </div>
            )}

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
                                    ? 'TikTok (Tier 2 · $0.00015/call) and Instagram (Tier 1 Free) are currently off in Providers & Pulling.'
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

            {/* 4 Focused Sub-Tabs */}
            <Tabs
                value={subTab}
                onValueChange={(value) => setSubTab(value as ShortFormSubTab)}
                className="space-y-4"
            >
                <TabsList className="flex h-auto flex-wrap justify-start">
                    <TabsTrigger value="creators" className="gap-1.5">
                        <Users className="h-3.5 w-3.5" />
                        Creators
                        <Badge variant="secondary" className="ml-0.5 h-4 px-1.5 text-[10px]">
                            {creators.length}
                        </Badge>
                    </TabsTrigger>
                    <TabsTrigger value="radar" className="gap-1.5">
                        <Radar className="h-3.5 w-3.5" />
                        Radar
                    </TabsTrigger>
                    <TabsTrigger value="import" className="gap-1.5">
                        <Upload className="h-3.5 w-3.5" />
                        Import
                    </TabsTrigger>
                    <TabsTrigger value="log" className="gap-1.5">
                        <Filter className="h-3.5 w-3.5" />
                        Routing Log
                        {(recentDecisions.data?.total ?? 0) > 0 && (
                            <span className="text-[11px] text-muted-foreground">
                                ({recentDecisions.data?.total})
                            </span>
                        )}
                    </TabsTrigger>
                    <TabsTrigger value="policy" className="gap-1.5">
                        <Settings2 className="h-3.5 w-3.5" />
                        Policy
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="creators" className="space-y-4">
                    <Card>
                        <CardHeader className="pb-3">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-base">
                                        Short-Form Creators ({creators.length})
                                    </CardTitle>
                                    <CardDescription>
                                        Active TikTok and Instagram profiles feeding the hybrid intake router.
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
                                        Add a public creator profile or scan topics in the Radar tab to start screening Reels, TikToks, and photo carousels.
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => setSubTab('import')}
                                        >
                                            <Upload className="mr-1.5 h-3.5 w-3.5" />
                                            Import from TikTok / IG
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setSubTab('radar')}
                                        >
                                            <Radar className="mr-1.5 h-3.5 w-3.5" />
                                            Open Creator Radar
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            render={
                                                <Link
                                                    href={`/platform/sources/new?category=short-form&from=${encodeURIComponent(SHORT_FORM_RETURN)}`}
                                                >
                                                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                                                    Add manually
                                                </Link>
                                            }
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div className="divide-y rounded-md border">
                                    {creators.map((creator) => {
                                        const Icon = creator.type === 'TIKTOK' ? Film : Camera;
                                        const modeLabel = creator.normalization_mode
                                            ? NORMALIZATION_MODE_LABELS[creator.normalization_mode]
                                            : NORMALIZATION_MODE_LABELS.auto_route;
                                        const st = yieldBySourceId.get(creator.id);
                                        const yieldPct =
                                            st && st.total >= 10
                                                ? Math.round((st.survived / st.total) * 100)
                                                : null;

                                        return (
                                            <div
                                                key={creator.id}
                                                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                                            >
                                                <div className="min-w-0 flex-1 space-y-0.5">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                                        <span className="truncate font-medium" dir="auto">
                                                            <bdi dir="auto">{creator.name}</bdi>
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
                                                        {st && st.news > 0 && (
                                                            <Badge variant="outline" className="border-sky-500/30 bg-sky-500/10 text-[10px] text-sky-700 dark:text-sky-300">
                                                                News: {st.news}
                                                            </Badge>
                                                        )}
                                                        {st && st.pods > 0 && (
                                                            <Badge variant="outline" className="border-cyan-500/30 bg-cyan-500/10 text-[10px] text-cyan-700 dark:text-cyan-300">
                                                                Pods: {st.pods}
                                                            </Badge>
                                                        )}
                                                        {yieldPct !== null && yieldPct < 15 && (
                                                            <Badge
                                                                variant="outline"
                                                                className="gap-1 border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-200"
                                                            >
                                                                <AlertTriangle className="h-3 w-3" />
                                                                Low yield ({yieldPct}%)
                                                            </Badge>
                                                        )}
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
                </TabsContent>

                <TabsContent value="radar" className="space-y-4">
                    <CreatorRadarCard onOpenImport={() => setSubTab('import')} />
                </TabsContent>

                <TabsContent value="import" className="space-y-4">
                    <ShortFormImportPanel
                        existingSources={creators}
                        onReviewInRadar={() => setSubTab('radar')}
                    />
                </TabsContent>

                <TabsContent value="log" className="space-y-5">
                    <ShortFormDecisionsCard />
                    <SeriesStitchingCard buffersOnly />
                </TabsContent>

                <TabsContent value="policy" className="space-y-4">
                    <ShortFormPolicyCard />
                </TabsContent>
            </Tabs>
        </div>
    );
}
