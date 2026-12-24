'use client';

import { useMemo, useState } from 'react';
import Link from '@/lib/console-link';
import {
    Activity,
    AlertTriangle,
    ArrowUpRight,
    CheckCircle2,
    Clock,
    Cpu,
    ExternalLink,
    Loader2,
    Play,
    RefreshCw,
    ShieldAlert,
    Wrench,
    XCircle,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { discoveryKeys } from '@/hooks/use-discovery';
import {
    pullingEnvKeys,
    usePullingEnvironment,
    useReconcilePullingBudget,
} from '@/hooks/use-pulling-environment';
import { sourceKeys } from '@/hooks/use-sources';
import { runSource } from '@/lib/api/cms/sources';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/utils/format';
import type { MediaSourcesContext, NewsSource } from '@/types/platform/discovery';
import type { ContentSource, SourceStats } from '@/types/platform/source';

const MEDIA_ROUTE_TYPES = new Set(['YOUTUBE', 'PODCAST', 'TELEGRAM', 'TIKTOK', 'INSTAGRAM']);

const GRAPH_PROVIDER_KEYS = [
    'youtube_discovery_enabled',
    'podcast_discovery_enabled',
    'youtube_related_enabled',
    'apple_related_enabled',
    'spotify_discovery_enabled',
    'short_form_bridge_enabled',
    'reddit_discovery_enabled',
] as const;

function formatRelativeTime(iso?: string | null): string {
    if (!iso) return 'Never';
    const diffMs = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(diffMs)) return 'Unknown';
    if (diffMs < 60_000) return 'just now';
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

interface AttentionEntry {
    id: string;
    name: string;
    type: string;
    health: string;
    isActive: boolean;
    lastFetchedAt?: string;
    fetchIntervalMinutes?: number;
    failureStreak: number;
    circuitUntil: Date | null;
    circuitOpen: boolean;
    failedItems: number;
    running: boolean;
}

interface ReadinessCheck {
    id: string;
    label: string;
    detail: string;
    status: 'pass' | 'warn' | 'fail';
    actionLabel?: string;
    actionTab?: 'policy' | 'sources' | 'finding';
    actionHref?: string;
}

export function MediaDiagnosticsPanel({
    context,
    sources,
    stats,
    isLoading,
    onSelectSource,
    onOpenTab,
}: {
    context?: MediaSourcesContext;
    sources: ContentSource[];
    stats?: SourceStats;
    isLoading: boolean;
    onSelectSource: (id: string) => void;
    onOpenTab: (tab: 'finding' | 'sources' | 'policy') => void;
}) {
    const queryClient = useQueryClient();
    const pullingEnv = usePullingEnvironment();
    const reconcileBudget = useReconcilePullingBudget();
    const [runningIds, setRunningIds] = useState<Set<string>>(new Set());
    const [batchRunning, setBatchRunning] = useState(false);

    const effectiveStats = stats ?? context?.source_stats;
    const rollups = context?.rollups;
    const config = context?.config;

    const liveById = useMemo(() => {
        const map = new Map<string, ContentSource>();
        for (const s of sources) map.set(s.id, s);
        return map;
    }, [sources]);

    const contextSourceById = useMemo(() => {
        const map = new Map<string, NewsSource>();
        for (const s of context?.sources ?? []) map.set(s.id, s);
        return map;
    }, [context?.sources]);

    const attentionEntries = useMemo<AttentionEntry[]>(() => {
        const byId = new Map<string, AttentionEntry>();
        const now = Date.now();

        for (const failure of effectiveStats?.recent_failures ?? []) {
            const live = liveById.get(failure.id);
            const ctx = contextSourceById.get(failure.id);
            const circuitUntil = live?.intake_circuit_until ? new Date(live.intake_circuit_until) : null;
            const circuitOpen = Boolean(circuitUntil && circuitUntil.getTime() > now);
            byId.set(failure.id, {
                id: failure.id,
                name: live?.name ?? failure.name,
                type: live?.type ?? failure.type,
                health: failure.health,
                isActive: live?.is_active ?? true,
                lastFetchedAt: live?.last_fetched_at ?? failure.last_fetched_at,
                fetchIntervalMinutes: live?.fetch_interval_minutes,
                failureStreak: live?.failure_streak ?? 0,
                circuitUntil,
                circuitOpen,
                failedItems: ctx?.failed ?? 0,
                running: Boolean(live?.active_run),
            });
        }

        // Also surface any active source with an open circuit, failure streak, or failed items
        for (const live of sources) {
            const ctx = contextSourceById.get(live.id);
            const circuitUntil = live.intake_circuit_until ? new Date(live.intake_circuit_until) : null;
            const circuitOpen = Boolean(circuitUntil && circuitUntil.getTime() > now);
            const streak = live.failure_streak ?? 0;
            const failedItems = ctx?.failed ?? 0;
            if (!circuitOpen && streak === 0 && failedItems === 0) continue;
            if (byId.has(live.id)) continue;
            byId.set(live.id, {
                id: live.id,
                name: live.name,
                type: live.type,
                health: circuitOpen ? 'circuit_open' : streak > 0 ? 'failing' : 'failed_items',
                isActive: live.is_active,
                lastFetchedAt: live.last_fetched_at,
                fetchIntervalMinutes: live.fetch_interval_minutes,
                failureStreak: streak,
                circuitUntil,
                circuitOpen,
                failedItems,
                running: Boolean(live.active_run),
            });
        }

        return Array.from(byId.values()).sort((a, b) => {
            if (a.circuitOpen !== b.circuitOpen) return a.circuitOpen ? -1 : 1;
            if (a.failureStreak !== b.failureStreak) return b.failureStreak - a.failureStreak;
            if (a.failedItems !== b.failedItems) return b.failedItems - a.failedItems;
            return a.name.localeCompare(b.name);
        });
    }, [effectiveStats?.recent_failures, liveById, contextSourceById, sources]);

    const runnableAttention = useMemo(
        () => attentionEntries.filter((e) => e.isActive && !e.running && !e.circuitOpen),
        [attentionEntries],
    );

    const openCircuitsCount = useMemo(
        () => sources.filter((s) => s.intake_circuit_until && new Date(s.intake_circuit_until).getTime() > Date.now()).length,
        [sources],
    );
    const failingCount = useMemo(
        () => sources.filter((s) => (s.failure_streak ?? 0) > 0 || (contextSourceById.get(s.id)?.failed ?? 0) > 0).length,
        [sources, contextSourceById],
    );

    const mediaRoutes = useMemo(() => {
        const routes = pullingEnv.data?.routes ?? [];
        return routes.filter((r) => MEDIA_ROUTE_TYPES.has(r.source_type.toUpperCase()));
    }, [pullingEnv.data?.routes]);

    const duplicateCandidatesCount = useMemo(() => {
        const rels = Object.values(context?.suggestion_relationships ?? {});
        return rels.filter((r) => r.relationship === 'duplicate' || r.relationship === 'already_approved').length;
    }, [context?.suggestion_relationships]);

    const readinessChecks = useMemo<ReadinessCheck[]>(() => {
        const checks: ReadinessCheck[] = [];

        if (pullingEnv.data) {
            checks.push({
                id: 'scheduler',
                label: 'Scheduler & intake runner',
                detail: pullingEnv.data.scheduler_ready
                    ? `Scheduler active (${pullingEnv.data.environment || 'default'})`
                    : 'Scheduler not ready — scheduled checks may not dispatch',
                status: pullingEnv.data.scheduler_ready ? 'pass' : 'fail',
                actionLabel: pullingEnv.data.scheduler_ready ? undefined : 'Providers & Pulling',
                actionHref: '/platform/sources?tab=monid',
            });

            const blockedMedia = mediaRoutes.filter((r) => !r.ready);
            checks.push({
                id: 'routes',
                label: 'Core media pulling routes',
                detail:
                    blockedMedia.length === 0
                        ? `All ${mediaRoutes.length} media routes ready`
                        : `${blockedMedia.map((r) => r.label).join(', ')} blocked`,
                status: blockedMedia.length === 0 ? 'pass' : 'warn',
                actionLabel: blockedMedia.length > 0 ? 'Inspect routes' : undefined,
                actionHref: '/platform/sources?tab=monid',
            });
        }

        if (config) {
            const activeProviders = GRAPH_PROVIDER_KEYS.reduce((acc, k) => acc + (config[k] ? 1 : 0), 0);
            const graphIdle = config.intelligence_enabled && activeProviders === 0;
            checks.push({
                id: 'graph',
                label: 'Discovery graph providers',
                detail: graphIdle
                    ? 'Source graph is ON with 0 providers enabled'
                    : config.intelligence_enabled
                      ? `${activeProviders}/${GRAPH_PROVIDER_KEYS.length} graph providers enabled`
                      : 'Graph discovery is disabled (manual runs & imports only)',
                status: graphIdle ? 'warn' : 'pass',
                actionLabel: graphIdle ? 'Fix in Policy' : undefined,
                actionTab: 'policy',
            });

            const uncapped = config.media_initial_max_episodes === 0;
            checks.push({
                id: 'backfill',
                label: 'Approval backfill storage guard',
                detail: uncapped
                    ? 'Cap is set to 0 (uncapped) — approving a channel pulls its full catalog'
                    : `Capped at ${config.media_initial_max_episodes} episodes (${config.media_initial_backfill_strategy === 'hybrid_outlier' ? 'hybrid outlier' : 'newest only'})`,
                status: uncapped ? 'warn' : 'pass',
                actionLabel: uncapped ? 'Set cap' : undefined,
                actionTab: 'policy',
            });
        }

        const activeSources = sources.filter((s) => s.is_active).length;
        const disabledSources = sources.length - activeSources;
        checks.push({
            id: 'roster',
            label: 'Active media roster',
            detail:
                activeSources === 0
                    ? 'No active media sources enabled'
                    : `${activeSources} active · ${disabledSources} disabled`,
            status: activeSources === 0 ? 'warn' : 'pass',
            actionLabel: activeSources === 0 ? 'Enable sources' : undefined,
            actionTab: 'sources',
        });

        return checks;
    }, [pullingEnv.data, mediaRoutes, config, sources]);

    const passedChecks = readinessChecks.filter((c) => c.status === 'pass').length;
    const hasCheckIssues = passedChecks < readinessChecks.length;

    const invalidateAll = () => {
        queryClient.invalidateQueries({ queryKey: sourceKeys.all });
        queryClient.invalidateQueries({ queryKey: pullingEnvKeys.all });
        queryClient.invalidateQueries({ queryKey: [...discoveryKeys.all, 'media-sources-context'] });
    };

    const handleRunSingle = async (entry: AttentionEntry) => {
        if (!entry.isActive || entry.running || runningIds.has(entry.id)) return;
        setRunningIds((prev) => new Set(prev).add(entry.id));
        try {
            await runSource(entry.id);
            invalidateAll();
            toast({ title: `Queued run for ${entry.name}`, variant: 'success' });
        } catch (err) {
            toast({
                title: `Failed to run ${entry.name}`,
                description: err instanceof Error ? err.message : undefined,
                variant: 'destructive',
            });
        } finally {
            setRunningIds((prev) => {
                const next = new Set(prev);
                next.delete(entry.id);
                return next;
            });
        }
    };

    const handleRunAllStale = async () => {
        if (batchRunning || runnableAttention.length === 0) return;
        setBatchRunning(true);
        let ok = 0;
        let failed = 0;
        for (const entry of runnableAttention) {
            try {
                await runSource(entry.id);
                ok++;
            } catch {
                failed++;
            }
        }
        invalidateAll();
        setBatchRunning(false);
        toast({
            title: `Queued ${ok} stale ${ok === 1 ? 'source' : 'sources'}`,
            description: failed > 0 ? `${failed} could not be queued.` : 'Ingestion runs have been dispatched.',
            variant: failed > 0 && ok === 0 ? 'destructive' : 'success',
        });
    };

    const budget = pullingEnv.data?.budget;
    const freshness = effectiveStats?.freshness;
    const freshnessTotal = freshness
        ? freshness.fresh_count + freshness.due_soon_count + freshness.overdue_count + freshness.never_run_count
        : 0;

    return (
        <div className="space-y-5">
            {/* Top 4 Live Diagnostic KPIs */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="flex items-start gap-3 rounded-xl border border-border/80 bg-card px-3.5 py-3">
                    <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#2CBAC6]" />
                    <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                            Scheduler &amp; pulling
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                            <p className="text-sm font-semibold text-foreground">
                                {pullingEnv.isLoading && !pullingEnv.data
                                    ? 'Checking…'
                                    : pullingEnv.data?.scheduler_ready
                                      ? 'Ready'
                                      : 'Degraded'}
                            </p>
                            {pullingEnv.data && (
                                <Badge
                                    variant={pullingEnv.data.scheduler_ready ? 'success' : 'destructive'}
                                    className="h-4 px-1.5 text-[10px]"
                                >
                                    {pullingEnv.data.monid_configured ? 'Monid on' : 'Native only'}
                                </Badge>
                            )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {mediaRoutes.length > 0
                                ? `${mediaRoutes.filter((r) => r.ready).length}/${mediaRoutes.length} media routes ready`
                                : 'Live pulling environment'}
                        </p>
                    </div>
                </div>

                <div
                    className={cn(
                        'flex items-start justify-between gap-2 rounded-xl border bg-card px-3.5 py-3',
                        (budget?.stale_count ?? 0) > 0 ? 'border-amber-500/50 bg-amber-500/[0.04]' : 'border-border/80',
                    )}
                >
                    <div className="flex min-w-0 items-start gap-3">
                        <Activity
                            className={cn(
                                'mt-0.5 h-4 w-4 shrink-0',
                                (budget?.stale_count ?? 0) > 0 ? 'text-amber-500' : 'text-[#2CBAC6]',
                            )}
                        />
                        <div className="min-w-0">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                Run budget
                            </p>
                            <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                                {budget
                                    ? `${budget.active_count} active · ${budget.stale_count} stale`
                                    : 'Loading…'}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {budget
                                    ? `${Math.round(budget.utilization_pct)}% budget used (${budget.reserved_provider_calls}/${budget.max_provider_calls} calls)`
                                    : 'Rolling reservation window'}
                            </p>
                        </div>
                    </div>
                    {(budget?.stale_count ?? 0) > 0 && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-7 shrink-0 border-amber-500/40 px-2 text-[11px]"
                            disabled={reconcileBudget.isPending}
                            onClick={() => reconcileBudget.mutate()}
                        >
                            {reconcileBudget.isPending ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                                'Reconcile'
                            )}
                        </Button>
                    )}
                </div>

                <div
                    className={cn(
                        'flex items-start gap-3 rounded-xl border bg-card px-3.5 py-3',
                        openCircuitsCount > 0 || failingCount > 0
                            ? 'border-rose-500/40 bg-rose-500/[0.04]'
                            : 'border-border/80',
                    )}
                >
                    <ShieldAlert
                        className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            openCircuitsCount > 0 || failingCount > 0 ? 'text-rose-500' : 'text-[#2CBAC6]',
                        )}
                    />
                    <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                            Circuits &amp; failures
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                            {openCircuitsCount} open · {failingCount} failing
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {attentionEntries.length === 0
                                ? 'No active source faults'
                                : `${attentionEntries.length} total in attention queue`}
                        </p>
                    </div>
                </div>

                <div
                    className={cn(
                        'flex items-start gap-3 rounded-xl border bg-card px-3.5 py-3',
                        hasCheckIssues ? 'border-amber-500/40 bg-amber-500/[0.04]' : 'border-border/80',
                    )}
                >
                    <Wrench
                        className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            hasCheckIssues ? 'text-amber-500' : 'text-emerald-500',
                        )}
                    />
                    <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                            Readiness checks
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                            {readinessChecks.length > 0
                                ? `${passedChecks} / ${readinessChecks.length} passing`
                                : 'Checking…'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {hasCheckIssues
                                ? `${readinessChecks.length - passedChecks} item${readinessChecks.length - passedChecks === 1 ? '' : 's'} need attention`
                                : 'All media supply checks clean'}
                        </p>
                    </div>
                </div>
            </div>

            {/* Primary Row: Actionable Attention Queue + Pulling Routes */}
            <div className="grid gap-5 lg:grid-cols-2">
                {/* Actionable Attention Queue & Circuit Breakers */}
                <section className="flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                        <div>
                            <h2 className="text-sm font-semibold text-foreground">
                                Attention queue &amp; circuit breakers
                            </h2>
                            <p className="text-[11px] text-muted-foreground">
                                Stale, failing, or circuit-tripped media sources with inline recovery.
                            </p>
                        </div>
                        {runnableAttention.length > 0 && (
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                disabled={batchRunning}
                                onClick={() => void handleRunAllStale()}
                            >
                                {batchRunning ? (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Play className="mr-1.5 h-3 w-3 text-[#2CBAC6]" />
                                )}
                                Run all stale ({runnableAttention.length})
                            </Button>
                        )}
                    </div>
                    <div className="flex-1 p-4">
                        {isLoading && !context ? (
                            <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin" /> Loading attention queue…
                            </div>
                        ) : attentionEntries.length === 0 ? (
                            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-10 text-center">
                                <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                                <p className="mt-2 text-sm font-medium text-foreground">All active sources are healthy</p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    No stale, failing, or circuit-open media sources right now.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {attentionEntries.map((entry) => {
                                    const rowBusy = runningIds.has(entry.id) || entry.running;
                                    const badgeVariant =
                                        entry.circuitOpen || entry.failureStreak > 0 || entry.failedItems > 0
                                            ? 'destructive'
                                            : 'warning';
                                    const badgeLabel = entry.circuitOpen
                                        ? 'Circuit open'
                                        : entry.health.replaceAll('_', ' ');

                                    const detailParts = [
                                        `Last fetch ${formatRelativeTime(entry.lastFetchedAt)}`,
                                        entry.fetchIntervalMinutes ? `every ${entry.fetchIntervalMinutes}m` : null,
                                        entry.failureStreak > 0 ? `streak ${entry.failureStreak}` : null,
                                        entry.failedItems > 0 ? `${entry.failedItems} failed items` : null,
                                        entry.circuitOpen && entry.circuitUntil
                                            ? `paused until ${entry.circuitUntil.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                            : null,
                                    ].filter(Boolean);

                                    return (
                                        <div
                                            key={entry.id}
                                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/40 px-3 py-2.5"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="truncate text-sm font-medium text-foreground" dir="auto">
                                                        <bdi dir="auto">{entry.name}</bdi>
                                                    </span>
                                                    <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                                                        {entry.type}
                                                    </Badge>
                                                    <Badge variant={badgeVariant} className="h-4 px-1.5 text-[10px] capitalize">
                                                        {badgeLabel}
                                                    </Badge>
                                                </div>
                                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                                    {detailParts.join(' · ')}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1.5">
                                                {entry.isActive && !entry.circuitOpen && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 px-2.5 text-xs"
                                                        disabled={rowBusy}
                                                        onClick={() => void handleRunSingle(entry)}
                                                    >
                                                        {rowBusy ? (
                                                            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                                        ) : (
                                                            <Play className="mr-1 h-3 w-3 text-[#2CBAC6]" />
                                                        )}
                                                        {entry.running ? 'Running' : 'Run now'}
                                                    </Button>
                                                )}
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                                    onClick={() => onSelectSource(entry.id)}
                                                >
                                                    Inspect
                                                    <ArrowUpRight className="ml-1 h-3 w-3" />
                                                </Button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>

                {/* Media Pulling Routes & 24h Provider Health */}
                <section className="flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                        <div>
                            <h2 className="text-sm font-semibold text-foreground">
                                Media pulling routes (24h)
                            </h2>
                            <p className="text-[11px] text-muted-foreground">
                                Live origin routing, 24h success rate, and blockers per media platform.
                            </p>
                        </div>
                        <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                            render={
                                <Link href="/platform/sources?tab=monid">
                                    Providers &amp; Pulling
                                    <ExternalLink className="ml-1 h-3 w-3" />
                                </Link>
                            }
                        />
                    </div>
                    <div className="flex-1 p-4">
                        {pullingEnv.isLoading && !pullingEnv.data ? (
                            <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin" /> Probing pulling routes…
                            </div>
                        ) : pullingEnv.isError ? (
                            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                                <AlertTriangle className="h-5 w-5 text-amber-500" />
                                <p>Could not load pulling environment telemetry.</p>
                                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => pullingEnv.refetch()}>
                                    <RefreshCw className="mr-1 h-3 w-3" /> Retry
                                </Button>
                            </div>
                        ) : mediaRoutes.length === 0 ? (
                            <p className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
                                No media pulling routes reported by the environment.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {mediaRoutes.map((route) => {
                                    const successPct =
                                        route.calls_24h > 0
                                            ? Math.round((route.ok_24h / route.calls_24h) * 100)
                                            : null;
                                    const cost = Number(route.settled_cost_24h_usd || '0');
                                    return (
                                        <div
                                            key={route.source_type}
                                            className={cn(
                                                'rounded-lg border px-3 py-2.5',
                                                route.ready
                                                    ? 'border-border/70 bg-background/40'
                                                    : 'border-amber-500/40 bg-amber-500/[0.04]',
                                            )}
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs font-semibold text-foreground">
                                                        {route.label}
                                                    </span>
                                                    <Badge
                                                        variant={route.ready ? 'success' : 'warning'}
                                                        className="h-4 px-1.5 text-[10px]"
                                                    >
                                                        {route.ready ? 'Ready' : 'Blocked'}
                                                    </Badge>
                                                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                                        {route.primary_origin_label}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                                                    <span>
                                                        {formatNumber(route.calls_24h)} calls
                                                        {successPct !== null ? ` (${successPct}% ok)` : ''}
                                                    </span>
                                                    {cost > 0 && <span>· ${cost.toFixed(2)}</span>}
                                                </div>
                                            </div>
                                            {route.blocker_reason && (
                                                <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-500">
                                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                                    {route.blocker_reason}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>
            </div>

            {/* Bottom Row: Discovery Audio-Fit Hygiene + Freshness & Readiness Checklist */}
            <div className="grid gap-5 lg:grid-cols-2">
                {/* Discovery Audio-Fit Hygiene */}
                <section className="flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                        <div>
                            <h2 className="text-sm font-semibold text-foreground">
                                Discovery queue audio-fit hygiene
                            </h2>
                            <p className="text-[11px] text-muted-foreground">
                                Quality and audio-fit flags across pending candidates in Finding.
                            </p>
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => onOpenTab('finding')}
                        >
                            Review in Finding
                            <ArrowUpRight className="ml-1 h-3 w-3" />
                        </Button>
                    </div>
                    <div className="space-y-3 p-4">
                        <div className="grid gap-2.5 sm:grid-cols-2">
                            {[
                                {
                                    label: 'Non-audio first',
                                    value: rollups?.non_audio_first ?? 0,
                                    hint: 'Visual-first channels flagged in Finding',
                                    warn: (rollups?.non_audio_first ?? 0) > 0,
                                },
                                {
                                    label: 'No transcript',
                                    value: rollups?.no_transcript ?? 0,
                                    hint: 'Channels without human or auto captions',
                                    warn: (rollups?.no_transcript ?? 0) > 0,
                                },
                                {
                                    label: 'Needs trimming',
                                    value: rollups?.needs_trimming ?? 0,
                                    hint: 'Long episodes requiring chapter cuts',
                                    warn: false,
                                },
                                {
                                    label: 'Duplicates / already live',
                                    value: duplicateCandidatesCount,
                                    hint: 'Pending candidates matching active sources',
                                    warn: duplicateCandidatesCount > 0,
                                },
                            ].map((item) => (
                                <button
                                    key={item.label}
                                    type="button"
                                    onClick={() => onOpenTab('finding')}
                                    className={cn(
                                        'rounded-lg border p-3 text-left transition-colors hover:border-[#2CBAC6]/50 hover:bg-muted/20',
                                        item.warn
                                            ? 'border-amber-500/35 bg-amber-500/[0.04]'
                                            : 'border-border/70 bg-background/40',
                                    )}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
                                        <span className="font-mono text-base font-semibold tabular-nums text-foreground">
                                            {formatNumber(item.value)}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-[11px] text-muted-foreground">{item.hint}</p>
                                </button>
                            ))}
                        </div>
                        {(rollups?.non_audio_first ?? 0) > 0 && (
                            <p className="text-xs text-muted-foreground">
                                Tip: Open <button type="button" onClick={() => onOpenTab('finding')} className="font-medium text-[#2CBAC6] underline underline-offset-4">Finding</button> and use <span className="font-medium text-foreground">Clear → Visual / non-podcast audio</span> to bulk-dismiss non-audio-first candidates in one click.
                            </p>
                        )}
                    </div>
                </section>

                {/* Fleet Freshness & Real Readiness Checklist */}
                <section className="flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                        <div>
                            <h2 className="text-sm font-semibold text-foreground">
                                Fleet freshness &amp; readiness checks
                            </h2>
                            <p className="text-[11px] text-muted-foreground">
                                Live fetch freshness distribution and verified operational checks.
                            </p>
                        </div>
                        {freshness?.oldest_fetched_at && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Clock className="h-3 w-3" />
                                Oldest fetch {formatRelativeTime(freshness.oldest_fetched_at)}
                            </span>
                        )}
                    </div>
                    <div className="space-y-4 p-4">
                        {freshness && (
                            <div className="space-y-2">
                                <div className="flex h-2 overflow-hidden rounded-full bg-muted">
                                    {freshnessTotal > 0 && (
                                        <>
                                            {freshness.fresh_count > 0 && (
                                                <div
                                                    className="bg-emerald-500"
                                                    style={{ width: `${(freshness.fresh_count / freshnessTotal) * 100}%` }}
                                                    title={`Fresh: ${freshness.fresh_count}`}
                                                />
                                            )}
                                            {freshness.due_soon_count > 0 && (
                                                <div
                                                    className="bg-[#2CBAC6]"
                                                    style={{ width: `${(freshness.due_soon_count / freshnessTotal) * 100}%` }}
                                                    title={`Due soon: ${freshness.due_soon_count}`}
                                                />
                                            )}
                                            {freshness.overdue_count > 0 && (
                                                <div
                                                    className="bg-amber-500"
                                                    style={{ width: `${(freshness.overdue_count / freshnessTotal) * 100}%` }}
                                                    title={`Overdue: ${freshness.overdue_count}`}
                                                />
                                            )}
                                            {freshness.never_run_count > 0 && (
                                                <div
                                                    className="bg-muted-foreground/40"
                                                    style={{ width: `${(freshness.never_run_count / freshnessTotal) * 100}%` }}
                                                    title={`Never run: ${freshness.never_run_count}`}
                                                />
                                            )}
                                        </>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                                    <div className="rounded-md border border-border/70 px-2.5 py-1.5">
                                        <span className="block text-[10px] text-muted-foreground">Fresh</span>
                                        <span className="font-mono font-semibold tabular-nums text-emerald-500">
                                            {formatNumber(freshness.fresh_count)}
                                        </span>
                                    </div>
                                    <div className="rounded-md border border-border/70 px-2.5 py-1.5">
                                        <span className="block text-[10px] text-muted-foreground">Due soon</span>
                                        <span className="font-mono font-semibold tabular-nums text-[#2CBAC6]">
                                            {formatNumber(freshness.due_soon_count)}
                                        </span>
                                    </div>
                                    <div className="rounded-md border border-border/70 px-2.5 py-1.5">
                                        <span className="block text-[10px] text-muted-foreground">Overdue</span>
                                        <span className="font-mono font-semibold tabular-nums text-amber-500">
                                            {formatNumber(freshness.overdue_count)}
                                        </span>
                                    </div>
                                    <div className="rounded-md border border-border/70 px-2.5 py-1.5">
                                        <span className="block text-[10px] text-muted-foreground">Never run</span>
                                        <span className="font-mono font-semibold tabular-nums text-muted-foreground">
                                            {formatNumber(freshness.never_run_count)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="space-y-1.5">
                            {readinessChecks.map((check) => (
                                <div
                                    key={check.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/40 px-3 py-2 text-xs"
                                >
                                    <div className="flex min-w-0 items-start gap-2">
                                        {check.status === 'pass' ? (
                                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                        ) : check.status === 'fail' ? (
                                            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                                        ) : (
                                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                                        )}
                                        <div className="min-w-0">
                                            <p className="font-medium text-foreground">{check.label}</p>
                                            <p className="text-[11px] text-muted-foreground">{check.detail}</p>
                                        </div>
                                    </div>
                                    {check.actionLabel && check.actionTab && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-6 px-2 text-[11px] text-[#2CBAC6] hover:text-[#2CBAC6]"
                                            onClick={() => onOpenTab(check.actionTab!)}
                                        >
                                            {check.actionLabel}
                                        </Button>
                                    )}
                                    {check.actionLabel && check.actionHref && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-6 px-2 text-[11px] text-[#2CBAC6] hover:text-[#2CBAC6]"
                                            render={<Link href={check.actionHref}>{check.actionLabel}</Link>}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
