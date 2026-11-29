'use client';

import type { ReactNode } from 'react';
import Link from '@/lib/console-link';
import {
    ArrowUpRight,
    Database,
    FileText,
    Newspaper,
    PauseCircle,
    Radio,
    Video,
    type LucideIcon,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DeltaBadge } from '@/components/platform/content/monitor/delta-badge';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/utils/format';
import type { ContentDailyPoint, ContentSourceStat } from '@/types/platform/content';
import type { StatusCounts } from '@/types/platform/pipeline';
import {
    type FormatCountBreakdown,
    deriveContentInventory,
    derivePipelineSummary,
    deriveVelocitySummary,
} from './overview-logic';

export interface ContentInventorySectionProps {
    total?: number;
    byType?: Record<string, number>;
    byTypeStatus?: Record<string, Record<string, number>>;
    counts?: StatusCounts;
    daily?: ContentDailyPoint[];
    sourcesTotal?: number;
    topSource?: ContentSourceStat;
    loading: boolean;
    sourcesLoading: boolean;
    newsFeedScore?: number | null;
    podsFeedScore?: number | null;
    podsPipelinePaused?: boolean;
}

export function ContentInventorySection({
    total,
    byType,
    byTypeStatus,
    counts,
    daily,
    sourcesTotal,
    topSource,
    loading,
    sourcesLoading,
    newsFeedScore,
    podsFeedScore,
    podsPipelinePaused = false,
}: ContentInventorySectionProps) {
    const inventory = deriveContentInventory(total, byType, byTypeStatus, sourcesTotal);
    const pipeline = derivePipelineSummary(counts);
    const velocity = deriveVelocitySummary(daily);
    const hasDaily = Boolean(daily && daily.length > 0);

    const newsPct = inventory ? inventory.news.sharePct : 0;
    const videoPct = inventory ? inventory.video.sharePct : 0;
    const podcastPct = inventory ? inventory.podcast.sharePct : 0;
    const podsPct = inventory && inventory.total > 0 ? (inventory.podsTotal / inventory.total) * 100 : 0;

    return (
        <section aria-labelledby="overview-inventory-heading" className="space-y-3">
            {/* Section header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h2 id="overview-inventory-heading" className="text-sm font-semibold tracking-tight">
                        Content inventory
                    </h2>
                    {podsPipelinePaused ? (
                        <Link
                            href="/platform/media/sources#pods-pipeline"
                            className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:underline dark:text-amber-300"
                        >
                            <PauseCircle className="size-3" />
                            Pods pipeline paused
                        </Link>
                    ) : null}
                </div>
                <div className="flex items-center gap-3 text-xs">
                    <Link
                        href="/platform/content"
                        className="font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                        Browse content
                    </Link>
                    <Link
                        href="/platform/sources"
                        className="font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                        Manage sources
                    </Link>
                </div>
            </div>

            {/* 5 Hero Content Count Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {/* 1. Total Content */}
                <CountCard
                    href="/platform/content"
                    label="Total Content"
                    icon={FileText}
                    iconClassName="text-primary"
                    iconBgClassName="bg-primary/10"
                    railClassName="bg-primary"
                    value={inventory?.total}
                    loading={loading && !inventory}
                    badge={
                        hasDaily ? (
                            <DeltaBadge
                                current={velocity.last7}
                                previous={velocity.prior7}
                                title="New items last 7d vs prior 7d"
                            />
                        ) : null
                    }
                    bar={
                        pipeline && pipeline.total > 0 ? (
                            <StatusMicroBar
                                total={pipeline.total}
                                ready={pipeline.ready}
                                inFlight={pipeline.inFlight}
                                failed={pipeline.failed}
                                ariaLabel="Total content status breakdown"
                            />
                        ) : null
                    }
                    footer={
                        pipeline ? (
                            <span className="flex flex-wrap items-center gap-x-1.5 tabular-nums">
                                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                    {pipeline.readyPct != null ? `${pipeline.readyPct.toFixed(1)}% ready` : `${formatNumber(pipeline.ready)} ready`}
                                </span>
                                {hasDaily ? (
                                    <span>· +{formatNumber(velocity.last7)} (7d)</span>
                                ) : pipeline.failed > 0 ? (
                                    <span className="text-destructive">· {formatNumber(pipeline.failed)} failed</span>
                                ) : null}
                            </span>
                        ) : (
                            'All ingested items'
                        )
                    }
                />

                {/* 2. News */}
                <CountCard
                    href="/platform/news"
                    label="News"
                    icon={Newspaper}
                    iconClassName="text-news"
                    iconBgClassName="bg-news/10"
                    railClassName="bg-news"
                    value={inventory?.news.total}
                    loading={loading && !inventory}
                    badge={
                        inventory && inventory.total > 0 ? (
                            <SharePill pct={newsPct} score={newsFeedScore} />
                        ) : null
                    }
                    bar={
                        inventory && inventory.news.total > 0 ? (
                            <StatusMicroBar
                                total={inventory.news.total}
                                ready={inventory.news.ready}
                                inFlight={inventory.news.inFlight}
                                failed={inventory.news.failed}
                                ariaLabel="News status breakdown"
                            />
                        ) : null
                    }
                    footer={
                        inventory ? (
                            <FormatFooter breakdown={inventory.news} emptyCopy="Editorial & social" />
                        ) : (
                            'Editorial & social'
                        )
                    }
                />

                {/* 3. Video */}
                <CountCard
                    href="/platform/media?type=VIDEO"
                    label="Video"
                    icon={Video}
                    iconClassName="text-emerald-600 dark:text-emerald-400"
                    iconBgClassName="bg-emerald-500/10"
                    railClassName="bg-emerald-500"
                    value={inventory?.video.total}
                    loading={loading && !inventory}
                    badge={
                        inventory && inventory.total > 0 ? <SharePill pct={videoPct} /> : null
                    }
                    bar={
                        inventory && inventory.video.total > 0 ? (
                            <StatusMicroBar
                                total={inventory.video.total}
                                ready={inventory.video.ready}
                                inFlight={inventory.video.inFlight}
                                failed={inventory.video.failed}
                                ariaLabel="Video status breakdown"
                            />
                        ) : null
                    }
                    footer={
                        inventory ? (
                            <FormatFooter breakdown={inventory.video} emptyCopy="Pods video units" />
                        ) : (
                            'Pods video units'
                        )
                    }
                />

                {/* 4. Podcast */}
                <CountCard
                    href="/platform/media?type=PODCAST"
                    label="Podcast"
                    icon={Radio}
                    iconClassName="text-gold"
                    iconBgClassName="bg-gold/10"
                    railClassName="bg-gold"
                    value={inventory?.podcast.total}
                    loading={loading && !inventory}
                    badge={
                        inventory && inventory.total > 0 ? (
                            <SharePill pct={podcastPct} score={podsFeedScore} />
                        ) : null
                    }
                    bar={
                        inventory && inventory.podcast.total > 0 ? (
                            <StatusMicroBar
                                total={inventory.podcast.total}
                                ready={inventory.podcast.ready}
                                inFlight={inventory.podcast.inFlight}
                                failed={inventory.podcast.failed}
                                ariaLabel="Podcast status breakdown"
                            />
                        ) : null
                    }
                    footer={
                        inventory ? (
                            <FormatFooter breakdown={inventory.podcast} emptyCopy="Pods audio episodes" />
                        ) : (
                            'Pods audio episodes'
                        )
                    }
                />

                {/* 5. Sources */}
                <CountCard
                    href="/platform/sources"
                    label="Sources"
                    icon={Database}
                    iconClassName="text-info"
                    iconBgClassName="bg-info/10"
                    railClassName="bg-info"
                    value={sourcesTotal}
                    loading={sourcesLoading && sourcesTotal === undefined}
                    badge={
                        inventory?.avgPerSource != null ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                                ~{formatNumber(inventory.avgPerSource)}/src
                            </span>
                        ) : null
                    }
                    footer={
                        topSource ? (
                            <span className="truncate tabular-nums" dir="auto" title={`Top source: ${topSource.source_name} (${formatNumber(topSource.count)})`}>
                                Top: <strong className="font-medium text-foreground">{topSource.source_name}</strong> ({formatNumber(topSource.count)})
                            </span>
                        ) : (
                            'Active ingestion feeds'
                        )
                    }
                />
            </div>

            {/* Proportional Library Composition Bar */}
            {inventory && inventory.total > 0 ? (
                <Card className="rounded-xl px-4 py-3">
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span className="font-semibold uppercase tracking-wide text-muted-foreground">
                                Library split
                            </span>
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                                <span className="size-2 rounded-full bg-news" />
                                <strong className="font-medium text-foreground">News</strong>
                                <span className="text-muted-foreground">
                                    {formatNumber(inventory.news.total)} ({newsPct.toFixed(0)}%)
                                </span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                                <span className="size-2 rounded-full bg-emerald-500" />
                                <strong className="font-medium text-foreground">Video</strong>
                                <span className="text-muted-foreground">
                                    {formatNumber(inventory.video.total)} ({videoPct.toFixed(0)}%)
                                </span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                                <span className="size-2 rounded-full bg-gold" />
                                <strong className="font-medium text-foreground">Podcast</strong>
                                <span className="text-muted-foreground">
                                    {formatNumber(inventory.podcast.total)} ({podcastPct.toFixed(0)}%)
                                </span>
                            </span>
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums">
                            Pods combined:{' '}
                            <strong className="font-semibold text-foreground">
                                {formatNumber(inventory.podsTotal)}
                            </strong>{' '}
                            ({podsPct.toFixed(0)}%)
                        </span>
                    </div>

                    <div
                        className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
                        role="img"
                        aria-label="Content library format distribution"
                    >
                        {newsPct > 0 ? (
                            <div
                                data-testid="inventory-bar-news"
                                className="h-full bg-news transition-all"
                                style={{ width: `${newsPct}%` }}
                                title={`News: ${formatNumber(inventory.news.total)} (${newsPct.toFixed(1)}%)`}
                            />
                        ) : null}
                        {videoPct > 0 ? (
                            <div
                                data-testid="inventory-bar-video"
                                className="h-full bg-emerald-500 transition-all"
                                style={{ width: `${videoPct}%` }}
                                title={`Video: ${formatNumber(inventory.video.total)} (${videoPct.toFixed(1)}%)`}
                            />
                        ) : null}
                        {podcastPct > 0 ? (
                            <div
                                data-testid="inventory-bar-podcast"
                                className="h-full bg-gold transition-all"
                                style={{ width: `${podcastPct}%` }}
                                title={`Podcast: ${formatNumber(inventory.podcast.total)} (${podcastPct.toFixed(1)}%)`}
                            />
                        ) : null}
                    </div>
                </Card>
            ) : null}
        </section>
    );
}

interface CountCardProps {
    href: string;
    label: string;
    icon: LucideIcon;
    iconClassName: string;
    iconBgClassName: string;
    railClassName: string;
    value?: number;
    loading: boolean;
    badge?: ReactNode;
    bar?: ReactNode;
    footer: ReactNode;
}

function CountCard({
    href,
    label,
    icon: Icon,
    iconClassName,
    iconBgClassName,
    railClassName,
    value,
    loading,
    badge,
    bar,
    footer,
}: CountCardProps) {
    return (
        <Link
            href={href}
            data-testid={`content-count-${label}`}
            className="group block min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            <Card className="relative flex h-full flex-col overflow-hidden rounded-xl transition-all duration-150 hover:border-primary/40 hover:shadow-md">
                <span className={cn('h-0.5 w-full', railClassName)} aria-hidden="true" />
                <CardContent className="flex flex-1 flex-col justify-between gap-2.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                            <span
                                className={cn(
                                    'flex size-7 shrink-0 items-center justify-center rounded-md',
                                    iconBgClassName,
                                )}
                            >
                                <Icon aria-hidden="true" className={cn('size-4', iconClassName)} />
                            </span>
                            <span className="truncate text-sm font-medium text-muted-foreground">
                                {label}
                            </span>
                        </div>
                        {badge}
                    </div>

                    <div>
                        {loading ? (
                            <Skeleton className="h-9 w-24" />
                        ) : (
                            <p className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
                                {value !== undefined ? formatNumber(value) : '—'}
                            </p>
                        )}
                    </div>

                    <div className="space-y-1.5">
                        {bar}
                        <div className="flex items-center justify-between gap-1.5 text-xs text-muted-foreground">
                            <div className="min-w-0 flex-1 truncate">{footer}</div>
                            <ArrowUpRight
                                aria-hidden="true"
                                className="size-3.5 shrink-0 text-muted-foreground/50 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground"
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>
        </Link>
    );
}

function SharePill({ pct, score }: { pct: number; score?: number | null }) {
    return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
            <span>{pct.toFixed(0)}%</span>
            {typeof score === 'number' ? (
                <span title="Feed Integrity consumer score" className="text-foreground">
                    · {Math.round(score)}
                </span>
            ) : null}
        </span>
    );
}

function StatusMicroBar({
    total,
    ready,
    inFlight,
    failed,
    ariaLabel,
}: {
    total: number;
    ready: number;
    inFlight: number;
    failed: number;
    ariaLabel: string;
}) {
    if (total <= 0) return null;
    const readyW = (ready / total) * 100;
    const inFlightW = (inFlight / total) * 100;
    const failedW = (failed / total) * 100;
    return (
        <div
            className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={ariaLabel}
        >
            {ready > 0 ? <div className="h-full bg-success" style={{ width: `${readyW}%` }} /> : null}
            {inFlight > 0 ? <div className="h-full bg-warning" style={{ width: `${inFlightW}%` }} /> : null}
            {failed > 0 ? <div className="h-full bg-destructive" style={{ width: `${failedW}%` }} /> : null}
        </div>
    );
}

function FormatFooter({ breakdown, emptyCopy }: { breakdown: FormatCountBreakdown; emptyCopy: string }) {
    if (breakdown.total <= 0) return <span>{emptyCopy}</span>;
    return (
        <span className="flex flex-wrap items-center gap-x-1.5 tabular-nums">
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
                {formatNumber(breakdown.ready)} ready
            </span>
            {breakdown.failed > 0 ? (
                <span className="font-medium text-destructive">· {formatNumber(breakdown.failed)} failed</span>
            ) : breakdown.inFlight > 0 ? (
                <span className="text-amber-600 dark:text-amber-400">· {formatNumber(breakdown.inFlight)} queued</span>
            ) : null}
        </span>
    );
}
