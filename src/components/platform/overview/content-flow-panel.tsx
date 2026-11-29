'use client';

import Link from '@/lib/console-link';
import {
    ArrowUpRight,
    Database,
    Eye,
    HardDrive,
    Heart,
    Share2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatBytes } from '@/hooks/use-storage';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/utils/format';
import type {
    ContentDailyPoint,
    ContentEngagement,
    ContentSourceStat,
} from '@/types/platform/content';
import type { StatusCounts } from '@/types/platform/pipeline';
import type { StorageHealth } from '@/types/platform/storage';
import { label, tone } from './overview-logic';

export interface ContentFlowPanelProps {
    counts?: StatusCounts;
    countsLoading: boolean;
    sourcesTotal?: number;
    sourcesLoading: boolean;
    storage?: StorageHealth;
    storageLoading: boolean;
    /** Optional daily-ingestion trend (kept for prop compatibility). */
    daily?: ContentDailyPoint[];
    /** Engagement aggregates (likes, views, shares). */
    engagement?: ContentEngagement;
    /** Top producing sources from content stats. */
    topSources?: ContentSourceStat[];
    contentStatsLoading?: boolean;
}

export function ContentFlowPanel({
    sourcesTotal,
    sourcesLoading,
    storage,
    storageLoading,
    engagement,
    topSources,
    contentStatsLoading = false,
}: ContentFlowPanelProps) {
    const proof = storage?.proof;
    const utilization = proof ? Math.min(100, Math.max(0, proof.utilization_pct)) : 0;
    const storageTone = tone(storage?.state);
    const barColor =
        storageTone === 'destructive'
            ? 'bg-destructive'
            : storageTone === 'warning'
                ? 'bg-warning'
                : 'bg-success';

    const leadingSources = (topSources ?? []).slice(0, 5);
    const maxSourceCount = Math.max(1, ...leadingSources.map((s) => s.count));

    const hasEngagement =
        Boolean(engagement) &&
        ((engagement!.views ?? 0) > 0 || (engagement!.likes ?? 0) > 0 || (engagement!.shares ?? 0) > 0);

    return (
        <Card className="flex flex-col overflow-hidden rounded-xl">
            <CardHeader className="pb-3">
                <p className="brand-overline text-muted-foreground">Capacity &amp; Supply</p>
                <CardTitle className="mt-0.5 text-lg">Storage &amp; top sources</CardTitle>
                <CardDescription className="mt-1">
                    Object storage headroom, leading content producers, and reach.
                </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-5">
                {/* 1. Object Storage Capacity Gauge */}
                <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                        <Link
                            href="/platform/storage"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground hover:underline"
                        >
                            <HardDrive className="size-3.5" />
                            Object storage
                        </Link>
                        {storageLoading && !storage ? (
                            <Skeleton className="h-5 w-20" />
                        ) : proof ? (
                            <span className="flex items-center gap-2">
                                <Badge variant={storageTone} className="capitalize">
                                    {label(storage?.state)}
                                </Badge>
                                <span className="text-base font-semibold tabular-nums">
                                    {proof.utilization_pct.toFixed(0)}%
                                </span>
                            </span>
                        ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                        )}
                    </div>

                    {storageLoading && !storage ? (
                        <Skeleton className="h-2.5 w-full rounded-full" />
                    ) : proof ? (
                        <>
                            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                                <div
                                    data-testid="storage-utilization-bar"
                                    className={cn('h-full rounded-full transition-all', barColor)}
                                    style={{ width: `${utilization}%` }}
                                />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                                <span>
                                    <strong className="font-medium text-foreground">
                                        {formatBytes(proof.used_bytes)}
                                    </strong>{' '}
                                    of {formatBytes(proof.quota_bytes)}
                                </span>
                                <Link
                                    href="/platform/storage"
                                    className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                                >
                                    Manage
                                    <ArrowUpRight className="size-3" />
                                </Link>
                            </div>
                            {(proof.protected_count > 0 || proof.candidate_count > 0 || proof.cold_enabled) ? (
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 pt-2 text-[11px] text-muted-foreground tabular-nums">
                                    {proof.protected_count > 0 ? (
                                        <span>{formatNumber(proof.protected_count)} protected</span>
                                    ) : null}
                                    {proof.candidate_count > 0 ? (
                                        <span>{formatNumber(proof.candidate_count)} reclaimable</span>
                                    ) : null}
                                    {proof.cold_enabled ? <span>Cold tier active</span> : null}
                                </div>
                            ) : null}
                        </>
                    ) : (
                        <p className="text-xs text-muted-foreground">Storage telemetry unavailable.</p>
                    )}
                </div>

                {/* 2. Top Producing Sources Leaderboard */}
                <div className="flex-1 space-y-2.5 border-t pt-4">
                    <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            <Database className="size-3.5" />
                            Top sources by volume
                        </span>
                        <Link
                            href="/platform/sources"
                            className="text-xs font-medium text-primary underline-offset-4 hover:underline tabular-nums"
                        >
                            {sourcesLoading && sourcesTotal === undefined
                                ? 'Sources'
                                : sourcesTotal !== undefined
                                    ? `All ${formatNumber(sourcesTotal)}`
                                    : 'All sources'}
                        </Link>
                    </div>

                    {contentStatsLoading && leadingSources.length === 0 ? (
                        <div className="space-y-2.5">
                            {Array.from({ length: 4 }).map((_, idx) => (
                                <Skeleton key={idx} className="h-9 w-full rounded-md" />
                            ))}
                        </div>
                    ) : leadingSources.length > 0 ? (
                        <div className="space-y-2.5">
                            {leadingSources.map((source) => {
                                const widthPct = Math.max(4, (source.count / maxSourceCount) * 100);
                                const readyPct =
                                    source.count > 0 ? Math.round((source.ready / source.count) * 100) : 0;
                                return (
                                    <Link
                                        key={source.source_name}
                                        href={`/platform/content?source_name=${encodeURIComponent(source.source_name)}`}
                                        className="group block space-y-1 rounded-md px-1.5 py-1 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <span
                                                dir="auto"
                                                className="min-w-0 truncate font-medium text-foreground group-hover:underline"
                                            >
                                                {source.source_name}
                                            </span>
                                            <div className="flex shrink-0 items-center gap-2 tabular-nums">
                                                {source.failed > 0 ? (
                                                    <span className="text-[11px] font-medium text-destructive">
                                                        {source.failed} err
                                                    </span>
                                                ) : (
                                                    <span className="text-[11px] text-muted-foreground">
                                                        {readyPct}% ok
                                                    </span>
                                                )}
                                                <span className="font-mono font-semibold text-foreground">
                                                    {formatNumber(source.count)}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                            <div
                                                className="h-full rounded-full bg-primary/70 transition-all group-hover:bg-primary"
                                                style={{ width: `${widthPct}%` }}
                                            />
                                        </div>
                                    </Link>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="rounded-md border border-dashed py-5 text-center text-xs text-muted-foreground">
                            —
                        </p>
                    )}
                </div>

                {/* 3. Consumer Engagement (shown when non-zero) */}
                {hasEngagement ? (
                    <div className="space-y-2 border-t pt-4">
                        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Consumer engagement
                        </span>
                        <div className="grid grid-cols-3 gap-2">
                            <EngagementTile icon={Eye} label="Views" value={engagement!.views} />
                            <EngagementTile icon={Heart} label="Likes" value={engagement!.likes} />
                            <EngagementTile icon={Share2} label="Shares" value={engagement!.shares} />
                        </div>
                    </div>
                ) : null}
            </CardContent>
        </Card>
    );
}

function EngagementTile({
    icon: Icon,
    label: tileLabel,
    value,
}: {
    icon: typeof Eye;
    label: string;
    value: number;
}) {
    return (
        <div className="rounded-lg border bg-muted/20 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                <Icon className="size-3 shrink-0" />
                {tileLabel}
            </div>
            <p className="mt-1 truncate text-sm font-semibold tabular-nums text-foreground">
                {formatNumber(value)}
            </p>
        </div>
    );
}
