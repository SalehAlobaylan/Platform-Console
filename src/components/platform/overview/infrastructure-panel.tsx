'use client';

import { useMemo, useState } from 'react';
import Link from '@/lib/console-link';
import {
    AlertTriangle,
    ArrowUpRight,
    Bot,
    CheckCircle2,
    Cpu,
    HeartPulse,
    Hourglass,
    Layers,
    Server,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { OpsBadge, OpsTime, opsLabel } from '@/components/platform/operations/presentation';
import { QueueRow } from '@/components/platform/aggregation/queue-row';
import {
    WAITING_WARN,
    healthTone,
    queueRollup,
    relativeSince,
} from '@/components/platform/aggregation/aggregation-logic';
import type { OpsFleetStatus } from '@/lib/api/cms/operations';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/utils/format';
import type { AggregationSummary } from '@/types/platform/aggregation';
import type { ServiceHealth, SystemHealthSnapshot } from '@/types/platform/system-health';
import { label, tone } from './overview-logic';

type RuntimeTab = 'services' | 'fleet' | 'queues';

interface OverviewInfrastructurePanelProps {
    systemHealth?: SystemHealthSnapshot;
    systemHealthLoading: boolean;
    systemHealthError?: boolean;
    fleet?: OpsFleetStatus[];
    fleetLoading: boolean;
    fleetFresh: boolean;
    showQueues?: boolean;
    aggregation?: AggregationSummary;
    aggregationLoading?: boolean;
    aggregationError?: boolean;
}

const FLEET_PRIORITY: Record<string, number> = {
    run_stuck: 0,
    stalled: 1,
    errored: 2,
    attention: 3,
    unknown: 4,
    unconfigured: 5,
    paused: 6,
    running: 7,
    idle: 8,
    disabled: 9,
};

const SERVICE_STATUS_DOT: Record<string, string> = {
    healthy: 'bg-success',
    degraded: 'bg-warning',
    unhealthy: 'bg-destructive',
    unknown: 'bg-muted-foreground/50',
};

export function OverviewInfrastructurePanel({
    systemHealth,
    systemHealthLoading,
    systemHealthError,
    fleet,
    fleetLoading,
    fleetFresh,
    showQueues = false,
    aggregation,
    aggregationLoading = false,
    aggregationError = false,
}: OverviewInfrastructurePanelProps) {
    const [tab, setTab] = useState<RuntimeTab>('services');
    const [fleetFilter, setFleetFilter] = useState<'all' | 'attention'>('all');

    const activeTab: RuntimeTab = tab === 'queues' && !showQueues ? 'services' : tab;
    const services = systemHealth?.services ?? [];
    const activeIssues = systemHealth?.issues ?? [];
    const rollup = useMemo(() => queueRollup(aggregation), [aggregation]);

    const sortedFleet = useMemo(() => {
        const list = [...(fleet ?? [])];
        const filtered =
            fleetFilter === 'attention'
                ? list.filter(
                    (row) =>
                        ['run_stuck', 'stalled', 'errored', 'attention', 'paused', 'unknown'].includes(row.state) ||
                        (row.open_attention_count ?? 0) > 0,
                )
                : list;
        return filtered.sort(
            (a, b) =>
                (FLEET_PRIORITY[a.state] ?? 99) - (FLEET_PRIORITY[b.state] ?? 99) ||
                a.member_label.localeCompare(b.member_label),
        );
    }, [fleet, fleetFilter]);

    const unhealthyServices = services.filter((s) => s.status !== 'healthy').length;
    const attentionLanes = (fleet ?? []).filter(
        (row) =>
            ['run_stuck', 'stalled', 'errored', 'attention', 'paused', 'unknown'].includes(row.state) ||
            (row.open_attention_count ?? 0) > 0,
    ).length;

    return (
        <Card className="flex flex-col overflow-hidden rounded-xl">
            <CardHeader className="flex flex-col gap-3 space-y-0 pb-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <p className="brand-overline text-muted-foreground">Live Runtime</p>
                    <CardTitle className="mt-0.5 text-lg">Services, autopilots &amp; workers</CardTitle>
                    <CardDescription className="mt-1">
                        Microservice probes, registered automation lanes{showQueues ? ', and queue throughput' : ''}.
                    </CardDescription>
                </div>

                <div
                    role="tablist"
                    aria-label="Runtime status views"
                    className="inline-flex h-9 shrink-0 items-center rounded-md border bg-muted/40 p-0.5"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'services'}
                        onClick={() => setTab('services')}
                        className={cn(
                            'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            activeTab === 'services'
                                ? 'bg-background text-foreground shadow-sm'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <Server className="size-3.5" />
                        Services
                        {services.length > 0 ? (
                            <span
                                className={cn(
                                    'rounded-full px-1.5 py-0 text-[10px] tabular-nums',
                                    unhealthyServices > 0
                                        ? 'bg-destructive/15 text-destructive'
                                        : 'bg-muted text-muted-foreground',
                                )}
                            >
                                {services.length}
                            </span>
                        ) : null}
                    </button>

                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'fleet'}
                        onClick={() => setTab('fleet')}
                        className={cn(
                            'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            activeTab === 'fleet'
                                ? 'bg-background text-foreground shadow-sm'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <Bot className="size-3.5" />
                        Autopilots
                        {fleet?.length ? (
                            <span
                                className={cn(
                                    'rounded-full px-1.5 py-0 text-[10px] tabular-nums',
                                    attentionLanes > 0
                                        ? 'bg-warning/20 text-amber-700 dark:text-amber-400'
                                        : 'bg-muted text-muted-foreground',
                                )}
                            >
                                {fleet.length}
                            </span>
                        ) : null}
                    </button>

                    {showQueues ? (
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'queues'}
                            onClick={() => setTab('queues')}
                            className={cn(
                                'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                activeTab === 'queues'
                                    ? 'bg-background text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <Layers className="size-3.5" />
                            Queues
                            {aggregation ? (
                                <span
                                    className={cn(
                                        'rounded-full px-1.5 py-0 text-[10px] tabular-nums',
                                        rollup.attention > 0 || aggregation.totalFailed > 0
                                            ? 'bg-warning/20 text-amber-700 dark:text-amber-400'
                                            : 'bg-muted text-muted-foreground',
                                    )}
                                >
                                    {rollup.total}
                                </span>
                            ) : null}
                        </button>
                    ) : null}
                </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-4">
                {activeTab === 'services' ? (
                    <div role="tabpanel" aria-label="Services" className="space-y-3">
                        {activeIssues.length > 0 ? (
                            <div className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
                                <div className="flex items-center gap-1.5 font-medium text-foreground">
                                    <AlertTriangle className="size-3.5 text-warning" />
                                    {activeIssues.length} active service{' '}
                                    {activeIssues.length === 1 ? 'finding' : 'findings'}
                                </div>
                                <p className="mt-0.5 line-clamp-2 text-muted-foreground">
                                    {activeIssues[0].message}
                                </p>
                            </div>
                        ) : null}

                        {systemHealthLoading && !systemHealth ? (
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {Array.from({ length: 6 }).map((_, idx) => (
                                    <Skeleton key={idx} className="h-[62px] w-full rounded-lg" />
                                ))}
                            </div>
                        ) : systemHealthError && !systemHealth ? (
                            <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                                Service health probes are currently unavailable.
                            </div>
                        ) : services.length === 0 ? (
                            <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                                No service probes reported.
                            </div>
                        ) : (
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {services.map((service) => (
                                    <ServiceTile key={service.name} service={service} />
                                ))}
                            </div>
                        )}

                        <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                                <HeartPulse className="size-3.5" />
                                {systemHealth?.durationMs
                                    ? `Probe cycle ${systemHealth.durationMs}ms`
                                    : 'Concurrent service probe'}
                            </span>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 gap-1 px-2 text-xs"
                                render={
                                    <Link href="/platform/system-health">
                                        System Health
                                        <ArrowUpRight className="size-3.5" />
                                    </Link>
                                }
                            />
                        </div>
                    </div>
                ) : activeTab === 'fleet' ? (
                    <div role="tabpanel" aria-label="Autopilots" className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => setFleetFilter('all')}
                                    className={cn(
                                        'h-7 rounded-md px-2.5 text-xs font-medium transition-colors',
                                        fleetFilter === 'all'
                                            ? 'bg-muted text-foreground'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    All lanes ({fleet?.length ?? 0})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setFleetFilter('attention')}
                                    className={cn(
                                        'h-7 rounded-md px-2.5 text-xs font-medium transition-colors',
                                        fleetFilter === 'attention'
                                            ? 'bg-muted text-foreground'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    Attention / paused ({attentionLanes})
                                </button>
                            </div>
                            <Link
                                href="/platform/operations"
                                className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                            >
                                Fleet controls
                            </Link>
                        </div>

                        {fleetLoading && !fleet ? (
                            <div className="space-y-2">
                                {Array.from({ length: 4 }).map((_, idx) => (
                                    <Skeleton key={idx} className="h-12 w-full rounded-lg" />
                                ))}
                            </div>
                        ) : sortedFleet.length === 0 ? (
                            <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                                <CheckCircle2 className="size-5 text-success" />
                                {fleetFilter === 'attention'
                                    ? 'All autopilot lanes are clear.'
                                    : 'No autopilot lanes reported.'}
                            </div>
                        ) : (
                            <div className="divide-y divide-border rounded-lg border">
                                {sortedFleet.slice(0, 6).map((row) => (
                                    <Link
                                        key={`${row.member_key}:${row.lane_key}:${row.tenant_id ?? ''}`}
                                        href={row.cockpit_path}
                                        className="flex items-center justify-between gap-3 px-3 py-2.5 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                                    >
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-foreground">
                                                {row.member_label}{' '}
                                                <span className="font-normal text-muted-foreground">
                                                    · {row.lane_label}
                                                </span>
                                            </p>
                                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                                {row.mode ? `${opsLabel(row.mode)} · ` : ''}
                                                {row.last_run_at ? (
                                                    <>
                                                        Last run <OpsTime value={row.last_run_at} locale="en" />
                                                    </>
                                                ) : (
                                                    'No run recorded'
                                                )}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-2">
                                            {(row.open_attention_count ?? 0) > 0 ? (
                                                <Badge variant="outline" className="tabular-nums">
                                                    {row.open_attention_count} open
                                                </Badge>
                                            ) : null}
                                            <OpsBadge value={fleetFresh ? row.state : 'unknown'} />
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}

                        {sortedFleet.length > 6 ? (
                            <p className="text-end text-xs text-muted-foreground">
                                Showing 6 of {sortedFleet.length} lanes ·{' '}
                                <Link href="/platform/operations" className="font-medium text-foreground hover:underline">
                                    View all
                                </Link>
                            </p>
                        ) : null}
                    </div>
                ) : (
                    <div role="tabpanel" aria-label="Queues" className="space-y-3">
                        {aggregationLoading && !aggregation ? (
                            <div className="space-y-2.5">
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                    {Array.from({ length: 4 }).map((_, idx) => (
                                        <Skeleton key={idx} className="h-14 w-full rounded-lg" />
                                    ))}
                                </div>
                                <Skeleton className="h-20 w-full rounded-lg" />
                            </div>
                        ) : aggregationError && !aggregation ? (
                            <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                                Aggregation queue telemetry is currently unavailable.
                            </div>
                        ) : aggregation ? (
                            <>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                    <QueueMetric
                                        label="Processed"
                                        value={aggregation.totalProcessed}
                                        icon={CheckCircle2}
                                        toneClass="text-emerald-600 dark:text-emerald-400"
                                    />
                                    <QueueMetric
                                        label="Waiting"
                                        value={aggregation.waitingJobs}
                                        icon={Hourglass}
                                        toneClass={
                                            aggregation.waitingJobs >= WAITING_WARN
                                                ? 'text-amber-600 dark:text-amber-400'
                                                : 'text-foreground'
                                        }
                                    />
                                    <QueueMetric
                                        label="Active workers"
                                        value={aggregation.activeWorkers}
                                        icon={Cpu}
                                        toneClass="text-info"
                                    />
                                    <QueueMetric
                                        label="Failed"
                                        value={aggregation.totalFailed}
                                        icon={AlertTriangle}
                                        toneClass={
                                            aggregation.totalFailed > 0 ? 'text-destructive' : 'text-foreground'
                                        }
                                    />
                                </div>

                                {aggregation.queues.length > 0 ? (
                                    <div className="grid gap-2 lg:grid-cols-2">
                                        {aggregation.queues.map((queue) => (
                                            <QueueRow key={queue.queue} queue={queue} />
                                        ))}
                                    </div>
                                ) : (
                                    <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
                                        No queues reported.
                                    </p>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
                                    <span className="flex items-center gap-2">
                                        <Badge variant={healthTone(aggregation.health.status)} className="capitalize">
                                            {aggregation.health.status}
                                        </Badge>
                                        <span>
                                            Updated {relativeSince(aggregation.health.timestamp)}
                                            {rollup.attention > 0
                                                ? ` · ${rollup.attention} need attention`
                                                : ' · all clear'}
                                        </span>
                                    </span>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 gap-1 px-2 text-xs"
                                        render={
                                            <Link href="/platform/system-health?tab=processing">
                                                Workers &amp; manual triggers
                                                <ArrowUpRight className="size-3.5" />
                                            </Link>
                                        }
                                    />
                                </div>
                            </>
                        ) : (
                            <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                                No aggregation queue summary available.
                            </div>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function ServiceTile({ service }: { service: ServiceHealth }) {
    const failedDeps = (service.deps ?? []).filter((d) => d.status !== 'healthy');
    return (
        <Link
            href={`/platform/system-health?service=${encodeURIComponent(service.name)}`}
            className={cn(
                'group flex items-center justify-between gap-3 rounded-lg border bg-background/60 px-3 py-2.5 transition-colors hover:border-primary/35 hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                service.status === 'unhealthy' && 'border-destructive/40',
                service.status === 'degraded' && 'border-warning/40',
            )}
        >
            <div className="flex min-w-0 items-center gap-2.5">
                <span
                    className={cn(
                        'size-2 shrink-0 rounded-full',
                        SERVICE_STATUS_DOT[service.status] ?? 'bg-muted-foreground/50',
                    )}
                />
                <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{service.displayName}</p>
                    <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                        {failedDeps.length > 0
                            ? `${failedDeps.map((d) => d.name).join(', ')} degraded`
                            : service.worker
                                ? service.worker.alive
                                    ? `Worker alive · ${service.worker.ongoing} active`
                                    : 'Worker not alive'
                                : (service.deps?.length ?? 0) > 0
                                    ? `${service.deps.length} deps healthy`
                                    : service.rawError
                                        ? 'Probe failed'
                                        : 'Ready'}
                    </p>
                </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1">
                <Badge variant={tone(service.status)} className="px-2 py-0 text-[10px] capitalize">
                    {label(service.status)}
                </Badge>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                    <Cpu className="size-3 opacity-60" />
                    {typeof service.latencyMs === 'number' ? `${service.latencyMs}ms` : '—'}
                </span>
            </div>
        </Link>
    );
}

function QueueMetric({
    label: metricLabel,
    value,
    icon: Icon,
    toneClass,
}: {
    label: string;
    value: number;
    icon: typeof Cpu;
    toneClass: string;
}) {
    return (
        <div className="rounded-lg border bg-muted/20 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Icon className="size-3.5 shrink-0" />
                <span className="truncate">{metricLabel}</span>
            </div>
            <p className={cn('mt-1 text-lg font-semibold tabular-nums', toneClass)}>
                {formatNumber(value)}
            </p>
        </div>
    );
}
