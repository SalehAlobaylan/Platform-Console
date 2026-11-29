'use client';

import Link from '@/lib/console-link';
import {
    ArrowUpRight,
    CheckCircle2,
    Eye,
    HelpCircle,
    RefreshCw,
    ShieldAlert,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { OperatorLaunchLink } from '@/components/operator/operator-launch-link';
import { opsSnapshotFresh } from '@/components/platform/operations/presentation';
import type { OpsStatus } from '@/lib/api/cms/operations';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '@/lib/utils/format';
import type { OperatorVisibleContext } from '@/types/platform/operator';
import { type BadgeTone, label, tone } from './overview-logic';

export interface OverviewHeaderProps {
    status?: OpsStatus;
    isLoading: boolean;
    isError?: boolean;
    isRefreshing?: boolean;
    onRefresh?: () => void;
    operatorContext?: OperatorVisibleContext;
}

const RAIL_BY_TONE: Record<BadgeTone, string> = {
    success: 'bg-success',
    warning: 'bg-warning',
    destructive: 'bg-destructive',
    secondary: 'bg-border',
};

const GLOW_BY_TONE: Record<BadgeTone, string> = {
    success: 'radial-gradient(80% 150% at 95% -25%, hsl(var(--success) / 0.08), transparent 58%)',
    warning: 'radial-gradient(80% 150% at 95% -25%, hsl(var(--warning) / 0.10), transparent 58%)',
    destructive: 'radial-gradient(80% 150% at 95% -25%, hsl(var(--destructive) / 0.10), transparent 58%)',
    secondary: 'radial-gradient(80% 150% at 95% -25%, hsl(var(--primary) / 0.05), transparent 58%)',
};

function VerdictIcon({ headlineTone }: { headlineTone: BadgeTone }) {
    if (headlineTone === 'success') return <CheckCircle2 aria-hidden="true" className="me-1 size-3.5" />;
    if (headlineTone === 'destructive') return <ShieldAlert aria-hidden="true" className="me-1 size-3.5" />;
    if (headlineTone === 'warning') return <Eye aria-hidden="true" className="me-1 size-3.5" />;
    return <HelpCircle aria-hidden="true" className="me-1 size-3.5" />;
}

export function OverviewHeader({
    status,
    isLoading,
    isError,
    isRefreshing = false,
    onRefresh,
    operatorContext,
}: OverviewHeaderProps) {
    const fresh = !isError && opsSnapshotFresh(status?.as_of);
    const effectiveHeadline = status ? (fresh ? status.headline : 'unknown') : undefined;
    const headlineTone: BadgeTone = tone(effectiveHeadline);

    return (
        <header
            aria-label="Platform overview summary"
            className="relative overflow-hidden rounded-xl border bg-card shadow-sm"
            style={{ backgroundImage: GLOW_BY_TONE[headlineTone] }}
        >
            <div className={cn('h-0.5 w-full', RAIL_BY_TONE[headlineTone])} aria-hidden="true" />

            <div className="flex flex-col gap-3.5 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <p className="brand-overline text-muted-foreground">Wahb Platform</p>
                        <span
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                                isRefreshing
                                    ? 'border-info/30 bg-info/10 text-info'
                                    : fresh
                                        ? 'border-success/30 bg-success/10 text-emerald-700 dark:text-emerald-400'
                                        : status
                                            ? 'border-warning/30 bg-warning/10 text-amber-700 dark:text-amber-400'
                                            : 'border-border bg-muted/60 text-muted-foreground',
                            )}
                        >
                            <span
                                className={cn(
                                    'size-1.5 rounded-full',
                                    isRefreshing
                                        ? 'animate-pulse bg-info'
                                        : fresh
                                            ? 'bg-success'
                                            : status
                                                ? 'bg-warning'
                                                : 'bg-muted-foreground/50',
                                )}
                            />
                            {isRefreshing
                                ? 'Refreshing'
                                : fresh
                                    ? 'Live'
                                    : status
                                        ? 'Stale snapshot'
                                        : isLoading
                                            ? 'Connecting'
                                            : 'Offline'}
                        </span>
                        {status?.as_of ? (
                            <time
                                dateTime={status.as_of}
                                title={new Date(status.as_of).toLocaleString()}
                                className="text-xs text-muted-foreground tabular-nums"
                            >
                                Updated {formatRelativeTime(status.as_of)}
                            </time>
                        ) : null}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Platform Overview</h1>
                        {isLoading && !status ? (
                            <Skeleton className="h-6 w-24 rounded-full" />
                        ) : status ? (
                            <Badge variant={headlineTone} className="capitalize">
                                <VerdictIcon headlineTone={headlineTone} />
                                {label(effectiveHeadline)}
                            </Badge>
                        ) : null}
                    </div>

                    {isLoading && !status ? (
                        <Skeleton className="mt-2 h-4 w-80 max-w-full" />
                    ) : (
                        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                            {status && !fresh
                                ? 'Live fleet evidence is unavailable or stale. Showing the last successful snapshot.'
                                : status?.summary ?? 'Fleet evidence is unavailable. Use Refresh to retry or open Operations.'}
                        </p>
                    )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {onRefresh ? (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onRefresh}
                            disabled={isRefreshing}
                            aria-label="Refresh overview status"
                            className="gap-1.5"
                        >
                            <RefreshCw className={cn('size-3.5', isRefreshing && 'animate-spin')} />
                            Refresh
                        </Button>
                    ) : null}

                    {operatorContext ? (
                        <OperatorLaunchLink
                            context={operatorContext}
                            intent="investigate"
                            size="sm"
                            variant="outline"
                        >
                            Ask Operator
                        </OperatorLaunchLink>
                    ) : null}

                    <Button
                        size="sm"
                        className="gap-1.5"
                        render={
                            <Link href="/platform/operations">
                                Operations
                                <ArrowUpRight className="size-3.5" />
                            </Link>
                        }
                    />
                </div>
            </div>
        </header>
    );
}
