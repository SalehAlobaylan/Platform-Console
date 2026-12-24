'use client';

import { useMemo, useState } from 'react';
import Link from '@/lib/console-link';
import {
    AlertTriangle,
    ArrowUpRight,
    Camera,
    CheckCircle2,
    Film,
    Loader2,
    MessageSquare,
    RefreshCw,
    Send,
    Sparkles,
    Tv,
    Twitter,
    type LucideIcon,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
    useApplyPlatformPreset,
    useExternalProviderPolicies,
    type ManagedPlatformId,
    type PlatformPresetMode,
} from '@/hooks/use-platform-monid-controls';
import { useShortFormPolicy } from '@/hooks/use-short-form-policy';
import { cn } from '@/lib/utils';
import type { ExternalProviderPolicy } from '@/lib/api/cms/external-providers';
import type { PullingEnvironmentResponse, PullingRouteInfo } from '@/types/platform/source';

interface PlatformOption {
    mode: PlatformPresetMode;
    label: string;
    recommended?: boolean;
}

interface PlatformCardSpec {
    id: ManagedPlatformId;
    sourceType: string;
    name: string;
    group: 'short-form' | 'boosters';
    icon: LucideIcon;
    description: string;
    costNote: string;
    options: PlatformOption[];
    detectMode: (byCap: Map<string, ExternalProviderPolicy>) => PlatformPresetMode;
}

const PLATFORM_SPECS: PlatformCardSpec[] = [
    {
        id: 'tiktok',
        sourceType: 'TIKTOK',
        name: 'TikTok',
        group: 'short-form',
        icon: Film,
        description:
            'Pull creator videos, transcripts, and comments into the Short-Form Intake router.',
        costNote:
            'Profile feeds require Monid Tier 2 ($0.00015/call). Transcripts, search & comments use Tier 1 Free.',
        options: [
            { mode: 'off', label: 'Off' },
            { mode: 'paid', label: 'Enable (Recommended)', recommended: true },
        ],
        detectMode: (byCap) => {
            const prof = byCap.get('tiktok.profile_videos');
            if (prof?.tier2_paid_enabled) return 'paid';
            return 'off';
        },
    },
    {
        id: 'instagram',
        sourceType: 'INSTAGRAM',
        name: 'Instagram',
        group: 'short-form',
        icon: Camera,
        description:
            'Pull public Reels and photo carousels into News Dispatches, Carousels, and Pods.',
        costNote:
            'Free Tier covers Reels & carousels ($0/call). Paid adds overflow & Reel transcripts ($0.0019–$0.0045/call).',
        options: [
            { mode: 'off', label: 'Off' },
            { mode: 'free', label: 'Free Tier', recommended: true },
            { mode: 'free_plus_paid', label: 'Free + Paid' },
        ],
        detectMode: (byCap) => {
            const reels = byCap.get('instagram.reels');
            if (reels?.tier2_paid_enabled) return 'free_plus_paid';
            if (reels?.tier1_free_enabled) return 'free';
            return 'off';
        },
    },
    {
        id: 'reddit',
        sourceType: 'REDDIT',
        name: 'Reddit',
        group: 'boosters',
        icon: MessageSquare,
        description: 'Pull subreddit posts via Monid without needing Reddit OAuth credentials.',
        costNote: 'Uses Monid Tier 1 Free ($0/call, soft daily cap).',
        options: [
            { mode: 'off', label: 'Off' },
            { mode: 'free', label: 'Free Tier', recommended: true },
        ],
        detectMode: (byCap) =>
            byCap.get('reddit.subreddit_posts')?.tier1_free_enabled ? 'free' : 'off',
    },
    {
        id: 'telegram',
        sourceType: 'TELEGRAM',
        name: 'Telegram',
        group: 'boosters',
        icon: Send,
        description:
            'Fallback for public Telegram text channels when an MTProto session is not configured.',
        costNote: 'Text posts use Monid Tier 2 ($0.00015/call). Audio/voice/video channels still require MTProto.',
        options: [
            { mode: 'off', label: 'MTProto Only' },
            { mode: 'paid', label: 'Monid Fallback' },
        ],
        detectMode: (byCap) =>
            byCap.get('telegram.channel_posts')?.tier2_paid_enabled ? 'paid' : 'off',
    },
    {
        id: 'youtube',
        sourceType: 'YOUTUBE',
        name: 'YouTube',
        group: 'boosters',
        icon: Tv,
        description:
            'Optional Monid backup for channel videos, transcripts, and comments behind native/API.',
        costNote: 'Native RSS/yt-dlp & Data API stay primary. Monid Free adds $0 backup.',
        options: [
            { mode: 'off', label: 'Native / API' },
            { mode: 'free', label: 'Monid Free', recommended: true },
            { mode: 'free_plus_paid', label: 'Free + Paid' },
        ],
        detectMode: (byCap) => {
            const ch = byCap.get('youtube.channel_videos');
            if (ch?.tier2_paid_enabled) return 'free_plus_paid';
            if (ch?.tier1_free_enabled) return 'free';
            return 'off';
        },
    },
    {
        id: 'twitter',
        sourceType: 'TWITTER',
        name: 'Twitter / X',
        group: 'boosters',
        icon: Twitter,
        description:
            'Paid Monid backup when Enrichment X Scraper is rate-limited or unavailable.',
        costNote: 'Enrichment Scraper stays primary ($0). Monid Tier 2 is $0.0005/call.',
        options: [
            { mode: 'off', label: 'Scraper Only' },
            { mode: 'paid', label: 'Monid Fallback' },
        ],
        detectMode: (byCap) =>
            byCap.get('x.user_tweets')?.tier2_paid_enabled ? 'paid' : 'off',
    },
];

interface PlatformQuickControlsProps {
    pullingEnv?: PullingEnvironmentResponse;
    canEdit: boolean;
}

export function PlatformQuickControls({ pullingEnv, canEdit }: PlatformQuickControlsProps) {
    const policiesQuery = useExternalProviderPolicies();
    const shortFormPolicy = useShortFormPolicy();
    const applyPreset = useApplyPlatformPreset();
    const [pendingAction, setPendingAction] = useState<{
        platform: ManagedPlatformId;
        mode: PlatformPresetMode;
    } | null>(null);

    const byCap = useMemo(() => {
        const map = new Map<string, ExternalProviderPolicy>();
        for (const p of policiesQuery.data?.policies ?? []) {
            map.set(p.capability, p);
        }
        return map;
    }, [policiesQuery.data?.policies]);

    const routeByType = useMemo(() => {
        const map = new Map<string, PullingRouteInfo>();
        for (const r of pullingEnv?.routes ?? []) {
            map.set(r.source_type, r);
        }
        return map;
    }, [pullingEnv?.routes]);

    const schemaReady = Boolean(policiesQuery.data?.schema_ready);
    const monidConfigured = pullingEnv?.monid_configured ?? true;
    const controlsDisabled = !canEdit || !schemaReady || applyPreset.isPending;

    const handleSelectMode = (spec: PlatformCardSpec, mode: PlatformPresetMode) => {
        setPendingAction({ platform: spec.id, mode });
        const shouldEnableIntake =
            spec.group === 'short-form' &&
            mode !== 'off' &&
            shortFormPolicy.data?.enabled === false;

        applyPreset.mutate(
            {
                platform: spec.id,
                mode,
                enableShortFormIntake: shouldEnableIntake,
            },
            {
                onSettled: () => setPendingAction(null),
            },
        );
    };

    const shortFormSpecs = PLATFORM_SPECS.filter((s) => s.group === 'short-form');
    const boosterSpecs = PLATFORM_SPECS.filter((s) => s.group === 'boosters');

    const renderCard = (spec: PlatformCardSpec) => {
        const Icon = spec.icon;
        const activeMode = spec.detectMode(byCap);
        const route = routeByType.get(spec.sourceType);
        const hasNativePrimary =
            spec.id === 'telegram' || spec.id === 'youtube' || spec.id === 'twitter';
        const isReady = route ? route.ready : activeMode !== 'off' || hasNativePrimary;
        const isOptionalBoosterOff = !isReady && spec.group === 'boosters' && activeMode === 'off';
        const badgeVariant = isReady ? 'success' : isOptionalBoosterOff ? 'secondary' : 'warning';
        const badgeLabel =
            route?.primary_origin_label ??
            (activeMode !== 'off'
                ? 'Enabled'
                : hasNativePrimary
                  ? (spec.options[0]?.label ?? 'Native')
                  : 'Off');

        return (
            <div
                key={spec.id}
                className={cn(
                    'flex flex-col justify-between gap-3 rounded-lg border p-4 transition-colors',
                    spec.group === 'short-form'
                        ? isReady
                            ? 'border-emerald-500/30 bg-emerald-500/[0.03]'
                            : 'border-border bg-card/70'
                        : 'border-border bg-card/50',
                )}
            >
                <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-md border bg-muted/40">
                                <Icon className="h-3.5 w-3.5 text-foreground" />
                            </span>
                            <span className="text-sm font-semibold">{spec.name}</span>
                        </div>
                        <Badge variant={badgeVariant} className="gap-1 text-[10px]">
                            {isReady ? (
                                <CheckCircle2 className="h-3 w-3" />
                            ) : !isOptionalBoosterOff ? (
                                <AlertTriangle className="h-3 w-3" />
                            ) : null}
                            {badgeLabel}
                        </Badge>
                    </div>

                    <p className="text-xs leading-relaxed text-muted-foreground">
                        {spec.description}
                    </p>
                    <p className="text-[11px] leading-relaxed text-muted-foreground/80">
                        {spec.costNote}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {spec.options.map((opt) => {
                        const selected = activeMode === opt.mode;
                        const isSavingThisOption =
                            applyPreset.isPending &&
                            pendingAction?.platform === spec.id &&
                            pendingAction?.mode === opt.mode;
                        return (
                            <Button
                                key={opt.mode}
                                type="button"
                                size="sm"
                                variant={selected ? 'default' : 'outline'}
                                disabled={controlsDisabled || (!monidConfigured && opt.mode !== 'off')}
                                onClick={() => {
                                    if (!selected) handleSelectMode(spec, opt.mode);
                                }}
                                className={cn(
                                    'h-7 px-2.5 text-xs',
                                    !selected && 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {isSavingThisOption ? (
                                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                ) : null}
                                {opt.label}
                            </Button>
                        );
                    })}
                </div>
            </div>
        );
    };

    return (
        <Card>
            <CardHeader className="pb-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Sparkles className="h-4 w-4 text-emerald-500" />
                            Quick Platform Controls
                        </CardTitle>
                        <CardDescription>
                            Enable or disable Monid transport routing per platform in one click. Wahb automatically configures all underlying capabilities with safe per-call cost ceilings ($0.005 max).
                        </CardDescription>
                    </div>

                    {shortFormPolicy.data && (
                        <Link
                            href="/platform/sources?tab=short-form&sub=policy"
                            className="inline-flex shrink-0 items-center gap-2 rounded-md border bg-muted/20 px-3 py-1.5 text-xs transition-colors hover:border-primary/40 hover:bg-muted/40"
                        >
                            <span
                                className={cn(
                                    'h-2 w-2 rounded-full',
                                    shortFormPolicy.data.enabled ? 'bg-emerald-500' : 'bg-muted-foreground/50',
                                )}
                            />
                            <span className="font-medium text-foreground">
                                Short-Form Intake: {shortFormPolicy.data.enabled ? 'Active' : 'Safe-Off'}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                        </Link>
                    )}
                </div>

                {!monidConfigured && (
                    <div className="mt-3 flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>
                            Monid Mesh key (<code dir="ltr">MONID_API_KEY</code>) is not configured in this environment. Set it before enabling Monid-backed platforms.
                        </span>
                    </div>
                )}

                {policiesQuery.data && !schemaReady && (
                    <div className="mt-3 flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>
                            External provider policy migration is pending — controls are read-only until migrated.
                        </span>
                    </div>
                )}
            </CardHeader>

            <CardContent className="space-y-5">
                {policiesQuery.isError ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-xs text-destructive">
                        <span className="inline-flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            Could not load Monid provider policies. Retry before changing transport modes.
                        </span>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => void policiesQuery.refetch()}
                        >
                            <RefreshCw className="mr-1 h-3 w-3" />
                            Retry
                        </Button>
                    </div>
                ) : policiesQuery.isLoading ? (
                    <div className="grid gap-3 md:grid-cols-2">
                        <Skeleton className="h-36 w-full" />
                        <Skeleton className="h-36 w-full" />
                        <Skeleton className="h-32 w-full" />
                        <Skeleton className="h-32 w-full" />
                    </div>
                ) : (
                    <>
                        <div className="space-y-2">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Short-Form Creators (Requires Monid)
                            </div>
                            <div className="grid gap-3 md:grid-cols-2">
                                {shortFormSpecs.map(renderCard)}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                News &amp; Media Fallbacks (Optional Monid Boosters)
                            </div>
                            <div className="grid gap-3 md:grid-cols-2">
                                {boosterSpecs.map(renderCard)}
                            </div>
                        </div>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
