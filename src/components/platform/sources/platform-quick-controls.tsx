'use client';

import { useMemo, useState } from 'react';
import {
    AlertTriangle,
    Camera,
    CheckCircle2,
    Film,
    Loader2,
    MessageSquare,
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
import { Switch } from '@/components/ui/switch';
import {
    useApplyPlatformPreset,
    useExternalProviderPolicies,
    type ManagedPlatformId,
    type PlatformPresetMode,
} from '@/hooks/use-platform-monid-controls';
import { useShortFormPolicy, useUpdateShortFormPolicy } from '@/hooks/use-short-form-policy';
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
    const updateShortForm = useUpdateShortFormPolicy();
    const applyPreset = useApplyPlatformPreset();
    const [pendingPlatform, setPendingPlatform] = useState<ManagedPlatformId | null>(null);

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
        setPendingPlatform(spec.id);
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
                onSettled: () => setPendingPlatform(null),
            },
        );
    };

    const shortFormSpecs = PLATFORM_SPECS.filter((s) => s.group === 'short-form');
    const boosterSpecs = PLATFORM_SPECS.filter((s) => s.group === 'boosters');

    const renderCard = (spec: PlatformCardSpec) => {
        const Icon = spec.icon;
        const activeMode = spec.detectMode(byCap);
        const route = routeByType.get(spec.sourceType);
        const isSavingThis = pendingPlatform === spec.id && applyPreset.isPending;
        const isReady = route?.ready ?? activeMode !== 'off';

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
                        <Badge
                            variant={isReady ? 'success' : 'warning'}
                            className="gap-1 text-[10px]"
                        >
                            {isReady ? (
                                <CheckCircle2 className="h-3 w-3" />
                            ) : (
                                <AlertTriangle className="h-3 w-3" />
                            )}
                            {route?.primary_origin_label ?? (activeMode === 'off' ? 'Off' : 'Enabled')}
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
                                {isSavingThis && !selected ? (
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
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Sparkles className="h-4 w-4 text-emerald-500" />
                            Quick Platform Controls
                        </CardTitle>
                        <CardDescription>
                            Enable or disable Monid routing per platform in one click. Wahb automatically configures all underlying capabilities with safe per-call cost ceilings ($0.005 max).
                        </CardDescription>
                    </div>

                    {shortFormPolicy.data && (
                        <div className="flex items-center gap-2.5 rounded-md border bg-muted/20 px-3 py-1.5">
                            <div className="text-right">
                                <div className="text-[11px] font-medium">Short-Form Intake</div>
                                <div className="text-[10px] text-muted-foreground">
                                    {shortFormPolicy.data.enabled
                                        ? 'TikTok & IG fetchers active'
                                        : 'Safe-Off (auto-enables with TikTok/IG)'}
                                </div>
                            </div>
                            <Switch
                                checked={shortFormPolicy.data.enabled}
                                disabled={!canEdit || updateShortForm.isPending}
                                aria-label="Toggle Short-Form Intake"
                                onCheckedChange={(enabled) => updateShortForm.mutate({ enabled })}
                            />
                        </div>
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
                {policiesQuery.isLoading ? (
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
