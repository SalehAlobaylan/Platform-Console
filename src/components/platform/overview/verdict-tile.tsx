'use client';

import type { ReactNode } from 'react';
import Link from '@/lib/console-link';
import { ArrowUpRight, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Sparkline } from '@/components/platform/content/monitor/sparkline';
import { cn } from '@/lib/utils';
import type { ContentDailyPoint } from '@/types/platform/content';
import { label, tone } from './overview-logic';

export interface VerdictTileProps {
    href: string;
    title: string;
    verdict?: string | null;
    detail?: ReactNode;
    loading?: boolean;
    isError?: boolean;
    /** Optional trend rendered as a small sparkline; hidden under 2 points. */
    trend?: ContentDailyPoint[];
    /** Optional CSS color string for the sparkline. */
    trendColor?: string;
    /** Optional icon for the system pillar. */
    icon?: LucideIcon;
    /** Optional Tailwind text color class for the icon. */
    iconClassName?: string;
    /** Optional headline figure (e.g. "6/6", "$14.20", "98"). */
    metric?: string;
    /** Optional compact unit/caption next to the headline figure. */
    metricSub?: string;
    /** Optional slim micro-visualization (progress bar or compact inline indicator). */
    visual?: ReactNode;
}

export function VerdictTile({
    href,
    title,
    verdict,
    detail,
    loading,
    isError,
    trend,
    trendColor,
    icon: Icon,
    iconClassName = 'text-muted-foreground',
    metric,
    metricSub,
    visual,
}: VerdictTileProps) {
    const unavailable = isError || (!loading && verdict == null && detail == null && metric == null);
    const showTrend = !loading && !unavailable && (trend?.length ?? 0) >= 2;
    const verdictTone = unavailable ? 'secondary' : tone(verdict);

    return (
        <Link
            href={href}
            data-testid={`verdict-tile-${title}`}
            className="group block min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            <Card
                className={cn(
                    'flex h-full flex-col overflow-hidden rounded-xl transition-all duration-150 hover:border-primary/40 hover:shadow-sm',
                    !loading && !unavailable && verdictTone === 'destructive' && 'border-destructive/40',
                    !loading && !unavailable && verdictTone === 'warning' && 'border-warning/35',
                )}
            >
                <CardContent className="flex flex-1 flex-col justify-between gap-2.5 p-3.5 sm:p-4">
                    {/* Top row: icon + title + verdict badge */}
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                            {Icon ? <Icon aria-hidden="true" className={cn('size-4 shrink-0', iconClassName)} /> : null}
                            <p className="truncate text-sm font-medium text-foreground">{title}</p>
                        </div>
                        {loading ? (
                            <Skeleton className="h-5 w-14 shrink-0 rounded-full" />
                        ) : (
                            <Badge variant={verdictTone} className="shrink-0 px-2 py-0 text-[11px] capitalize">
                                {unavailable ? 'unavailable' : label(verdict)}
                            </Badge>
                        )}
                    </div>

                    {/* Middle + bottom: focal KPI, optional sparkline/bar, single-line detail */}
                    {loading ? (
                        <div className="space-y-2">
                            <Skeleton className="h-7 w-20" />
                            <Skeleton className="h-3.5 w-full" />
                        </div>
                    ) : unavailable ? (
                        <p className="text-xs text-muted-foreground">Could not load status.</p>
                    ) : (
                        <div className="space-y-2">
                            {metric != null || showTrend ? (
                                <div className="flex items-end justify-between gap-2">
                                    {metric != null ? (
                                        <div className="flex min-w-0 items-baseline gap-1">
                                            <span className="truncate text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                                                {metric}
                                            </span>
                                            {metricSub ? (
                                                <span className="truncate text-xs text-muted-foreground">
                                                    {metricSub}
                                                </span>
                                            ) : null}
                                        </div>
                                    ) : (
                                        <div />
                                    )}
                                    {showTrend ? (
                                        <div data-testid={`verdict-trend-${title}`} className="shrink-0">
                                            <Sparkline
                                                daily={trend!}
                                                color={trendColor}
                                                width={68}
                                                height={22}
                                            />
                                        </div>
                                    ) : null}
                                </div>
                            ) : null}

                            {visual ? <div>{visual}</div> : null}

                            {detail ? (
                                <div className="flex items-center justify-between gap-1.5">
                                    <div className="truncate min-w-0 flex-1 text-xs text-muted-foreground">
                                        {detail}
                                    </div>
                                    <ArrowUpRight
                                        aria-hidden="true"
                                        className="size-3.5 shrink-0 text-muted-foreground/50 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground"
                                    />
                                </div>
                            ) : null}
                        </div>
                    )}
                </CardContent>
            </Card>
        </Link>
    );
}
