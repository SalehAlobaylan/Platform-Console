import type { OpsFleetStatus } from '@/lib/api/cms/operations';
import type { AISpendBudget, AISpendRollup } from '@/lib/api/cms/ai-spend';
import type { ExperienceRun, RuxVerdict, SurfaceVerdict } from '@/types/platform/real-experience';
import type { ServiceHealth } from '@/types/platform/system-health';
import type { FeedIntegrityRun } from '@/types/platform/feed-integrity';
import type { ContentDailyPoint } from '@/types/platform/content';
import type { StatusCounts } from '@/types/platform/pipeline';

export type BadgeTone = 'success' | 'warning' | 'destructive' | 'secondary';

const GOOD = ['healthy', 'all_clear', 'within', 'ok', 'running', 'idle', 'completed'];
const BAD = ['degraded_major', 'broken', 'critical', 'unhealthy', 'incident', 'errored', 'stalled', 'failed', 'over_budget', 'bounded_stop'];
const WATCH = ['watching', 'watch', 'warning', 'degraded', 'degraded_minor', 'minor', 'attention', 'paused', 'pressure', 'over_pace', 'recovering', 'telemetry_degraded'];

/** Maps the fleet's verdict vocabulary onto console badge variants. Unknown values stay neutral. */
export function tone(value?: string | null): BadgeTone {
    if (!value) return 'secondary';
    const v = value.toLowerCase();
    if (GOOD.includes(v)) return 'success';
    if (BAD.includes(v)) return 'destructive';
    if (WATCH.includes(v)) return 'warning';
    return 'secondary';
}

export const label = (value?: string | null) => (value ? value.replaceAll('_', ' ') : 'unknown');

/** Worst budget state across all AI spend budgets: paused > over_budget > warning > within. */
export function deriveSpendState(budgets: AISpendBudget[] | undefined, now = new Date()): string | undefined {
    if (!budgets?.length) return undefined;
    if (budgets.some((b) => b.paused_until && new Date(b.paused_until) > now)) return 'paused';
    if (budgets.some((b) => b.cap_usd && b.spend_usd >= b.cap_usd * (b.hard_pct / 100))) return 'over_budget';
    if (budgets.some((b) => b.cap_usd && b.spend_usd >= b.cap_usd * (b.warn_pct / 100))) return 'warning';
    return 'within';
}

const RUX_ORDER: RuxVerdict[] = ['critical', 'degraded', 'telemetry_degraded', 'watching', 'insufficient_data', 'healthy'];

/** Worst surface verdict; empty/null verdict maps mean the run produced nothing yet. */
export function deriveWorstRux(surfaceVerdicts: Record<string, SurfaceVerdict> | null | undefined): RuxVerdict | undefined {
    if (surfaceVerdicts === undefined) return undefined;
    const verdicts = Object.values(surfaceVerdicts ?? {}).map((s) => s.verdict);
    return RUX_ORDER.find((v) => verdicts.includes(v)) ?? 'insufficient_data';
}

export interface FleetSummary {
    state?: string;
    lanes: number;
    active: number;
    stalled: number;
    paused: number;
    attention: number;
    disabled: number;
    unknown: number;
}

/** Rolls the ops fleet lane states into one dashboard verdict and detailed breakdown. */
export function deriveFleetState(fleet: OpsFleetStatus[] | undefined): FleetSummary {
    const lanes = fleet ?? [];
    const stalled = lanes.filter((f) => f.state === 'stalled' || f.state === 'run_stuck' || f.state === 'errored').length;
    const paused = lanes.filter((f) => f.state === 'paused').length;
    const attention = lanes.filter((f) => f.state === 'attention').length;
    const unknown = lanes.filter((f) => f.state === 'unknown' || f.state === 'unconfigured').length;
    const disabled = lanes.filter((f) => f.state === 'disabled').length;
    const active = lanes.filter((f) => f.state === 'running' || f.state === 'idle').length;

    return {
        state: !lanes.length
            ? undefined
            : stalled
                ? 'stalled'
                : attention
                    ? 'attention'
                    : unknown
                        ? 'unknown'
                        : paused
                            ? 'paused'
                            : disabled === lanes.length
                                ? 'disabled'
                                : 'all_clear',
        lanes: lanes.length,
        active,
        stalled,
        paused,
        attention,
        disabled,
        unknown,
    };
}

/** One-line services detail: which services are not healthy, or the healthy count. */
export function deriveServicesDetail(services: ServiceHealth[] | undefined): string | undefined {
    if (!services) return undefined;
    const unhealthy = services.filter((s) => s.status !== 'healthy');
    return unhealthy.length
        ? `${unhealthy.map((s) => s.displayName).join(', ')} not healthy`
        : `${services.length} services healthy`;
}

export interface ServiceRollup {
    total: number;
    healthy: number;
    degraded: number;
    unhealthy: number;
    unknown: number;
    avgLatencyMs: number | null;
}

/** Summarizes probed services into counts and mean response latency. */
export function deriveServiceRollup(services: ServiceHealth[] | undefined): ServiceRollup | undefined {
    if (!services) return undefined;
    let healthy = 0;
    let degraded = 0;
    let unhealthy = 0;
    let unknown = 0;
    let latencySum = 0;
    let latencyCount = 0;

    for (const svc of services) {
        if (svc.status === 'healthy') healthy += 1;
        else if (svc.status === 'degraded') degraded += 1;
        else if (svc.status === 'unhealthy') unhealthy += 1;
        else unknown += 1;

        if (typeof svc.latencyMs === 'number' && Number.isFinite(svc.latencyMs)) {
            latencySum += svc.latencyMs;
            latencyCount += 1;
        }
    }

    return {
        total: services.length,
        healthy,
        degraded,
        unhealthy,
        unknown,
        avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : null,
    };
}

export interface BudgetUtilization {
    scope: string;
    spendUsd: number;
    capUsd: number;
    pct: number;
    warnPct: number;
    hardPct: number;
}

/** Picks the primary capped AI budget (prefers 'platform', otherwise highest utilization). */
export function derivePrimaryBudget(budgets: AISpendBudget[] | undefined): BudgetUtilization | undefined {
    const capped = (budgets ?? []).filter((b): b is AISpendBudget & { cap_usd: number } => typeof b.cap_usd === 'number' && b.cap_usd > 0);
    if (!capped.length) return undefined;
    const platform = capped.find((b) => b.scope === 'platform');
    const chosen = platform ?? [...capped].sort((a, b) => b.spend_usd / b.cap_usd - a.spend_usd / a.cap_usd)[0];
    return {
        scope: chosen.scope,
        spendUsd: chosen.spend_usd,
        capUsd: chosen.cap_usd,
        pct: Math.min(100, Math.max(0, (chosen.spend_usd / chosen.cap_usd) * 100)),
        warnPct: chosen.warn_pct,
        hardPct: chosen.hard_pct,
    };
}

export interface VelocitySummary {
    total: number;
    succeeded: number;
    failed: number;
    dailyAvg: number;
    failureRatePct: number;
    last7: number;
    prior7: number;
}

/** Aggregates daily ingestion points into period totals, failure rate, and 7-day momentum. */
export function deriveVelocitySummary(daily: ContentDailyPoint[] | undefined): VelocitySummary {
    const points = daily ?? [];
    let total = 0;
    let failed = 0;
    for (const point of points) {
        total += point.count;
        failed += point.failed;
    }
    const succeeded = Math.max(0, total - failed);
    const dailyAvg = points.length > 0 ? Math.round(total / points.length) : 0;
    const failureRatePct = total > 0 ? (failed / total) * 100 : 0;
    const last7 = points.slice(-7).reduce((sum, p) => sum + p.count, 0);
    const prior7 = points.slice(-14, -7).reduce((sum, p) => sum + p.count, 0);

    return { total, succeeded, failed, dailyAvg, failureRatePct, last7, prior7 };
}

export interface PipelineSummary {
    total: number;
    ready: number;
    inFlight: number;
    pending: number;
    processing: number;
    failed: number;
    archived: number;
    readyPct: number | null;
}

/** Computes pipeline totals and readiness ratio from CMS status counts. */
export function derivePipelineSummary(counts: StatusCounts | undefined): PipelineSummary | undefined {
    if (!counts) return undefined;
    const pending = counts.PENDING ?? 0;
    const processing = counts.PROCESSING ?? 0;
    const ready = counts.READY ?? 0;
    const failed = counts.FAILED ?? 0;
    const archived = counts.ARCHIVED ?? 0;
    const total = pending + processing + ready + failed + archived;
    const activeTotal = pending + processing + ready + failed;
    const readyPct = activeTotal > 0 ? (ready / activeTotal) * 100 : null;
    return {
        total,
        ready,
        inFlight: pending + processing,
        pending,
        processing,
        failed,
        archived,
        readyPct,
    };
}

export interface DomainSplitSummary {
    newsTotal: number;
    newsReady: number;
    newsFailed: number;
    podsTotal: number;
    podsReady: number;
    podsFailed: number;
    videoTotal: number;
    podcastTotal: number;
    combinedTotal: number;
}

const NEWS_TYPE_KEYS = ['NEWS', 'ARTICLE', 'TWEET', 'COMMENT'] as const;
const PODS_TYPE_KEYS = ['VIDEO', 'PODCAST'] as const;

/** Splits content counts into Wahb's two consumer domains: News and Pods (Video + Podcast). */
export function deriveDomainSplit(
    byType?: Record<string, number>,
    byTypeStatus?: Record<string, Record<string, number>>,
): DomainSplitSummary | undefined {
    if (!byType && !byTypeStatus) return undefined;
    const countType = (key: string) => byType?.[key] ?? 0;
    const countTypeStatus = (keys: readonly string[], status: string) =>
        keys.reduce((sum, key) => sum + (byTypeStatus?.[key]?.[status] ?? 0), 0);

    const newsTotal = NEWS_TYPE_KEYS.reduce((sum, k) => sum + countType(k), 0);
    const videoTotal = countType('VIDEO');
    const podcastTotal = countType('PODCAST');
    const podsTotal = videoTotal + podcastTotal;

    return {
        newsTotal,
        newsReady: countTypeStatus(NEWS_TYPE_KEYS, 'READY'),
        newsFailed: countTypeStatus(NEWS_TYPE_KEYS, 'FAILED'),
        podsTotal,
        podsReady: countTypeStatus(PODS_TYPE_KEYS, 'READY'),
        podsFailed: countTypeStatus(PODS_TYPE_KEYS, 'FAILED'),
        videoTotal,
        podcastTotal,
        combinedTotal: newsTotal + podsTotal,
    };
}

export interface FormatCountBreakdown {
    total: number;
    ready: number;
    inFlight: number;
    failed: number;
    archived: number;
    sharePct: number;
    readyPct: number | null;
}

export interface ContentInventorySummary {
    total: number;
    news: FormatCountBreakdown;
    video: FormatCountBreakdown;
    podcast: FormatCountBreakdown;
    podsTotal: number;
    avgPerSource: number | null;
}

function buildFormatBreakdown(
    keys: readonly string[],
    byType: Record<string, number> | undefined,
    byTypeStatus: Record<string, Record<string, number>> | undefined,
    grandTotal: number,
): FormatCountBreakdown {
    const total = keys.reduce((sum, k) => sum + (byType?.[k] ?? 0), 0);
    const ready = keys.reduce((sum, k) => sum + (byTypeStatus?.[k]?.READY ?? 0), 0);
    const pending = keys.reduce((sum, k) => sum + (byTypeStatus?.[k]?.PENDING ?? 0), 0);
    const processing = keys.reduce((sum, k) => sum + (byTypeStatus?.[k]?.PROCESSING ?? 0), 0);
    const failed = keys.reduce((sum, k) => sum + (byTypeStatus?.[k]?.FAILED ?? 0), 0);
    const archived = keys.reduce((sum, k) => sum + (byTypeStatus?.[k]?.ARCHIVED ?? 0), 0);
    const inFlight = pending + processing;
    const activeTotal = ready + inFlight + failed;
    return {
        total,
        ready,
        inFlight,
        failed,
        archived,
        sharePct: grandTotal > 0 ? (total / grandTotal) * 100 : 0,
        readyPct: activeTotal > 0 ? (ready / activeTotal) * 100 : null,
    };
}

/** Builds per-format content inventory counts, status breakdowns, and library shares. */
export function deriveContentInventory(
    total: number | undefined,
    byType: Record<string, number> | undefined,
    byTypeStatus: Record<string, Record<string, number>> | undefined,
    sourcesTotal?: number,
): ContentInventorySummary | undefined {
    if (total === undefined && !byType && !byTypeStatus) return undefined;
    const computedSum =
        NEWS_TYPE_KEYS.reduce((s, k) => s + (byType?.[k] ?? 0), 0) +
        (byType?.VIDEO ?? 0) +
        (byType?.PODCAST ?? 0);
    const resolvedTotal = total ?? computedSum;
    const news = buildFormatBreakdown(NEWS_TYPE_KEYS, byType, byTypeStatus, resolvedTotal);
    const video = buildFormatBreakdown(['VIDEO'], byType, byTypeStatus, resolvedTotal);
    const podcast = buildFormatBreakdown(['PODCAST'], byType, byTypeStatus, resolvedTotal);
    const avgPerSource =
        typeof sourcesTotal === 'number' && sourcesTotal > 0
            ? Math.round(resolvedTotal / sourcesTotal)
            : null;
    return {
        total: resolvedTotal,
        news,
        video,
        podcast,
        podsTotal: video.total + podcast.total,
        avgPerSource,
    };
}

// --- Trend series -----------------------------------------------------------
// All builders emit ContentDailyPoint[] because the shared Sparkline consumes
// that shape and reads only `.count`. `day` is an opaque label — ISO strings
// sort lexicographically, so no Date parsing.

const byStartedAtAsc = (a: { started_at: string }, b: { started_at: string }) =>
    a.started_at.localeCompare(b.started_at);

/** Worst consumer score per completed Feed Integrity run, oldest → newest. */
export function feedScoreSeries(runs: FeedIntegrityRun[] | undefined, cap = 12): ContentDailyPoint[] {
    return (runs ?? [])
        .filter(
            (run) =>
                (run.status === 'completed' || run.status === 'partial') &&
                run.feed_results &&
                Object.values(run.feed_results).some((f) => typeof f.consumer_score === 'number'),
        )
        .sort(byStartedAtAsc)
        .slice(-cap)
        .map((run) => ({
            day: run.started_at,
            count: Math.round(Math.min(...Object.values(run.feed_results!).map((f) => f.consumer_score).filter((score): score is number => typeof score === 'number'))),
            failed: 0,
        }));
}

/** Percent of surfaces healthy per completed Experience run, oldest → newest. */
export function ruxHealthSeries(runs: ExperienceRun[] | undefined, cap = 12): ContentDailyPoint[] {
    return (runs ?? [])
        .filter(
            (run) =>
                (run.status === 'completed' || run.status === 'partial') &&
                run.surface_verdicts &&
                Object.keys(run.surface_verdicts).length > 0,
        )
        .sort(byStartedAtAsc)
        .slice(-cap)
        .map((run) => {
            const verdicts = Object.values(run.surface_verdicts!);
            const healthy = verdicts.filter((s) => s.verdict === 'healthy').length;
            return { day: run.started_at, count: Math.round((healthy / verdicts.length) * 100), failed: 0 };
        });
}

/** Daily AI spend summed across rollup rows (multiple rows per day per model/provider). */
export function spendDailySeries(rollups: AISpendRollup[] | undefined, days = 14): ContentDailyPoint[] {
    const byDay = new Map<string, number>();
    for (const rollup of rollups ?? []) {
        byDay.set(rollup.day, (byDay.get(rollup.day) ?? 0) + rollup.cost_usd);
    }
    return [...byDay.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-days)
        .map(([day, cost]) => ({ day, count: Math.round(cost * 100) / 100, failed: 0 }));
}
