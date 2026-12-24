'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    AlertTriangle,
    ArrowDownWideNarrow,
    Camera,
    Check,
    Clock,
    ExternalLink,
    Film,
    LayoutGrid,
    List,
    Loader2,
    Play,
    Radar,
    RefreshCw,
    Search,
    Sparkles,
    Upload,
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
import { getApiErrorMessage } from '@/lib/api/client';
import {
    approveShortFormSuggestion,
    listShortFormSuggestions,
    rejectShortFormSuggestion,
    runShortFormRadar,
    type ShortFormRadarRunResponse,
    type ShortFormSampleItem,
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
    return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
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

function extractHandleLabel(item: ShortFormSuggestionItem): string {
    const match = item.feed_url.match(/tiktok\.com\/(@[a-z0-9._]+)/i);
    if (match?.[1]) return match[1];
    const igMatch = item.feed_url.match(/instagram\.com\/([a-z0-9._]+)/i);
    if (igMatch?.[1]) return `@${igMatch[1]}`;
    return item.name.startsWith('@') ? item.name : `@${item.name}`;
}

function creatorInitials(name: string): string {
    const cleaned = name.replace(/^@+/, '').trim();
    if (!cleaned) return '?';
    const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
    if (parts.length >= 2) {
        return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
    }
    return cleaned.slice(0, 2).toUpperCase();
}

function CreatorAvatar({
    src,
    name,
    platform,
}: {
    src?: string | null;
    name: string;
    platform: 'TIKTOK' | 'INSTAGRAM';
}) {
    const [failed, setFailed] = useState(false);
    const ringClass =
        platform === 'TIKTOK'
            ? 'from-cyan-400 via-sky-500 to-rose-500'
            : 'from-amber-400 via-pink-500 to-purple-600';

    return (
        <div
            className={cn(
                'relative h-12 w-12 shrink-0 rounded-full bg-gradient-to-tr p-[2px]',
                ringClass,
            )}
        >
            <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-background">
                {src && !failed ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={src}
                        alt={name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() => setFailed(true)}
                        className="h-full w-full object-cover"
                    />
                ) : (
                    <span className="text-xs font-bold tracking-tight text-foreground/80">
                        {creatorInitials(name)}
                    </span>
                )}
            </div>
        </div>
    );
}

function CreatorHeroCover({
    src,
    name,
    handleLabel,
    feedUrl,
    platform,
    worthiness,
    breakoutRatio,
    followers,
}: {
    src?: string | null;
    name: string;
    handleLabel: string;
    feedUrl: string;
    platform: 'TIKTOK' | 'INSTAGRAM';
    worthiness: number;
    breakoutRatio?: number | null;
    followers?: number | null;
}) {
    const [failed, setFailed] = useState(false);
    const isTikTok = platform === 'TIKTOK';
    const showSeparateHandle = name.trim().toLowerCase() !== handleLabel.toLowerCase();

    return (
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
            {src && !failed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={src}
                    alt={name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    onError={() => setFailed(true)}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover/card:scale-[1.03]"
                />
            ) : (
                <div
                    className={cn(
                        'flex h-full w-full items-center justify-center bg-gradient-to-br',
                        isTikTok
                            ? 'from-zinc-900 via-slate-900 to-cyan-950'
                            : 'from-zinc-900 via-purple-950/60 to-pink-950',
                    )}
                >
                    <span className="text-3xl font-bold tracking-tight text-white/30">
                        {creatorInitials(name)}
                    </span>
                </div>
            )}

            {/* Dark scrim for legible text & controls */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/35" />

            {/* Top bar: Platform + Breakout left, Worthiness Score right */}
            <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                    <span
                        className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md',
                            isTikTok
                                ? 'border-cyan-400/40 bg-black/55'
                                : 'border-pink-400/40 bg-black/55',
                        )}
                    >
                        {isTikTok ? <Film className="h-2.5 w-2.5" /> : <Camera className="h-2.5 w-2.5" />}
                        {isTikTok ? 'TikTok' : 'Instagram'}
                    </span>
                    {typeof breakoutRatio === 'number' && breakoutRatio >= 1.5 && (
                        <span className="inline-flex items-center rounded-full border border-sky-400/40 bg-sky-500/25 px-2 py-0.5 text-[10px] font-semibold text-sky-100 backdrop-blur-md">
                            {breakoutRatio.toFixed(1)}x breakout
                        </span>
                    )}
                </div>

                <div
                    className={cn(
                        'flex shrink-0 flex-col items-center rounded-lg border px-2.5 py-1 text-center backdrop-blur-md',
                        worthiness >= 75
                            ? 'border-emerald-400/50 bg-emerald-950/75 text-emerald-200'
                            : worthiness >= 55
                              ? 'border-amber-400/50 bg-amber-950/75 text-amber-200'
                              : 'border-white/20 bg-black/65 text-zinc-200',
                    )}
                >
                    <span className="text-sm font-bold leading-none">{worthiness}</span>
                    <span className="mt-0.5 text-[9px] uppercase tracking-wider opacity-85">
                        Score
                    </span>
                </div>
            </div>

            {/* Bottom creator identity overlay */}
            <div className="absolute inset-x-3 bottom-3 space-y-0.5">
                <a
                    href={feedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate text-base font-bold text-white drop-shadow hover:underline"
                    dir="auto"
                >
                    <bdi dir="auto">{name}</bdi>
                </a>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-200/90">
                    <a
                        href={feedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono hover:text-white hover:underline"
                        dir="ltr"
                    >
                        {showSeparateHandle ? handleLabel : feedUrl.replace(/^https?:\/\/(www\.)?/, '')}
                        <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                    {followers != null && followers > 0 && (
                        <span>· {formatCompactNumber(followers)} followers</span>
                    )}
                </div>
            </div>
        </div>
    );
}

function SamplePostTile({
    sample,
    platform,
}: {
    sample: ShortFormSampleItem;
    platform: 'TIKTOK' | 'INSTAGRAM';
}) {
    const [imgFailed, setImgFailed] = useState(false);
    const hasThumb = Boolean(sample.thumbnail_url) && !imgFailed;
    const isTikTok = platform === 'TIKTOK';

    const inner = (
        <div className="group flex h-full flex-col overflow-hidden rounded-lg border border-border/70 bg-muted/20 transition-colors hover:border-primary/50">
            {hasThumb ? (
                <div className="relative aspect-[9/14] w-full overflow-hidden bg-zinc-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={sample.thumbnail_url!}
                        alt={sample.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() => setImgFailed(true)}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                    {sample.duration_sec != null && sample.duration_sec > 0 && (
                        <span className="absolute right-1 top-1 rounded bg-black/75 px-1 py-0.5 text-[9px] font-medium text-white backdrop-blur-sm">
                            {formatDuration(sample.duration_sec)}
                        </span>
                    )}
                    <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1 text-[10px] font-medium text-white">
                        {sample.views != null ? (
                            <span className="inline-flex items-center gap-0.5 drop-shadow">
                                <Play className="h-2.5 w-2.5 fill-current" />
                                {formatCompactNumber(sample.views)}
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-0.5 opacity-80">
                                <Play className="h-2.5 w-2.5 fill-current" />
                                Watch
                            </span>
                        )}
                        <ExternalLink className="h-2.5 w-2.5 opacity-0 transition-opacity group-hover:opacity-100" />
                    </div>
                </div>
            ) : (
                <div
                    className={cn(
                        'relative flex aspect-[9/12] flex-1 flex-col justify-between p-2',
                        isTikTok
                            ? 'bg-gradient-to-br from-zinc-900 via-zinc-900/95 to-cyan-950/40'
                            : 'bg-gradient-to-br from-zinc-900 via-zinc-900/95 to-pink-950/35',
                    )}
                >
                    <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1 font-medium text-foreground/75">
                            <Play className="h-2.5 w-2.5 fill-current text-primary" />
                            {sample.views != null ? formatCompactNumber(sample.views) : isTikTok ? 'Video' : 'Reel'}
                        </span>
                        {sample.duration_sec != null && sample.duration_sec > 0 ? (
                            <span className="rounded bg-background/60 px-1 py-0.5 text-[9px]">
                                {formatDuration(sample.duration_sec)}
                            </span>
                        ) : (
                            <ExternalLink className="h-2.5 w-2.5 opacity-60 transition-opacity group-hover:opacity-100" />
                        )}
                    </div>
                    <p
                        className="mt-1 line-clamp-4 text-[10px] leading-snug text-foreground/90"
                        dir="auto"
                    >
                        <bdi dir="auto">{sample.title}</bdi>
                    </p>
                </div>
            )}

            {hasThumb && (
                <div className="px-2 py-1.5">
                    <p
                        className="line-clamp-2 text-[11px] leading-snug text-muted-foreground group-hover:text-foreground"
                        dir="auto"
                    >
                        <bdi dir="auto">{sample.title}</bdi>
                    </p>
                </div>
            )}
        </div>
    );

    if (sample.url) {
        return (
            <a
                href={sample.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
                {inner}
            </a>
        );
    }
    return inner;
}

function OneOffPostThumb({
    src,
    platform,
    durationSec,
}: {
    src?: string | null;
    platform: 'TIKTOK' | 'INSTAGRAM';
    durationSec?: number | null;
}) {
    const [failed, setFailed] = useState(false);
    return (
        <div className="relative aspect-[9/14] w-20 shrink-0 overflow-hidden rounded-md border bg-zinc-950">
            {src && !failed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={src}
                    alt=""
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    onError={() => setFailed(true)}
                    className="h-full w-full object-cover"
                />
            ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-900 to-zinc-800 text-muted-foreground">
                    {platform === 'TIKTOK' ? (
                        <Film className="h-5 w-5 opacity-70" />
                    ) : (
                        <Camera className="h-5 w-5 opacity-70" />
                    )}
                </div>
            )}
            {durationSec != null && durationSec > 0 && (
                <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.5 text-[9px] font-medium text-white">
                    {formatDuration(durationSec)}
                </span>
            )}
        </div>
    );
}

export interface CreatorRadarCardProps {
    onOpenImport?: () => void;
}

export function CreatorRadarCard({ onOpenImport }: CreatorRadarCardProps = {}) {
    const qc = useQueryClient();
    const [topicInput, setTopicInput] = useState('');
    const [platforms, setPlatforms] = useState<Array<'TIKTOK' | 'INSTAGRAM'>>([
        'TIKTOK',
        'INSTAGRAM',
    ]);
    const [languages, setLanguages] = useState<Array<'ar' | 'en'>>(['ar', 'en']);
    const [activeLane, setActiveLane] = useState<'creators' | 'posts'>('creators');
    const [viewMode, setViewMode] = useState<'cards' | 'compact'>('cards');
    const [sortOrder, setSortOrder] = useState<'newest' | 'score'>('newest');
    const [queueScope, setQueueScope] = useState<'all' | 'latest'>('all');
    const [queueSearch, setQueueSearch] = useState('');
    const [queuePlatform, setQueuePlatform] = useState<'ALL' | 'TIKTOK' | 'INSTAGRAM'>('ALL');
    const [lastSweep, setLastSweep] = useState<ShortFormRadarRunResponse | null>(null);
    const [sweepError, setSweepError] = useState<string | null>(null);
    const [modeOverrides, setModeOverrides] = useState<Record<string, NormalizationMode>>({});
    const [followedHandles, setFollowedHandles] = useState<Record<string, boolean>>({});
    const [pendingApproveId, setPendingApproveId] = useState<string | null>(null);
    const [pendingRejectId, setPendingRejectId] = useState<string | null>(null);
    const [pendingFollowKey, setPendingFollowKey] = useState<string | null>(null);

    const suggestionsQuery = useQuery({
        queryKey: [...RADAR_SUGGESTIONS_KEY, sortOrder],
        queryFn: () => listShortFormSuggestions('PENDING', sortOrder),
    });

    const parsedTopics = topicInput
        .split(/[,،\n]+/)
        .map((t) => t.trim())
        .filter(Boolean);

    const sweepMutation = useMutation({
        mutationFn: () => {
            setSweepError(null);
            return runShortFormRadar({
                topics: parsedTopics,
                languages,
                platforms,
                max_creators: 8,
                max_audits: 6,
            });
        },
        onSuccess: (res) => {
            setSweepError(null);
            setLastSweep(res);
            if (res.stats.creators_qualified > 0) {
                setActiveLane('creators');
                setQueueScope('latest');
            } else if (res.stats.worthy_posts_found > 0) {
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
            const msg = getApiErrorMessage(err, 'Creator Radar sweep failed');
            setSweepError(msg);
            toast({
                title: 'Creator Radar sweep failed',
                description: msg,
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
                description: getApiErrorMessage(err, 'Could not approve creator'),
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
                description: getApiErrorMessage(err, 'Could not reject creator'),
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
            setFollowedHandles((prev) => ({
                ...prev,
                [`${post.platform}:${post.authorHandle}`]: true,
            }));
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
                description: getApiErrorMessage(err, 'Could not follow creator'),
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

    const allPendingSuggestions = useMemo(
        () => suggestionsQuery.data?.data ?? [],
        [suggestionsQuery.data],
    );

    const latestRunFeedUrls = useMemo(() => {
        const set = new Set<string>();
        for (const c of lastSweep?.creators ?? []) {
            if (c.feedUrl) set.add(c.feedUrl.toLowerCase());
            if (c.handle) set.add(c.handle.toLowerCase());
        }
        return set;
    }, [lastSweep]);

    const latestRunSuggestions = useMemo(() => {
        if (latestRunFeedUrls.size === 0) return [];
        return allPendingSuggestions.filter((item) => {
            const urlMatch = latestRunFeedUrls.has(item.feed_url.toLowerCase());
            const handle = extractHandleLabel(item).replace(/^@/, '').toLowerCase();
            return urlMatch || latestRunFeedUrls.has(handle);
        });
    }, [allPendingSuggestions, latestRunFeedUrls]);

    const scopedSuggestions =
        queueScope === 'latest' && latestRunSuggestions.length > 0
            ? latestRunSuggestions
            : allPendingSuggestions;

    const pendingSuggestions = useMemo(() => {
        const q = queueSearch.trim().toLowerCase();
        return scopedSuggestions.filter((item) => {
            if (queuePlatform !== 'ALL' && item.type !== queuePlatform) return false;
            if (!q) return true;
            const sampleText = (item.sample_items ?? []).map((s) => s.title).join(' ').toLowerCase();
            return (
                item.name.toLowerCase().includes(q) ||
                item.feed_url.toLowerCase().includes(q) ||
                sampleText.includes(q)
            );
        });
    }, [queuePlatform, queueSearch, scopedSuggestions]);

    const worthyPosts = lastSweep?.worthy_posts ?? [];
    const hasTopics = topicInput.trim().length > 0;

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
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
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {onOpenImport && (
                            <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="h-7 px-2.5 text-xs"
                                onClick={onOpenImport}
                            >
                                <Upload className="mr-1.5 h-3 w-3" />
                                Import from TikTok / IG
                            </Button>
                        )}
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

                {/* Sweep Error Banner */}
                {sweepError && (
                    <div
                        role="alert"
                        className="flex items-start justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                        <div className="flex items-start gap-2">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{sweepError}</span>
                        </div>
                        <button
                            type="button"
                            aria-label="Dismiss error"
                            onClick={() => setSweepError(null)}
                            className="rounded p-0.5 hover:bg-destructive/15"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}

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

                {/* Lane Switcher + View Mode Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                    <div className="flex items-center gap-2">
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
                                {allPendingSuggestions.length}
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

                    {activeLane === 'creators' && allPendingSuggestions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                            {latestRunSuggestions.length > 0 && (
                                <div className="flex items-center gap-1 rounded-md border bg-background p-0.5 text-[11px]">
                                    <button
                                        type="button"
                                        onClick={() => setQueueScope('latest')}
                                        className={cn(
                                            'inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors',
                                            queueScope === 'latest'
                                                ? 'bg-primary text-primary-foreground'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        Latest Run ({latestRunSuggestions.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setQueueScope('all')}
                                        className={cn(
                                            'inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors',
                                            queueScope === 'all'
                                                ? 'bg-muted text-foreground'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        All Pending ({allPendingSuggestions.length})
                                    </button>
                                </div>
                            )}

                            <div className="flex items-center gap-1 rounded-md border bg-background p-0.5 text-[11px]">
                                <button
                                    type="button"
                                    onClick={() => setSortOrder('newest')}
                                    className={cn(
                                        'inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors',
                                        sortOrder === 'newest'
                                            ? 'bg-muted text-foreground'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    <Clock className="h-3 w-3" />
                                    Newest
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSortOrder('score')}
                                    className={cn(
                                        'inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors',
                                        sortOrder === 'score'
                                            ? 'bg-muted text-foreground'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    <ArrowDownWideNarrow className="h-3 w-3" />
                                    Top Score
                                </button>
                            </div>

                            <div className="flex items-center gap-1 rounded-md border bg-background p-0.5 text-[11px]">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('cards')}
                                    className={cn(
                                        'inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors',
                                        viewMode === 'cards'
                                            ? 'bg-muted text-foreground'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    <LayoutGrid className="h-3 w-3" />
                                    Profiles
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('compact')}
                                    className={cn(
                                        'inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors',
                                        viewMode === 'compact'
                                            ? 'bg-muted text-foreground'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    <List className="h-3 w-3" />
                                    Compact
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Lane A: Worthy Creators Review Queue */}
                {activeLane === 'creators' && (
                    <div className="space-y-3">
                        {allPendingSuggestions.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="relative min-w-[200px] flex-1">
                                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        value={queueSearch}
                                        onChange={(e) => setQueueSearch(e.target.value)}
                                        placeholder={`Filter ${scopedSuggestions.length} pending creators by @handle or sample post...`}
                                        className="h-8 pl-8 text-xs"
                                    />
                                </div>
                                <div className="flex items-center gap-0.5 rounded-md border bg-background p-0.5 text-[11px]">
                                    {(['ALL', 'TIKTOK', 'INSTAGRAM'] as const).map((p) => (
                                        <button
                                            key={p}
                                            type="button"
                                            onClick={() => setQueuePlatform(p)}
                                            className={cn(
                                                'rounded px-2 py-0.5 font-medium transition-colors',
                                                queuePlatform === p
                                                    ? 'bg-primary text-primary-foreground'
                                                    : 'text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            {p === 'ALL' ? 'All' : p === 'TIKTOK' ? 'TikTok' : 'IG'}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        {suggestionsQuery.isError ? (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
                                <span className="inline-flex items-center gap-2">
                                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                    Could not load pending creator queue.
                                </span>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 text-xs"
                                    onClick={() => void suggestionsQuery.refetch()}
                                >
                                    Retry
                                </Button>
                            </div>
                        ) : suggestionsQuery.isLoading ? (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                                <Skeleton className="h-[440px] w-full rounded-xl" />
                                <Skeleton className="h-[440px] w-full rounded-xl" />
                                <Skeleton className="h-[440px] w-full rounded-xl" />
                            </div>
                        ) : pendingSuggestions.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 rounded-md border border-dashed py-7 text-center text-xs text-muted-foreground">
                                {scopedSuggestions.length > 0 ? (
                                    <>
                                        <span>No pending creators match your filter.</span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-7 px-2.5 text-xs"
                                            onClick={() => {
                                                setQueueSearch('');
                                                setQueuePlatform('ALL');
                                            }}
                                        >
                                            Reset filters
                                        </Button>
                                    </>
                                ) : (
                                    <span>
                                        No pending short-form creator suggestions yet. Pick a topic above, or use{' '}
                                        <strong className="text-foreground">Import from TikTok / IG</strong> to bring in creators directly.
                                    </span>
                                )}
                            </div>
                        ) : viewMode === 'cards' ? (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                                {pendingSuggestions.map((item: ShortFormSuggestionItem) => {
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
                                    const handleLabel = extractHandleLabel(item);
                                    const samples = Array.isArray(item.sample_items)
                                        ? item.sample_items.slice(0, 3)
                                        : [];
                                    const heroSrc =
                                        item.image_url ||
                                        samples.find((s) => s.thumbnail_url)?.thumbnail_url ||
                                        null;

                                    return (
                                        <div
                                            key={item.id}
                                            className="group/card flex flex-col overflow-hidden rounded-xl border bg-card/75 shadow-sm transition-colors hover:border-primary/45"
                                        >
                                            {/* Tall Hero Profile Photo */}
                                            <CreatorHeroCover
                                                src={heroSrc}
                                                name={item.name}
                                                handleLabel={handleLabel}
                                                feedUrl={item.feed_url}
                                                platform={item.type}
                                                worthiness={worthiness}
                                                breakoutRatio={h.breakout_ratio}
                                                followers={h.author_followers}
                                            />

                                            <div className="flex flex-1 flex-col gap-3 p-3.5">
                                                {/* TikTok-style Profile Stats Strip */}
                                                <div className="grid grid-cols-3 gap-1.5 rounded-lg border bg-muted/25 px-2 py-2 text-center">
                                                    <div>
                                                        <div className="text-xs font-semibold text-foreground">
                                                            {formatCompactNumber(h.channel_median_views)}
                                                        </div>
                                                        <div className="text-[10px] text-muted-foreground">
                                                            Views
                                                        </div>
                                                    </div>
                                                    <div className="border-x border-border/60">
                                                        <div className="text-xs font-semibold text-foreground">
                                                            {formatDuration(h.median_duration_sec)}
                                                        </div>
                                                        <div className="text-[10px] text-muted-foreground">
                                                            Length
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <div className="text-xs font-semibold text-foreground">
                                                            {yieldPct !== null ? `${yieldPct}%` : '—'}
                                                            {h.audited_posts ? (
                                                                <span className="ml-0.5 text-[10px] font-normal text-muted-foreground">
                                                                    ({h.surviving_posts ?? 0}/{h.audited_posts})
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                        <div className="text-[10px] text-muted-foreground">
                                                            Yield
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Nested Videos Strip (9:14 Vertical Thumbnails) */}
                                                {samples.length > 0 && (
                                                    <div className="space-y-1.5">
                                                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                                                            <span>Recent posts</span>
                                                            {h.dominant_format && (
                                                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                                                                    {h.dominant_format}
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        <div
                                                            className={cn(
                                                                'grid gap-1.5',
                                                                samples.length === 1
                                                                    ? 'grid-cols-1'
                                                                    : samples.length === 2
                                                                      ? 'grid-cols-2'
                                                                      : 'grid-cols-3',
                                                            )}
                                                        >
                                                            {samples.map((sample, idx) => (
                                                                <SamplePostTile
                                                                    key={idx}
                                                                    sample={sample}
                                                                    platform={item.type}
                                                                />
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Stacked Vertical Card Action Footer */}
                                                <div className="mt-auto space-y-2 border-t pt-3">
                                                    <select
                                                        aria-label="Normalization mode"
                                                        value={selectedMode}
                                                        onChange={(e) =>
                                                            setModeOverrides((prev) => ({
                                                                ...prev,
                                                                [item.id]: e.target.value as NormalizationMode,
                                                            }))
                                                        }
                                                        className="h-8 w-full rounded-md border bg-background px-2.5 text-xs text-foreground"
                                                    >
                                                        {MODE_OPTIONS.map((mode) => (
                                                            <option key={mode} value={mode}>
                                                                {NORMALIZATION_MODE_LABELS[mode]}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <div className="flex items-center gap-2">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            className="h-8 flex-1 text-xs"
                                                            disabled={
                                                                pendingApproveId === item.id ||
                                                                pendingRejectId === item.id
                                                            }
                                                            onClick={() =>
                                                                approveMutation.mutate({
                                                                    id: item.id,
                                                                    mode: selectedMode,
                                                                })
                                                            }
                                                        >
                                                            {pendingApproveId === item.id ? (
                                                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                                            ) : (
                                                                <Check className="mr-1.5 h-3.5 w-3.5" />
                                                            )}
                                                            Approve &amp; Follow
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            aria-label="Dismiss creator"
                                                            className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:border-destructive/50 hover:text-destructive"
                                                            disabled={
                                                                pendingApproveId === item.id ||
                                                                pendingRejectId === item.id
                                                            }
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
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            /* Compact List View */
                            <div className="space-y-2.5">
                                {pendingSuggestions.map((item: ShortFormSuggestionItem) => {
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

                                    return (
                                        <div
                                            key={item.id}
                                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/50 p-3"
                                        >
                                            <div className="flex min-w-0 flex-1 items-center gap-3">
                                                <CreatorAvatar
                                                    src={item.image_url}
                                                    name={item.name}
                                                    platform={item.type}
                                                />
                                                <div className="min-w-0 space-y-0.5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <a
                                                            href={item.feed_url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-sm font-semibold hover:text-primary hover:underline"
                                                            dir="auto"
                                                        >
                                                            <bdi dir="auto">{item.name}</bdi>
                                                        </a>
                                                        <Badge variant="outline" className="text-[10px]">
                                                            {item.type === 'TIKTOK' ? 'TikTok' : 'Instagram'}
                                                        </Badge>
                                                        <span
                                                            className={cn(
                                                                'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                                                                scoreBadgeTone(worthiness),
                                                            )}
                                                        >
                                                            {worthiness}/100
                                                        </span>
                                                        {h.dominant_format && (
                                                            <Badge variant="secondary" className="text-[10px]">
                                                                {h.dominant_format}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                                                        <span>Views: {formatCompactNumber(h.channel_median_views)}</span>
                                                        <span>Length: {formatDuration(h.median_duration_sec)}</span>
                                                        {yieldPct !== null && (
                                                            <span>
                                                                Yield: {yieldPct}% ({h.surviving_posts ?? 0}/{h.audited_posts ?? 0})
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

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
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Lane B: Worthy One-Off Posts */}
                {activeLane === 'posts' && (
                    <div>
                        {worthyPosts.length === 0 ? (
                            <div className="rounded-md border border-dashed py-7 text-center text-xs text-muted-foreground">
                                Run a sweep above to surface standalone high-signal TikTok &amp; Instagram posts without committing to a creator subscription.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                                {worthyPosts.map((post) => {
                                    const handleKey = `${post.platform}:${post.authorHandle}`;
                                    const isFollowed = Boolean(followedHandles[handleKey]);
                                    return (
                                        <div
                                            key={`${post.platform}-${post.id}`}
                                            className="flex gap-3 rounded-xl border bg-card/60 p-3"
                                        >
                                            <a
                                                href={post.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="shrink-0"
                                            >
                                                <OneOffPostThumb
                                                    src={post.coverImageUrl}
                                                    platform={post.platform}
                                                    durationSec={post.durationSec}
                                                />
                                            </a>
                                            <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                                                <div className="space-y-1">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="text-xs font-semibold">
                                                            @{post.authorHandle}
                                                        </span>
                                                        <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                                                            {post.formatLabel}
                                                        </Badge>
                                                        <span
                                                            className={cn(
                                                                'inline-flex items-center rounded-full border px-1.5 py-0.2 text-[10px] font-medium',
                                                                scoreBadgeTone(post.score),
                                                            )}
                                                        >
                                                            {post.score}/100
                                                        </span>
                                                        {post.views != null && (
                                                            <span className="text-[11px] text-muted-foreground">
                                                                · {formatCompactNumber(post.views)} views
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p
                                                        className="line-clamp-3 text-xs leading-relaxed text-foreground/90"
                                                        dir="auto"
                                                    >
                                                        <bdi dir="auto">
                                                            {post.caption || 'Untitled short-form post'}
                                                        </bdi>
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-1.5">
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
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
