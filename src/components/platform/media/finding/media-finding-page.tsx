'use client';

import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import Link from '@/lib/console-link';
import { usePathname, useRouter, useSearchParams } from '@/lib/navigation';
import {
    Plus, Play, Trash2, Loader2, Radar, Check, X, Youtube, Podcast,
    Captions, Scissors, Settings2, Radio, Eye, AudioLines, Upload,
    ChevronDown, TrendingDown, Search, MoreHorizontal, ExternalLink,
    ArrowUpDown, AlertTriangle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
    DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { ROUTES } from '@/lib/constants/routes';
import {
    useProfiles,
    useSuggestions,
    useNewsSources,
    useRunProfile,
    useDeleteProfile,
    useApproveSuggestion,
    useRejectSuggestion,
    useBulkApprove,
    useBulkReject,
    useDiscoveryConfig,
    useBuildGraph,
} from '@/hooks/use-discovery';
import type { DiscoveryProfile, SourceSuggestion, DiscoveryConfig, SuggestionRelationship } from '@/types/platform/discovery';
import { NORMALIZATION_MODE_LABELS, type NormalizationMode } from '@/types/platform/source';
import { ProfileDialog } from '@/components/platform/news/finding/profile-dialog';
import { YouTubeImportPanel } from './youtube-import-panel';
import { MediaDiscoveryPolicyPanel, MediaPolicyPostureStrip } from './media-policy-panel';

export { YouTubeImportPanel, MediaPolicyPostureStrip };

const ALL = '__all__';

function formatSubscribers(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
    if (n >= 1_000) return `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k`;
    return String(n);
}

function platformOf(type: string): { label: string; icon: typeof Youtube } {
    if (type === 'YOUTUBE') return { label: 'YouTube', icon: Youtube };
    return { label: 'Podcast', icon: Podcast };
}

function captionMeta(state?: string): { label: string; variant: 'success' | 'warning' | 'secondary' } | null {
    if (state === 'youtube_human') return { label: 'Captioned', variant: 'success' };
    if (state === 'youtube_auto') return { label: 'Auto-captions', variant: 'warning' };
    if (state === 'none') return { label: 'No transcript', variant: 'secondary' };
    return null;
}

function relationshipMeta(relationship?: SuggestionRelationship): {
    label: string;
    variant: 'secondary' | 'warning' | 'destructive' | 'success' | 'info';
} | null {
    if (!relationship || relationship.relationship === 'new') return null;
    if (relationship.relationship === 'duplicate') return { label: 'Duplicate', variant: 'destructive' };
    if (relationship.relationship === 'already_approved') return { label: 'Already live', variant: 'success' };
    if (relationship.relationship === 'improves_existing') return { label: 'Improves existing', variant: 'info' };
    return { label: 'Similar source', variant: 'warning' };
}

/**
 * Composite candidate fit score (0..1) blending calibrated topic relevance
 * with channel authority, podcast intent, and audio-first fit so legacy raw
 * cosine scores (~0.20..0.40) and newly calibrated scores rank cleanly.
 */
function compositeFitScore(s: SourceSuggestion): number {
    const rawRel = s.relevance_score;
    const conf = s.confidence ?? 0.35;
    const topicFit =
        rawRel !== undefined && rawRel !== null
            ? rawRel <= 0.48
                ? Math.min(0.95, Math.max(0.1, ((rawRel - 0.14) / 0.42) * 0.77 + 0.15))
                : Math.min(0.98, Math.max(0.05, rawRel))
            : conf;
    const subs = s.evidence?.subscribers ?? s.health?.subscribers ?? 0;
    const authorityBonus = subs >= 1000 ? Math.min(0.12, Math.log10(subs / 100) * 0.03) : 0;
    const podcastBonus = s.type === 'PODCAST' || s.health?.is_podcast ? 0.08 : 0;
    const audioAdj = s.health?.audio_first === true ? 0.05 : s.health?.audio_first === false ? -0.1 : 0;
    return Math.max(0.05, Math.min(0.99, topicFit * 0.78 + conf * 0.22 + authorityBonus + podcastBonus + audioAdj));
}

type FindingFilter = 'all' | 'audio_first' | 'podcasts' | 'high_fit' | 'duplicates';
type FindingSort = 'best_match' | 'subscribers' | 'breakout';

function MediaSuggestionCard({ suggestion, profileName, relationship, onApprove, onReject, onSelect, selected, busy }: {
    suggestion: SourceSuggestion;
    profileName?: string;
    relationship?: SuggestionRelationship;
    onApprove: (normalizationMode?: NormalizationMode) => void;
    onReject: () => void;
    onSelect?: () => void;
    selected?: boolean;
    busy: boolean;
}) {
    const isShortForm = suggestion.type === 'TIKTOK' || suggestion.type === 'INSTAGRAM';
    const [normalizationMode, setNormalizationMode] = useState<NormalizationMode>('auto_route');
    const { label: platform, icon: Icon } = platformOf(suggestion.type);
    const ev = suggestion.evidence;
    const name = suggestion.health?.bio || suggestion.name;
    const caption = captionMeta(ev?.caption_state);
    const subs = ev?.subscribers ?? suggestion.health?.subscribers ?? 0;
    const sample = suggestion.sample_items ?? [];
    const relationshipBadge = relationshipMeta(relationship);
    const notAcquirable = suggestion.health?.playback_acquirable === false;
    const approveBlocked =
        notAcquirable ||
        relationship?.relationship === 'duplicate' ||
        relationship?.relationship === 'already_approved';
    const approveLabel = notAcquirable
        ? 'Not acquirable'
        : relationship?.relationship === 'already_approved'
          ? 'Already added'
          : relationship?.relationship === 'duplicate'
            ? 'Duplicate'
            : 'Approve';
    const outlierHitRate = suggestion.outlier_hit_rate ?? suggestion.health?.outlier_hit_rate;
    const outlierSampleSize = suggestion.outlier_sample_size ?? suggestion.health?.outlier_sample_size;
    const breakoutRatio = suggestion.breakout_ratio ?? suggestion.health?.breakout_ratio;
    const audioFirst = suggestion.type === 'YOUTUBE' ? suggestion.health?.audio_first : undefined;
    const category = suggestion.health?.category;
    const score = compositeFitScore(suggestion);
    const scorePct = Math.round(score * 100);
    const scoreTone =
        scorePct >= 70
            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
            : scorePct >= 45
              ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
              : 'bg-muted text-muted-foreground border-border';

    const metadataParts = [
        subs > 0 ? `${formatSubscribers(subs)} subs` : null,
        suggestion.health?.episode_count
            ? `${suggestion.health.episode_count} ${suggestion.health.episode_count === 1 ? 'episode' : 'episodes'}`
            : null,
        caption?.label,
        ev?.cocitation_count
            ? `${ev.cocitation_count} ${ev.cocitation_count === 1 ? 'source link' : 'source links'}`
            : null,
    ].filter(Boolean) as string[];

    return (
        <Card
            className={cn(
                'flex flex-col overflow-hidden transition-colors',
                onSelect && 'cursor-pointer hover:border-cyan-500/50 hover:bg-muted/20',
                selected && 'border-cyan-500/70 bg-cyan-500/5 shadow-sm',
            )}
            onClick={onSelect}
        >
            <CardContent className="flex flex-1 flex-col gap-3.5 p-4">
                <div className="flex items-start gap-3">
                    {suggestion.image_url ? (
                        <img src={suggestion.image_url} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
                    ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted">
                            <Icon className="h-5 w-5 text-muted-foreground" />
                        </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <p className="truncate font-semibold leading-5" dir="auto">
                                    <bdi dir="auto">{name}</bdi>
                                </p>
                                {profileName && (
                                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                        Interest · <bdi dir="auto">{profileName}</bdi>
                                    </p>
                                )}
                            </div>
                            <span
                                className={cn(
                                    'shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums',
                                    scoreTone,
                                )}
                                title={`Composite fit ${scorePct}%${suggestion.relevance_score != null ? ` (raw topic cosine ${(suggestion.relevance_score * 100).toFixed(0)}%)` : ''}`}
                            >
                                {scorePct}%
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="gap-1">
                                <Icon className="h-3 w-3" /> {platform}
                            </Badge>
                            {relationshipBadge && (
                                <Badge variant={relationshipBadge.variant}>
                                    {relationshipBadge.label}
                                </Badge>
                            )}
                            {suggestion.health?.is_podcast && (
                                <Badge variant="secondary" className="gap-1">
                                    <Podcast className="h-3 w-3" /> Podcast
                                </Badge>
                            )}
                            {audioFirst === false && (
                                <Badge variant="warning" className="gap-1">
                                    <Eye className="h-3 w-3" /> {category || 'Visual'}
                                </Badge>
                            )}
                            {audioFirst === true && (
                                <Badge variant="success" className="gap-1">
                                    <AudioLines className="h-3 w-3" /> Audio-first
                                </Badge>
                            )}
                            {ev?.needs_chaptering && (
                                <Badge variant="warning" className="gap-1">
                                    <Scissors className="h-3 w-3" /> Needs trimming
                                </Badge>
                            )}
                            {notAcquirable && (
                                <Badge variant="destructive" className="gap-1">
                                    Not acquirable
                                </Badge>
                            )}
                            {typeof outlierHitRate === 'number' && typeof outlierSampleSize === 'number' && outlierSampleSize >= 5 && (
                                <Badge variant="secondary" className="font-mono text-[11px]" dir="ltr">
                                    Outlier {(outlierHitRate * 100).toFixed(0)}% (n={outlierSampleSize})
                                </Badge>
                            )}
                            {typeof breakoutRatio === 'number' && breakoutRatio >= 1.5 && (
                                <Badge variant="outline" className="font-mono text-[11px]" dir="ltr">
                                    Breakout {breakoutRatio.toFixed(1)}×
                                </Badge>
                            )}
                            {suggestion.bridge_provenance?.bridge_source_platform && (
                                <Badge variant="outline" className="text-[11px]">
                                    Bridged via {suggestion.bridge_provenance.bridge_source_platform}
                                </Badge>
                            )}
                        </div>
                    </div>
                </div>

                {metadataParts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        {metadataParts.map((part, idx) => (
                            <span key={part} className="inline-flex items-center gap-2">
                                {idx > 0 && <span aria-hidden="true" className="text-border">·</span>}
                                <span className="font-mono text-[11px] tabular-nums">{part}</span>
                            </span>
                        ))}
                    </div>
                )}

                {sample.length > 0 && (
                    <ul className="space-y-1 border-l-2 border-cyan-500/35 pl-3">
                        {sample.slice(0, 2).map((it, i) => (
                            <li key={i} className="truncate text-xs text-muted-foreground" dir="auto" title={it.title}>
                                <bdi dir="auto">{it.title}</bdi>
                            </li>
                        ))}
                    </ul>
                )}

                {isShortForm && (
                    <label
                        className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-xs"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <span className="text-muted-foreground">Normalization</span>
                        <select
                            value={normalizationMode}
                            onChange={(e) => setNormalizationMode(e.target.value as NormalizationMode)}
                            className="h-7 rounded border border-input bg-background px-2 text-xs"
                        >
                            {(Object.keys(NORMALIZATION_MODE_LABELS) as NormalizationMode[]).map((mode) => (
                                <option key={mode} value={mode}>
                                    {NORMALIZATION_MODE_LABELS[mode]}
                                </option>
                            ))}
                        </select>
                    </label>
                )}

                <div className="mt-auto flex items-center gap-2 border-t pt-3" onClick={(e) => e.stopPropagation()}>
                    {relationship?.matched_source_id && approveBlocked ? (
                        <Button size="sm" variant="outline" className="min-w-28 flex-1" render={<Link href={`/platform/media/sources?tab=sources&source=${relationship.matched_source_id}`}>
                                Open source
                            </Link>} />
                    ) : (
                        <Button
                            size="sm"
                            variant="outline"
                            className="min-w-28 flex-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 hover:text-emerald-700 dark:text-emerald-300 dark:hover:text-emerald-200"
                            onClick={() => onApprove(isShortForm ? normalizationMode : undefined)}
                            disabled={busy || approveBlocked}
                        >
                            <Check className="mr-1 h-3.5 w-3.5" /> {approveLabel}
                        </Button>
                    )}
                    <a href={suggestion.feed_url} target="_blank" rel="noreferrer" title="Open channel in new tab">
                        <Button size="sm" variant="ghost" className="gap-1 text-muted-foreground hover:text-foreground">
                            <ExternalLink className="h-3.5 w-3.5" />
                            Open
                        </Button>
                    </a>
                    <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={onReject} disabled={busy} title="Dismiss candidate" aria-label="Dismiss candidate">
                        <X className="h-4 w-4" />
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}

export function MediaSettings({ config }: { config: DiscoveryConfig }) {
    return <MediaDiscoveryPolicyPanel config={config} />;
}

function ClearItem({ icon: Icon, label, ids, onPick, destructive }: {
    icon: typeof Eye;
    label: string;
    ids: string[];
    onPick: (ids: string[]) => void;
    destructive?: boolean;
}) {
    return (
        <DropdownMenuItem
            disabled={ids.length === 0}
            onClick={() => onPick(ids)}
            className={cn('gap-2', destructive && 'text-destructive focus:text-destructive')}
        >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
            <span className="ml-auto text-xs text-muted-foreground">{ids.length}</span>
        </DropdownMenuItem>
    );
}



interface MediaFindingPageProps {
    embedded?: boolean;
    relationships?: Record<string, SuggestionRelationship>;
    intelligence?: ReactNode;
}

export function MediaFindingPage({ embedded = false, relationships, intelligence }: MediaFindingPageProps) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { data: profilesData } = useProfiles();
    const { data: config } = useDiscoveryConfig();
    const { data: suggestionsData, isLoading } = useSuggestions(undefined, 'PENDING', 'media');
    // The active roster this hub feeds — approved media sources (the same rows the
    // Media Sources page manages), grouped by the interest they were found for.
    const { data: activeSources } = useNewsSources(undefined, 'media');

    const [activeProfile, setActiveProfile] = useState<string>(searchParams.get('profile') || ALL);
    const selectedSuggestionId = searchParams.get('suggestion');
    const [showProfile, setShowProfile] = useState(false);
    const [editProfile, setEditProfile] = useState<DiscoveryProfile | null>(null);
    const [showSettings, setShowSettings] = useState(false);
    const [showImport, setShowImport] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [filter, setFilter] = useState<FindingFilter>('all');
    const [sortBy, setSortBy] = useState<FindingSort>('best_match');
    const [confirmBulkApprove, setConfirmBulkApprove] = useState(false);

    const buildGraph = useBuildGraph();
    const runProfile = useRunProfile();
    const deleteProfile = useDeleteProfile();
    const approve = useApproveSuggestion();
    const reject = useRejectSuggestion();
    const bulkApprove = useBulkApprove();
    const bulkReject = useBulkReject();

    // Media-only profiles + suggestions (the spine is shared; isolate by category).
    const mediaProfiles = useMemo(
        () => (profilesData?.data ?? []).filter((p: DiscoveryProfile) => p.category === 'media'),
        [profilesData],
    );
    const mediaProfileIds = useMemo(() => new Set(mediaProfiles.map((p) => p.id)), [mediaProfiles]);
    const profileNameMap = useMemo(() => {
        const map = new Map<string, string>();
        for (const p of mediaProfiles) map.set(p.id, p.name);
        return map;
    }, [mediaProfiles]);

    const suggestions = useMemo(() => {
        const all = (suggestionsData?.data ?? []) as SourceSuggestion[];
        return all.filter((s) =>
            s.category === 'media' || (s.profile_id ? mediaProfileIds.has(s.profile_id) : false),
        );
    }, [suggestionsData, mediaProfileIds]);
    const totalPending = suggestionsData?.total ?? suggestions.length;

    const profileScoped = useMemo(
        () => (activeProfile === ALL ? suggestions : suggestions.filter((s) => s.profile_id === activeProfile)),
        [suggestions, activeProfile],
    );

    const filterCounts = useMemo(() => {
        let audioFirst = 0;
        let podcasts = 0;
        let highFit = 0;
        let duplicates = 0;
        for (const s of profileScoped) {
            if (s.type === 'PODCAST' || s.health?.audio_first === true) audioFirst++;
            if (s.type === 'PODCAST' || s.health?.is_podcast) podcasts++;
            if (compositeFitScore(s) >= 0.7) highFit++;
            const rel = relationships?.[s.id]?.relationship;
            if (rel === 'duplicate' || rel === 'already_approved') duplicates++;
        }
        return { all: profileScoped.length, audio_first: audioFirst, podcasts, high_fit: highFit, duplicates };
    }, [profileScoped, relationships]);

    const visible = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const filtered = profileScoped.filter((s) => {
            if (filter === 'audio_first' && !(s.type === 'PODCAST' || s.health?.audio_first === true)) return false;
            if (filter === 'podcasts' && !(s.type === 'PODCAST' || s.health?.is_podcast)) return false;
            if (filter === 'high_fit' && compositeFitScore(s) < 0.7) return false;
            if (filter === 'duplicates') {
                const rel = relationships?.[s.id]?.relationship;
                if (rel !== 'duplicate' && rel !== 'already_approved') return false;
            }
            if (q) {
                const haystack = [
                    s.name,
                    s.health?.bio,
                    s.profile_id ? profileNameMap.get(s.profile_id) : '',
                    ...(s.sample_items ?? []).map((it) => it.title),
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });

        const sorted = [...filtered];
        sorted.sort((a, b) => {
            if (sortBy === 'subscribers') {
                const sa = a.evidence?.subscribers ?? a.health?.subscribers ?? 0;
                const sb = b.evidence?.subscribers ?? b.health?.subscribers ?? 0;
                return sb - sa;
            }
            if (sortBy === 'breakout') {
                const ba = a.breakout_ratio ?? a.health?.breakout_ratio ?? 0;
                const bb = b.breakout_ratio ?? b.health?.breakout_ratio ?? 0;
                if (bb !== ba) return bb - ba;
            }
            return compositeFitScore(b) - compositeFitScore(a);
        });
        return sorted;
    }, [profileScoped, filter, searchQuery, sortBy, relationships, profileNameMap]);

    const approvableVisible = useMemo(
        () => visible.filter((s) => {
            const rel = relationships?.[s.id]?.relationship;
            return s.health?.playback_acquirable !== false && rel !== 'duplicate' && rel !== 'already_approved';
        }),
        [visible, relationships],
    );

    // Hand-imported channels (pasted links / JSON) are kept in their own section so
    // they don't get lost among the auto-discovered results — these are the ones the
    // admin deliberately seeded and most wants to find again.
    const isImported = (s: SourceSuggestion) => s.discovered_via === 'youtube-import';
    const imported = useMemo(() => visible.filter(isImported), [visible]);
    const discovered = useMemo(() => visible.filter((s) => !isImported(s)), [visible]);

    // One-click "clear" filters for the review queue (bulk-reject the matches).
    // "Weak" is relative to the current view's best score (with a small floor) so
    // it adapts to each topic's score distribution instead of a fixed cutoff.
    const clearGroups = useMemo(() => {
        const maxScore = profileScoped.reduce((m, s) => Math.max(m, compositeFitScore(s)), 0);
        const weakCutoff = Math.max(0.25, maxScore * 0.55);
        const ids = (pred: (s: SourceSuggestion) => boolean) => visible.filter(pred).map((s) => s.id);
        return {
            weak: ids((s) => compositeFitScore(s) < weakCutoff),
            visual: ids((s) => s.health?.audio_first === false),
            nonPodcast: ids((s) => !(s.type === 'PODCAST' || s.health?.is_podcast)),
            noTranscript: ids((s) => s.evidence?.caption_state === 'none'),
            needsTrim: ids((s) => Boolean(s.evidence?.needs_chaptering)),
            imported: ids(isImported),
            discovered: ids((s) => !isImported(s)),
            all: visible.map((s) => s.id),
        };
    }, [profileScoped, visible]);

    const clearWhere = (ids: string[]) => {
        if (ids.length && !bulkReject.isPending) bulkReject.mutate(ids);
    };

    // Active media source counts per interest (the roster the hub has built).
    const activeByProfile = useMemo(() => {
        const m = new Map<string, number>();
        for (const s of activeSources?.data ?? []) {
            if (s.discovery_profile_id) m.set(s.discovery_profile_id, (m.get(s.discovery_profile_id) ?? 0) + 1);
        }
        return m;
    }, [activeSources]);
    const totalActive = activeSources?.data?.length ?? 0;

    const busy = approve.isPending || reject.isPending;

    useEffect(() => {
        setActiveProfile(searchParams.get('profile') || ALL);
    }, [searchParams]);

    const updateUrl = (patch: Record<string, string | null>) => {
        if (!embedded) return;
        const params = new URLSearchParams(searchParams);
        params.set('tab', 'finding');
        for (const [key, value] of Object.entries(patch)) {
            if (value) params.set(key, value);
            else params.delete(key);
        }
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    };

    const selectProfile = (id: string) => {
        setActiveProfile(id);
        updateUrl({ profile: id === ALL ? null : id, suggestion: null });
    };

    const selectSuggestion = (id: string) => {
        updateUrl({ suggestion: id });
    };

    const filterChips: { key: FindingFilter; label: string; count: number }[] = [
        { key: 'all', label: 'All', count: filterCounts.all },
        { key: 'audio_first', label: 'Audio-first', count: filterCounts.audio_first },
        { key: 'podcasts', label: 'Podcasts', count: filterCounts.podcasts },
        { key: 'high_fit', label: 'High fit', count: filterCounts.high_fit },
        { key: 'duplicates', label: 'Duplicates', count: filterCounts.duplicates },
    ];

    const isFiltered = filter !== 'all' || searchQuery.trim().length > 0;
    const approvableImportedCount = approvableVisible.filter(isImported).length;
    const approvableDiscoveredCount = approvableVisible.length - approvableImportedCount;

    return (
        <div className="space-y-5">
            {!embedded && (
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <span className="brand-overline text-cyan-600 dark:text-cyan-400">Pods</span>
                    <h1 className="text-2xl font-bold">Media Finding</h1>
                    <p className="text-sm text-muted-foreground">
                        Auto-discovered podcasts &amp; YouTube channels, ranked for your roster.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Link href={ROUTES.PLATFORM.MEDIA_SOURCES}>
                        <Button variant="outline" title="Manage the approved roster">
                            <Radio className="mr-1 h-4 w-4" /> Media Sources{totalActive ? ` · ${totalActive}` : ''}
                        </Button>
                    </Link>
                    <Button variant="outline" onClick={() => setShowImport((s) => !s)}>
                        <Upload className="mr-1 h-4 w-4" /> Import from YouTube
                    </Button>
                    <Button variant="outline" onClick={() => setShowSettings((s) => !s)}>
                        <Settings2 className="mr-1 h-4 w-4" /> Settings
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => buildGraph.mutate()}
                        disabled={buildGraph.isPending}
                    >
                        {buildGraph.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Radar className="mr-1 h-4 w-4" />}
                        Build graph
                    </Button>
                    <Button onClick={() => { setEditProfile(null); setShowProfile(true); }}>
                        <Plus className="mr-1 h-4 w-4" /> New interest
                    </Button>
                </div>
            </div>
            )}

            {!embedded && showSettings && config && <MediaSettings config={config} />}
            {!embedded && showImport && (
                <YouTubeImportPanel
                    profiles={mediaProfiles}
                    defaultProfileId={activeProfile === ALL ? (mediaProfiles[0]?.id ?? '') : activeProfile}
                    existingSources={activeSources?.data}
                    onDone={() => setShowImport(false)}
                />
            )}

            <div className="grid gap-6 lg:grid-cols-[270px_minmax(0,1fr)]">
                {/* Interests rail */}
                <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
                    <div className="rounded-md border bg-card p-2">
                        <div className="mb-1.5 flex items-center justify-between px-2 pt-1">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Interests
                            </span>
                            <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
                                onClick={() => { setEditProfile(null); setShowProfile(true); }}
                            >
                                <Plus className="mr-1 h-3.5 w-3.5" /> New
                            </Button>
                        </div>
                        <button
                            onClick={() => selectProfile(ALL)}
                            className={cn(
                                'flex w-full items-center justify-between rounded-md px-3 py-2 text-sm transition-colors',
                                activeProfile === ALL
                                    ? 'bg-cyan-500/10 font-medium text-foreground'
                                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                            )}
                        >
                            <span>All interests</span>
                            <Badge variant="secondary" className="font-mono text-[11px] tabular-nums">
                                {totalPending > suggestions.length ? `${suggestions.length}/${totalPending}` : suggestions.length}
                            </Badge>
                        </button>
                        <div className="my-2 h-px bg-border" />
                        <div className="space-y-0.5">
                            {mediaProfiles.map((p) => {
                                const count = suggestions.filter((s) => s.profile_id === p.id).length;
                                const active = activeByProfile.get(p.id) ?? 0;
                                const running = runProfile.isPending && runProfile.variables === p.id;
                                return (
                                    <div
                                        key={p.id}
                                        className={cn(
                                            'group flex items-center justify-between gap-1.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                                            activeProfile === p.id
                                                ? 'bg-cyan-500/10 font-medium text-foreground'
                                                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                                        )}
                                    >
                                        <button
                                            onClick={() => selectProfile(p.id)}
                                            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                                        >
                                            <span className="truncate" dir="auto">
                                                <bdi dir="auto">{p.name}</bdi>
                                            </span>
                                            {active > 0 && (
                                                <span className="shrink-0 rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                                    {active} live
                                                </span>
                                            )}
                                        </button>
                                        <div className="flex shrink-0 items-center gap-0.5">
                                            <button
                                                onClick={() => runProfile.mutate(p.id)}
                                                disabled={running}
                                                title="Run discovery for this interest"
                                                aria-label={`Run discovery for ${p.name}`}
                                                className="rounded p-1 opacity-65 transition-opacity hover:bg-background hover:text-cyan-500 group-hover:opacity-100"
                                            >
                                                {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                                            </button>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger
                                                    render={
                                                        <button
                                                            type="button"
                                                            title="Interest options"
                                                            aria-label={`Options for ${p.name}`}
                                                            className="rounded p-1 opacity-65 transition-opacity hover:bg-background group-hover:opacity-100"
                                                        >
                                                            <MoreHorizontal className="h-3.5 w-3.5" />
                                                        </button>
                                                    }
                                                />
                                                <DropdownMenuContent align="end" className="w-40">
                                                    <DropdownMenuItem onClick={() => { setEditProfile(p); setShowProfile(true); }}>
                                                        <Settings2 className="mr-2 h-3.5 w-3.5" />
                                                        Edit interest
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem
                                                        className="text-destructive focus:text-destructive"
                                                        onClick={() => deleteProfile.mutate(p.id)}
                                                    >
                                                        <Trash2 className="mr-2 h-3.5 w-3.5" />
                                                        Delete interest
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                            <Badge variant="secondary" className="ml-0.5 font-mono text-[11px] tabular-nums">
                                                {count}
                                            </Badge>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        {mediaProfiles.length === 0 && (
                            <p className="px-3 py-3 text-xs text-muted-foreground">
                                No media interests yet. Create one to start discovery.
                            </p>
                        )}
                    </div>
                </div>

                {/* Review grid */}
                <div className="space-y-4">
                    {profileScoped.length > 0 && (
                        <div className="space-y-3 rounded-md border bg-card p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <p className="text-sm font-medium">
                                        {isFiltered
                                            ? `Showing ${visible.length} of ${profileScoped.length} pending candidates`
                                            : activeProfile === ALL && totalPending > suggestions.length
                                              ? `${totalPending} pending candidates (showing ${suggestions.length})`
                                              : `${profileScoped.length} pending candidates`}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {activeProfile === ALL
                                            ? 'Across every media interest · ranked by composite fit'
                                            : `For ${profileNameMap.get(activeProfile) ?? 'selected interest'} · ranked by composite fit`}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <DropdownMenu>
                                        <DropdownMenuTrigger render={<Button size="sm" variant="outline" disabled={bulkReject.isPending || visible.length === 0}>
                                                {bulkReject.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1 h-4 w-4" />}
                                                Clear <ChevronDown className="ml-1 h-3.5 w-3.5" />
                                            </Button>} />
                                        <DropdownMenuContent align="end" className="w-60">
                                            <DropdownMenuLabel>Clear from this view</DropdownMenuLabel>
                                            <DropdownMenuSeparator />
                                            <ClearItem icon={TrendingDown} label="Weak (low fit)" ids={clearGroups.weak} onPick={clearWhere} />
                                            <ClearItem icon={Eye} label="Visual / non-podcast audio" ids={clearGroups.visual} onPick={clearWhere} />
                                            <ClearItem icon={Podcast} label="Non-podcasts" ids={clearGroups.nonPodcast} onPick={clearWhere} />
                                            <ClearItem icon={Captions} label="No transcript" ids={clearGroups.noTranscript} onPick={clearWhere} />
                                            <ClearItem icon={Scissors} label="Needs trimming" ids={clearGroups.needsTrim} onPick={clearWhere} />
                                            <ClearItem icon={Youtube} label="Imported from YouTube" ids={clearGroups.imported} onPick={clearWhere} />
                                            <ClearItem icon={Radar} label="Auto-discovered (not imported)" ids={clearGroups.discovered} onPick={clearWhere} />
                                            <DropdownMenuSeparator />
                                            <ClearItem icon={X} label="Clear all shown" ids={clearGroups.all} onPick={clearWhere} destructive />
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={bulkApprove.isPending || approvableVisible.length === 0}
                                        onClick={() => setConfirmBulkApprove(true)}
                                    >
                                        {bulkApprove.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />}
                                        Approve all ({approvableVisible.length})
                                    </Button>
                                </div>
                            </div>

                            {/* Search, filter chips, and sort */}
                            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                                <div className="relative min-w-[200px] flex-1">
                                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Search channels or sample episodes…"
                                        className="h-8 pl-8 text-xs"
                                    />
                                </div>
                                <div className="flex flex-wrap items-center gap-1">
                                    {filterChips.map((chip) => (
                                        <button
                                            key={chip.key}
                                            type="button"
                                            onClick={() => setFilter(chip.key)}
                                            className={cn(
                                                'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors',
                                                filter === chip.key
                                                    ? 'border-cyan-500/50 bg-cyan-500/10 font-medium text-foreground'
                                                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            <span>{chip.label}</span>
                                            <span className="font-mono text-[10px] tabular-nums opacity-75">{chip.count}</span>
                                        </button>
                                    ))}
                                </div>
                                <label className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-background px-2 text-xs text-muted-foreground">
                                    <ArrowUpDown className="h-3 w-3 shrink-0" />
                                    <select
                                        value={sortBy}
                                        onChange={(e) => setSortBy(e.target.value as FindingSort)}
                                        aria-label="Sort candidates"
                                        className="bg-transparent text-xs text-foreground focus:outline-none"
                                    >
                                        <option value="best_match">Best match</option>
                                        <option value="subscribers">Most subscribers</option>
                                        <option value="breakout">Outlier breakout</option>
                                    </select>
                                </label>
                            </div>
                        </div>
                    )}

                    {isLoading ? (
                        <div className="flex items-center justify-center py-16 text-muted-foreground">
                            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
                        </div>
                    ) : visible.length === 0 ? (
                        <Card>
                            <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
                                <Radar className="h-8 w-8 text-muted-foreground" />
                                <p className="font-medium">
                                    {isFiltered ? 'No candidates match your filter' : 'No suggestions yet'}
                                </p>
                                <p className="max-w-sm text-sm text-muted-foreground">
                                    {isFiltered
                                        ? 'Try clearing the search query or switching back to All candidates.'
                                        : 'Create a media interest and run discovery, or build the source graph to surface channels related to your approved roster.'}
                                </p>
                                {isFiltered && (
                                    <Button size="sm" variant="outline" className="mt-2" onClick={() => { setSearchQuery(''); setFilter('all'); }}>
                                        Reset filters
                                    </Button>
                                )}
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="space-y-5">
                            {imported.length > 0 && (
                                <section className="space-y-3">
                                    <div className="flex items-center gap-2">
                                        <Youtube className="h-4 w-4 text-cyan-500" />
                                        <h3 className="text-sm font-semibold">Imported from YouTube</h3>
                                        <Badge variant="secondary">{imported.length}</Badge>
                                        <span className="text-xs text-muted-foreground">channels you pasted in</span>
                                    </div>
                                    <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
                                        {imported.map((s) => (
                                            <MediaSuggestionCard
                                                key={s.id}
                                                suggestion={s}
                                                profileName={activeProfile === ALL && s.profile_id ? profileNameMap.get(s.profile_id) : undefined}
                                                relationship={relationships?.[s.id]}
                                                selected={selectedSuggestionId === s.id}
                                                busy={busy}
                                                onSelect={() => selectSuggestion(s.id)}
                                                onApprove={(normalizationMode) => approve.mutate({ id: s.id, normalizationMode })}
                                                onReject={() => reject.mutate({ id: s.id })}
                                            />
                                        ))}
                                    </div>
                                </section>
                            )}
                            {discovered.length > 0 && (
                                <section className="space-y-3">
                                    {imported.length > 0 && (
                                        <div className="flex items-center gap-2">
                                            <Radar className="h-4 w-4 text-muted-foreground" />
                                            <h3 className="text-sm font-semibold">Auto-discovered</h3>
                                            <Badge variant="secondary">{discovered.length}</Badge>
                                        </div>
                                    )}
                                    <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
                                        {discovered.map((s) => (
                                            <MediaSuggestionCard
                                                key={s.id}
                                                suggestion={s}
                                                profileName={activeProfile === ALL && s.profile_id ? profileNameMap.get(s.profile_id) : undefined}
                                                relationship={relationships?.[s.id]}
                                                selected={selectedSuggestionId === s.id}
                                                busy={busy}
                                                onSelect={() => selectSuggestion(s.id)}
                                                onApprove={(normalizationMode) => approve.mutate({ id: s.id, normalizationMode })}
                                                onReject={() => reject.mutate({ id: s.id })}
                                            />
                                        ))}
                                    </div>
                                </section>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {intelligence}

            <Dialog open={confirmBulkApprove} onOpenChange={setConfirmBulkApprove}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                            Approve {approvableVisible.length} media {approvableVisible.length === 1 ? 'source' : 'sources'}?
                        </DialogTitle>
                        <DialogDescription>
                            This will add {approvableVisible.length} channels to your active Media Sources roster and queue initial episode fetches
                            {approvableImportedCount > 0 || approvableDiscoveredCount > 0
                                ? ` (${approvableImportedCount} imported, ${approvableDiscoveredCount} auto-discovered)`
                                : ''}.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setConfirmBulkApprove(false)}>
                            Cancel
                        </Button>
                        <Button
                            onClick={() => {
                                bulkApprove.mutate(approvableVisible.map((s) => s.id));
                                setConfirmBulkApprove(false);
                            }}
                            disabled={bulkApprove.isPending}
                        >
                            {bulkApprove.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />}
                            Confirm &amp; approve ({approvableVisible.length})
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ProfileDialog
                open={showProfile}
                onClose={() => setShowProfile(false)}
                profile={editProfile}
                category="media"
            />
        </div>
    );
}
