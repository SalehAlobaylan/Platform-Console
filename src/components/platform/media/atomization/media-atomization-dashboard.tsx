'use client';

import { MediaAcquisitionSettingsCard } from '@/components/platform/media/media-acquisition-settings-card';
import { ExecutionControlsCard, MediaStudioCommandBar } from '@/components/platform/media/studio/media-studio-command-bar';

import Link from '@/lib/console-link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from '@/lib/navigation';
import {
    AlertTriangle,
    Archive,
    Check,
    ChevronDown,
    ChevronRight,
    Clock3,
    Columns3,
    Download,
    ExternalLink,
    Eye,
    List,
    Loader2,
    PanelLeftClose,
    PanelLeftOpen,
    PauseCircle,
    Play,
    RefreshCw,
    RotateCcw,
    Search,
    Scissors,
    ShieldCheck,
    SlidersHorizontal,
    X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { MediaStudioWorkbench } from '@/components/platform/media/studio/media-studio-workbench';
import { StudioAutopilotBadge } from '@/components/platform/media/studio/studio-autopilot-badge';
import { StudioAutopilotPanel } from '@/components/platform/media/studio/studio-autopilot-panel';
import { ArchiveMediaDialog, type ArchiveDialogTarget } from '@/components/platform/media/studio/archive-media-dialog';
import { MediaJourneyGuide, MediaJourneyList, EpisodeJourney, useJourneyLocale } from '@/components/platform/media/studio/media-journey';
import { PublishedJourney } from '@/components/platform/media/studio/published-journey';
import { JourneyActions } from '@/components/platform/media/studio/journey-actions';
import { useRecentConsoleRecord } from '@/hooks/use-recent-console-record';
import { EpisodeContextTab } from '@/components/platform/media/studio/episode-context-tabs';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    useApproveAtomizedChapter,
    useAtomizeMediaParent,
    useMediaAtomizationPolicy,
    useMediaAtomizationChapters,
    useMediaAtomizationOverview,
    useMediaAtomizationParentContext,
    useMediaAtomizationParents,
    useMediaAtomizationPipeline,
    useMediaAtomizationRuns,
    useMediaAtomizationSources,
    useReatomizeMediaParent,
    useRepairMediaAtomizationLeaks,
    useRejectAtomizedChapter,
    useRunMediaAtomizationSweep,
    useUpdateMediaAtomizationParentOverride,
    useUpdateMediaAtomizationPolicy,
    useUpdateMediaAtomizationSourcePolicy,
} from '@/hooks/use-media-atomization';
import { useTriggerStt } from '@/hooks/use-transcription';
import {
    useHoldMediaAcquisition,
    useRequestMediaAcquisition,
} from '@/hooks/use-media-acquisition';
import { usePodsAutomation } from '@/hooks/use-pods-automation';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import {
    atomizeMediaParent,
    getMediaAtomizationPipeline,
    runMediaAtomizationSweep,
    updateMediaAtomizationParentOverride,
} from '@/lib/api/cms/media-atomization';
import { bulkRequestMediaAcquisition, holdMediaAcquisition } from '@/lib/api/cms/media-acquisition';
import { triggerStt } from '@/lib/api/cms/transcription';
import type {
    AtomizationFilters,
    MediaAtomizationChapter,
    MediaAtomizationOverview,
    MediaAtomizationParent,
    MediaAtomizationParentContext,
    MediaAtomizationPipeline,
    MediaAtomizationPipelineColumn,
    MediaAtomizationPipelineItem,
    MediaAtomizationPolicy,
    MediaPublicationPath,
    MediaAtomizationRun,
    MediaAtomizationSourcePolicy,
} from '@/types/platform/media-atomization';

const buckets = ['5m', '10m', '15m', '20m', '30m', '40m'];
const reviewOptions = ['all', 'needed', 'published', 'embedding_pending', 'rejected'];
const MIN_FEED_UNIT_SECONDS = 270;
const HARD_MAX_SECONDS = 2400;
const missionTabs = ['workflow', 'review', 'studio', 'publish', 'policy', 'autopilot', 'diagnostics'] as const;
type MissionTab = typeof missionTabs[number];

function readMissionTab(params: URLSearchParams): MissionTab {
    const raw = params.get('tab');
    if (raw === 'controls') return 'policy';
    return missionTabs.includes(raw as MissionTab) ? raw as MissionTab : 'workflow';
}

function missionTabLabel(tab: MissionTab): string {
    switch (tab) {
        case 'workflow': return 'Workflow';
        case 'review': return 'Review';
        case 'studio': return 'Studio';
        case 'publish': return 'Published';
        case 'policy': return 'Controls';
        case 'autopilot': return 'Autopilot';
        case 'diagnostics': return 'Diagnostics';
    }
}

function readFilters(params: URLSearchParams): AtomizationFilters {
    return {
        status: params.get('status') || undefined,
        source: params.get('source') || undefined,
        bucket: params.get('bucket') || undefined,
        review: params.get('review') || undefined,
        path: params.get('path') || undefined,
        q: params.get('q') || undefined,
    };
}

function publicationPathCount(overview: MediaAtomizationOverview | undefined, path: MediaPublicationPath): number {
    const summary = overview?.publication_summary;
    switch (path) {
        case 'atomized': return summary?.atomized_published_count ?? overview?.auto_published_count ?? 0;
        case 'direct_transcript': return summary?.direct_with_transcript_count ?? 0;
        case 'direct_no_transcript': return summary?.direct_without_transcript_count ?? 0;
        case 'blocked_transcript': return summary?.blocked_waiting_transcript_count ?? 0;
        case 'invalid': return summary?.invalid_visible_count ?? overview?.duration_violation_count ?? 0;
        default: return 0;
    }
}

function compactNumber(value: number | undefined | null): string {
    const n = value ?? 0;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
    return String(n);
}

function formatDurationMs(ms?: number | null): string {
    if (!ms || ms <= 0) return '0:00';
    return formatDurationSec(Math.round(ms / 1000));
}

function formatDurationSec(seconds?: number | null): string {
    if (!seconds || seconds <= 0) return 'n/a';
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatAge(seconds?: number | null): string {
    if (!seconds || seconds < 60) return '<1m';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
    return `${Math.floor(seconds / 86400)}d`;
}

function formatSeconds(seconds?: number | null): string {
    if (!seconds || seconds <= 0) return 'n/a';
    if (seconds < 60) return `${Math.round(seconds)}s`;
    return `${Math.round(seconds / 60)}m`;
}

function formatCoverage(percent?: number | null): string {
    if (percent === null || percent === undefined || Number.isNaN(percent)) return 'n/a';
    return `${Math.round(percent)}%`;
}

function childVisibilityCount(data: MediaAtomizationOverview | undefined, visibility: string): number {
    return data?.child_state_counts
        ?.filter((row) => row.feed_visibility === visibility)
        .reduce((sum, row) => sum + row.count, 0) ?? 0;
}

function statusVariant(status?: string | null): 'success' | 'warning' | 'destructive' | 'secondary' | 'outline' | 'info' {
    if (status === 'completed' || status === 'published' || status === 'visible') return 'success';
    if (status === 'failed' || status === 'rejected') return 'destructive';
    if (status === 'needs_review' || status === 'review') return 'warning';
    if (status === 'embedding_pending' || status === 'embedding' || status === 'planning' || status === 'cutting') return 'info';
    return 'secondary';
}

function StatusBadge({ value }: { value?: string | null }) {
    if (!value) return <Badge variant="secondary">unstarted</Badge>;
    return <Badge variant={statusVariant(value)}>{value.replaceAll('_', ' ')}</Badge>;
}

function KpiCard({ label, value, sub, tone = 'neutral' }: { label: string; value: number | string; sub?: string; tone?: 'neutral' | 'ok' | 'warn' | 'bad' }) {
    const unavailable = value === 'Unavailable';
    return (
        <div className="flex flex-col justify-between gap-1.5 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
            <div className="flex items-baseline justify-between gap-2">
                <p className={cn(
                    unavailable ? 'text-xs text-muted-foreground' : 'font-mono text-xl font-semibold tabular-nums',
                    !unavailable && tone === 'ok' && 'text-[#2CBAC6]',
                    !unavailable && tone === 'warn' && 'text-[#D7A83E]',
                    !unavailable && tone === 'bad' && 'text-rose-400',
                    !unavailable && tone === 'neutral' && 'text-foreground',
                )}>
                    {typeof value === 'number' ? compactNumber(value) : value}
                </p>
                {sub && <span className="truncate text-[11px] text-muted-foreground">{sub}</span>}
            </div>
        </div>
    );
}

function SummaryStrip({ children }: { children: ReactNode }) {
    return (
        <div className="grid grid-cols-1 divide-y divide-border/60 overflow-hidden rounded-xl border border-border/80 bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
            {children}
        </div>
    );
}

function TabLoading({ label }: { label: string }) {
    return (
        <div className="flex items-center rounded-md border bg-card p-4 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            {label}
        </div>
    );
}

function FilterBar({
    filters,
    setFilter,
    resetFilters,
    showReviewFilter = true,
}: {
    filters: AtomizationFilters;
    setFilter: (key: keyof AtomizationFilters, value?: string) => void;
    resetFilters: () => void;
    showReviewFilter?: boolean;
}) {
    return (
        <div className={cn(
            'grid gap-2 rounded-md border bg-card p-2.5',
            showReviewFilter ? 'md:grid-cols-[1.6fr_1fr_1fr_auto]' : 'md:grid-cols-[1.8fr_1fr_auto]'
        )}>
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                    value={filters.q ?? ''}
                    onChange={(event) => setFilter('q', event.target.value || undefined)}
                    placeholder="Search episodes, chapters, or sources…"
                    className="h-9 pl-9"
                />
            </div>
            <Select value={filters.bucket ?? 'all'} onValueChange={(value) => setFilter('bucket', value === 'all' ? undefined : value)}>
                <SelectTrigger className="h-9"><SelectValue placeholder="Duration" /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Duration: All</SelectItem>
                    {buckets.map((bucket) => <SelectItem key={bucket} value={bucket}>{bucket}</SelectItem>)}
                </SelectContent>
            </Select>
            {showReviewFilter && (
                <Select value={filters.review ?? 'needed'} onValueChange={(value) => setFilter('review', value === 'all' ? undefined : value)}>
                    <SelectTrigger className="h-9"><SelectValue placeholder="Review" /></SelectTrigger>
                    <SelectContent>
                        {reviewOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                                {option === 'all' ? 'Review: All' : `Review: ${option.replaceAll('_', ' ')}`}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
            <Button variant="outline" size="sm" className="h-9" onClick={resetFilters}>
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset
            </Button>
        </div>
    );
}

function WorkflowToolbar({
    boardActive,
    onSetView,
    filters,
    setFilter,
    resetFilters,
    hideEmptyLanes,
    onSetHideEmptyLanes,
    emptyPhaseCount,
}: {
    boardActive: boolean;
    onSetView: (view: 'board' | 'list') => void;
    filters: AtomizationFilters;
    setFilter: (key: keyof AtomizationFilters, value?: string) => void;
    resetFilters: () => void;
    hideEmptyLanes: boolean;
    onSetHideEmptyLanes: (value: boolean) => void;
    emptyPhaseCount: number;
}) {
    const hasFilters = Boolean(filters.q || filters.source || filters.bucket || filters.status || filters.review);
    return (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-2">
            <div className="inline-flex items-center rounded-md border bg-muted/40 p-0.5">
                <Button
                    size="sm"
                    variant={boardActive ? 'default' : 'ghost'}
                    className="h-7 px-2.5 text-xs"
                    onClick={() => onSetView('board')}
                >
                    <Columns3 className="mr-1.5 h-3.5 w-3.5" />
                    Board
                </Button>
                <Button
                    size="sm"
                    variant={!boardActive ? 'default' : 'ghost'}
                    className="h-7 px-2.5 text-xs"
                    onClick={() => onSetView('list')}
                >
                    <List className="mr-1.5 h-3.5 w-3.5" />
                    List
                </Button>
            </div>

            <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
                <Input
                    value={filters.q ?? ''}
                    onChange={(event) => setFilter('q', event.target.value || undefined)}
                    placeholder="Search episodes or sources…"
                    className="h-8 pl-8 text-xs"
                />
            </div>

            <Select value={filters.bucket ?? 'all'} onValueChange={(value) => setFilter('bucket', value === 'all' ? undefined : value)}>
                <SelectTrigger className="h-8 w-[135px] text-xs">
                    <SelectValue placeholder="Duration: All" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Duration: All</SelectItem>
                    {buckets.map((bucket) => <SelectItem key={bucket} value={bucket}>Duration: {bucket}</SelectItem>)}
                </SelectContent>
            </Select>

            {boardActive && (
                <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border bg-muted/30 px-2.5 text-xs text-muted-foreground hover:text-foreground">
                    <span>Hide empty phases</span>
                    {hideEmptyLanes && emptyPhaseCount > 0 && (
                        <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums leading-none text-foreground">
                            {emptyPhaseCount}
                        </span>
                    )}
                    <Switch
                        aria-label="Hide empty phases"
                        checked={hideEmptyLanes}
                        onCheckedChange={onSetHideEmptyLanes}
                    />
                </label>
            )}

            <Button
                size="sm"
                variant="outline"
                className="h-8 px-2.5 text-xs"
                disabled={!hasFilters}
                onClick={resetFilters}
            >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Reset
            </Button>
        </div>
    );
}

function PolicyStrip({
    overview,
    onRepair,
    repairing,
    disabled,
}: {
    overview?: MediaAtomizationOverview;
    onRepair: () => void;
    repairing: boolean;
    disabled: boolean;
}) {
    const invariants = overview?.invariants;
    const violations = (invariants?.visible_under_floor_feed_units ?? overview?.visible_under_floor_count ?? 0)
        + (invariants?.visible_over_hard_max_feed_units ?? overview?.visible_over_hard_max_count ?? 0)
        + (invariants?.parents_under_40m_with_children ?? overview?.short_parent_active_child_count ?? 0);
    const policy = overview?.policy;
    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="mr-1 flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#2CBAC6]" />
                        <h2 className="text-sm font-semibold text-foreground">Feed Guardrails &amp; Invariants</h2>
                        <Badge variant={violations > 0 ? 'destructive' : 'success'} className="h-5 px-2 text-[10px]">
                            {violations > 0 ? `${violations} violation${violations === 1 ? '' : 's'}` : 'All clear'}
                        </Badge>
                    </div>
                    <PolicyPill label="Atomize" value={`>${Math.round((policy?.atomization_min_parent_seconds ?? 2400) / 60)}m`} />
                    <PolicyPill label="Floor" value={formatDurationSec(policy?.min_feed_unit_seconds ?? MIN_FEED_UNIT_SECONDS)} accent="cyan" />
                    <PolicyPill label="Max" value={`${Math.round((policy?.hard_max_feed_unit_seconds ?? HARD_MAX_SECONDS) / 60)}m`} />
                    <PolicyPill label="Short" value="merge" accent="amber" />
                </div>
                <Button
                    size="sm"
                    variant={violations > 0 ? 'destructive' : 'outline'}
                    onClick={onRepair}
                    disabled={disabled || repairing || violations === 0}
                >
                    {repairing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />}
                    Repair invariants
                </Button>
            </div>
            <div className="grid grid-cols-1 divide-y divide-border/60 border-t border-border/60 bg-muted/15 text-xs sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
                <Invariant label="Visible under 4:30" value={invariants?.visible_under_floor_feed_units ?? overview?.visible_under_floor_count ?? 0} />
                <Invariant label="Visible over 40m" value={invariants?.visible_over_hard_max_feed_units ?? overview?.visible_over_hard_max_count ?? 0} />
                <Invariant label="Short parents w/ children" value={invariants?.parents_under_40m_with_children ?? overview?.short_parent_active_child_count ?? 0} />
                <Invariant label="Short chapters in review" value={invariants?.short_chapters_awaiting_review ?? overview?.short_chapter_review_count ?? 0} />
            </div>
        </section>
    );
}

function PolicyPill({ label, value, accent }: { label: string; value: string; accent?: 'cyan' | 'amber' }) {
    return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/25 px-2.5 py-0.5 text-[11px]">
            <span className="text-muted-foreground">{label}</span>
            <span className={cn('font-mono font-medium tabular-nums', accent === 'cyan' && 'text-[#2CBAC6]', accent === 'amber' && 'text-[#D7A83E]')}>{value}</span>
        </span>
    );
}

const policySwitches = [
    ['chaptering_enabled', 'Chaptering', ''],
    ['auto_publish_high_confidence', 'Auto-publish', ''],
    ['preserve_video', 'Preserve video', ''],
    ['remove_sponsor_segments', 'Remove sponsors', ''],
    ['keep_parent_media_after_atomization', 'Keep full episode copy after atomization', 'Off by default: automatically frees the full episode R2 copy once chapters publish while keeping chapters, transcript, and thumbnail intact.'],
] as const;

const policyNumbers = [
    { key: 'high_confidence_threshold', label: 'Confidence', min: 0.01, max: 1, step: 0.01 },
    { key: 'max_chapters_per_parent', label: 'Max chapters', min: 1, max: 2147483647, step: 1 },
    { key: 'min_feed_unit_seconds', label: 'Feed floor sec', min: 270, max: 2400, step: 1 },
    { key: 'atomization_min_parent_seconds', label: 'Parent min sec', min: 2400, max: 2147483647, step: 1 },
] as const;

function PolicyEditor({
    policy,
    saving,
    unavailable,
    onSave,
}: {
    policy?: MediaAtomizationPolicy;
    saving: boolean;
    unavailable: boolean;
    onSave: (patch: Partial<MediaAtomizationPolicy> & { expected_updated_at: string }) => Promise<unknown>;
}) {
    const [draft, setDraft] = useState<Record<string, string | boolean>>({});
    const [baseline, setBaseline] = useState<string>();
    const dirty = Object.keys(draft).length > 0;
    const changed = dirty && baseline !== policy?.updated_at;
    const patch: Partial<MediaAtomizationPolicy> = {};
    const summary: string[] = [];
    let invalid = false;
    for (const [key, label] of policySwitches) {
        const next = draft[key];
        if (typeof next === 'boolean' && next !== Boolean(policy?.[key])) {
            patch[key] = next;
            summary.push(`${label}: ${policy?.[key] ? 'On' : 'Off'} → ${next ? 'On' : 'Off'}`);
        }
    }
    for (const { key, label, min, max, step } of policyNumbers) {
        const raw = draft[key];
        if (typeof raw !== 'string') continue;
        const next = Number(raw);
        if (!raw.trim() || !Number.isFinite(next) || next < min || next > max || (step === 1 && !Number.isInteger(next))) invalid = true;
        else if (next !== policy?.[key]) {
            patch[key] = next;
            summary.push(`${label}: ${policy?.[key]} → ${next}`);
        }
    }
    const editable = Boolean(policy?.updated_at) && !unavailable && !saving;
    const edit = (key: string, value: string | boolean) => {
        if (!dirty) setBaseline(policy?.updated_at);
        setDraft(previous => ({ ...previous, [key]: value }));
    };
    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#2CBAC6]" />
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Tenant Defaults</h2>
                        <p className="text-[11px] text-muted-foreground">Applies to every episode that inherits tenant policy.</p>
                    </div>
                </div>
                {dirty && (
                    <Badge variant="warning" className="h-5 px-2 text-[10px]">
                        {summary.length} pending
                    </Badge>
                )}
            </div>
            {!policy?.updated_at || unavailable ? (
                <p className="border-b border-border/60 bg-destructive/10 px-4 py-2 text-xs text-destructive">
                    Current policy is unavailable. Refresh before saving.
                </p>
            ) : null}
            <form
                onSubmit={async (event) => {
                    event.preventDefault();
                    if (!editable || invalid || changed || !summary.length || !policy?.updated_at) return;
                    try {
                        await onSave({ ...patch, expected_updated_at: policy.updated_at });
                        setDraft({});
                    } catch { /* Keep the draft and show the owner error through the mutation. */ }
                }}
            >
                <div className="grid divide-y divide-border/50 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    {policySwitches.map(([key, label, hint], idx) => (
                        <div
                            key={key}
                            className={cn(
                                'flex items-center justify-between gap-3 px-4 py-3',
                                idx >= 2 && 'sm:border-t sm:border-border/50',
                                idx === 4 && 'sm:col-span-2 sm:border-l-0'
                            )}
                        >
                            <div className="min-w-0">
                                <span className="text-xs font-medium text-foreground">{label}</span>
                                {hint ? (
                                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hint}</p>
                                ) : null}
                            </div>
                            <Switch
                                checked={Boolean(draft[key] ?? policy?.[key])}
                                disabled={!editable}
                                onCheckedChange={(checked) => edit(key, checked)}
                            />
                        </div>
                    ))}
                </div>
                <div className="grid gap-3 border-t border-border/60 bg-muted/10 p-4 sm:grid-cols-2">
                    {policyNumbers.map(({ key, label, min, max, step }) => (
                        <label key={key} className="grid gap-1 text-xs">
                            <span className="text-muted-foreground">{label}</span>
                            <Input
                                type="number"
                                min={min}
                                max={max}
                                step={step}
                                value={String(draft[key] ?? policy?.[key] ?? '')}
                                disabled={!editable}
                                onChange={(event) => edit(key, event.target.value)}
                                className="h-8 bg-background/70 font-mono text-xs tabular-nums"
                            />
                        </label>
                    ))}
                </div>
                {(invalid || changed || summary.length > 0) && (
                    <div className="space-y-1.5 border-t border-border/60 px-4 py-2.5 text-xs">
                        {invalid && <p role="alert" className="text-destructive">Enter a valid value for every changed field.</p>}
                        {changed && <p role="status" className="text-amber-400">The saved policy changed. Review differences against the latest version.</p>}
                        {summary.length > 0 && (
                            <ul className="flex flex-wrap gap-1.5">
                                {summary.map((line) => (
                                    <li key={line} className="rounded-full border border-[#2CBAC6]/35 bg-[#2CBAC6]/10 px-2 py-0.5 text-[11px] text-[#2CBAC6]">
                                        {line}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 bg-muted/15 px-4 py-2.5">
                    {changed && (
                        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" disabled={!editable} onClick={() => setBaseline(policy?.updated_at)}>
                            Use latest baseline
                        </Button>
                    )}
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" disabled={!dirty || saving} onClick={() => setDraft({})}>
                        Discard
                    </Button>
                    <Button type="submit" size="sm" className="h-7 text-xs" disabled={!editable || invalid || changed || !summary.length}>
                        {saving ? 'Saving…' : 'Save changes'}
                    </Button>
                </div>
            </form>
        </section>
    );
}

function SourceOverrides({
    sources,
    saving,
    onToggle,
}: {
    sources: MediaAtomizationSourcePolicy[];
    saving: boolean;
    onToggle: (source: MediaAtomizationSourcePolicy) => void;
}) {
    const safeSources = Array.isArray(sources) ? sources : [];
    const [showAll, setShowAll] = useState(false);
    const visibleSources = showAll ? safeSources : safeSources.slice(0, 8);
    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#D7A83E]" />
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Source Overrides</h2>
                        <p className="text-[11px] text-muted-foreground">Exclude or enable automatic atomization per show/source.</p>
                    </div>
                </div>
                <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                    {safeSources.length}
                </span>
            </div>
            {safeSources.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">No media sources loaded.</div>
            ) : (
                <div className="divide-y divide-border/60">
                    {visibleSources.map((source) => (
                        <div key={source.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-muted/15">
                            <div className="min-w-0 flex-1 text-start">
                                <p className="truncate text-sm font-medium text-foreground"><bdi dir="auto">{source.name}</bdi></p>
                                <p className="truncate text-[11px] text-muted-foreground">{source.feed_url ?? source.type}</p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <Badge variant={source.chaptering_enabled ? 'success' : 'secondary'} className="text-[11px]">
                                    {source.chaptering_enabled ? 'atomizing' : 'excluded'}
                                </Badge>
                                <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" disabled={saving} onClick={() => onToggle(source)}>
                                    {source.chaptering_enabled ? 'Exclude' : 'Enable'}
                                </Button>
                            </div>
                        </div>
                    ))}
                    {safeSources.length > 8 && (
                        <div className="p-2">
                            <Button size="sm" variant="ghost" className="w-full text-xs text-muted-foreground" onClick={() => setShowAll((prev) => !prev)}>
                                {showAll ? 'Show fewer' : `Show all (${safeSources.length})`}
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

function Invariant({ label, value }: { label: string; value: number }) {
    return (
        <div className={cn('flex items-center justify-between px-4 py-2.5', value > 0 && 'bg-destructive/10 text-destructive')}>
            <span className={cn(value === 0 && 'text-muted-foreground')}>{label}</span>
            <span className={cn('font-mono text-sm font-semibold tabular-nums', value === 0 ? 'text-foreground' : 'text-destructive')}>{value}</span>
        </div>
    );
}

function AtomizationRail({
    pipeline,
    filters,
    revision,
    hideEmptyLanes,
    onSetHideEmptyLanes,
    onOpenStudio,
    onOpenReview,
}: {
    pipeline?: MediaAtomizationPipeline;
    filters: AtomizationFilters;
    revision: number;
    hideEmptyLanes: boolean;
    onSetHideEmptyLanes: (value: boolean) => void;
    onOpenStudio: (id: string) => void;
    onOpenReview: () => void;
}) {
    void revision;
    const columns = useMemo(() => Array.isArray(pipeline?.columns) ? pipeline.columns : [], [pipeline?.columns]);
    const firstActive = columns.find((column) => column.count > 0)?.key ?? columns[0]?.key ?? 'ready';
    const [selectedStage, setSelectedStage] = useState(firstActive);
    const [focusedLane, setFocusedLane] = useState<string | null>(null);
    const [archiveTarget, setArchiveTarget] = useState<ArchiveDialogTarget | null>(null);
    const laneRefs = useRef<Record<string, HTMLDivElement | null>>({});

    useEffect(() => {
        if (columns.length === 0) return;
        const current = columns.find((column) => column.key === selectedStage);
        if (!current || current.count === 0) {
            setSelectedStage(firstActive);
        }
    }, [columns, firstActive, selectedStage]);

    const nonEmptyColumns = useMemo(() => columns.filter((column) => column.count > 0), [columns]);
    const visibleColumns = hideEmptyLanes && nonEmptyColumns.length > 0 ? nonEmptyColumns : columns;
    const hiddenColumns = useMemo(
        () => (hideEmptyLanes && nonEmptyColumns.length > 0 ? columns.filter((column) => column.count === 0) : []),
        [columns, hideEmptyLanes, nonEmptyColumns.length],
    );
    const selected = columns.find((column) => column.key === selectedStage) ?? columns[0];

    const jumpToLane = (key: string, count: number) => {
        setSelectedStage(key);
        setFocusedLane(key);
        if (hideEmptyLanes && count === 0) {
            onSetHideEmptyLanes(false);
            window.setTimeout(() => {
                laneRefs.current[key]?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
            }, 50);
        } else {
            laneRefs.current[key]?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
        }
        window.setTimeout(() => setFocusedLane((curr) => (curr === key ? null : curr)), 1200);
    };

    const pillDotColor = (key: string, count: number) => {
        if (count === 0) return null;
        if (key === 'media' || key === 'transcript') return 'bg-sky-400';
        if (key === 'planning' || key === 'embedding') return 'bg-[#2CBAC6]';
        if (key === 'review') return 'bg-[#D7A83E]';
        if (key === 'published') return 'bg-emerald-400';
        if (key === 'failed') return 'bg-destructive';
        return null;
    };

    return (
        <section className="space-y-2.5">
            {columns.length > 0 && (
                <nav aria-label="Workflow stage summary" className="flex flex-wrap items-center gap-1.5">
                    {columns.map((column) => {
                        const empty = column.count === 0;
                        const isPublished = column.key === 'published' && !empty;
                        const isFailed = column.key === 'failed' && !empty;
                        const isReview = column.key === 'review' && !empty;
                        const isHighlighted = focusedLane === column.key;
                        const dot = pillDotColor(column.key, column.count);
                        return (
                            <button
                                key={column.key}
                                type="button"
                                onClick={() => jumpToLane(column.key, column.count)}
                                className={cn(
                                    'inline-flex h-6.5 shrink-0 items-center gap-1.5 rounded-full border px-2 text-[11px] transition',
                                    empty && 'border-border/60 bg-card/40 text-muted-foreground/70 hover:border-border hover:text-foreground',
                                    !empty && !isPublished && !isFailed && !isReview && 'border-border bg-card text-foreground hover:border-[#2CBAC6]',
                                    isPublished && 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400',
                                    isReview && 'border-[#D7A83E]/40 bg-[#D7A83E]/10 text-[#D7A83E] hover:border-[#D7A83E]',
                                    isFailed && 'border-destructive/50 bg-destructive/10 text-destructive hover:border-destructive',
                                    isHighlighted && 'ring-2 ring-[#2CBAC6]/60',
                                )}
                            >
                                {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />}
                                <span>{column.label}</span>
                                <span className={cn(
                                    'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums leading-none',
                                    empty ? 'bg-muted/60 text-muted-foreground' : isPublished ? 'bg-emerald-500/20 text-emerald-200' : isFailed ? 'bg-destructive/20 text-destructive' : 'bg-muted text-foreground',
                                )}>
                                    {column.count}
                                </span>
                            </button>
                        );
                    })}
                </nav>
            )}

            <div className="hidden overflow-x-auto pb-2 md:block">
                {visibleColumns.length === 0 ? (
                    <EmptyBox text="No pipeline data yet." />
                ) : (
                    <div className="flex items-stretch gap-3">
                        {visibleColumns.map((column) => (
                            <div
                                key={`${JSON.stringify(filters)}:${column.key}`}
                                ref={(el) => { laneRefs.current[column.key] = el; }}
                                className={cn(
                                    'min-w-[295px] flex-1 max-w-[440px] shrink-0 transition-shadow',
                                    focusedLane === column.key && 'rounded-md ring-2 ring-[#2CBAC6]/60',
                                )}
                            >
                                <RailLane
                                    column={column}
                                    filters={filters}
                                    onOpenStudio={onOpenStudio}
                                    onOpenReview={onOpenReview}
                                    onRequestArchive={setArchiveTarget}
                                />
                            </div>
                        ))}
                        {hiddenColumns.length > 0 && (
                            <aside
                                aria-label="Hidden empty phases"
                                className="flex max-h-[calc(100vh-305px)] min-h-[420px] w-[235px] shrink-0 flex-col rounded-md border border-dashed border-border/80 bg-card/40"
                            >
                                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
                                    <span className="text-xs font-semibold text-muted-foreground">Hidden empty phases</span>
                                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                                        {hiddenColumns.length}
                                    </span>
                                </div>
                                <div className="flex-1 space-y-1 overflow-y-auto p-2">
                                    {hiddenColumns.map((column) => (
                                        <button
                                            key={column.key}
                                            type="button"
                                            onClick={() => jumpToLane(column.key, 0)}
                                            className="flex w-full items-center justify-between gap-2 rounded-md border border-transparent px-2.5 py-1.5 text-left text-xs text-muted-foreground transition hover:border-border/80 hover:bg-card hover:text-foreground"
                                        >
                                            <span className="truncate">{column.label}</span>
                                            <span className="shrink-0 rounded-full bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] tabular-nums leading-none">
                                                0
                                            </span>
                                        </button>
                                    ))}
                                </div>
                                <div className="shrink-0 border-t border-border/60 p-2">
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 w-full text-xs"
                                        onClick={() => onSetHideEmptyLanes(false)}
                                    >
                                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                                        Show all phases
                                    </Button>
                                </div>
                            </aside>
                        )}
                    </div>
                )}
            </div>

            <div className="space-y-2 md:hidden">
                <Select value={selected?.key ?? selectedStage} onValueChange={setSelectedStage}>
                    <SelectTrigger className="bg-card"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        {columns.map((column) => (
                            <SelectItem key={column.key} value={column.key}>{column.label} ({column.count})</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {selected ? (
                    <RailLane key={`${JSON.stringify(filters)}:${selected.key}`} column={selected} filters={filters} mobile onOpenStudio={onOpenStudio} onOpenReview={onOpenReview} onRequestArchive={setArchiveTarget} />
                ) : (
                    <EmptyBox text="No pipeline data yet." />
                )}
            </div>

            <ArchiveMediaDialog
                target={archiveTarget}
                onOpenChange={(open) => !open && setArchiveTarget(null)}
            />
        </section>
    );
}

type LaneBulkAction = {
    key: string;
    label: string;
    icon: ReactNode;
    onClick: () => void | Promise<void>;
};

function RailLane({ column, filters, mobile = false, onOpenStudio, onOpenReview, onRequestArchive }: { column: MediaAtomizationPipelineColumn; filters: AtomizationFilters; mobile?: boolean; onOpenStudio: (id: string) => void; onOpenReview: () => void; onRequestArchive: (target: ArchiveDialogTarget) => void }) {
    const queryClient = useQueryClient();
    const [extra, setExtra] = useState<MediaAtomizationPipelineItem[]>([]);
    const [cursor, setCursor] = useState<string | undefined>(column.next_cursor);
    const [loading, setLoading] = useState(false);
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [error, setError] = useState<string>();
    const filterKey = JSON.stringify(filters);
    useEffect(() => { setExtra([]); setCursor(column.next_cursor); setError(undefined); }, [filterKey, column.key]);
    useEffect(() => { if (extra.length === 0) setCursor(column.next_cursor); }, [column.next_cursor, extra.length]);
    const items = [...new Map([...extra, ...(column.items ?? [])].map(item => [item.id, item])).values()];

    const invalidateBoard = () => {
        queryClient.invalidateQueries({ queryKey: ['media-atomization'] });
        queryClient.invalidateQueries({ queryKey: ['media-journey'] });
        queryClient.invalidateQueries({ queryKey: ['content'] });
    };

    const loadMore = async () => {
        if (!cursor || loading) return;
        setLoading(true); setError(undefined);
        try {
            const page = await getMediaAtomizationPipeline({ ...filters, lane: column.key, cursor, limit: 100 });
            const lane = page.columns.find(value => value.key === column.key);
            setExtra(previous => [...previous, ...(lane?.items ?? [])]);
            setCursor(lane?.next_cursor);
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load this lane'); }
        finally { setLoading(false); }
    };

    const runSequentialAction = async (
        actionKey: string,
        ids: string[],
        confirmMessage: string,
        labelPastTense: string,
        fn: (id: string) => Promise<unknown>,
    ) => {
        if (ids.length === 0 || busyAction) return;
        if (!window.confirm(confirmMessage)) return;
        setBusyAction(actionKey);
        setError(undefined);
        let succeeded = 0;
        let failedCount = 0;
        let lastError: string | undefined;
        for (const id of ids) {
            try {
                await fn(id);
                succeeded += 1;
            } catch (cause) {
                failedCount += 1;
                lastError = cause instanceof Error ? cause.message : 'Request failed';
            }
        }
        invalidateBoard();
        if (failedCount === 0) {
            toast({ title: `${labelPastTense} ${succeeded} episode${succeeded === 1 ? '' : 's'}`, variant: 'success' });
        } else {
            setError(lastError);
            toast({
                title: `${labelPastTense} ${succeeded}/${ids.length} episodes`,
                description: `${failedCount} failed${lastError ? ` · ${lastError}` : ''}`,
                variant: succeeded > 0 ? 'default' : 'destructive',
            });
        }
        setBusyAction(null);
    };

    const archiveIds = (ids: string[], noun: string, extraWarning?: string) => {
        if (ids.length === 0 || busyAction) return;
        onRequestArchive({
            ids,
            title: `Archive ${ids.length} ${noun} episode${ids.length === 1 ? '' : 's'}`,
            subtitle: extraWarning
                ? `${extraWarning} Database rows stay intact so feeds will not re-ingest.`
                : 'Moves episodes off the active workflow board. Database rows stay intact so feeds will not re-ingest.',
        });
    };

    const downloadableIds = column.key === 'awaiting_download'
        ? items.filter((item) => item.allowed_actions?.includes('download')).map((item) => item.id)
        : [];
    const holdableIds = column.key === 'media'
        ? items.filter((item) => item.allowed_actions?.includes('hold_download')).map((item) => item.id)
        : [];
    const approvableTranscriptIds = column.key === 'transcript'
        ? items.filter((item) => item.allowed_actions?.includes('approve_transcript')).map((item) => item.id)
        : [];
    const retryableIds = column.key === 'failed'
        ? items.filter((item) => item.allowed_actions?.includes('retry_atomization')).map((item) => item.id)
        : [];
    const idleArchivableIds = items.filter((item) => !item.active_attempt_id).map((item) => item.id);
    const failedArchivableIds = column.key === 'failed'
        ? items.filter((item) => item.allowed_actions?.includes('archive')).map((item) => item.id)
        : [];

    const laneActions: LaneBulkAction[] = [];
    switch (column.key) {
        case 'ready':
            if (items.length > 0) {
                laneActions.push({
                    key: 'sweep',
                    label: 'Queue eligible',
                    icon: <Play className="mr-1 h-3 w-3" />,
                    onClick: async () => {
                        if (busyAction) return;
                        if (!window.confirm('Run atomization sweep for eligible ready episodes? Workers will still process one episode per phase.')) return;
                        setBusyAction('sweep');
                        setError(undefined);
                        try {
                            const res = await runMediaAtomizationSweep();
                            invalidateBoard();
                            toast({ title: 'Atomization sweep queued', description: res.message ?? 'Eligible ready episodes will be queued.', variant: 'success' });
                        } catch (cause) {
                            const message = cause instanceof Error ? cause.message : 'Unable to queue ready episodes';
                            setError(message);
                            toast({ title: 'Sweep failed', description: message, variant: 'destructive' });
                        } finally {
                            setBusyAction(null);
                        }
                    },
                });
            }
            if (idleArchivableIds.length > 0) {
                laneActions.push({
                    key: 'archive',
                    label: 'Archive ready',
                    icon: <Archive className="mr-1 h-3 w-3" />,
                    onClick: () => archiveIds(idleArchivableIds, 'ready'),
                });
            }
            break;
        case 'awaiting_download':
            if (downloadableIds.length > 0) {
                laneActions.push({
                    key: 'download',
                    label: `Download (${downloadableIds.length})`,
                    icon: <Download className="mr-1 h-3 w-3" />,
                    onClick: async () => {
                        if (busyAction) return;
                        if (!window.confirm(`Queue download and processing for ${downloadableIds.length} loaded episode${downloadableIds.length === 1 ? '' : 's'}? Workers process them one at a time per phase.`)) return;
                        setBusyAction('download');
                        setError(undefined);
                        try {
                            const results = await bulkRequestMediaAcquisition(downloadableIds);
                            const failedCount = results.filter((item) => item.error).length;
                            invalidateBoard();
                            toast({
                                title: `Queued ${results.length - failedCount}/${results.length} downloads`,
                                description: failedCount > 0 ? `${failedCount} rejected` : undefined,
                                variant: failedCount > 0 ? 'default' : 'success',
                            });
                        } catch (cause) {
                            const message = cause instanceof Error ? cause.message : 'Unable to queue downloads';
                            setError(message);
                            toast({ title: 'Bulk download failed', description: message, variant: 'destructive' });
                        } finally {
                            setBusyAction(null);
                        }
                    },
                });
            }
            if (items.length > 0) {
                laneActions.push({
                    key: 'archive',
                    label: `Archive (${items.length})`,
                    icon: <Archive className="mr-1 h-3 w-3" />,
                    onClick: () => archiveIds(items.map((item) => item.id), 'awaiting download'),
                });
            }
            break;
        case 'media':
            if (holdableIds.length > 0) {
                laneActions.push({
                    key: 'hold',
                    label: 'Hold queued',
                    icon: <PauseCircle className="mr-1 h-3 w-3" />,
                    onClick: () => runSequentialAction(
                        'hold',
                        holdableIds,
                        `Move ${holdableIds.length} queued/deferred episode${holdableIds.length === 1 ? '' : 's'} back to Awaiting download? Actively downloading items are not affected.`,
                        'Held',
                        holdMediaAcquisition,
                    ),
                });
            }
            break;
        case 'transcript':
            if (approvableTranscriptIds.length > 0) {
                laneActions.push({
                    key: 'approve_transcript',
                    label: 'Approve transcripts',
                    icon: <Check className="mr-1 h-3 w-3" />,
                    onClick: () => runSequentialAction(
                        'approve_transcript',
                        approvableTranscriptIds,
                        `Approve transcription for ${approvableTranscriptIds.length} loaded episode${approvableTranscriptIds.length === 1 ? '' : 's'}? Available captions are imported first; generated STT may incur provider charges.`,
                        'Approved transcripts for',
                        triggerStt,
                    ),
                });
            }
            if (idleArchivableIds.length > 0) {
                laneActions.push({
                    key: 'archive',
                    label: 'Archive',
                    icon: <Archive className="mr-1 h-3 w-3" />,
                    onClick: () => archiveIds(idleArchivableIds, 'awaiting transcript'),
                });
            }
            break;
        case 'planning':
            if (idleArchivableIds.length > 0) {
                laneActions.push({
                    key: 'archive',
                    label: 'Archive idle',
                    icon: <Archive className="mr-1 h-3 w-3" />,
                    onClick: () => archiveIds(idleArchivableIds, 'idle planning'),
                });
            }
            break;
        case 'embedding':
            if (idleArchivableIds.length > 0) {
                laneActions.push({
                    key: 'archive',
                    label: 'Archive idle',
                    icon: <Archive className="mr-1 h-3 w-3" />,
                    onClick: () => archiveIds(idleArchivableIds, 'idle embedding'),
                });
            }
            break;
        case 'review':
            if (items.length > 0) {
                laneActions.push({
                    key: 'open_review',
                    label: 'Open review',
                    icon: <Eye className="mr-1 h-3 w-3" />,
                    onClick: onOpenReview,
                });
            }
            if (idleArchivableIds.length > 0) {
                laneActions.push({
                    key: 'archive',
                    label: 'Archive',
                    icon: <Archive className="mr-1 h-3 w-3" />,
                    onClick: () => archiveIds(idleArchivableIds, 'review'),
                });
            }
            break;
        case 'published':
            if (items.length > 0) {
                laneActions.push({
                    key: 'archive',
                    label: 'Archive published',
                    icon: <Archive className="mr-1 h-3 w-3" />,
                    onClick: () => archiveIds(items.map((item) => item.id), 'published', 'Archived parents are removed from the active board and Pods feed.'),
                });
            }
            break;
        case 'disabled':
            if (items.length > 0) {
                laneActions.push({
                    key: 'enable',
                    label: 'Re-enable',
                    icon: <RotateCcw className="mr-1 h-3 w-3" />,
                    onClick: () => runSequentialAction(
                        'enable',
                        items.map((item) => item.id),
                        `Restore ${items.length} loaded disabled episode${items.length === 1 ? '' : 's'} to tenant atomization policy (inherit)?`,
                        'Re-enabled',
                        (id) => updateMediaAtomizationParentOverride(id, 'inherit'),
                    ),
                });
                laneActions.push({
                    key: 'archive',
                    label: 'Archive disabled',
                    icon: <Archive className="mr-1 h-3 w-3" />,
                    onClick: () => archiveIds(items.map((item) => item.id), 'disabled'),
                });
            }
            break;
        case 'failed':
            if (retryableIds.length > 0) {
                laneActions.push({
                    key: 'retry',
                    label: 'Retry failed',
                    icon: <RefreshCw className="mr-1 h-3 w-3" />,
                    onClick: () => runSequentialAction(
                        'retry',
                        retryableIds,
                        `Retry atomization for ${retryableIds.length} loaded failed episode${retryableIds.length === 1 ? '' : 's'}? Verified work is reused when safe.`,
                        'Retried',
                        atomizeMediaParent,
                    ),
                });
            }
            if (failedArchivableIds.length > 0) {
                laneActions.push({
                    key: 'archive',
                    label: 'Archive failed',
                    icon: <Archive className="mr-1 h-3 w-3" />,
                    onClick: () => archiveIds(failedArchivableIds, 'failed'),
                });
            }
            break;
    }

    return (
        <div className={cn(
            'flex flex-col rounded-md border bg-card',
            mobile ? 'min-h-64' : 'max-h-[calc(100vh-305px)] min-h-[420px] min-w-0',
        )}>
            <div className="shrink-0 border-b bg-card">
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <h3 className="truncate text-sm font-semibold text-foreground">{column.label}</h3>
                    <span className="rounded bg-foreground/90 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-background">{column.count}</span>
                </div>
                {laneActions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 bg-muted/20 px-3 py-1.5">
                        {laneActions.map((action) => (
                            <Button
                                key={action.key}
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[11px]"
                                disabled={busyAction !== null}
                                onClick={action.onClick}
                            >
                                {busyAction === action.key ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : action.icon}
                                {action.label}
                            </Button>
                        ))}
                    </div>
                )}
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5">
                {items.length === 0 ? (
                    <p className="rounded border border-dashed p-3 text-xs text-muted-foreground">No episodes in lane.</p>
                ) : items.map((item) => (
                    <RailCard key={item.id} item={item} lane={column.key} onOpenStudio={onOpenStudio} onRequestArchive={onRequestArchive} />
                ))}
                {column.count > items.length && (
                    <p className="rounded border border-dashed p-2 text-center text-xs text-muted-foreground">
                        +{column.count - items.length} more match this lane
                    </p>
                )}
                {cursor && (
                    <Button size="sm" variant="outline" className="w-full" disabled={loading} onClick={loadMore}>
                        {loading ? 'Loading…' : 'Load more'}
                    </Button>
                )}
                {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
            </div>
        </div>
    );
}

function RailActions({ item, lane, onOpenStudio, onRequestArchive }: { item: MediaAtomizationPipelineItem; lane?: string; onOpenStudio: (id: string) => void; onRequestArchive: (target: ArchiveDialogTarget) => void }) {
    const retry = useAtomizeMediaParent();
    const transcript = useTriggerStt();
    const acquisition = useRequestMediaAcquisition();
    const hold = useHoldMediaAcquisition();
    const actions = item.allowed_actions ?? [];
    const isPublished = lane === 'published' || item.lane === 'published' || item.disposition === 'published';
    const isAwaitingDownload = lane === 'awaiting_download' || item.lane === 'awaiting_download';
    const canArchive = actions.includes('archive') || isPublished || isAwaitingDownload;
    const pending = retry.isPending || transcript.isPending || acquisition.isPending || hold.isPending;
    const archiveItem = () => {
        onRequestArchive({
            ids: [item.id],
            title: item.title ?? 'Archive episode',
            subtitle: isPublished
                ? 'Removes this episode from the active board and Pods feed, with the option to free its R2 storage.'
                : 'Moves this episode off the active workflow board, with the option to free any R2 storage.',
        });
    };
    return (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-border/60 pt-2">
            <div className="flex flex-wrap items-center gap-1">
                {actions.includes('download') && (
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" disabled={pending} onClick={() => {
                        if (window.confirm(`Download and process 1 episode? Duration: ${item.duration_sec == null ? 'unknown' : `${Math.round(item.duration_sec / 60)} minutes`}. Storage size: unknown until media probe.`)) acquisition.mutate(item.id);
                    }}>
                        Download &amp; process
                    </Button>
                )}
                {actions.includes('hold_download') && (
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" disabled={pending} onClick={() => {
                        if (window.confirm('Move this queued episode back to Awaiting download so workers do not start downloading it?')) hold.mutate(item.id);
                    }}>
                        <PauseCircle className="mr-1 h-3 w-3" />Hold queue
                    </Button>
                )}
                {actions.includes('approve_transcript') && (
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" disabled={pending} onClick={() => {
                        if (window.confirm('Approve transcription for this episode? Generated STT may incur provider charges; available captions are imported first.')) transcript.mutate(item.id);
                    }}>
                        Generate transcript
                    </Button>
                )}
                {actions.includes('retry_atomization') && (
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" disabled={pending} onClick={() => {
                        if (window.confirm('Retry the failed atomization step? Verified work is reused when safe. Planning, cutting, or embedding may incur processing costs. This does not bypass publication checks.')) retry.mutate(item.id);
                    }}>
                        Retry
                    </Button>
                )}
                {actions.includes('review') && (
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => window.location.assign(`/platform/media/atomization?tab=review&item=${item.id}`)}>
                        Review
                    </Button>
                )}
                {canArchive && (
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" disabled={pending} onClick={archiveItem}>
                        <Archive className="mr-1 h-3 w-3" />
                        Archive
                    </Button>
                )}
            </div>
            <button
                type="button"
                onClick={() => onOpenStudio(item.id)}
                className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[#2CBAC6] hover:underline"
            >
                {item.primary_action || 'Open'}
                <ExternalLink className="h-3 w-3" />
            </button>
        </div>
    );
}

function RailCard({ item, lane, onOpenStudio, onRequestArchive }: { item: MediaAtomizationPipelineItem; lane: string; onOpenStudio: (id: string) => void; onRequestArchive: (target: ArchiveDialogTarget) => void }) {
    const error = item.latest_error;
    const showStats = item.child_count > 0 || ['planning', 'embedding', 'review', 'published'].includes(lane);
    const isPublished = lane === 'published' || item.lane === 'published' || item.disposition === 'published';
    const isAwaitingDownload = lane === 'awaiting_download' || item.lane === 'awaiting_download';

    const primaryPill: { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' | 'outline' | 'info' } | null = (() => {
        if (item.status === 'FAILED') return { label: 'Failed', variant: 'destructive' };
        if (item.failed_or_stuck) return { label: 'Stuck', variant: 'destructive' };
        if (isAwaitingDownload) return { label: 'Awaiting approval', variant: 'info' };
        if (lane === 'media' && item.media_stage_state) {
            const label = `Media ${item.media_stage_state.replaceAll('_', ' ')}`;
            return { label, variant: item.media_stage_state === 'deferred' ? 'warning' : 'info' };
        }
        if (lane === 'transcript') {
            return item.transcript_state === 'ready'
                ? { label: 'Transcript ready', variant: 'success' }
                : { label: 'Needs transcript', variant: 'warning' };
        }
        if (item.expected_chapter_count) {
            return {
                label: `${item.verified_chapter_count ?? 0}/${item.expected_chapter_count} cuts`,
                variant: isPublished ? 'success' : 'info',
            };
        }
        if (lane === 'planning' || lane === 'embedding') {
            return { label: (item.current_phase ?? item.run_phase ?? lane).replaceAll('_', ' '), variant: 'info' };
        }
        if (lane === 'review') return { label: `${item.review_count} in review`, variant: 'warning' };
        if (isPublished) return { label: 'Published', variant: 'success' };
        if (lane === 'disabled') return { label: 'Disabled', variant: 'secondary' };
        return null;
    })();

    const statusText = error ?? item.blocking_reason ?? item.parked_reason ?? '';
    const statusToneClass = (() => {
        if (!statusText) return '';
        if (!error && !item.failed_or_stuck && (isPublished || statusText === 'all required publication checks passed')) {
            return 'bg-emerald-500/10 text-emerald-400';
        }
        if (!error && !item.failed_or_stuck && (isAwaitingDownload || statusText.toLowerCase().includes('download admission is required'))) {
            return 'bg-sky-500/10 text-sky-300';
        }
        if (!error && !item.failed_or_stuck && (statusText.startsWith('Deferred') || statusText === 'editorial review is required')) {
            return 'bg-amber-500/10 text-amber-400';
        }
        if (!error && !item.failed_or_stuck && (
            statusText.startsWith('Queued') ||
            statusText.startsWith('Running') ||
            statusText === 'stage is active' ||
            statusText === 'stage is currently executing' ||
            statusText === 'atomization is disabled by policy'
        )) {
            return 'bg-muted text-muted-foreground';
        }
        return 'bg-destructive/10 text-destructive';
    })();

    return (
        <article className="rounded-md border bg-muted/30 p-3 text-xs transition hover:border-[#2CBAC6]/70 hover:bg-card">
            <button
                type="button"
                onClick={() => onOpenStudio(item.id)}
                className="block w-full text-left focus:outline-none"
            >
                <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 font-medium leading-snug text-foreground hover:text-[#2CBAC6]" dir="auto">
                        {item.title ?? 'Untitled media'}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                        {formatAge(item.age_seconds)}
                    </span>
                </div>
                <p className="mt-1 line-clamp-1 text-muted-foreground" dir="auto">
                    {item.source_name ?? 'Unknown source'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                    <Badge variant="outline" className="font-mono text-[10px]">{formatDurationSec(item.duration_sec)}</Badge>
                    {primaryPill && <Badge variant={primaryPill.variant} className="text-[10px]">{primaryPill.label}</Badge>}
                    {item.manual_atomization_requested_at && <Badge variant="info" className="text-[10px]">manual</Badge>}
                    {item.atomization_override && item.atomization_override !== 'inherit' && lane !== 'disabled' && (
                        <Badge variant="secondary" className="text-[10px]">{item.atomization_override}</Badge>
                    )}
                </div>
                {showStats && (
                    <div className="mt-2 grid grid-cols-4 gap-1 text-center font-mono tabular-nums text-foreground">
                        <MiniStat label="child" value={item.child_count} />
                        <MiniStat label="cover" value={formatCoverage(item.coverage_percent)} />
                        <MiniStat label="review" value={item.review_count} />
                        <MiniStat label="embed" value={item.embedding_pending_count} />
                    </div>
                )}
                {statusText && (
                    <p className={cn('mt-2 line-clamp-2 rounded px-2 py-1 text-[11px]', statusToneClass)}>
                        {statusText}
                    </p>
                )}
            </button>
            <RailActions item={item} lane={lane} onOpenStudio={onOpenStudio} onRequestArchive={onRequestArchive} />
        </article>
    );
}

function MiniStat({ label, value }: { label: string; value: ReactNode }) {
    return (
        <span className="rounded bg-background px-1.5 py-1">
            <span className="block text-sm font-semibold">{value}</span>
            <span className="block text-[10px] text-muted-foreground">{label}</span>
        </span>
    );
}

function ReviewQueue({
    chapters,
    approving,
    rejecting,
    actionsDisabled,
    onOpenStudio,
    onApprove,
    onReject,
}: {
    chapters: MediaAtomizationChapter[];
    approving: boolean;
    rejecting: boolean;
    actionsDisabled: boolean;
    onOpenStudio: (id: string, chapterId?: string) => void;
    onApprove: (id: string) => void;
    onReject: (id: string) => void;
}) {
    const safeChapters = Array.isArray(chapters) ? chapters : [];
    const [visibleCount, setVisibleCount] = useState(10);
    const [triageFilter, setTriageFilter] = useState<'all' | 'high_conf' | 'low_conf' | 'invalid'>('all');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    const isInvalidDuration = (chapter: MediaAtomizationChapter) =>
        chapter.duration_ms < MIN_FEED_UNIT_SECONDS * 1000 || chapter.duration_ms > HARD_MAX_SECONDS * 1000;
    const highConfCount = safeChapters.filter((c) => !isInvalidDuration(c) && (c.confidence ?? 0) >= 0.82).length;
    const lowConfCount = safeChapters.filter((c) => !isInvalidDuration(c) && (c.confidence ?? 0) < 0.82).length;
    const invalidCount = safeChapters.filter(isInvalidDuration).length;

    const filteredChapters = safeChapters.filter((chapter) => {
        if (triageFilter === 'high_conf') return !isInvalidDuration(chapter) && (chapter.confidence ?? 0) >= 0.82;
        if (triageFilter === 'low_conf') return !isInvalidDuration(chapter) && (chapter.confidence ?? 0) < 0.82;
        if (triageFilter === 'invalid') return isInvalidDuration(chapter);
        return true;
    });

    const validVisible = filteredChapters.filter((c) => !isInvalidDuration(c));
    const selectedValid = selectedIds.filter((id) => validVisible.some((c) => c.id === id));
    const toggleSelect = (id: string) =>
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    const handleBulkApprove = () => {
        if (selectedValid.length === 0) return;
        if (!window.confirm(`Approve ${selectedValid.length} selected valid chapter(s) for publication?`)) return;
        for (const id of selectedValid) onApprove(id);
        setSelectedIds([]);
    };

    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
            <div className="flex flex-col gap-3 border-b border-border/60 bg-muted/15 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-2">
                    <Scissors className="h-4 w-4 text-[#D7A83E]" />
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Review Triage</h2>
                        <p className="text-[11px] text-muted-foreground">Approve valid 4:30–40:00 cuts. Shorter cuts need merge or boundary edits in Studio.</p>
                    </div>
                </div>
                {safeChapters.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        {([
                            ['all', 'All', safeChapters.length],
                            ['high_conf', '≥82% conf', highConfCount],
                            ['low_conf', 'Low conf', lowConfCount],
                            ['invalid', 'Invalid', invalidCount],
                        ] as const).map(([key, label, count]) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => { setTriageFilter(key); setVisibleCount(10); }}
                                className={cn(
                                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                                    triageFilter === key
                                        ? 'border-[#2CBAC6]/60 bg-[#2CBAC6]/15 text-[#2CBAC6]'
                                        : 'border-border/70 bg-background/50 text-muted-foreground hover:text-foreground'
                                )}
                            >
                                <span>{label}</span>
                                <span className="font-mono text-[10px] opacity-80 tabular-nums">{count}</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {validVisible.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/10 px-4 py-2 text-xs">
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() =>
                                setSelectedIds(
                                    selectedValid.length === validVisible.length
                                        ? []
                                        : validVisible.map((c) => c.id)
                                )
                            }
                        >
                            {selectedValid.length === validVisible.length ? 'Clear selection' : `Select valid (${validVisible.length})`}
                        </Button>
                        {selectedValid.length > 0 && (
                            <span className="text-muted-foreground">{selectedValid.length} selected</span>
                        )}
                    </div>
                    {selectedValid.length > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            className="h-7 text-xs"
                            disabled={actionsDisabled || approving || rejecting}
                            onClick={handleBulkApprove}
                        >
                            <Check className="mr-1.5 h-3.5 w-3.5" />
                            Approve selected ({selectedValid.length})
                        </Button>
                    )}
                </div>
            )}

            {filteredChapters.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                    {safeChapters.length === 0 ? 'No chapters awaiting editorial review.' : 'No chapters match this triage filter.'}
                </div>
            ) : (
                <div className="divide-y divide-border/60">
                    {filteredChapters.slice(0, visibleCount).map((chapter) => {
                        const invalidDuration = isInvalidDuration(chapter);
                        const confidencePct = Math.max(0, Math.min(100, Math.round((chapter.confidence ?? 0) * 100)));
                        const highConfidence = (chapter.confidence ?? 0) >= 0.82;
                        const checked = selectedIds.includes(chapter.id);
                        return (
                            <div
                                key={chapter.id}
                                className={cn(
                                    'grid gap-3 px-4 py-3.5 transition-colors lg:grid-cols-[auto_minmax(0,1fr)_175px_auto] lg:items-center',
                                    checked ? 'bg-[#2CBAC6]/[0.06]' : 'hover:bg-muted/15'
                                )}
                            >
                                <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={invalidDuration}
                                    onChange={() => toggleSelect(chapter.id)}
                                    aria-label={`Select ${chapter.title}`}
                                    className="h-4 w-4 accent-[#2CBAC6] disabled:opacity-35"
                                />
                                <div className="min-w-0 space-y-1 text-start">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <h3 className="min-w-0 truncate text-sm font-semibold text-foreground">
                                            <bdi dir="auto">{chapter.title}</bdi>
                                        </h3>
                                        <StatusBadge value={chapter.feed_visibility ?? chapter.status} />
                                        <Badge variant="outline" className="h-5 px-1.5 font-mono text-[10px] tabular-nums">{chapter.duration_bucket ?? formatDurationMs(chapter.duration_ms)}</Badge>
                                        {invalidDuration && <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">invalid duration</Badge>}
                                        <StudioAutopilotBadge action={chapter.latest_autopilot_action} />
                                    </div>
                                    <p className="line-clamp-1 text-xs text-muted-foreground">
                                        <bdi dir="auto">{chapter.parent_title ?? 'Untitled parent'}</bdi> · <bdi dir="auto">{chapter.source_name ?? 'Unknown source'}</bdi>
                                    </p>
                                    {chapter.needs_review_reason && (
                                        <p className="text-xs text-[#D7A83E]">{chapter.needs_review_reason}</p>
                                    )}
                                </div>
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                                        <span className="font-semibold text-foreground">{formatDurationMs(chapter.duration_ms)}</span>
                                        <span className={cn('text-[11px] font-medium', highConfidence ? 'text-[#2CBAC6]' : 'text-[#D7A83E]')}>{confidencePct}% conf</span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className={cn('h-full rounded-full', highConfidence ? 'bg-[#2CBAC6]' : 'bg-[#D7A83E]')}
                                            style={{ width: `${confidencePct}%` }}
                                        />
                                    </div>
                                    <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                        {formatDurationSec(Math.round(chapter.start_ms / 1000))} → {chapter.end_ms ? formatDurationSec(Math.round(chapter.end_ms / 1000)) : 'open'}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                                    {chapter.playback_url && (
                                        <Button size="sm" variant="outline" className="h-8 text-xs" render={<a href={chapter.playback_url} target="_blank" rel="noreferrer">
                                                <Play className="mr-1.5 h-3.5 w-3.5" /> Preview
                                            </a>} />
                                    )}
                                    <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => onOpenStudio(chapter.parent_id, chapter.id)}>
                                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Studio
                                    </Button>
                                    <Button size="sm" className="h-8 text-xs" onClick={() => { if (window.confirm('Approve this chapter for publication? This records editorial approval. Required embeddings, verified artifacts, and sibling requirements must still pass before the complete generation publishes.')) onApprove(chapter.id); }} disabled={actionsDisabled || approving || rejecting || invalidDuration}>
                                        <Check className="mr-1.5 h-3.5 w-3.5" /> Approve
                                    </Button>
                                    <Button size="sm" variant="destructive" className="h-8 text-xs" onClick={() => { if (window.confirm('Reject this chapter? Rejected chapters will not be published to Pods.')) onReject(chapter.id); }} disabled={actionsDisabled || approving || rejecting}>
                                        <X className="mr-1.5 h-3.5 w-3.5" /> Reject
                                    </Button>
                                </div>
                            </div>
                        );
                    })}
                    {filteredChapters.length > visibleCount && (
                        <div className="p-2">
                            <Button size="sm" variant="ghost" className="w-full text-xs text-muted-foreground" onClick={() => setVisibleCount((c) => c + 10)}>
                                Show more ({filteredChapters.length - visibleCount} remaining)
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

function DurationDistribution({ overview }: { overview?: MediaAtomizationOverview }) {
    const distribution = Array.isArray(overview?.duration_distribution) ? overview.duration_distribution : [];
    const rows = buckets.map((bucket) => distribution.find((row) => row.bucket === bucket) ?? {
        bucket,
        published: 0,
        needs_review: 0,
        embedding_pending: 0,
    });
    const max = Math.max(1, ...rows.map((row) => row.published + row.needs_review + row.embedding_pending));
    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[#2CBAC6]" />
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Duration Distribution</h2>
                        <p className="text-[11px] text-muted-foreground">Chapter inventory across feed duration shelves.</p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#2CBAC6]" />Published</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#D7A83E]" />Review</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-foreground/60" />Embedding</span>
                </div>
            </div>
            <div className="space-y-3 p-4">
                {rows.map((row) => {
                    const total = row.published + row.needs_review + row.embedding_pending;
                    return (
                        <div key={row.bucket} className="grid grid-cols-[44px_1fr_68px] items-center gap-3">
                            <span className="font-mono text-xs font-semibold text-foreground tabular-nums">{row.bucket}</span>
                            <div className="space-y-1">
                                <div className="flex h-3 overflow-hidden rounded-full bg-muted/70" aria-label={`${row.bucket}: ${total} chapters`}>
                                    <div className="bg-[#2CBAC6] transition-all" style={{ width: `${(row.published / max) * 100}%` }} />
                                    <div className="bg-[#D7A83E] transition-all" style={{ width: `${(row.needs_review / max) * 100}%` }} />
                                    <div className="bg-foreground/60 transition-all" style={{ width: `${(row.embedding_pending / max) * 100}%` }} />
                                </div>
                                <p className="text-[11px] text-muted-foreground tabular-nums">
                                    {row.published} pub · {row.needs_review} rev · {row.embedding_pending} emb
                                </p>
                            </div>
                            <span className="text-right font-mono text-xs font-semibold text-foreground tabular-nums">{total}</span>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

function SourcePerformance({ overview }: { overview?: MediaAtomizationOverview }) {
    const rows = Array.isArray(overview?.source_performance) ? overview.source_performance : [];
    const max = Math.max(1, ...rows.map((row) => row.children_produced));
    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-[#2CBAC6]" />
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Source Performance</h2>
                        <p className="text-[11px] text-muted-foreground">Publish, review, and failure ratios per show.</p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#2CBAC6]" />Pub</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#D7A83E]" />Rev</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-rose-500" />Fail</span>
                </div>
            </div>
            {rows.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">No source output yet.</div>
            ) : (
                <div className="divide-y divide-border/60">
                    {rows.map((row) => {
                        const autoPublishRate = row.children_produced ? Math.round((row.published_count / row.children_produced) * 100) : 0;
                        const reviewRate = row.children_produced ? Math.round((row.review_count / row.children_produced) * 100) : 0;
                        const failureRate = row.parents_processed ? Math.round((row.failed_count / row.parents_processed) * 100) : 0;
                        const otherCount = Math.max(0, row.children_produced - row.published_count - row.review_count);
                        return (
                            <div key={`${row.source_name}-${row.source_feed_url ?? ''}`} className="grid gap-3 px-4 py-3 transition-colors hover:bg-muted/15 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-center">
                                <div className="min-w-0 text-start">
                                    <p className="truncate text-sm font-medium text-foreground">
                                        <bdi dir="auto">{row.source_name}</bdi>
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                                        {row.parents_processed} episodes · {row.children_produced} cuts · {autoPublishRate}% pub · {reviewRate}% rev · {failureRate}% fail
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <div className="flex h-2 overflow-hidden rounded-full bg-muted/70">
                                        <div className="bg-[#2CBAC6]" style={{ width: `${(row.published_count / max) * 100}%` }} />
                                        <div className="bg-[#D7A83E]" style={{ width: `${(row.review_count / max) * 100}%` }} />
                                        <div className="bg-foreground/30" style={{ width: `${(otherCount / max) * 100}%` }} />
                                        {row.failed_count > 0 && <div className="bg-rose-500" style={{ width: `${Math.min(100, (row.failed_count / max) * 100)}%` }} />}
                                    </div>
                                    <p className="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                                        {row.published_count} published
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}

function ParentLifecycle({ parents, onOpenStudio }: { parents: MediaAtomizationParent[]; onOpenStudio: (id: string) => void }) {
    const safeParents = Array.isArray(parents) ? parents : [];
    const [visibleCount, setVisibleCount] = useState(10);
    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
            <div className="flex items-center gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                <Clock3 className="h-4 w-4 text-muted-foreground" />
                <div>
                    <h2 className="text-sm font-semibold text-foreground">Parent Lifecycle</h2>
                    <p className="text-[11px] text-muted-foreground">Episode duration, coverage, and child chapter counts.</p>
                </div>
            </div>
            {safeParents.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">No parents match these filters.</div>
            ) : (
                <div className="divide-y divide-border/60">
                    {safeParents.slice(0, visibleCount).map((parent) => {
                        const cov = Math.max(0, Math.min(100, Math.round(parent.coverage_percent ?? 0)));
                        return (
                            <div key={parent.id} className="grid gap-3 px-4 py-3 transition-colors hover:bg-muted/15 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-center">
                                <div className="min-w-0 text-start">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <button type="button" onClick={() => onOpenStudio(parent.id)} className="min-w-0 truncate text-start text-sm font-medium text-foreground hover:text-[#2CBAC6] hover:underline">
                                            <bdi dir="auto">{parent.title ?? 'Untitled media'}</bdi>
                                        </button>
                                        <StatusBadge value={parent.chaptering_status} />
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                                        <bdi dir="auto">{parent.source_name ?? 'Unknown source'}</bdi> · {formatDurationSec(parent.duration_sec)} · {parent.transcript_id ? 'STT ready' : 'No STT'}
                                    </p>
                                    {parent.latest_error && <p className="mt-1 text-xs text-destructive">{parent.latest_error}</p>}
                                </div>
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                                        <span className="text-muted-foreground">{parent.child_count} cuts · {parent.published_count} pub · {parent.review_count} rev</span>
                                        <span className="font-mono font-semibold text-foreground">{formatCoverage(parent.coverage_percent)}</span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-muted/70">
                                        <div className="h-full rounded-full bg-[#2CBAC6]" style={{ width: `${cov}%` }} />
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {safeParents.length > visibleCount && (
                        <div className="p-2">
                            <Button size="sm" variant="ghost" className="w-full text-xs text-muted-foreground" onClick={() => setVisibleCount((c) => c + 10)}>
                                Show more ({safeParents.length - visibleCount} remaining)
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

function EpisodeControls({
    parents,
    actionsDisabled,
    mutating,
    onDisable,
    onEnable,
    onInherit,
    onAtomize,
    onReatomize,
}: {
    parents: MediaAtomizationParent[];
    actionsDisabled: boolean;
    mutating: boolean;
    onDisable: (id: string) => void;
    onEnable: (id: string) => void;
    onInherit: (id: string) => void;
    onAtomize: (id: string) => void;
    onReatomize: (id: string) => void;
}) {
    const safeParents = Array.isArray(parents) ? parents : [];
    const [showAll, setShowAll] = useState(false);
    const visibleParents = showAll ? safeParents : safeParents.slice(0, 8);
    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                <div className="flex items-center gap-2">
                    <Scissors className="h-4 w-4 text-[#2CBAC6]" />
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Episode Overrides &amp; Manual Queue</h2>
                        <p className="text-[11px] text-muted-foreground">One-off overrides per episode. Parents at or under 40m cannot be atomized.</p>
                    </div>
                </div>
                <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                    {safeParents.length}
                </span>
            </div>
            {safeParents.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">No parent media loaded.</div>
            ) : (
                <div className="divide-y divide-border/60">
                    {visibleParents.map((parent) => {
                        const tooShort = (parent.duration_sec ?? 0) <= HARD_MAX_SECONDS;
                        const mode = parent.atomization_override ?? 'inherit';
                        const disabled = mode === 'disabled';
                        return (
                            <div key={parent.id} className="flex flex-col gap-2.5 px-4 py-3 transition-colors hover:bg-muted/15 xl:flex-row xl:items-center xl:justify-between">
                                <div className="min-w-0 flex-1 text-start">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="min-w-0 truncate text-sm font-medium text-foreground">
                                            <bdi dir="auto">{parent.title ?? 'Untitled media'}</bdi>
                                        </p>
                                        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                            {formatDurationSec(parent.duration_sec)}
                                        </span>
                                        {parent.manual_atomization_requested_at && <Badge variant="info" className="h-5 px-1.5 text-[10px]">manual</Badge>}
                                    </div>
                                    <p className="truncate text-[11px] text-muted-foreground">
                                        <bdi dir="auto">{parent.source_name ?? 'Unknown source'}</bdi>
                                        {tooShort && ' · ≤40m (manual atomization disabled)'}
                                    </p>
                                    {parent.atomization_override_reason && <p className="mt-0.5 text-[11px] text-[#D7A83E]">{parent.atomization_override_reason}</p>}
                                </div>
                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                    <div className="inline-flex items-center rounded-md border border-border/70 bg-muted/30 p-0.5 text-[11px]">
                                        <button
                                            type="button"
                                            disabled={actionsDisabled || mutating}
                                            onClick={() => onInherit(parent.id)}
                                            className={cn(
                                                'rounded px-2 py-0.5 font-medium transition-colors',
                                                mode === 'inherit' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                                            )}
                                        >
                                            Inherit
                                        </button>
                                        <button
                                            type="button"
                                            disabled={actionsDisabled || mutating}
                                            onClick={() => onEnable(parent.id)}
                                            className={cn(
                                                'rounded px-2 py-0.5 font-medium transition-colors',
                                                mode === 'enabled' ? 'bg-emerald-500/20 text-emerald-400 shadow-sm' : 'text-muted-foreground hover:text-foreground'
                                            )}
                                        >
                                            Enable
                                        </button>
                                        <button
                                            type="button"
                                            disabled={actionsDisabled || mutating}
                                            onClick={() => onDisable(parent.id)}
                                            className={cn(
                                                'rounded px-2 py-0.5 font-medium transition-colors',
                                                mode === 'disabled' ? 'bg-rose-500/20 text-rose-400 shadow-sm' : 'text-muted-foreground hover:text-foreground'
                                            )}
                                        >
                                            Exclude
                                        </button>
                                    </div>
                                    <Button size="sm" className="h-7 px-2.5 text-xs" disabled={actionsDisabled || mutating || tooShort || disabled} onClick={() => onAtomize(parent.id)}>
                                        Queue
                                    </Button>
                                    <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" disabled={actionsDisabled || mutating || tooShort || disabled || parent.child_count === 0} onClick={() => onReatomize(parent.id)}>
                                        Re-atomize
                                    </Button>
                                </div>
                            </div>
                        );
                    })}
                    {safeParents.length > 8 && (
                        <div className="p-2">
                            <Button size="sm" variant="ghost" className="w-full text-xs text-muted-foreground" onClick={() => setShowAll((prev) => !prev)}>
                                {showAll ? 'Show fewer' : `Show all (${safeParents.length})`}
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

function MetricPill({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="rounded bg-background px-2 py-1 font-mono tabular-nums">
            <p className="font-semibold">{value}</p>
            <p className="truncate text-[10px] text-muted-foreground">{label}</p>
        </div>
    );
}

function DiagnosticsOrientation({
    liveUnavailable,
    failedApis,
    lastUpdated,
    schemaDegraded,
    missingSchema,
}: {
    liveUnavailable: boolean;
    failedApis: string[];
    lastUpdated?: string;
    schemaDegraded: boolean;
    missingSchema: string[];
}) {
    const locale = useJourneyLocale();
    const ar = locale === 'ar';
    const text = (en: string, arabic: string) => ar ? arabic : en;
    const [guideOpen, setGuideOpen] = useState(false);
    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card" aria-labelledby="diagnostics-how-to-use">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/15 px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#2CBAC6]" />
                    <span id="diagnostics-how-to-use" className="font-semibold text-foreground">
                        {text('Durable evidence view', 'عرض الأدلة الموثقة')}
                    </span>
                    <span className="hidden text-muted-foreground md:inline">·</span>
                    <span className="hidden truncate text-muted-foreground md:inline">
                        {text('Current CMS state and safe operator responses — not a second queue.', 'الحالة الحالية في CMS والإجراء الآمن للمشغل — وليست قائمة انتظار ثانية.')}
                    </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {(liveUnavailable || schemaDegraded) && (
                        <Badge variant="warning" className="h-5 px-2 text-[10px]">
                            {text('Action needed', 'يتطلب إجراء')}
                        </Badge>
                    )}
                    <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground" onClick={() => setGuideOpen((prev) => !prev)}>
                        {guideOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        {guideOpen ? text('Hide guide', 'إخفاء الدليل') : text('Guide', 'الدليل')}
                    </Button>
                </div>
            </div>
            {guideOpen && (
                <div className="grid grid-cols-1 divide-y divide-border/60 border-t border-border/60 bg-background/40 md:grid-cols-2 md:divide-x md:divide-y-0 xl:grid-cols-4">
                    {[
                        [text('1. Confirm snapshot', '١. تحقق من اللقطة'), text('If live data is unavailable, refresh before acting on counts or errors.', 'إذا تعذر الوصول إلى البيانات الحية، حدّث الصفحة قبل التصرف بناءً على الأعداد أو الأخطاء.')],
                        [text('2. Inspect episode', '٢. افحص الحلقة'), text('Select a failed or reconciling parent to see its current stage and dependency.', 'اختر الحلقة الفاشلة أو قيد التسوية لرؤية المرحلة الحالية والتبعية.')],
                        [text('3. Follow next action', '٣. اتبع الإجراء التالي'), text('Waiting for a predecessor or capacity means wait or resolve that dependency.', 'انتظار المتطلب السابق أو السعة يعني الانتظار أو حل التبعية.')],
                        [text('4. Recover deliberately', '٤. استرداد مقصود'), text('Retry only when CMS offers a safe action. Preserve verified work first.', 'أعد المحاولة فقط عندما يعرض CMS إجراءً آمناً مع الحفاظ على العمل المتحقق.')],
                    ].map(([title, description]) => (
                        <div key={title} className="px-4 py-3">
                            <p className="text-xs font-semibold text-foreground">{title}</p>
                            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{description}</p>
                        </div>
                    ))}
                </div>
            )}
            {liveUnavailable && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-destructive/35 bg-destructive/10 px-4 py-3 text-xs">
                    <div>
                        <p className="font-medium text-destructive">{text(`Live data unavailable from: ${failedApis.join(', ')}`, `البيانات الحية غير متاحة من: ${failedApis.join('، ')}`)}</p>
                        <p className="mt-0.5 text-muted-foreground">{text(`Cached data may be shown${lastUpdated ? `; last update: ${new Date(lastUpdated).toLocaleString()}` : ''}. Refresh before retrying.`, `قد تظهر بيانات مخزنة${lastUpdated ? `؛ آخر تحديث: ${new Date(lastUpdated).toLocaleString()}` : ''}. حدّث قبل إعادة المحاولة.`)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => window.location.reload()}>{text('Refresh live data', 'تحديث البيانات')}</Button>
                        <Button size="sm" variant="outline" className="h-7 text-xs" render={<Link href="/platform/system-health">{text('System Health', 'صحة النظام')}</Link>} />
                    </div>
                </div>
            )}
            {schemaDegraded && (
                <div className="border-t border-[#D7A83E]/40 bg-[#D7A83E]/10 px-4 py-3 text-xs">
                    <p className="font-medium text-[#D7A83E]">{text('CMS schema is incomplete; queue actions are intentionally disabled.', 'مخطط CMS غير مكتمل؛ تم تعطيل إجراءات الإدراج عمداً.')}</p>
                    <p className="mt-0.5 text-muted-foreground">{schemaDegraded && missingSchema.length ? `${text('Missing', 'المفقود')}: ${missingSchema.slice(0, 6).join(', ')}${missingSchema.length > 6 ? ` +${missingSchema.length - 6}` : ''}. ` : ''}{text('Apply the canonical CMS migration, then refresh this page.', 'طبّق ترحيل CMS المعتمد ثم حدّث الصفحة.')}</p>
                    <Link className="mt-1.5 inline-block font-medium underline" href="/platform/system-health">{text('Check migration status', 'تحقق من حالة الترحيلات')}</Link>
                </div>
            )}
        </section>
    );
}

function runDiagnosticGuidance(status: string, locale: 'en' | 'ar') {
    const ar = locale === 'ar';
    const normalized = String(status ?? '').toLowerCase();
    if (normalized === 'failed' || normalized.includes('fail')) {
        return ar
            ? 'افتح الحلقة واقرأ المرحلة الفاشلة في التشخيص. أعد المحاولة فقط إذا ظهر إجراء استرداد آمن.'
            : 'Open the episode and read the failed phase in Diagnostics. Retry only if a safe recovery action is offered.';
    }
    if (normalized === 'reconciling' || normalized.includes('uncertain')) {
        return ar
            ? 'انتظر تسوية الأثر غير المؤكد أو افتح الأدلة؛ لا تعِد التنزيل أو القص أثناء التسوية.'
            : 'Wait for the uncertain effect to reconcile or open its evidence; do not redownload or recut during reconciliation.';
    }
    if (normalized === 'running' || normalized === 'processing') {
        return ar
            ? 'اترك التشغيل مستمراً وراجع آخر تقدم مؤكد؛ لا تنشئ طلباً مكرراً.'
            : 'Leave the run active and review its last confirmed progress; do not submit a duplicate request.';
    }
    if (normalized === 'queued' || normalized === 'pending') {
        return ar
            ? 'الطلب مقبول وينتظر التنفيذ؛ حدّث الرحلة بدلاً من إنشاء طلب ثانٍ.'
            : 'The request is admitted and waiting to execute; refresh the journey instead of creating a second request.';
    }
    return ar
        ? 'افتح الحلقة لمقارنة هذه النتيجة بالحالة الحالية قبل بدء استبدال أو إعادة معالجة.'
        : 'Open the episode to compare this result with its current state before starting replacement or reprocessing.';
}

function RunPanel({ runs, onOpenStudio }: { runs: MediaAtomizationRun[]; onOpenStudio: (id: string) => void }) {
    const safeRuns = Array.isArray(runs) ? runs : [];
    const locale = useJourneyLocale();
    const ar = locale === 'ar';
    const [failedOnly, setFailedOnly] = useState(false);
    const [visibleCount, setVisibleCount] = useState(8);
    const failedRuns = useMemo(
        () => safeRuns.filter((run) => {
            const s = String(run.status ?? '').toLowerCase();
            return s.includes('fail') || s === 'reconciling' || s.includes('uncertain');
        }),
        [safeRuns]
    );
    const displayedRuns = failedOnly ? failedRuns : safeRuns;
    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                <div className="flex items-center gap-2">
                    <RefreshCw className="h-4 w-4 text-[#2CBAC6]" />
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Run Diagnostics</h2>
                        <p className="text-[11px] text-muted-foreground">Latest atomization attempts and failure phases.</p>
                    </div>
                </div>
                {safeRuns.length > 0 && (
                    <Button
                        size="sm"
                        variant={failedOnly ? 'secondary' : 'outline'}
                        className="h-7 text-xs"
                        onClick={() => { setFailedOnly((prev) => !prev); setVisibleCount(8); }}
                    >
                        {failedOnly ? `Showing failed (${failedRuns.length})` : `Failed only (${failedRuns.length})`}
                    </Button>
                )}
            </div>
            {displayedRuns.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                    {failedOnly ? 'No failed or reconciling runs.' : 'No atomization runs recorded.'}
                </div>
            ) : (
                <div className="divide-y divide-border/60">
                    {displayedRuns.slice(0, visibleCount).map((run) => (
                        <div key={run.id} className="grid gap-2.5 px-4 py-3 transition-colors hover:bg-muted/15 sm:grid-cols-[minmax(0,1fr)_100px_auto] sm:items-center">
                            <div className="min-w-0 space-y-1 text-start">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <StatusBadge value={run.status} />
                                    <Badge variant="outline" className="h-5 px-1.5 text-[10px]">{run.phase}</Badge>
                                    <span className="text-[11px] text-muted-foreground tabular-nums">{run.child_count} cuts · {run.review_count} rev</span>
                                </div>
                                {run.error_message && <p className="line-clamp-2 text-xs text-destructive">{run.error_message}</p>}
                                <p className="text-[11px] text-muted-foreground">
                                    <span className="font-medium text-foreground">{ar ? 'التالي' : 'Next'}:</span> {runDiagnosticGuidance(run.status, locale)}
                                </p>
                            </div>
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                {run.started_at ? new Date(run.started_at).toLocaleTimeString() : 'not started'}
                            </span>
                            <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => onOpenStudio(run.parent_content_item_id)}>
                                Open
                            </Button>
                        </div>
                    ))}
                    {displayedRuns.length > visibleCount && (
                        <div className="p-2">
                            <Button size="sm" variant="ghost" className="w-full text-xs text-muted-foreground" onClick={() => setVisibleCount((c) => c + 10)}>
                                Show more ({displayedRuns.length - visibleCount} remaining)
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

function StudioContextStrip({
    context,
    loading,
}: {
    context?: MediaAtomizationParentContext;
    loading: boolean;
}) {
    if (loading) {
        return (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading context…
            </span>
        );
    }
    if (!context?.parent) {
        return null;
    }
    const latestRun = context.recent_runs?.[0];
    return (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/30 px-2.5 py-0.5 text-[11px]">
                <span className="text-muted-foreground">Policy</span>
                <span className="font-mono font-medium text-foreground">{context.policy_source ?? 'tenant'}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/30 px-2.5 py-0.5 text-[11px]">
                <span className="text-muted-foreground">Children</span>
                <span className="font-mono font-medium text-foreground tabular-nums">{context.children?.length ?? 0}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/30 px-2.5 py-0.5 text-[11px]">
                <span className="text-muted-foreground">Runs</span>
                <span className="font-mono font-medium text-foreground tabular-nums">{context.recent_runs?.length ?? 0}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/30 px-2.5 py-0.5 text-[11px]">
                <span className="text-muted-foreground">Latest</span>
                <span className="font-mono font-medium text-[#2CBAC6]">{latestRun?.status ?? 'no run'}</span>
            </span>
            {context.atomization_disabled_reason && (
                <Badge variant="secondary" className="h-5 px-2 text-[10px]">{context.atomization_disabled_reason}</Badge>
            )}
            {context.selected_chapter && (
                <Badge variant="warning" className="h-5 max-w-[220px] truncate px-2 text-[10px]">Chapter: {context.selected_chapter.title}</Badge>
            )}
        </div>
    );
}

function SectionHeader({ icon, title, sub }: { icon: ReactNode; title: string; sub?: string }) {
    return (
        <div className="flex flex-col gap-1 p-4">
            <div className="flex items-center gap-2">
                {icon}
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
            </div>
            {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
        </div>
    );
}

function EmptyBox({ text }: { text: string }) {
    return <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">{text}</div>;
}

export function MediaAtomizationDashboard() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const filters = useMemo(() => readFilters(searchParams), [searchParams]);
    const activeTab = useMemo(() => readMissionTab(searchParams), [searchParams]);
    const workflowActive = activeTab === 'workflow';
    const boardActive = workflowActive && searchParams.get('view') === 'board';
    const reviewActive = activeTab === 'review';
    const studioActive = activeTab === 'studio';
    const policyActive = activeTab === 'policy';
    const diagnosticsActive = activeTab === 'diagnostics';
    const selectedStudioItem = searchParams.get('item');
    const selectedStudioChapter = searchParams.get('chapter');
    const [overrideQuery, setOverrideQuery] = useState('');
    const [hideEmptyLanes, setHideEmptyLanes] = useState(true);
    const [studioQuery, setStudioQuery] = useState('');
    const [studioFilter, setStudioFilter] = useState<'all' | 'review' | 'transcript' | 'no_transcript' | 'published'>('all');
    const [studioQueueOpen, setStudioQueueOpen] = useState(true);
    const [studioLimit, setStudioLimit] = useState(12);
    const [studioJourneyOpen, setStudioJourneyOpen] = useState(false);

    const overview = useMediaAtomizationOverview({ enabled: workflowActive || reviewActive || studioActive || policyActive || diagnosticsActive });
    const policy = useMediaAtomizationPolicy({ enabled: policyActive });
    const sources = useMediaAtomizationSources({ enabled: policyActive });
    const pipeline = useMediaAtomizationPipeline(filters, { enabled: boardActive || diagnosticsActive });
    const parentFilters = useMemo(() => ({ ...filters, review: filters.review === 'needed' ? undefined : filters.review }), [filters]);
    const chapterFilters = useMemo(() => ({ ...filters, parent_id: selectedStudioItem ?? undefined, review: filters.review ?? 'needed' }), [filters, selectedStudioItem]);
    const parents = useMediaAtomizationParents(parentFilters, { enabled: policyActive || diagnosticsActive || studioActive });
    const studioContext = useMediaAtomizationParentContext(selectedStudioItem, { enabled: studioActive && Boolean(selectedStudioItem) });
    const recentParent = studioActive && studioContext.isSuccess && studioContext.data?.parent?.id === selectedStudioItem ? studioContext.data.parent : undefined;
    useRecentConsoleRecord('episode', recentParent?.id, recentParent ? recentParent.title ?? 'Untitled episode' : undefined, recentParent?.source_name ?? undefined);
    const chapters = useMediaAtomizationChapters(chapterFilters, { enabled: reviewActive });
    const runs = useMediaAtomizationRuns({ enabled: diagnosticsActive });
    const approve = useApproveAtomizedChapter();
    const reject = useRejectAtomizedChapter();
    const repairLeaks = useRepairMediaAtomizationLeaks();
    const runSweep = useRunMediaAtomizationSweep();
    const updatePolicy = useUpdateMediaAtomizationPolicy();
    const updateSourcePolicy = useUpdateMediaAtomizationSourcePolicy();
    const updateParentOverride = useUpdateMediaAtomizationParentOverride();
    const atomizeParent = useAtomizeMediaParent();
    const reatomizeParent = useReatomizeMediaParent();
    const podsAutomation = usePodsAutomation();
    const podsCutoverMode = podsAutomation.data?.cutover_mode;
    const podsCutoverBlocked = Boolean(podsCutoverMode && podsCutoverMode !== 'durable_required');

    const setFilter = (key: keyof AtomizationFilters, value?: string) => {
        const params = new URLSearchParams(Array.from(searchParams.entries()));
        if (value && value !== 'all') params.set(key, value);
        else params.delete(key);
        const qs = params.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    };
    const setTab = (tab: MissionTab) => {
        const params = new URLSearchParams(Array.from(searchParams.entries()));
        params.set('tab', tab);
        const qs = params.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    };
    const setWorkflowView = (view: 'list' | 'board') => {
        const next = new URLSearchParams(searchParams.toString());
        next.set('tab', 'workflow');
        next.set('view', view);
        router.push(`${pathname}?${next}`, { scroll: false });
    };
    const openStudio = (id: string, chapterId?: string) => {
        const params = new URLSearchParams(Array.from(searchParams.entries()));
        params.set('tab', 'studio');
        params.set('item', id);
        if (chapterId) params.set('chapter', chapterId);
        else params.delete('chapter');
        router.push(`${pathname}?${params.toString()}`, { scroll: false });
    };
    const clearSelectedItem = () => {
        const params = new URLSearchParams(Array.from(searchParams.entries()));
        params.delete('item');
        params.delete('chapter');
        const qs = params.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    };
    const resetFilters = () => { const params = new URLSearchParams(searchParams.toString()); Object.keys(filters).forEach(key => params.delete(key)); router.replace(`${pathname}?${params}`, { scroll: false }); };

    const failedApis = [
        (workflowActive || reviewActive || studioActive || policyActive || diagnosticsActive) && overview.isError && 'overview',
        policyActive && policy.isError && 'policy',
        policyActive && sources.isError && 'sources',
        boardActive && pipeline.isError && 'pipeline',
        (policyActive || diagnosticsActive || studioActive) && parents.isError && 'parents',
        reviewActive && chapters.isError && 'chapters',
        studioActive && studioContext.isError && 'studio context',
        diagnosticsActive && runs.isError && 'runs',
    ].filter(Boolean) as string[];
    const failed = failedApis.length > 0;
    const workflowLoading = boardActive && pipeline.isLoading;
    const reviewLoading = reviewActive && chapters.isLoading;
    const policyLoading = policyActive && (policy.isLoading || sources.isLoading || parents.isLoading);
    const studioLoading = studioActive && (parents.isLoading || studioContext.isLoading);
    const diagnosticsLoading = diagnosticsActive && (runs.isLoading || parents.isLoading);
    const loading = overview.isLoading || policyLoading || workflowLoading || reviewLoading || studioLoading || diagnosticsLoading;
    const overviewData = overview.data;
    const parentRows = parents.data ?? [];
    const filteredStudioParents = useMemo(() => {
        const needle = studioQuery.trim().toLowerCase();
        return parentRows.filter((parent) => {
            if (studioFilter === 'review' && parent.chaptering_status !== 'needs_review' && parent.chaptering_status !== 'review') return false;
            if (studioFilter === 'transcript' && !parent.transcript_id) return false;
            if (studioFilter === 'no_transcript' && parent.transcript_id) return false;
            if (studioFilter === 'published' && parent.chaptering_status !== 'published' && parent.chaptering_status !== 'completed') return false;
            if (!needle) return true;
            return (parent.title ?? '').toLowerCase().includes(needle)
                || (parent.source_name ?? '').toLowerCase().includes(needle);
        });
    }, [parentRows, studioQuery, studioFilter]);
    const chapterRows = chapters.data ?? [];
    const schemaStatus = overviewData?.schema_status ?? pipeline.data?.schema_status;
    const schemaDegraded = schemaStatus?.ready === false;
    const missingSchema = schemaStatus?.missing ?? [];
    const overviewEvidence = overviewData?.schema_status?.ready === false ? undefined : overviewData;
    const reviewNeededCount = overviewEvidence?.review_needed_count ?? 0;
    const durationViolations = overviewEvidence?.duration_violation_count;
    const atomizationMinimum = policy.data?.atomization_min_parent_seconds;
    const lastUpdated = pipeline.data?.updated_at ?? overviewData?.updated_at;
    const actionsDisabled = Boolean(schemaDegraded);
    const resolvedStudioItem = studioContext.data?.parent?.id ?? selectedStudioItem;
    const resolvedStudioChapter = selectedStudioChapter
        ?? studioContext.data?.selected_chapter?.id
        ?? studioContext.data?.selected_child?.id
        ?? null;

    const normalizedOverrideQuery = overrideQuery.trim().toLowerCase();
    const filteredSources = useMemo(() => {
        const rows = sources.data ?? [];
        if (!normalizedOverrideQuery) return rows;
        return rows.filter((source) =>
            (source.name ?? '').toLowerCase().includes(normalizedOverrideQuery)
            || (source.feed_url ?? '').toLowerCase().includes(normalizedOverrideQuery)
        );
    }, [sources.data, normalizedOverrideQuery]);
    const filteredOverrideParents = useMemo(() => {
        if (!normalizedOverrideQuery) return parentRows;
        return parentRows.filter((parent) =>
            (parent.title ?? '').toLowerCase().includes(normalizedOverrideQuery)
            || (parent.source_name ?? '').toLowerCase().includes(normalizedOverrideQuery)
        );
    }, [parentRows, normalizedOverrideQuery]);

    return (
        <div className="space-y-4 text-foreground">
            {/* Persistent Media Studio Header */}
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                    <span className="brand-overline text-[#D7A83E]">Pods Media</span>
                    <h1 className="text-2xl font-semibold">Media Studio</h1>
                    <p className="max-w-3xl text-sm text-muted-foreground">
                        Command center for workflow execution, chapter review, episode editing, and pipeline controls.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    <MediaJourneyGuide />
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => runSweep.mutate()}
                        disabled={runSweep.isPending || actionsDisabled}
                    >
                        {runSweep.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                        Queue eligible
                    </Button>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Clock3 className="h-3.5 w-3.5" />}
                        <span>{lastUpdated ? `Updated ${new Date(lastUpdated).toLocaleTimeString()}` : 'Waiting…'}</span>
                        {failed && <span className="inline-flex items-center gap-1 text-destructive"><AlertTriangle className="h-3.5 w-3.5" /> stale</span>}
                    </div>
                </div>
            </div>

            {/* Always-Visible Interactive Command Strip */}
            <MediaStudioCommandBar
                activeTab={activeTab}
                onOpenControls={() => setTab('policy')}
                onOpenAutopilot={() => setTab('autopilot')}
            />

            {podsCutoverBlocked && (
                <div
                    role="alert"
                    className="rounded-md border border-[#D7A83E]/50 bg-[#D7A83E]/10 p-3 text-sm text-foreground"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-medium">
                            <AlertTriangle className="h-4 w-4 text-[#D7A83E]" />
                            Durable Pods execution is not active (cutover mode: {podsCutoverMode})
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs">
                            <Link href="/platform/pipeline" className="font-medium underline underline-offset-4">
                                Open Pipeline
                            </Link>
                            <Link href="/platform/system-health" className="font-medium underline underline-offset-4">
                                System Health
                            </Link>
                        </div>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Episodes in Preparing media (media queued) will not be claimed or downloaded by media-executor until the pods content-stage cutover is promoted to durable_required.
                    </p>
                </div>
            )}

            {(failed || schemaDegraded) && !diagnosticsActive && (
                <div className={cn(
                    'rounded-md border p-3 text-sm',
                    failed ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'border-[#D7A83E]/40 bg-[#D7A83E]/10 text-foreground'
                )}>
                    <div className="flex items-center gap-2 font-medium">
                        <AlertTriangle className="h-4 w-4" />
                        {failed ? `Live data unavailable from: ${failedApis.join(', ')}` : 'Atomization schema is incomplete.'}
                    </div>
                    <p className="mt-1">
                        {failed
                            ? `Showing cached data where available. Last successful update: ${lastUpdated ? new Date(lastUpdated).toLocaleString() : 'not available'}.`
                            : schemaStatus?.message ?? 'CMS is serving degraded inventory until migrations are applied.'}
                    </p>
                    {schemaDegraded && missingSchema.length > 0 && (
                        <p className="mt-1 text-xs">
                            Missing: {missingSchema.slice(0, 6).join(', ')}{missingSchema.length > 6 ? ` +${missingSchema.length - 6} more` : ''}
                        </p>
                    )}
                </div>
            )}

            <Tabs value={activeTab} onValueChange={(value) => setTab(value as MissionTab)} className="space-y-5">
                <div className="sticky top-0 z-20 -mx-1 overflow-x-auto border-b bg-background px-1 py-2">
                    <TabsList aria-label="Media Studio views" className="h-auto w-full flex-wrap justify-start gap-y-1 sm:w-max sm:flex-nowrap">
                        {missionTabs.map((tab) => (
                            <TabsTrigger key={tab} value={tab} className="gap-1.5">
                                {missionTabLabel(tab)}
                                {tab === 'review' && reviewNeededCount > 0 && (
                                    <span className="rounded-full bg-[#D7A83E]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#D7A83E]">
                                        {reviewNeededCount}
                                    </span>
                                )}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>

                <TabsContent value="workflow" className="space-y-3">
                    {activeTab === 'workflow' && (
                    <>
                        <WorkflowToolbar
                            boardActive={boardActive}
                            onSetView={setWorkflowView}
                            filters={filters}
                            setFilter={setFilter}
                            resetFilters={resetFilters}
                            hideEmptyLanes={hideEmptyLanes}
                            onSetHideEmptyLanes={setHideEmptyLanes}
                            emptyPhaseCount={(pipeline.data?.columns ?? []).filter((column) => column.count === 0).length}
                        />
                        {boardActive ? (
                            <AtomizationRail
                                pipeline={pipeline.data}
                                revision={pipeline.dataUpdatedAt}
                                filters={filters}
                                hideEmptyLanes={hideEmptyLanes}
                                onSetHideEmptyLanes={setHideEmptyLanes}
                                onOpenStudio={openStudio}
                                onOpenReview={() => setTab('review')}
                            />
                        ) : (
                            <MediaJourneyList embedded filters={filters} actions={item => <JourneyActions item={item} compact />} />
                        )}
                    </>
                    )}
                </TabsContent>

                <TabsContent value="review" className="space-y-5">
                    {activeTab === 'review' && (
                    <>
                        <FilterBar filters={filters} setFilter={setFilter} resetFilters={resetFilters} />
                        {selectedStudioItem && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2CBAC6]/35 bg-[#2CBAC6]/10 px-3.5 py-2 text-xs">
                                <span className="min-w-0 truncate text-start text-foreground">
                                    Filtered to episode:{' '}
                                    {chapterRows[0]?.parent_title ? (
                                        <span className="font-medium text-foreground"><bdi dir="auto">{chapterRows[0].parent_title}</bdi></span>
                                    ) : (
                                        <span className="font-mono text-muted-foreground">{selectedStudioItem}</span>
                                    )}
                                </span>
                                <div className="flex items-center gap-2">
                                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openStudio(selectedStudioItem)}>
                                        Open in Studio
                                    </Button>
                                    <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={clearSelectedItem}>
                                        <X className="h-3.5 w-3.5" /> Clear filter
                                    </Button>
                                </div>
                            </div>
                        )}
                        {reviewLoading && !chapters.data && <TabLoading label="Loading review queue" />}
                        <SummaryStrip>
                            <KpiCard label="Needs review" value={overviewEvidence?.review_needed_count ?? 'Unavailable'} tone="warn" />
                            <KpiCard label="Short cuts in review" value={overviewEvidence?.short_chapter_review_count ?? 'Unavailable'} sub="merge/edit" tone="warn" />
                            <KpiCard label="Invalid visible" value={overviewEvidence?.publication_summary?.invalid_visible_count ?? durationViolations ?? 'Unavailable'} tone={publicationPathCount(overviewEvidence, 'invalid') > 0 ? 'bad' : 'ok'} />
                            <KpiCard label="Embedding pending" value={overviewEvidence?.child_state_counts ? childVisibilityCount(overviewEvidence, 'embedding_pending') : 'Unavailable'} />
                        </SummaryStrip>
                        {chapters.data ? (
                        <ReviewQueue
                            chapters={chapterRows}
                            approving={approve.isPending}
                            rejecting={reject.isPending}
                            actionsDisabled={actionsDisabled || chapters.isError}
                            onOpenStudio={openStudio}
                            onApprove={(id) => approve.mutate(id)}
                            onReject={(id) => reject.mutate(id)}
                        />
                        ) : !reviewLoading ? <p role="status" className="text-sm text-muted-foreground">Review queue unavailable.</p> : null}
                    </>
                    )}
                </TabsContent>

                <TabsContent value="studio" className="space-y-4">
                    {activeTab === 'studio' && (
                    <>
                        {/* Studio Workspace Control Ribbon */}
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-3.5 py-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 gap-1.5 px-2.5 text-xs"
                                    onClick={() => setStudioQueueOpen((prev) => !prev)}
                                >
                                    {studioQueueOpen ? <PanelLeftClose className="h-3.5 w-3.5 text-[#2CBAC6]" /> : <PanelLeftOpen className="h-3.5 w-3.5 text-[#2CBAC6]" />}
                                    {studioQueueOpen ? 'Hide queue' : `Show queue (${filteredStudioParents.length})`}
                                </Button>
                                {selectedStudioItem && (
                                    <StudioContextStrip context={studioContext.data} loading={studioContext.isLoading} />
                                )}
                            </div>
                            {resolvedStudioItem && (
                                <Button
                                    size="sm"
                                    variant={studioJourneyOpen ? 'secondary' : 'ghost'}
                                    className="h-7 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                                    onClick={() => setStudioJourneyOpen((prev) => !prev)}
                                >
                                    {studioJourneyOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                    Episode journey &amp; actions
                                </Button>
                            )}
                        </div>

                        <div className={cn('grid grid-cols-1 gap-4', studioQueueOpen && 'xl:grid-cols-[310px_minmax(0,1fr)]')}>
                            {studioQueueOpen && (
                                <section className="flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card">
                                    <div className="space-y-2.5 border-b border-border/60 bg-muted/15 p-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5">
                                                <Scissors className="h-3.5 w-3.5 text-[#D7A83E]" />
                                                <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">Studio Queue</h2>
                                            </div>
                                            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                                                {filteredStudioParents.length}
                                            </span>
                                        </div>
                                        <div className="relative">
                                            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                                            <Input
                                                value={studioQuery}
                                                onChange={(event) => { setStudioQuery(event.target.value); setStudioLimit(12); }}
                                                placeholder="Filter episodes…"
                                                className="h-7 bg-background/70 pl-8 text-xs"
                                            />
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {([
                                                ['all', 'All'],
                                                ['review', 'Review'],
                                                ['transcript', 'Transcript'],
                                                ['no_transcript', 'No STT'],
                                                ['published', 'Published'],
                                            ] as const).map(([key, label]) => (
                                                <button
                                                    key={key}
                                                    type="button"
                                                    onClick={() => { setStudioFilter(key); setStudioLimit(12); }}
                                                    className={cn(
                                                        'rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
                                                        studioFilter === key
                                                            ? 'border-[#2CBAC6]/60 bg-[#2CBAC6]/15 text-[#2CBAC6]'
                                                            : 'border-border/70 bg-background/50 text-muted-foreground hover:text-foreground'
                                                    )}
                                                >
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="max-h-[78vh] divide-y divide-border/50 overflow-y-auto">
                                        {studioLoading && <div className="p-3"><TabLoading label="Loading parent media" /></div>}
                                        {!studioLoading && filteredStudioParents.length === 0 ? (
                                            <div className="p-4 text-center text-xs text-muted-foreground">No episodes match this filter.</div>
                                        ) : filteredStudioParents.slice(0, studioLimit).map((parent) => {
                                            const isSelected = resolvedStudioItem === parent.id;
                                            return (
                                                <button
                                                    key={parent.id}
                                                    type="button"
                                                    onClick={() => openStudio(parent.id)}
                                                    className={cn(
                                                        'w-full border-l-2 px-3 py-2.5 text-start transition-colors hover:bg-muted/25 focus:outline-none',
                                                        isSelected
                                                            ? 'border-l-[#2CBAC6] bg-[#2CBAC6]/[0.08]'
                                                            : 'border-l-transparent'
                                                    )}
                                                >
                                                    <p className="line-clamp-2 text-start text-xs font-medium leading-snug text-foreground" dir="auto">
                                                        {parent.title ?? 'Untitled media'}
                                                    </p>
                                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                                        <span className="font-mono text-muted-foreground tabular-nums">{formatDurationSec(parent.duration_sec)}</span>
                                                        <StatusBadge value={parent.chaptering_status} />
                                                        <span className={cn('inline-flex items-center gap-1', parent.transcript_id ? 'text-emerald-400' : 'text-amber-400')}>
                                                            <span className={cn('h-1.5 w-1.5 rounded-full', parent.transcript_id ? 'bg-emerald-500' : 'bg-amber-500')} />
                                                            {parent.transcript_id ? 'STT' : 'No STT'}
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                        {filteredStudioParents.length > studioLimit && (
                                            <div className="p-2">
                                                <Button size="sm" variant="ghost" className="w-full text-xs text-muted-foreground" onClick={() => setStudioLimit((n) => n + 12)}>
                                                    Show more ({filteredStudioParents.length - studioLimit} remaining)
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                </section>
                            )}

                            <div className="min-w-0 space-y-4">
                                {selectedStudioItem ? (
                                    resolvedStudioItem ? (
                                        <>
                                            {studioJourneyOpen && (
                                                <div className="overflow-hidden rounded-xl border border-border/80 bg-card p-4">
                                                    <EpisodeJourney key={resolvedStudioItem} id={resolvedStudioItem} hideOpenLink actions={item => <JourneyActions item={item} />} />
                                                </div>
                                            )}
                                            <MediaStudioWorkbench
                                                key={resolvedStudioItem}
                                                id={resolvedStudioItem}
                                                selectedChapterId={resolvedStudioChapter}
                                                compact
                                            />
                                        </>
                                    ) : (
                                        <TabLoading label="Resolving selected media" />
                                    )
                                ) : (
                                    <div className="flex min-h-80 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-card/50 p-10 text-center">
                                        <Scissors className="h-7 w-7 text-[#2CBAC6]" />
                                        <p className="text-sm font-medium text-foreground">No episode selected</p>
                                        <p className="max-w-md text-xs text-muted-foreground">
                                            Pick an episode from the Studio Queue or open one from Workflow, Review, Published, or Diagnostics to inspect its audio timeline, transcript, and chapters.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </>
                    )}
                </TabsContent>

                <TabsContent value="publish" className="space-y-5">
                    {activeTab === 'publish' && (
                    <>
                        <FilterBar filters={filters} setFilter={setFilter} resetFilters={resetFilters} showReviewFilter={false} />
                        <PublishedJourney filters={filters} />
                    </>
                    )}
                </TabsContent>

                <TabsContent value="policy" className="space-y-5">
                    {activeTab === 'policy' && (
                    <>
                        {selectedStudioItem && <EpisodeContextTab id={selectedStudioItem} mode="policy" onClear={clearSelectedItem} />}

                        {/* 1 & 2. Execution & Acquisition side-by-side */}
                        <div className="grid gap-4 xl:grid-cols-2">
                            <ExecutionControlsCard />
                            <MediaAcquisitionSettingsCard embedded />
                        </div>

                        {/* 3. Atomization Invariants & Tenant Defaults */}
                        <PolicyStrip
                            overview={overviewEvidence}
                            onRepair={() => repairLeaks.mutate()}
                            repairing={repairLeaks.isPending}
                            disabled={actionsDisabled}
                        />

                        {policyLoading && !policy.data && !sources.data && !parents.data && <TabLoading label="Loading policy controls" />}

                        <SummaryStrip>
                            <KpiCard label="Excluded episodes" value={overviewEvidence?.disabled_episode_count ?? 'Unavailable'} sub="manual opt-outs" />
                            <KpiCard label="Excluded sources" value={overviewEvidence?.disabled_source_count ?? 'Unavailable'} sub="source opt-outs" />
                            <KpiCard label="Manual requests" value={overviewEvidence?.manual_requested_count ?? 'Unavailable'} sub="queued by admins" />
                            <KpiCard label="Atomize only" value={atomizationMinimum == null ? 'Unavailable' : `>${Math.round(atomizationMinimum / 60)}m`} />
                        </SummaryStrip>

                        {/* 4. Tenant Defaults + Scoped Overrides */}
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="text-base font-semibold text-foreground">Atomization Policy &amp; Overrides</h2>
                                <p className="text-xs text-muted-foreground">
                                    Existing verified media is preserved; policy changes apply to new plans and runs.
                                </p>
                            </div>
                            <div className="relative w-full sm:w-72">
                                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    value={overrideQuery}
                                    onChange={(event) => setOverrideQuery(event.target.value)}
                                    placeholder="Filter sources & episodes…"
                                    className="pl-9"
                                />
                            </div>
                        </div>

                        <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
                            <PolicyEditor
                                policy={policy.data}
                                saving={updatePolicy.isPending}
                                unavailable={policy.isError}
                                onSave={async patch => {
                                    try {
                                        return await updatePolicy.mutateAsync(patch);
                                    } catch (error) {
                                        void policy.refetch();
                                        throw error;
                                    }
                                }}
                            />
                            <SourceOverrides
                                sources={filteredSources}
                                saving={updateSourcePolicy.isPending}
                                onToggle={(source) => updateSourcePolicy.mutate({
                                    sourceId: source.id,
                                    patch: { chaptering_enabled: !source.chaptering_enabled },
                                })}
                            />
                        </div>
                        <EpisodeControls
                            parents={filteredOverrideParents}
                            actionsDisabled={actionsDisabled}
                            mutating={updateParentOverride.isPending || atomizeParent.isPending || reatomizeParent.isPending}
                            onDisable={(id) => updateParentOverride.mutate({ parentId: id, override: 'disabled', reason: 'Excluded manually from Atomization dashboard.' })}
                            onEnable={(id) => updateParentOverride.mutate({ parentId: id, override: 'enabled' })}
                            onInherit={(id) => updateParentOverride.mutate({ parentId: id, override: 'inherit' })}
                            onAtomize={(id) => atomizeParent.mutate(id)}
                            onReatomize={(id) => reatomizeParent.mutate(id)}
                        />
                    </>
                    )}
                </TabsContent>

                <TabsContent value="autopilot" className="space-y-5">
                    {activeTab === 'autopilot' && <StudioAutopilotPanel />}
                </TabsContent>

                <TabsContent value="diagnostics" className="space-y-5">
                    {activeTab === 'diagnostics' && (
                    <>
                        <DiagnosticsOrientation
                            liveUnavailable={failed}
                            failedApis={failedApis}
                            lastUpdated={lastUpdated}
                            schemaDegraded={schemaDegraded}
                            missingSchema={missingSchema}
                        />
                        {selectedStudioItem && <EpisodeContextTab id={selectedStudioItem} mode="diagnostics" onClear={clearSelectedItem} />}
                        {diagnosticsLoading && !runs.data && !parents.data && <TabLoading label="Loading diagnostics" />}
                        <SummaryStrip>
                            <KpiCard label="Avg chapters" value={overviewEvidence?.average_chapters_per_parent?.toFixed(1) ?? 'Unavailable'} sub="per parent" />
                            <KpiCard label="Avg run time" value={overviewEvidence?.average_processing_seconds == null ? 'Unavailable' : formatSeconds(overviewEvidence.average_processing_seconds)} sub="completed runs" />
                            <KpiCard label="Duration violations" value={durationViolations ?? 'Unavailable'} sub="visible units" tone={durationViolations ? 'bad' : 'ok'} />
                            <KpiCard label="Failed or reconciling" value={pipeline.data?.columns.find(c => c.key === 'failed')?.count ?? 'Unavailable'} tone="bad" />
                        </SummaryStrip>
                        <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
                            <RunPanel runs={runs.data ?? []} onOpenStudio={openStudio} />
                            <SourcePerformance overview={overviewData} />
                        </div>
                        <div className="grid gap-5 xl:grid-cols-2">
                            <DurationDistribution overview={overviewData} />
                            <ParentLifecycle parents={parentRows} onOpenStudio={openStudio} />
                        </div>
                    </>
                    )}
                </TabsContent>
            </Tabs>

            {loading && !overviewData && !pipeline.data && (
                <div className="flex items-center justify-center rounded-md border p-8 text-sm text-muted-foreground">
                    <Clock3 className="mr-2 h-4 w-4" /> Loading atomization state
                </div>
            )}
        </div>
    );
}
