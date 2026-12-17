'use client';

import { useState } from 'react';
import Link from '@/lib/console-link';
import {
    Activity,
    ChevronDown,
    ChevronUp,
    ExternalLink,
    Gauge,
    Loader2,
    RefreshCw,
    Sparkles,
    Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
    usePullingEnvironment,
    useReconcilePullingBudget,
} from '@/hooks/use-pulling-environment';
import { PullOriginBadge } from './pull-origin-badge';
import type { PullingEnvironmentResponse, PullingRouteInfo } from '@/types/platform/source';

interface PullingEnvironmentBarProps {
    category?: 'news' | 'media' | 'all';
    /** Optional pre-fetched environment data (avoids duplicate fetch if parent already loaded it). */
    data?: PullingEnvironmentResponse;
    /** Hide the Configure link when already inside the Pulling & Monid control tab. */
    hideConfigureLink?: boolean;
    className?: string;
}

function matchesCategory(route: PullingRouteInfo, category: 'news' | 'media' | 'all'): boolean {
    if (category === 'all') return true;
    if (route.category === 'dual') return true;
    return route.category === category;
}

export function PullingEnvironmentBar({
    category = 'all',
    data: externalData,
    hideConfigureLink = false,
    className,
}: PullingEnvironmentBarProps) {
    const query = usePullingEnvironment();
    const reconcile = useReconcilePullingBudget();
    const [expanded, setExpanded] = useState(false);

    const env = externalData ?? query.data;
    if (!env) {
        if (query.isLoading) {
            return (
                <div className={cn('rounded-lg border bg-muted/20 px-4 py-3 text-xs text-muted-foreground', className)}>
                    Checking pulling environment and rolling budget…
                </div>
            );
        }
        return null;
    }

    const routes = (env.routes ?? []).filter((r) => matchesCategory(r, category));
    const budget = env.budget;
    const utilPct = Math.min(100, Math.round(budget.utilization_pct || 0));
    const budgetHigh = utilPct >= 75 || budget.stale_count > 0;
    const budgetCritical = utilPct >= 90;

    return (
        <section
            aria-label="Pulling environment"
            className={cn(
                'rounded-lg border bg-card/60 px-4 py-3 text-xs shadow-xs',
                className
            )}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Left: Environment + Monid Mesh */}
                <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                        <Activity className="h-3.5 w-3.5 text-muted-foreground" />
                        Pulling environment
                    </span>
                    {env.environment && (
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] uppercase text-muted-foreground">
                            {env.environment}
                        </span>
                    )}
                    <span
                        className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                            env.monid_configured
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        )}
                    >
                        <Sparkles className="h-3 w-3" />
                        Monid Mesh: {env.monid_configured ? 'Connected' : 'Key missing'}
                    </span>
                    {!hideConfigureLink && (
                        <Link
                            href="/platform/sources?tab=monid"
                            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        >
                            Configure Monid &amp; routes
                            <ExternalLink className="h-3 w-3" />
                        </Link>
                    )}
                </div>

                {/* Right: Rolling Pull Budget gauge + Reconcile */}
                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center gap-2">
                        <Gauge
                            className={cn(
                                'h-3.5 w-3.5',
                                budgetCritical
                                    ? 'text-destructive'
                                    : budgetHigh
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-muted-foreground'
                            )}
                        />
                        <span className="text-muted-foreground">Rolling budget:</span>
                        <span
                            className={cn(
                                'font-mono font-medium tabular-nums',
                                budgetCritical
                                    ? 'text-destructive'
                                    : budgetHigh
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-foreground'
                            )}
                        >
                            {budget.reserved_provider_calls} / {budget.max_provider_calls} calls
                        </span>
                        <div
                            className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:block"
                            aria-hidden="true"
                        >
                            <div
                                className={cn(
                                    'h-full transition-all',
                                    budgetCritical
                                        ? 'bg-destructive'
                                        : budgetHigh
                                          ? 'bg-amber-500'
                                          : 'bg-emerald-500'
                                )}
                                style={{ width: `${utilPct}%` }}
                            />
                        </div>
                        {budget.stale_count > 0 && (
                            <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                {budget.stale_count} stale
                            </span>
                        )}
                    </div>

                    {budget.stale_count > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            disabled={reconcile.isPending}
                            onClick={() => reconcile.mutate()}
                        >
                            {reconcile.isPending ? (
                                <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                            ) : (
                                <Trash2 className="mr-1.5 h-3 w-3" />
                            )}
                            Release stale budget
                        </Button>
                    )}

                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-muted-foreground"
                        onClick={() => setExpanded((v) => !v)}
                        aria-expanded={expanded}
                    >
                        {expanded ? 'Hide details' : 'Inspect'}
                        {expanded ? (
                            <ChevronUp className="ml-1 h-3.5 w-3.5" />
                        ) : (
                            <ChevronDown className="ml-1 h-3.5 w-3.5" />
                        )}
                    </Button>
                </div>
            </div>

            {/* Resolved route chips */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t pt-2.5">
                {routes.map((route) => (
                    <div
                        key={route.source_type}
                        className="inline-flex items-center gap-1.5 rounded-md border bg-background/80 px-2 py-1"
                    >
                        <span className="font-medium text-foreground">{route.label}</span>
                        <PullOriginBadge
                            sourceType={route.source_type}
                            originCode={route.primary_origin_code}
                            originLabel={route.primary_origin_label}
                            pullingEnv={env}
                        />
                    </div>
                ))}
            </div>

            {/* Expanded reservations & route details */}
            {expanded && (
                <div className="mt-3 space-y-3 border-t pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-foreground">
                            Active &amp; stale rolling reservations ({budget.reservations.length})
                            <span className="ml-2 font-normal text-muted-foreground">
                                Active: {budget.active_count} · Stale: {budget.stale_count}
                            </span>
                        </p>
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => query.refetch()}
                                disabled={query.isFetching}
                            >
                                <RefreshCw
                                    className={cn(
                                        'mr-1 h-3 w-3',
                                        query.isFetching && 'animate-spin'
                                    )}
                                />
                                Refresh
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-xs"
                                disabled={reconcile.isPending}
                                onClick={() => reconcile.mutate()}
                            >
                                {reconcile.isPending ? (
                                    <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                                ) : (
                                    <Trash2 className="mr-1.5 h-3 w-3" />
                                )}
                                Release stale budget
                            </Button>
                        </div>
                    </div>

                    {budget.reservations.length === 0 ? (
                        <p className="text-muted-foreground">
                            No reserved source-run calls right now — full rolling capacity is available.
                        </p>
                    ) : (
                        <div className="overflow-x-auto rounded-md border">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 text-muted-foreground">
                                    <tr>
                                        <th className="px-2.5 py-1.5 font-medium">Source</th>
                                        <th className="px-2.5 py-1.5 font-medium">State</th>
                                        <th className="px-2.5 py-1.5 font-medium text-right">Calls</th>
                                        <th className="px-2.5 py-1.5 font-medium text-right">Age</th>
                                        <th className="px-2.5 py-1.5 font-medium">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {budget.reservations.map((r) => (
                                        <tr key={r.request_id}>
                                            <td className="px-2.5 py-1.5 font-medium">
                                                {r.source_name || r.source_id}
                                                {r.source_type && (
                                                    <span className="ml-1.5 text-muted-foreground">
                                                        ({r.source_type})
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-2.5 py-1.5 font-mono text-[11px]">{r.state}</td>
                                            <td className="px-2.5 py-1.5 text-right tabular-nums">
                                                {r.reserved_provider_calls}
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right tabular-nums text-muted-foreground">
                                                {r.age_sec >= 60
                                                    ? `${Math.floor(r.age_sec / 60)}m`
                                                    : `${r.age_sec}s`}
                                            </td>
                                            <td className="px-2.5 py-1.5">
                                                {r.stale ? (
                                                    <span className="text-amber-700 dark:text-amber-300">
                                                        Stale ({r.stale_reason || 'expired'})
                                                    </span>
                                                ) : (
                                                    <span className="text-emerald-700 dark:text-emerald-300">
                                                        Active
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
