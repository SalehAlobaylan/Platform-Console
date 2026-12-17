'use client';

import { useMemo, useReducer, useState } from 'react';
import Link from '@/lib/console-link';
import {
    AlertTriangle,
    ArrowLeft,
    Camera,
    Check,
    CheckCircle2,
    Clock,
    DollarSign,
    ExternalLink,
    Film,
    Link2,
    Loader2,
    MessageCircle,
    Mic,
    Newspaper,
    PencilLine,
    Play,
    Radio,
    Rss,
    Send,
    Sparkles,
    Twitter,
    Youtube,
    type LucideIcon,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PullOriginBadge } from '@/components/platform/sources/pulling/pull-origin-badge';
import { usePullingEnvironment } from '@/hooks/use-pulling-environment';
import { usePreviewSource } from '@/hooks/use-source-preview';
import { cn } from '@/lib/utils';
import {
    NORMALIZATION_MODE_LABELS,
    SOURCE_TYPE_LABELS,
    type CreateSourceRequest,
    type SourceCategory,
    type SourceType,
} from '@/types/platform/source';

import {
    buildApiConfig,
    buildCreatePayload,
    initialWizardState,
    isConnectValid,
    isSettingsValid,
    wizardReducer,
} from './types';
import { StepConnect } from './step-connect';
import { StepSettings } from './step-settings';

export type OnboardingScope = 'news' | 'media' | 'short-form';

interface SourceOnboardingStudioProps {
    initialScope: OnboardingScope;
    backHref: string;
    onSubmit: (data: CreateSourceRequest, category?: SourceCategory) => void;
    isSubmitting?: boolean;
}

const SCOPE_META: Record<
    OnboardingScope,
    {
        label: string;
        overline: string;
        subtitle: string;
        icon: LucideIcon;
        types: SourceType[];
        defaultType: SourceType;
        ctaLabel: string;
    }
> = {
    news: {
        label: 'News',
        overline: 'News Pipeline',
        subtitle: 'Paste a website, RSS feed, Telegram channel, X profile, or Reddit community.',
        icon: Newspaper,
        types: ['RSS', 'TELEGRAM', 'TWITTER', 'REDDIT'],
        defaultType: 'RSS',
        ctaLabel: 'Create News Source',
    },
    media: {
        label: 'Pods',
        overline: 'Pods Pipeline',
        subtitle: 'Paste a YouTube channel, podcast RSS feed, or audio/video Telegram channel.',
        icon: Radio,
        types: ['YOUTUBE', 'PODCAST', 'TELEGRAM'],
        defaultType: 'YOUTUBE',
        ctaLabel: 'Create Media Source',
    },
    'short-form': {
        label: 'Short-Form',
        overline: 'Hybrid · News & Pods',
        subtitle: 'Add a TikTok or Instagram creator. Wahb screens posts zero-byte and routes survivors automatically.',
        icon: Film,
        types: ['TIKTOK', 'INSTAGRAM'],
        defaultType: 'TIKTOK',
        ctaLabel: 'Create Short-Form Creator',
    },
};

const TYPE_ICONS: Record<SourceType, LucideIcon> = {
    RSS: Rss,
    TELEGRAM: Send,
    TWITTER: Twitter,
    REDDIT: MessageCircle,
    YOUTUBE: Youtube,
    PODCAST: Mic,
    TIKTOK: Film,
    INSTAGRAM: Camera,
    MANUAL: PencilLine,
};

const CADENCE_PRESETS = [
    { label: '15m', minutes: 15 },
    { label: '30m', minutes: 30 },
    { label: '1h', minutes: 60 },
    { label: '3h', minutes: 180 },
    { label: '6h', minutes: 360 },
    { label: '24h', minutes: 1440 },
];

const SCHEME = ['https', '://'].join('');

function detectSourceFromInput(
    raw: string
): { type: SourceType; scope: OnboardingScope; normalizedUrl: string; suggestedName?: string } | null {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length < 3) return null;

    // Handle bare r/subreddit syntax
    const redditBare = trimmed.match(/^\/?r\/([A-Za-z0-9_]{2,50})$/i);
    if (redditBare) {
        const sub = redditBare[1];
        const redditHost = ['www', 'reddit', 'com'].join('.');
        return {
            type: 'REDDIT',
            scope: 'news',
            normalizedUrl: `${SCHEME}${redditHost}/r/${sub}`,
            suggestedName: `r/${sub}`,
        };
    }

    const withScheme = /^[a-z]+:\/\//i.test(trimmed)
        ? trimmed
        : trimmed.includes('.')
          ? `${SCHEME}${trimmed}`
          : null;
    if (!withScheme) return null;

    try {
        const u = new URL(withScheme);
        const host = u.hostname.toLowerCase().replace(/^www\./, '');
        const segs = u.pathname.split('/').filter(Boolean);

        if (host === ['t', 'me'].join('.') || host === ['telegram', 'me'].join('.')) {
            const handle = segs[0] === 's' ? segs[1] : segs[0];
            return {
                type: 'TELEGRAM',
                scope: 'news',
                normalizedUrl: withScheme,
                suggestedName: handle ? `@${handle.replace(/^@/, '')}` : undefined,
            };
        }
        if (host === ['x', 'com'].join('.') || host === ['twitter', 'com'].join('.')) {
            const handle = segs[0];
            return {
                type: 'TWITTER',
                scope: 'news',
                normalizedUrl: withScheme,
                suggestedName: handle ? `@${handle.replace(/^@/, '')}` : undefined,
            };
        }
        if (host.endsWith(['reddit', 'com'].join('.'))) {
            const rIdx = segs.findIndex((s) => s.toLowerCase() === 'r');
            const sub = rIdx >= 0 ? segs[rIdx + 1] : undefined;
            return {
                type: 'REDDIT',
                scope: 'news',
                normalizedUrl: withScheme,
                suggestedName: sub ? `r/${sub}` : undefined,
            };
        }
        if (host.endsWith(['tiktok', 'com'].join('.'))) {
            const handle = segs.find((s) => s.startsWith('@'));
            return {
                type: 'TIKTOK',
                scope: 'short-form',
                normalizedUrl: withScheme,
                suggestedName: handle ?? undefined,
            };
        }
        if (host.endsWith(['instagram', 'com'].join('.'))) {
            const handle = segs[0] && !['p', 'reel', 'reels', 'stories'].includes(segs[0]) ? segs[0] : undefined;
            return {
                type: 'INSTAGRAM',
                scope: 'short-form',
                normalizedUrl: withScheme,
                suggestedName: handle ? `@${handle}` : undefined,
            };
        }
        if (host.endsWith(['youtube', 'com'].join('.')) || host === ['youtu', 'be'].join('.')) {
            const handle = segs[0]?.startsWith('@') ? segs[0] : undefined;
            return {
                type: 'YOUTUBE',
                scope: 'media',
                normalizedUrl: withScheme,
                suggestedName: handle ?? undefined,
            };
        }
        return {
            type: 'RSS',
            scope: 'news',
            normalizedUrl: withScheme,
            suggestedName: host,
        };
    } catch {
        return null;
    }
}

export function SourceOnboardingStudio({
    initialScope,
    backHref,
    onSubmit,
    isSubmitting,
}: SourceOnboardingStudioProps) {
    const [scope, setScope] = useState<OnboardingScope>(initialScope);
    const [quickUrl, setQuickUrl] = useState('');
    const [detectedNotice, setDetectedNotice] = useState<string | null>(null);

    const [state, dispatch] = useReducer(wizardReducer, {
        ...initialWizardState,
        step: 2,
        type: SCOPE_META[initialScope].defaultType,
    });

    const pullingEnv = usePullingEnvironment();
    const preview = usePreviewSource();

    const scopeConfig = SCOPE_META[scope];
    const pullingRoutes = pullingEnv.data?.routes;
    const routesByType = useMemo(() => {
        const map = new Map<string, NonNullable<typeof pullingRoutes>[number]>();
        for (const r of pullingRoutes ?? []) {
            map.set(r.source_type.toUpperCase(), r);
        }
        return map;
    }, [pullingRoutes]);

    const activeRoute = state.type ? routesByType.get(state.type) : undefined;
    const connectReady = isConnectValid(state);
    const settingsReady = isSettingsValid(state);
    const canCreate = Boolean(state.type) && connectReady && settingsReady && !isSubmitting;
    const canPreview =
        state.type !== null &&
        state.type !== 'MANUAL' &&
        state.feedUrl.trim() !== '' &&
        connectReady;

    const handleScopeChange = (nextScope: OnboardingScope) => {
        setScope(nextScope);
        setDetectedNotice(null);
        const nextTypes = SCOPE_META[nextScope].types;
        if (!state.type || !nextTypes.includes(state.type)) {
            dispatch({ kind: 'set_type', type: SCOPE_META[nextScope].defaultType });
            if (nextScope === 'media' && SCOPE_META[nextScope].defaultType === 'TELEGRAM') {
                dispatch({ kind: 'toggle_telegram_media', media: 'video', on: true });
            }
        }
    };

    const handleSelectType = (type: SourceType) => {
        setDetectedNotice(null);
        dispatch({ kind: 'set_type', type });
        if (scope === 'media' && type === 'TELEGRAM') {
            dispatch({ kind: 'toggle_telegram_media', media: 'video', on: true });
        }
    };

    const handleQuickUrlChange = (raw: string) => {
        setQuickUrl(raw);
        const detected = detectSourceFromInput(raw);
        if (!detected) {
            setDetectedNotice(null);
            return;
        }
        if (detected.scope !== scope) {
            setScope(detected.scope);
        }
        if (state.type !== detected.type) {
            dispatch({ kind: 'set_type', type: detected.type });
        }
        dispatch({ kind: 'set_feed_url', url: detected.normalizedUrl });
        if (detected.suggestedName && !state.name.trim()) {
            dispatch({ kind: 'set_name', name: detected.suggestedName });
        }
        setDetectedNotice(
            `Detected ${SOURCE_TYPE_LABELS[detected.type]}${
                detected.scope === 'short-form' ? ' · Hybrid (News + Pods)' : ''
            }`
        );
    };

    const handleRunPreview = () => {
        if (!canPreview || !state.type) return;
        preview.mutate(
            {
                sourceType: state.type,
                url: state.feedUrl.trim(),
                settings: buildApiConfig(state),
                limit: 8,
            },
            {
                onSuccess: (data) => {
                    dispatch({ kind: 'set_preview_result', result: data });
                    if (!state.name.trim() && data.items[0]?.author) {
                        dispatch({ kind: 'set_name', name: data.items[0].author });
                    }
                },
            }
        );
    };

    const handleSubmit = () => {
        if (!canCreate || !state.type) return;
        const isHybrid =
            state.type === 'TELEGRAM' || state.type === 'TIKTOK' || state.type === 'INSTAGRAM';
        const effectiveCategory: SourceCategory | undefined = isHybrid
            ? undefined
            : scope === 'media'
              ? 'media'
              : scope === 'news'
                ? 'news'
                : undefined;
        onSubmit(buildCreatePayload(state), effectiveCategory);
    };

    return (
        <div className="space-y-6">
            {/* Compact Header + Pipeline Switcher */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="mt-0.5 shrink-0"
                        render={
                            <Link href={backHref}>
                                <ArrowLeft className="h-4 w-4" />
                            </Link>
                        }
                    />
                    <div>
                        <span className="brand-overline text-gold">{scopeConfig.overline}</span>
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Add Source</h1>
                        <p className="mt-0.5 text-sm text-muted-foreground">{scopeConfig.subtitle}</p>
                    </div>
                </div>

                {/* Pipeline Switcher */}
                <div
                    role="tablist"
                    aria-label="Source pipeline"
                    className="inline-flex items-center gap-1 rounded-xl border bg-card/70 p-1 shadow-xs"
                >
                    {(['news', 'media', 'short-form'] as OnboardingScope[]).map((key) => {
                        const meta = SCOPE_META[key];
                        const Icon = meta.icon;
                        const active = scope === key;
                        return (
                            <button
                                key={key}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => handleScopeChange(key)}
                                className={cn(
                                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm',
                                    active
                                        ? 'bg-primary text-primary-foreground shadow-xs'
                                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                                )}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {meta.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* 2-Column Studio Workspace */}
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
                {/* LEFT COLUMN: URL-First Smart Input + Inline Config + Schedule */}
                <div className="min-w-0 space-y-5">
                    {/* 1. Smart URL Bar + Provider Strip */}
                    <Card className="border-primary/20">
                        <CardContent className="space-y-4 pt-5">
                            <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label
                                        htmlFor="quick-source-url"
                                        className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                                    >
                                        <Link2 className="h-3.5 w-3.5 text-primary" />
                                        Paste any URL or handle to auto-detect
                                    </label>
                                    {detectedNotice && (
                                        <Badge variant="success" className="text-[11px]">
                                            <Sparkles className="mr-1 h-3 w-3" />
                                            {detectedNotice}
                                        </Badge>
                                    )}
                                </div>
                                <Input
                                    id="quick-source-url"
                                    value={quickUrl}
                                    onChange={(e) => handleQuickUrlChange(e.target.value)}
                                    placeholder="Paste a website, RSS feed, Telegram, X, Reddit, TikTok, Instagram, or YouTube link…"
                                    className="h-11 text-sm"
                                />
                            </div>

                            {/* Compact Provider Pills with Live Readiness */}
                            <div className="space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    {scopeConfig.types.map((type) => {
                                        const Icon = TYPE_ICONS[type];
                                        const selected = state.type === type;
                                        const route = routesByType.get(type);
                                        const ready = route ? route.ready : true;
                                        return (
                                            <button
                                                key={type}
                                                type="button"
                                                onClick={() => handleSelectType(type)}
                                                className={cn(
                                                    'inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-all',
                                                    selected
                                                        ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary/30'
                                                        : 'border-border bg-background/60 text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                                                )}
                                            >
                                                <Icon className="h-3.5 w-3.5 shrink-0" />
                                                <span>{SOURCE_TYPE_LABELS[type]}</span>
                                                {route && (
                                                    <span
                                                        className={cn(
                                                            'h-1.5 w-1.5 rounded-full',
                                                            ready ? 'bg-emerald-500' : 'bg-amber-500'
                                                        )}
                                                        title={
                                                            ready
                                                                ? `${route.primary_origin_label} ready`
                                                                : route.blocker_reason || 'Needs setup'
                                                        }
                                                    />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                                {scope === 'news' && (
                                    <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                                        <span>
                                            Need a source with no automatic fetching?{' '}
                                            <button
                                                type="button"
                                                onClick={() => handleSelectType('MANUAL')}
                                                className={cn(
                                                    'font-medium underline underline-offset-4 hover:text-foreground',
                                                    state.type === 'MANUAL' && 'text-primary'
                                                )}
                                            >
                                                Use Manual source
                                            </button>
                                        </span>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    {/* 2. Inline Provider Connection & Filters */}
                    {state.type && (
                        <Card>
                            <CardHeader className="pb-3">
                                <div className="flex items-center justify-between gap-2">
                                    <div>
                                        <CardTitle className="text-base">
                                            Connect {SOURCE_TYPE_LABELS[state.type]}
                                        </CardTitle>
                                        <CardDescription>
                                            Confirm the feed URL and platform-specific intake filters.
                                        </CardDescription>
                                    </div>
                                    <Badge variant="outline">{SOURCE_TYPE_LABELS[state.type]}</Badge>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <StepConnect state={state} dispatch={dispatch} />
                            </CardContent>
                        </Card>
                    )}

                    {/* 3. Inline Identity, Schedule & Advanced Settings */}
                    {state.type && (
                        <Card>
                            <CardHeader className="pb-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <CardTitle className="text-base">Identity &amp; Schedule</CardTitle>
                                        <CardDescription>
                                            Name the source, pick how often Wahb checks it, and set optional filters.
                                        </CardDescription>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                        {CADENCE_PRESETS.map((preset) => (
                                            <button
                                                key={preset.minutes}
                                                type="button"
                                                onClick={() =>
                                                    dispatch({
                                                        kind: 'set_fetch_interval',
                                                        minutes: preset.minutes,
                                                    })
                                                }
                                                className={cn(
                                                    'rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                                                    state.fetchIntervalMinutes === preset.minutes
                                                        ? 'border-primary bg-primary/10 font-semibold text-primary'
                                                        : 'border-border text-muted-foreground hover:text-foreground'
                                                )}
                                            >
                                                {preset.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <StepSettings state={state} dispatch={dispatch} />
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* RIGHT COLUMN (STICKY): Pulling Readiness, Live Preview & Create CTA */}
                <aside className="space-y-4 xl:sticky xl:top-6">
                    {/* Pulling Path & Readiness */}
                    <Card>
                        <CardHeader className="pb-3">
                            <div className="flex items-center justify-between gap-2">
                                <CardTitle className="text-sm font-semibold">Pulling Path &amp; Readiness</CardTitle>
                                <Link
                                    href="/platform/sources?tab=monid"
                                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                                >
                                    Monid &amp; Tiers
                                    <ExternalLink className="h-3 w-3" />
                                </Link>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3 text-xs">
                            {state.type === 'MANUAL' ? (
                                <p className="text-muted-foreground">
                                    Manual sources skip automated pulling. Items are added directly from the console.
                                </p>
                            ) : activeRoute ? (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-muted-foreground">Primary route</span>
                                        <PullOriginBadge
                                            sourceType={state.type ?? 'RSS'}
                                            originCode={activeRoute.primary_origin_code}
                                            originLabel={activeRoute.primary_origin_label}
                                            pullingEnv={pullingEnv.data}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-muted-foreground">Provider status</span>
                                        <Badge variant={activeRoute.ready ? 'success' : 'warning'} className="text-[10px]">
                                            {activeRoute.ready ? 'Ready' : activeRoute.blocker_reason || 'Needs setup'}
                                        </Badge>
                                    </div>
                                    {activeRoute.fallback_chain.length > 0 && (
                                        <div className="rounded-md bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">
                                            <span className="font-medium text-foreground">Fallback chain: </span>
                                            {activeRoute.fallback_chain.join(' → ')}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <p className="text-muted-foreground">
                                    {pullingEnv.isLoading
                                        ? 'Checking pulling environment…'
                                        : 'Standard native ingestion path active.'}
                                </p>
                            )}

                            {(state.type === 'TIKTOK' || state.type === 'INSTAGRAM') && (
                                <div className="rounded-md border border-primary/20 bg-primary/5 px-2.5 py-2 text-[11px]">
                                    <span className="font-semibold text-foreground">Routing mode: </span>
                                    <span className="text-muted-foreground">
                                        {NORMALIZATION_MODE_LABELS[state.normalizationMode]}
                                    </span>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Live Preview Rail */}
                    <Card>
                        <CardHeader className="pb-3">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-sm font-semibold">Live Sample Preview</CardTitle>
                                    <CardDescription className="text-xs">
                                        Test pulling before saving.
                                    </CardDescription>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2.5 text-xs"
                                    onClick={handleRunPreview}
                                    disabled={!canPreview || preview.isPending}
                                >
                                    {preview.isPending ? (
                                        <>
                                            <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                                            Testing…
                                        </>
                                    ) : (
                                        <>
                                            <Play className="mr-1.5 h-3 w-3" />
                                            {state.previewResult ? 'Re-test' : 'Test pull'}
                                        </>
                                    )}
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {state.type === 'MANUAL' ? (
                                <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                                    Preview is not needed for manual sources.
                                </p>
                            ) : !state.previewResult ? (
                                <div className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                                    {canPreview
                                        ? 'Click "Test pull" to inspect real sample items, latency, and pull origin.'
                                        : 'Paste a valid URL on the left to enable live preview.'}
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {state.previewResult.pull_trace && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 overflow-hidden rounded-md border border-emerald-500/30 bg-emerald-500/5 px-2.5 py-1.5 text-[11px]">
                                            <div className="min-w-0 max-w-full">
                                                <PullOriginBadge
                                                    sourceType={state.type ?? 'RSS'}
                                                    originCode={state.previewResult.pull_trace.origin}
                                                    originLabel={state.previewResult.pull_trace.origin_label}
                                                />
                                            </div>
                                            <div className="flex shrink-0 items-center gap-2 font-mono text-muted-foreground">
                                                <span className="inline-flex items-center gap-0.5">
                                                    <Clock className="h-3 w-3" />
                                                    {state.previewResult.pull_trace.latency_ms}ms
                                                </span>
                                                <span className="inline-flex items-center gap-0.5">
                                                    <DollarSign className="h-3 w-3" />
                                                    {Number(state.previewResult.pull_trace.settled_cost_usd || 0).toFixed(4)}
                                                </span>
                                            </div>
                                        </div>
                                    )}

                                    {state.previewResult.errors > 0 && state.previewResult.fetched === 0 && state.previewResult.message && (
                                        <div className="flex items-start gap-2 overflow-hidden rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                            <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                                                {state.previewResult.message}
                                            </span>
                                        </div>
                                    )}

                                    <div className="flex flex-wrap gap-1.5">
                                        <Badge variant="success" className="text-[10px]">
                                            Fetched: {state.previewResult.fetched}
                                        </Badge>
                                        <Badge variant="secondary" className="text-[10px]">
                                            Normalized: {state.previewResult.normalized}
                                        </Badge>
                                        {state.previewResult.skipped > 0 && (
                                            <Badge variant="outline" className="text-[10px]">
                                                Skipped: {state.previewResult.skipped}
                                            </Badge>
                                        )}
                                    </div>

                                    {state.previewResult.items.length > 0 && (
                                        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                                            {state.previewResult.items.slice(0, 5).map((item) => {
                                                const durationLabel = formatPreviewDuration(item.durationSec);
                                                return (
                                                    <div
                                                        key={item.idempotencyKey}
                                                        className="rounded-md border bg-muted/20 p-2.5 text-xs"
                                                    >
                                                        <p className="line-clamp-2 font-medium text-foreground" dir="auto">
                                                            {item.title || 'Untitled item'}
                                                        </p>
                                                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                                            <span className="truncate">{item.author || item.type}</span>
                                                            <div className="flex shrink-0 items-center gap-1.5">
                                                                {durationLabel && (
                                                                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground/80">
                                                                        {durationLabel}
                                                                    </span>
                                                                )}
                                                                {item.publishedAt && (
                                                                    <span>
                                                                        {new Date(item.publishedAt).toLocaleDateString()}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Readiness Checklist + Anchored Primary CTA */}
                    <Card className="border-primary/30 bg-card">
                        <CardContent className="space-y-3 pt-4">
                            <div className="space-y-1.5 text-xs">
                                <ChecklistRow
                                    done={Boolean(state.type)}
                                    label={state.type ? `Type: ${SOURCE_TYPE_LABELS[state.type]}` : 'Select a source type'}
                                />
                                <ChecklistRow
                                    done={connectReady}
                                    label={state.type === 'MANUAL' ? 'Manual source (no URL needed)' : 'Valid feed or profile URL'}
                                />
                                <ChecklistRow
                                    done={settingsReady}
                                    label={state.name.trim() ? `Name: ${state.name.trim()}` : 'Add a display name'}
                                />
                            </div>
                            <Button
                                type="button"
                                className="w-full"
                                disabled={!canCreate}
                                onClick={handleSubmit}
                            >
                                {isSubmitting ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Creating…
                                    </>
                                ) : (
                                    <>
                                        <Check className="mr-2 h-4 w-4" />
                                        {scopeConfig.ctaLabel}
                                    </>
                                )}
                            </Button>
                        </CardContent>
                    </Card>
                </aside>
            </div>
        </div>
    );
}

function formatPreviewDuration(sec?: number | null): string | null {
    if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return null;
    const total = Math.round(sec);
    const hours = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const rem = total % 60;
    if (hours > 0) {
        return `${hours}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }
    return `${mins}:${String(rem).padStart(2, '0')}`;
}

function ChecklistRow({ done, label }: { done: boolean; label: string }) {
    return (
        <div className={cn('flex items-center gap-2', done ? 'text-foreground' : 'text-muted-foreground')}>
            <CheckCircle2
                className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    done ? 'text-emerald-500' : 'text-muted-foreground/40'
                )}
            />
            <span className="truncate">{label}</span>
        </div>
    );
}
