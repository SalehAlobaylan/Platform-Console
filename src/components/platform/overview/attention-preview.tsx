'use client';

import { useMemo, useState } from 'react';
import Link from '@/lib/console-link';
import {
    AlertTriangle,
    ArrowRight,
    CheckCircle2,
    ChevronRight,
    RefreshCw,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { OpsBadge, opsSnapshotFresh, OpsTime } from '@/components/platform/operations/presentation';
import type { OpsAttentionItem, OpsAttentionPage } from '@/lib/api/cms/operations';
import { cn } from '@/lib/utils';

interface AttentionPreviewProps {
    snapshot?: OpsAttentionPage;
    isLoading: boolean;
    isError: boolean;
    isFetching?: boolean;
    onRetry: () => void;
    /** Optional severity totals from ops status for breakdown badges. */
    severityCounts?: Record<string, number>;
    /** Maximum number of unsnoozed items to preview inline (default 4). */
    maxItems?: number;
}

const SEVERITY_ORDER = ['critical', 'major', 'minor', 'info'];

function formatSystemName(system: string): string {
    return system.replace(/[-_]+/g, ' ');
}

export function AttentionPreview({
    snapshot,
    isLoading,
    isError,
    isFetching,
    onRetry,
    severityCounts,
    maxItems = 4,
}: AttentionPreviewProps) {
    const [severityFilter, setSeverityFilter] = useState<string>('all');

    const unsnoozed = useMemo(
        () => (snapshot?.items ?? []).filter((issue) => !issue.snoozed),
        [snapshot?.items],
    );

    const stale = Boolean(snapshot) && (isError || !opsSnapshotFresh(snapshot?.as_of));
    const partial = snapshot?.complete === false || Boolean(snapshot?.adapter_errors?.length);
    const unavailable = !snapshot && !isLoading;
    const total = !stale && !partial ? snapshot?.total : undefined;
    const canRetry = stale || partial || unavailable;

    const severitiesPresent = useMemo(() => {
        const set = new Set(unsnoozed.map((i) => i.severity));
        return SEVERITY_ORDER.filter((sev) => set.has(sev));
    }, [unsnoozed]);

    const activeFilter =
        severityFilter !== 'all' && severitiesPresent.includes(severityFilter) ? severityFilter : 'all';

    const visibleItems = useMemo(() => {
        const filtered =
            activeFilter === 'all'
                ? unsnoozed
                : unsnoozed.filter((item) => item.severity === activeFilter);
        return filtered.slice(0, maxItems);
    }, [unsnoozed, activeFilter, maxItems]);

    const hasIssues = unsnoozed.length > 0;
    const isAllClear = !hasIssues && !canRetry && !isLoading && total === 0;

    // Compact calm banner when healthy & all clear — keeps analytics high on screen.
    if (isAllClear) {
        return (
            <section aria-labelledby="overview-attention-heading">
                <Card className="flex flex-wrap items-center justify-between gap-3 border-success/25 bg-success/[0.04] px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-success/15 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 aria-hidden="true" className="size-4" />
                        </span>
                        <div className="min-w-0">
                            <h2 id="overview-attention-heading" className="sr-only">
                                Needs attention
                            </h2>
                            <p role="status" className="text-sm font-medium text-foreground">
                                Nothing needs attention right now.
                            </p>
                        </div>
                    </div>
                    <Link
                        href="/platform/operations#ops-attention"
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        Open inbox
                        <ArrowRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
                    </Link>
                </Card>
            </section>
        );
    }

    // Compact loading bar before first snapshot arrives.
    if (isLoading && !snapshot) {
        return (
            <section aria-labelledby="overview-attention-heading">
                <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex items-center gap-2.5">
                        <Skeleton className="size-7 rounded-full" />
                        <div className="space-y-1">
                            <h2 id="overview-attention-heading" className="sr-only">
                                Needs attention
                            </h2>
                            <p role="status" className="text-sm text-muted-foreground">
                                Checking attention…
                            </p>
                        </div>
                    </div>
                    <Skeleton className="h-4 w-24" />
                </Card>
            </section>
        );
    }

    const criticalTotal = severityCounts?.critical ?? unsnoozed.filter((i) => i.severity === 'critical').length;
    const majorTotal = severityCounts?.major ?? unsnoozed.filter((i) => i.severity === 'major').length;

    return (
        <section aria-labelledby="overview-attention-heading">
            <Card
                className={cn(
                    'overflow-hidden',
                    hasIssues && criticalTotal > 0
                        ? 'border-destructive/40'
                        : hasIssues
                            ? 'border-warning/40'
                            : '',
                )}
            >
                {/* Header strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-4 py-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <AlertTriangle
                            aria-hidden="true"
                            className={cn(
                                'size-4 shrink-0',
                                hasIssues
                                    ? criticalTotal > 0
                                        ? 'text-destructive'
                                        : 'text-warning'
                                    : 'text-muted-foreground',
                            )}
                        />
                        <h2 id="overview-attention-heading" className="text-sm font-semibold">
                            Needs attention
                        </h2>
                        {total !== undefined && total > 0 ? (
                            <Badge variant="outline" className="tabular-nums">
                                {total.toLocaleString()} open
                            </Badge>
                        ) : null}
                        {!stale && !partial && criticalTotal > 0 ? (
                            <Badge variant="destructive" className="tabular-nums">
                                {criticalTotal} critical
                            </Badge>
                        ) : null}
                        {!stale && !partial && majorTotal > 0 ? (
                            <Badge variant="warning" className="tabular-nums">
                                {majorTotal} major
                            </Badge>
                        ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {severitiesPresent.length > 1 ? (
                            <div role="group" aria-label="Filter attention by severity" className="flex items-center gap-1">
                                {['all', ...severitiesPresent].map((sev) => {
                                    const active = activeFilter === sev;
                                    return (
                                        <button
                                            key={sev}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setSeverityFilter(sev)}
                                            className={cn(
                                                'h-7 rounded-md px-2 text-xs font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                                active
                                                    ? 'bg-foreground text-background'
                                                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                                            )}
                                        >
                                            {sev}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : null}
                        <Link
                            href="/platform/operations#ops-attention"
                            className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            Open inbox
                            <ArrowRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
                        </Link>
                    </div>
                </div>

                {/* Stale / partial / unavailable notice */}
                {canRetry ? (
                    <div
                        className={cn(
                            'flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs',
                            hasIssues ? 'border-b bg-warning/10 text-foreground' : 'bg-muted/20 text-muted-foreground',
                        )}
                    >
                        <p role="status" className="flex flex-wrap items-center gap-x-1.5">
                            <span>
                                {stale
                                    ? 'Stale attention snapshot'
                                    : partial
                                        ? 'Some systems did not report'
                                        : 'Attention inbox unavailable'}
                            </span>
                            {stale && snapshot?.as_of ? (
                                <>
                                    <span aria-hidden="true">·</span>
                                    <OpsTime value={snapshot.as_of} locale="en" />
                                </>
                            ) : null}
                        </p>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isFetching}
                            onClick={onRetry}
                            className="h-7 gap-1.5 px-2.5 text-xs"
                        >
                            <RefreshCw className={cn('size-3', isFetching && 'animate-spin')} />
                            {isFetching ? 'Checking…' : 'Retry'}
                        </Button>
                    </div>
                ) : null}

                {/* Triage issue rows */}
                {visibleItems.length > 0 ? (
                    <div className="divide-y divide-border">
                        {visibleItems.map((issue) => (
                            <AttentionRow key={issue.key} issue={issue} />
                        ))}
                    </div>
                ) : !canRetry ? (
                    <div className="px-4 py-3">
                        <p role="status" className="text-sm text-muted-foreground">
                            See the inbox for issue details.
                        </p>
                    </div>
                ) : null}

                {/* Overflow footer when more issues exist than previewed */}
                {total !== undefined && total > visibleItems.length && visibleItems.length > 0 ? (
                    <div className="flex items-center justify-between border-t bg-muted/15 px-4 py-2 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                            Showing top {visibleItems.length} of {total.toLocaleString()} open items
                        </span>
                        <Link
                            href="/platform/operations#ops-attention"
                            className="font-medium text-foreground underline-offset-4 hover:underline"
                        >
                            View full queue
                        </Link>
                    </div>
                ) : null}
            </Card>
        </section>
    );
}

function AttentionRow({ issue }: { issue: OpsAttentionItem }) {
    const destination = issue.issue_href ?? issue.href;
    return (
        <div className="group flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/35 sm:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                <div className="shrink-0 pt-0.5 sm:pt-0">
                    <OpsBadge value={issue.severity} />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <Link
                            href={destination}
                            dir="auto"
                            title={issue.title}
                            className="min-w-0 rounded-sm text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <span className="line-clamp-2 break-words sm:line-clamp-1">{issue.title}</span>
                        </Link>
                        <span className="inline-flex shrink-0 items-center rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium capitalize text-muted-foreground">
                            {formatSystemName(issue.system)}
                        </span>
                    </div>
                    {issue.detail ? (
                        <p dir="auto" className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {issue.detail}
                        </p>
                    ) : null}
                </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5 text-xs text-muted-foreground">
                {issue.count > 1 ? (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-foreground">
                        ×{issue.count}
                    </span>
                ) : null}
                <span className="hidden whitespace-nowrap tabular-nums sm:inline">
                    <OpsTime value={issue.first_seen} locale="en" />
                </span>
                <Link
                    href={destination}
                    aria-label={`Inspect ${issue.title}`}
                    className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors group-hover:bg-muted group-hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <ChevronRight className="size-4 rtl:rotate-180" />
                </Link>
            </div>
        </div>
    );
}
