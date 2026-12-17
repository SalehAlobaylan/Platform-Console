'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    AlertTriangle,
    Camera,
    Check,
    ExternalLink,
    Film,
    Loader2,
    Radar,
    RefreshCw,
    Sparkles,
    UserPlus,
    X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { sourceKeys } from '@/hooks/use-sources';
import {
    approveShortFormSuggestion,
    listShortFormSuggestions,
    rejectShortFormSuggestion,
    runShortFormRadar,
    type ShortFormRadarRunResponse,
    type ShortFormSuggestionItem,
    type WorthyOneOffPost,
} from '@/lib/api/cms/short-form-radar';
import { createSource } from '@/lib/api/cms/sources';
import { cn } from '@/lib/utils';
import { NORMALIZATION_MODE_LABELS, type NormalizationMode } from '@/types/platform/source';

const RADAR_SUGGESTIONS_KEY = ['short-form-radar', 'suggestions'] as const;

const STARTER_TOPICS = [
    'الذكاء الاصطناعي',
    'الاقتصاد السعودي',
    'التقنية والأعمال',
    'AI startups',
    'World News',
];

const MODE_OPTIONS: NormalizationMode[] = [
    'auto_route',
    'news_and_digest_pods',
    'news_dispatches_only',
    'long_pods_only',
    'clip_radar_only',
];

function formatCompactNumber(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return '—';
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
    return String(Math.round(value));
}

function formatDuration(sec: number | null | undefined): string {
    if (sec === null || sec === undefined || !Number.isFinite(sec) || sec <= 0) return '—';
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function scoreBadgeTone(score: number): string {
    if (score >= 75) {
        return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    }
    if (score >= 55) {
        return 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200';
    }
    return 'border-border bg-muted text-muted-foreground';
}

export function CreatorRadarCard() {
    const qc = useQueryClient();
    const [topicInput, setTopicInput] = useState('');
    const [platforms, setPlatforms] = useState<Array<'TIKTOK' | 'INSTAGRAM'>>([
        'TIKTOK',
        'INSTAGRAM',
    ]);
    const [languages, setLanguages] = useState<Array<'ar' | 'en'>>(['ar', 'en']);
    const [activeLane, setActiveLane] = useState<'creators' | 'posts'>('creators');
    const [lastSweep, setLastSweep] = useState<ShortFormRadarRunResponse | null>(null);
    const [modeOverrides, setModeOverrides] = useState<Record<string, NormalizationMode>>({});
    const [followedHandles, setFollowedHandles] = useState<Record<string, boolean>>({});
    const [pendingApproveId, setPendingApproveId] = useState<string | null>(null);
    const [pendingRejectId, setPendingRejectId] = useState<string | null>(null);
    const [pendingFollowKey, setPendingFollowKey] = useState<string | null>(null);

    const suggestionsQuery = useQuery({
        queryKey: RADAR_SUGGESTIONS_KEY,
        queryFn: () => listShortFormSuggestions('PENDING'),
    });

    const parsedTopics = topicInput
        .split(/[,،\n]+/)
        .map((t) => t.trim())
        .filter(Boolean);

    const sweepMutation = useMutation({
        mutationFn: () =>
            runShortFormRadar({
                topics: parsedTopics,
                languages,
                platforms,
                max_creators: 8,
                max_audits: 6,
            }),
        onSuccess: (res) => {
            setLastSweep(res);
            if (res.stats.creators_qualified === 0 && res.stats.worthy_posts_found > 0) {
                setActiveLane('posts');
            }
            qc.invalidateQueries({ queryKey: RADAR_SUGGESTIONS_KEY });
            toast({
                title: 'Creator Radar sweep complete',
                description: `Audited ${res.stats.handles_audited} creators · ${res.stats.creators_qualified} worthy creators · ${res.stats.worthy_posts_found} one-off posts`,
                variant: 'success',
            });
        },
        onError: (err) => {
            toast({
                title: 'Creator Radar sweep failed',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            });
        },
    });

    const approveMutation = useMutation({
        mutationFn: ({ id, mode }: { id: string; mode: NormalizationMode }) => {
            setPendingApproveId(id);
            return approveShortFormSuggestion(id, mode);
        },
        onSuccess: (created) => {
            qc.invalidateQueries({ queryKey: RADAR_SUGGESTIONS_KEY });
            qc.invalidateQueries({ queryKey: sourceKeys.all });
            toast({
                title: `Following ${created.name}`,
                description: 'Creator approved and first pull queued.',
                variant: 'success',
            });
        },
        onError: (err) => {
            toast({
                title: 'Could not approve creator',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            });
        },
        onSettled: () => setPendingApproveId(null),
    });

    const rejectMutation = useMutation({
        mutationFn: (id: string) => {
            setPendingRejectId(id);
            return rejectShortFormSuggestion(id, 'dismissed_in_creator_radar');
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: RADAR_SUGGESTIONS_KEY });
            toast({ title: 'Creator dismissed', variant: 'default' });
        },
        onError: (err) => {
            toast({
                title: 'Could not reject creator',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            });
        },
        onSettled: () => setPendingRejectId(null),
    });

    const followPostCreatorMutation = useMutation({
        mutationFn: (post: WorthyOneOffPost) => {
            setPendingFollowKey(`${post.platform}:${post.authorHandle}`);
            return createSource({
                name: post.authorName || `@${post.authorHandle}`,
                type: post.platform,
                feed_url: post.creatorFeedUrl,
                normalization_mode: 'auto_route',
                is_active: true,
            });
        },
        onSuccess: (_created, post) => {
            setFollowedHandles((prev) => ({ ...prev, [`${post.platform}:${post.authorHandle}`]: true }));
            qc.invalidateQueries({ queryKey: sourceKeys.all });
            toast({
                title: `Followed @${post.authorHandle}`,
                description: 'Added to active short-form creators with Auto-Route.',
                variant: 'success',
            });
        },
        onError: (err) => {
            toast({
                title: 'Could not follow creator',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            });
        },
        onSettled: () => setPendingFollowKey(null),
    });

    const togglePlatform = (p: 'TIKTOK' | 'INSTAGRAM') => {
        setPlatforms((prev) => {
            if (prev.includes(p)) {
                return prev.length > 1 ? prev.filter((item) => item !== p) : prev;
            }
            return [...prev, p];
        });
    };

    const toggleLanguage = (lang: 'ar' | 'en') => {
        setLanguages((prev) => {
            if (prev.includes(lang)) {
                return prev.length > 1 ? prev.filter((item) => item !== lang) : prev;
            }
            return [...prev, lang];
        });
    };

    const toggleStarterTopic = (topic: string) => {
        if (parsedTopics.includes(topic)) {
            setTopicInput(parsedTopics.filter((t) => t !== topic).join(', '));
        } else {
            setTopicInput([...parsedTopics, topic].join(', '));
        }
    };

    const pendingSuggestions = suggestionsQuery.data?.data ?? [];
    const worthyPosts = lastSweep?.worthy_posts ?? [];
    const hasTopics = topicInput.trim().length > 0;

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <Radar className="h-4 w-4 text-primary" />
                            <CardTitle className="text-base">Short-Form Creator Radar</CardTitle>
                            <Badge variant="outline" className="text-[10px]">
                                ~$0.001 / sweep
                            </Badge>
                        </div>
                        <CardDescription>
                            Discover high-signal TikTok &amp; Instagram creators and standalone posts by topic — pre-audited against Wahb&apos;s zero-byte routing survival yield before you follow.
                        </CardDescription>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs"
                        disabled={suggestionsQuery.isFetching}
                        onClick={() => suggestionsQuery.refetch()}
                    >
                        <RefreshCw
                            className={cn(
                                'mr-1.5 h-3 w-3',
                                suggestionsQuery.isFetching && 'animate-spin',
                            )}
                        />
                        Refresh Queue
                    </Button>
                </div>
            </CardHeader>

            <CardContent className="space-y-4">
                {/* Search Controls */}
                <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5">
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="relative flex-1">
                            <Input
                                dir="auto"
                                value={topicInput}
                                onChange={(e) => setTopicInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && hasTopics && !sweepMutation.isPending) {
                                        e.preventDefault();
                                        sweepMutation.mutate();
                                    }
                                }}
                                placeholder="Type topics separated by commas (Arabic or English)..."
                                className="w-full bg-background pr-8 text-sm"
                            />
                            {hasTopics && (
                                <button
                                    type="button"
                                    aria-label="Clear topics"
                                    onClick={() => setTopicInput('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                        <Button
                            type="button"
                            disabled={!hasTopics || sweepMutation.isPending}
                            onClick={() => sweepMutation.mutate()}
                            className="shrink-0"
                        >
                            {sweepMutation.isPending ? (
                                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                            ) : (
                                <Sparkles className="mr-1.5 h-4 w-4" />
                            )}
                            {sweepMutation.isPending ? 'Scanning & Auditing...' : 'Find Worthy Creators'}
                        </Button>
                    </div>

                    {/* Starter Topic Chips + Platform/Language Filters */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">Quick topics:</span>
                            {STARTER_TOPICS.map((topic) => {
                                const selected = parsedTopics.includes(topic);
                                return (
                                    <button
                                        key={topic}
                                        type="button"
                                        onClick={() => toggleStarterTopic(topic)}
                                        className={cn(
                                            'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors',
                                            selected
                                                ? 'border-primary/50 bg-primary/10 font-medium text-primary'
                                                : 'bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground',
                                        )}
                                        dir="auto"
                                    >
                                        {selected ? (
                                            <Check className="h-2.5 w-2.5 shrink-0" />
                                        ) : (
                                            <span>+</span>
                                        )}
                                        <span>{topic}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <div className="flex items-center gap-1 rounded-md border bg-background p-0.5">
                                {(['TIKTOK', 'INSTAGRAM'] as const).map((p) => {
                                    const active = platforms.includes(p);
                                    return (
                                        <button
                                            key={p}
                                            type="button"
                                            onClick={() => togglePlatform(p)}
                                            className={cn(
                                                'rounded px-2 py-0.5 font-medium transition-colors',
                                                active
                                                    ? 'bg-primary text-primary-foreground'
                                                    : 'text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            {p === 'TIKTOK' ? 'TikTok' : 'Instagram'}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex items-center gap-1 rounded-md border bg-background p-0.5">
                                {([
                                    { id: 'ar', label: 'AR' },
                                    { id: 'en', label: 'EN' },
                                ] as const).map((lang) => {
                                    const active = languages.includes(lang.id);
                                    return (
                                        <button
                                            key={lang.id}
                                            type="button"
                                            onClick={() => toggleLanguage(lang.id)}
                                            className={cn(
                                                'rounded px-2 py-0.5 font-medium transition-colors',
                                                active
                                                    ? 'bg-primary text-primary-foreground'
                                                    : 'text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            {lang.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Last Sweep Telemetry & Warnings */}
                {lastSweep && (
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-3 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
                            <span>
                                Queries: <strong className="text-foreground">{lastSweep.stats.queries_run}</strong>
                            </span>
                            <span>
                                Handles found:{' '}
                                <strong className="text-foreground">{lastSweep.stats.handles_discovered}</strong>
                            </span>
                            <span>
                                Audited:{' '}
                                <strong className="text-foreground">{lastSweep.stats.handles_audited}</strong>
                            </span>
                            <span>
                                Worthy creators:{' '}
                                <strong className="text-foreground">{lastSweep.stats.creators_qualified}</strong>
                            </span>
                            <span>
                                One-off posts:{' '}
                                <strong className="text-foreground">{lastSweep.stats.worthy_posts_found}</strong>
                            </span>
                            <span>
                                Est. cost:{' '}
                                <strong className="text-foreground">
                                    ${lastSweep.stats.estimated_cost_usd.toFixed(5)}
                                </strong>
                            </span>
                        </div>
                        {lastSweep.stats.warnings.length > 0 && (
                            <div className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/[0.06] px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                                {lastSweep.stats.warnings.map((w, idx) => (
                                    <div key={idx} className="flex items-start gap-1.5">
                                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                        <span>{w}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Lane Switcher: Lane A (Worthy Creators Queue) vs Lane B (Worthy One-Off Posts) */}
                <div className="flex items-center gap-2 border-b pb-2">
                    <button
                        type="button"
                        onClick={() => setActiveLane('creators')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                            activeLane === 'creators'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                    >
                        Worthy Creators Queue
                        <span className="rounded-full bg-background/20 px-1.5 py-0.2 text-[10px]">
                            {pendingSuggestions.length}
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveLane('posts')}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                            activeLane === 'posts'
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                    >
                        Worthy One-Off Posts
                        <span className="rounded-full bg-background/20 px-1.5 py-0.2 text-[10px]">
                            {worthyPosts.length}
                        </span>
                    </button>
                </div>

                {/* Lane A: Worthy Creators Review Queue */}
                {activeLane === 'creators' && (
                    <div className="space-y-2.5">
                        {suggestionsQuery.isLoading ? (
                            <div className="space-y-2">
                                <Skeleton className="h-20 w-full" />
                                <Skeleton className="h-20 w-full" />
                            </div>
                        ) : pendingSuggestions.length === 0 ? (
                            <div className="rounded-md border border-dashed py-7 text-center text-xs text-muted-foreground">
                                No pending short-form creator suggestions yet. Pick a topic above and click{' '}
                                <strong className="text-foreground">Find Worthy Creators</strong> to scan TikTok &amp; Instagram.
                            </div>
                        ) : (
                            pendingSuggestions.map((item: ShortFormSuggestionItem) => {
                                const h = item.health ?? {};
                                const worthiness =
                                    typeof h.worthiness_score === 'number'
                                        ? h.worthiness_score
                                        : Math.round((item.confidence ?? 0) * 100);
                                const yieldPct =
                                    typeof h.survival_yield === 'number'
                                        ? Math.round(h.survival_yield * 100)
                                        : null;
                                const selectedMode: NormalizationMode =
                                    modeOverrides[item.id] ?? h.recommended_mode ?? 'auto_route';
                                const Icon = item.type === 'TIKTOK' ? Film : Camera;

                                return (
                                    <div
                                        key={item.id}
                                        className="space-y-2.5 rounded-lg border bg-card/50 p-3.5"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                                    <span className="font-semibold text-sm" dir="auto">
                                                        {item.name}
                                                    </span>
                                                    <Badge variant="outline" className="text-[10px]">
                                                        {item.type === 'TIKTOK' ? 'TikTok' : 'Instagram'}
                                                    </Badge>
                                                    <span
                                                        className={cn(
                                                            'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                                                            scoreBadgeTone(worthiness),
                                                        )}
                                                    >
                                                        Worthiness {worthiness}/100
                                                    </span>
                                                    {h.dominant_format && (
                                                        <Badge variant="secondary" className="text-[10px]">
                                                            {h.dominant_format}
                                                        </Badge>
                                                    )}
                                                    {yieldPct !== null && (
                                                        <Badge variant="outline" className="text-[10px]">
                                                            Yield {yieldPct}% ({h.surviving_posts ?? 0}/{h.audited_posts ?? 0})
                                                        </Badge>
                                                    )}
                                                    {typeof h.breakout_ratio === 'number' && h.breakout_ratio >= 1.5 && (
                                                        <Badge
                                                            variant="outline"
                                                            className="border-sky-500/40 bg-sky-500/10 text-[10px] text-sky-700 dark:text-sky-300"
                                                        >
                                                            {h.breakout_ratio.toFixed(1)}x breakout
                                                        </Badge>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                                                    <a
                                                        href={item.feed_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 font-mono hover:text-foreground hover:underline"
                                                        dir="ltr"
                                                    >
                                                        {item.feed_url}
                                                        <ExternalLink className="h-2.5 w-2.5" />
                                                    </a>
                                                    {h.channel_median_views != null && (
                                                        <span>Median views: {formatCompactNumber(h.channel_median_views)}</span>
                                                    )}
                                                    {h.median_duration_sec != null && (
                                                        <span>Median length: {formatDuration(h.median_duration_sec)}</span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Mode selector + Approve / Reject */}
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <select
                                                    aria-label="Normalization mode"
                                                    value={selectedMode}
                                                    onChange={(e) =>
                                                        setModeOverrides((prev) => ({
                                                            ...prev,
                                                            [item.id]: e.target.value as NormalizationMode,
                                                        }))
                                                    }
                                                    className="h-7 rounded-md border bg-background px-2 text-xs text-foreground"
                                                >
                                                    {MODE_OPTIONS.map((mode) => (
                                                        <option key={mode} value={mode}>
                                                            {NORMALIZATION_MODE_LABELS[mode]}
                                                        </option>
                                                    ))}
                                                </select>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    className="h-7 px-2.5 text-xs"
                                                    disabled={pendingApproveId === item.id || pendingRejectId === item.id}
                                                    onClick={() =>
                                                        approveMutation.mutate({
                                                            id: item.id,
                                                            mode: selectedMode,
                                                        })
                                                    }
                                                >
                                                    {pendingApproveId === item.id ? (
                                                        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                                                    ) : (
                                                        <Check className="mr-1 h-3.5 w-3.5" />
                                                    )}
                                                    Approve
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                                                    disabled={pendingApproveId === item.id || pendingRejectId === item.id}
                                                    onClick={() => rejectMutation.mutate(item.id)}
                                                >
                                                    {pendingRejectId === item.id ? (
                                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                    ) : (
                                                        <X className="h-3.5 w-3.5" />
                                                    )}
                                                </Button>
                                            </div>
                                        </div>

                                        {/* Sample Posts Preview */}
                                        {Array.isArray(item.sample_items) && item.sample_items.length > 0 && (
                                            <div className="grid gap-1 border-t pt-2 text-xs text-muted-foreground">
                                                {item.sample_items.slice(0, 2).map((sample, idx) => (
                                                    <div
                                                        key={idx}
                                                        className="flex items-center justify-between gap-2 truncate"
                                                    >
                                                        <span className="truncate" dir="auto">
                                                            · {sample.title}
                                                        </span>
                                                        {sample.url && (
                                                            <a
                                                                href={sample.url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="shrink-0 text-[11px] text-primary hover:underline"
                                                            >
                                                                Open
                                                            </a>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}

                {/* Lane B: Worthy One-Off Posts */}
                {activeLane === 'posts' && (
                    <div className="space-y-2">
                        {worthyPosts.length === 0 ? (
                            <div className="rounded-md border border-dashed py-7 text-center text-xs text-muted-foreground">
                                Run a sweep above to surface standalone high-signal TikTok &amp; Instagram posts without committing to a creator subscription.
                            </div>
                        ) : (
                            worthyPosts.map((post) => {
                                const Icon = post.platform === 'TIKTOK' ? Film : Camera;
                                const handleKey = `${post.platform}:${post.authorHandle}`;
                                const isFollowed = Boolean(followedHandles[handleKey]);
                                return (
                                    <div
                                        key={`${post.platform}-${post.id}`}
                                        className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-card/50 p-3"
                                    >
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                                <span className="text-xs font-semibold">@{post.authorHandle}</span>
                                                <Badge variant="secondary" className="text-[10px]">
                                                    {post.formatLabel}
                                                </Badge>
                                                <span
                                                    className={cn(
                                                        'inline-flex items-center rounded-full border px-2 py-0.2 text-[10px] font-medium',
                                                        scoreBadgeTone(post.score),
                                                    )}
                                                >
                                                    Signal {post.score}/100
                                                </span>
                                                {post.durationSec != null && (
                                                    <span className="text-[11px] text-muted-foreground">
                                                        {formatDuration(post.durationSec)}
                                                    </span>
                                                )}
                                                {post.views != null && (
                                                    <span className="text-[11px] text-muted-foreground">
                                                        · {formatCompactNumber(post.views)} views
                                                    </span>
                                                )}
                                            </div>
                                            <p className="line-clamp-2 text-xs text-foreground/90" dir="auto">
                                                {post.caption || 'Untitled short-form post'}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1.5">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-7 px-2.5 text-xs"
                                                render={
                                                    <a
                                                        href={post.url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                    >
                                                        <ExternalLink className="mr-1 h-3 w-3" />
                                                        Open
                                                    </a>
                                                }
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant={isFollowed ? 'secondary' : 'default'}
                                                className="h-7 px-2.5 text-xs"
                                                disabled={isFollowed || pendingFollowKey === handleKey}
                                                onClick={() => followPostCreatorMutation.mutate(post)}
                                            >
                                                {pendingFollowKey === handleKey ? (
                                                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                                ) : (
                                                    <UserPlus className="mr-1 h-3 w-3" />
                                                )}
                                                {isFollowed ? 'Following' : 'Follow Creator'}
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
