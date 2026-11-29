'use client';

import Link from '@/lib/console-link';
import { format, parseISO } from 'date-fns';
import {
    AlertTriangle,
    ArrowUpRight,
    Clock3,
    Layers,
    Timer,
} from 'lucide-react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
    type TooltipProps,
} from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DeltaBadge } from '@/components/platform/content/monitor/delta-badge';
import { cn } from '@/lib/utils';
import { formatNumber, formatRelativeTime } from '@/lib/utils/format';
import type {
    ContentDailyPoint,
    ContentFailureReason,
    ContentFreshness,
} from '@/types/platform/content';
import type { StatusCounts } from '@/types/platform/pipeline';
import { derivePipelineSummary, deriveVelocitySummary } from './overview-logic';

interface VelocityPipelinePanelProps {
    daily?: ContentDailyPoint[];
    rangeDays: number;
    onRangeChange?: (days: number) => void;
    dailyLoading: boolean;
    counts?: StatusCounts;
    countsLoading: boolean;
    freshness?: ContentFreshness;
    failureReasons?: ContentFailureReason[];
}

const RANGES = [7, 30, 90] as const;

export function VelocityPipelinePanel({
    daily,
    rangeDays,
    onRangeChange,
    dailyLoading,
    counts,
    countsLoading,
    freshness,
    failureReasons,
}: VelocityPipelinePanelProps) {
    const velocity = deriveVelocitySummary(daily);
    const pipeline = derivePipelineSummary(counts);
    const chartData = (daily ?? []).map((point) => ({
        label: safeDayLabel(point.day),
        succeeded: Math.max(0, point.count - point.failed),
        failed: point.failed,
        total: point.count,
    }));

    const stages = [
        {
            key: 'READY',
            label: 'Ready',
            value: counts?.READY,
            href: '/platform/content',
            dotClass: 'bg-success',
            barClass: 'bg-success',
            valueClass: 'text-emerald-600 dark:text-emerald-400',
        },
        {
            key: 'PROCESSING',
            label: 'Processing',
            value: counts?.PROCESSING,
            href: '/platform/pipeline',
            dotClass: 'bg-info',
            barClass: 'bg-info',
            valueClass: 'text-info',
        },
        {
            key: 'PENDING',
            label: 'Pending',
            value: counts?.PENDING,
            href: '/platform/pipeline',
            dotClass: 'bg-warning',
            barClass: 'bg-warning',
            valueClass: counts && counts.PENDING > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-foreground',
        },
        {
            key: 'FAILED',
            label: 'Failed',
            value: counts?.FAILED,
            href: '/platform/pipeline',
            dotClass: 'bg-destructive',
            barClass: 'bg-destructive',
            valueClass: counts && counts.FAILED > 0 ? 'text-destructive' : 'text-foreground',
        },
        {
            key: 'ARCHIVED',
            label: 'Archived',
            value: counts?.ARCHIVED,
            href: '/platform/content',
            dotClass: 'bg-muted-foreground/45',
            barClass: 'bg-muted-foreground/35',
            valueClass: 'text-muted-foreground',
        },
    ];

    const topReasons = (failureReasons ?? []).slice(0, 3);
    const hasFreshnessOrFailures =
        Boolean(freshness?.oldest_unprocessed) ||
        (freshness?.stuck_count ?? 0) > 0 ||
        topReasons.length > 0;

    return (
        <Card className="flex flex-col overflow-hidden rounded-xl">
            <CardHeader className="flex flex-col gap-3 space-y-0 pb-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <p className="brand-overline text-muted-foreground">Ingestion &amp; Pipeline</p>
                    <CardTitle className="mt-0.5 text-lg">Content velocity &amp; funnel</CardTitle>
                    <CardDescription className="mt-1">
                        Daily ingestion volume, readiness rate, and live pipeline stages.
                    </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {onRangeChange ? (
                        <div
                            role="group"
                            aria-label="Velocity time range"
                            className="inline-flex h-8 items-center rounded-md border bg-muted/40 p-0.5"
                        >
                            {RANGES.map((days) => {
                                const active = days === rangeDays;
                                return (
                                    <button
                                        key={days}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => onRangeChange(days)}
                                        className={cn(
                                            'h-6 rounded px-2 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                            active
                                                ? 'bg-background text-foreground shadow-sm'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        {days}d
                                    </button>
                                );
                            })}
                        </div>
                    ) : null}
                    <Button
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 px-2.5 text-xs"
                        render={
                            <Link href="/platform/pipeline">
                                Pipeline
                                <ArrowUpRight className="size-3.5" />
                            </Link>
                        }
                    />
                </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-5">
                {/* 4-cell period & readiness KPI strip */}
                <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-4">
                    <div>
                        <div className="flex items-center justify-between gap-1">
                            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                {rangeDays}d ingested
                            </p>
                            {daily ? (
                                <DeltaBadge
                                    current={velocity.last7}
                                    previous={velocity.prior7}
                                    title="Last 7d vs prior 7d"
                                />
                            ) : null}
                        </div>
                        {dailyLoading && !daily ? (
                            <Skeleton className="mt-1 h-6 w-16" />
                        ) : (
                            <p className="mt-0.5 text-lg font-semibold tabular-nums">
                                {formatNumber(velocity.total)}
                            </p>
                        )}
                    </div>

                    <div className="border-s border-border ps-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                            Daily avg
                        </p>
                        {dailyLoading && !daily ? (
                            <Skeleton className="mt-1 h-6 w-14" />
                        ) : (
                            <p className="mt-0.5 text-lg font-semibold tabular-nums">
                                {formatNumber(velocity.dailyAvg)}
                                <span className="ms-1 text-xs font-normal text-muted-foreground">/day</span>
                            </p>
                        )}
                    </div>

                    <div className="sm:border-s sm:border-border sm:ps-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                            Ready rate
                        </p>
                        {countsLoading && !pipeline ? (
                            <Skeleton className="mt-1 h-6 w-14" />
                        ) : (
                            <p className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                {pipeline?.readyPct != null ? `${pipeline.readyPct.toFixed(1)}%` : '—'}
                            </p>
                        )}
                    </div>

                    <div className="border-s border-border ps-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                            Failure rate
                        </p>
                        {dailyLoading && !daily ? (
                            <Skeleton className="mt-1 h-6 w-14" />
                        ) : (
                            <p
                                className={cn(
                                    'mt-0.5 text-lg font-semibold tabular-nums',
                                    velocity.failureRatePct >= 5
                                        ? 'text-destructive'
                                        : velocity.failureRatePct > 0
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-emerald-600 dark:text-emerald-400',
                                )}
                            >
                                {velocity.failureRatePct.toFixed(1)}%
                            </p>
                        )}
                    </div>
                </div>

                {/* Stacked ingestion velocity AreaChart */}
                <div>
                    {dailyLoading && !daily ? (
                        <Skeleton className="h-[220px] w-full rounded-lg" />
                    ) : chartData.length === 0 ? (
                        <div className="flex h-[220px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                            No ingestion velocity data recorded for the last {rangeDays} days.
                        </div>
                    ) : (
                        <div className="h-[220px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="overviewFillSucceeded" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="hsl(var(--gold))" stopOpacity={0.38} />
                                            <stop offset="100%" stopColor="hsl(var(--gold))" stopOpacity={0.03} />
                                        </linearGradient>
                                        <linearGradient id="overviewFillFailed" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="hsl(var(--destructive))" stopOpacity={0.35} />
                                            <stop offset="100%" stopColor="hsl(var(--destructive))" stopOpacity={0.03} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                                    <XAxis
                                        dataKey="label"
                                        tick={{ fontSize: 11 }}
                                        minTickGap={26}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <YAxis
                                        tick={{ fontSize: 11 }}
                                        allowDecimals={false}
                                        width={42}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <Tooltip content={<VelocityTooltip />} />
                                    <Area
                                        type="monotone"
                                        dataKey="succeeded"
                                        name="Succeeded"
                                        stackId="1"
                                        stroke="hsl(var(--gold))"
                                        strokeWidth={2}
                                        fill="url(#overviewFillSucceeded)"
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="failed"
                                        name="Failed"
                                        stackId="1"
                                        stroke="hsl(var(--destructive))"
                                        strokeWidth={1.5}
                                        fill="url(#overviewFillFailed)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>

                {/* Pipeline stage distribution bar + clickable stage tiles */}
                <div className="space-y-3 border-t pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            <Layers className="size-3.5" />
                            Pipeline stage distribution
                        </div>
                        {pipeline ? (
                            <span className="text-xs text-muted-foreground tabular-nums">
                                {formatNumber(pipeline.total)} total · {formatNumber(pipeline.inFlight)} in flight
                            </span>
                        ) : null}
                    </div>

                    {countsLoading && !counts ? (
                        <Skeleton className="h-2.5 w-full rounded-full" />
                    ) : pipeline && pipeline.total > 0 ? (
                        <div
                            className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
                            role="img"
                            aria-label="Pipeline stage distribution bar"
                        >
                            {stages.map((stage) => {
                                const val = stage.value ?? 0;
                                if (val <= 0) return null;
                                const pct = (val / pipeline.total) * 100;
                                return (
                                    <div
                                        key={stage.key}
                                        className={cn('h-full transition-all', stage.barClass)}
                                        style={{ width: `${Math.max(1.5, pct)}%` }}
                                        title={`${stage.label}: ${val.toLocaleString()} (${pct.toFixed(1)}%)`}
                                    />
                                );
                            })}
                        </div>
                    ) : (
                        <div className="h-2.5 w-full rounded-full bg-muted" />
                    )}

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                        {stages.map((stage) => (
                            <Link
                                key={stage.key}
                                href={stage.href}
                                className="rounded-lg border bg-background/60 px-3 py-2 transition-colors hover:border-primary/35 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <div className="flex items-center gap-1.5">
                                    <span className={cn('size-2 shrink-0 rounded-full', stage.dotClass)} />
                                    <span className="truncate text-xs text-muted-foreground">{stage.label}</span>
                                </div>
                                {countsLoading && !counts ? (
                                    <Skeleton className="mt-1.5 h-5 w-12" />
                                ) : (
                                    <p className={cn('mt-1 text-base font-semibold tabular-nums', stage.valueClass)}>
                                        {stage.value !== undefined ? formatNumber(stage.value) : '—'}
                                    </p>
                                )}
                            </Link>
                        ))}
                    </div>

                    {/* Freshness & top failure causes */}
                    {hasFreshnessOrFailures ? (
                        <div className="space-y-2 rounded-lg border bg-muted/20 px-3 py-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                                    {freshness?.oldest_unprocessed ? (
                                        <span className="inline-flex items-center gap-1.5">
                                            <Clock3 className="size-3.5" />
                                            Oldest queued:{' '}
                                            <strong className="font-medium text-foreground">
                                                {formatRelativeTime(freshness.oldest_unprocessed)}
                                            </strong>
                                        </span>
                                    ) : null}
                                    {(freshness?.stuck_count ?? 0) > 0 ? (
                                        <span className="inline-flex items-center gap-1.5">
                                            <Timer className="size-3.5 text-warning" />
                                            <strong className="font-medium tabular-nums text-foreground">
                                                {formatNumber(freshness!.stuck_count)}
                                            </strong>{' '}
                                            stuck &gt; {freshness!.stuck_threshold_hours}h
                                        </span>
                                    ) : null}
                                </div>
                                <Link
                                    href="/platform/content"
                                    className="font-medium text-primary underline-offset-4 hover:underline"
                                >
                                    Content monitor
                                </Link>
                            </div>

                            {topReasons.length > 0 ? (
                                <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
                                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                                        <AlertTriangle className="size-3.5 text-destructive" />
                                        Top failures:
                                    </span>
                                    {topReasons.map((reason) => (
                                        <Badge
                                            key={reason.reason}
                                            variant="outline"
                                            className="max-w-[220px] gap-1 font-normal"
                                            title={`${reason.reason}: ${reason.count}`}
                                        >
                                            <span className="truncate">{reason.reason}</span>
                                            <span className="font-mono text-[10px] tabular-nums text-destructive">
                                                ({reason.count})
                                            </span>
                                        </Badge>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            </CardContent>
        </Card>
    );
}

function safeDayLabel(day: string): string {
    try {
        return format(parseISO(day), 'MMM d');
    } catch {
        return day;
    }
}

function VelocityTooltip({ active, payload, label }: TooltipProps<number, string>) {
    if (!active || !payload?.length) return null;
    const total = payload.reduce((sum, entry) => sum + (Number(entry.value) || 0), 0);
    return (
        <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
            <div className="mb-1 font-medium text-popover-foreground">{label}</div>
            {payload.map((entry) => (
                <div key={entry.name} className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                        <span className="size-2 rounded-full" style={{ backgroundColor: entry.color }} />
                        {entry.name}
                    </span>
                    <span className="font-mono tabular-nums text-popover-foreground">
                        {formatNumber(Number(entry.value) || 0)}
                    </span>
                </div>
            ))}
            <div className="mt-1 flex items-center justify-between gap-4 border-t pt-1 font-medium text-popover-foreground">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatNumber(total)}</span>
            </div>
        </div>
    );
}
