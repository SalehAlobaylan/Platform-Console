'use client';

import { ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { MediaSourceDiversity } from '@/types/platform/media-circulation';

export function SourceDiversityPanel({
    data,
    isLoading,
    isError,
}: {
    data?: MediaSourceDiversity;
    isLoading: boolean;
    isError: boolean;
}) {
    if (isLoading) {
        return (
            <section className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Loading source yield evidence…
                </div>
            </section>
        );
    }

    if (isError || !data) {
        return (
            <section className="rounded-xl border border-dashed border-amber-500/40 bg-card/40 p-4">
                <p className="text-sm font-semibold">Pods source readiness</p>
                <p className="mt-1 text-sm text-muted-foreground">
                    Source diversity is not qualified yet. The CMS migration or tenant-scoped evidence may still be pending.
                </p>
            </section>
        );
    }

    const failing = data.sources.filter((source) => !source.producing).slice(0, 6);

    return (
        <section className="rounded-xl border border-border bg-card p-4" aria-labelledby="source-diversity-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="brand-overline text-muted-foreground">Source yield</p>
                    <h2 id="source-diversity-title" className="mt-1 text-base font-semibold tracking-tight">
                        Pods source readiness
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Only active, scheduled, healthy sources with recent visible output count.
                    </p>
                </div>
                <Badge
                    variant="outline"
                    className={cn(
                        'gap-1 border px-2 py-0.5 text-xs',
                        data.qualified
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    )}
                >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {data.producing_source_count}/{data.target_producing_sources} producing
                </Badge>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Metric label="Target" value={data.target_producing_sources} />
                <Metric
                    label="Qualified"
                    value={data.producing_source_count}
                    valueClass="text-emerald-600 dark:text-emerald-400"
                />
                <Metric
                    label="Gap"
                    value={data.gap}
                    valueClass={data.gap > 0 ? 'text-amber-600 dark:text-amber-300' : undefined}
                />
                <Metric label="Inventory" value={data.sources.length} />
            </div>

            {failing.length > 0 ? (
                <ul className="mt-4 divide-y divide-border/70 rounded-lg border border-border/70 bg-muted/20">
                    {failing.map((source) => (
                        <li key={source.source_id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium">
                                        <bdi dir="auto">{source.source_name}</bdi>
                                    </span>
                                    <Badge
                                        variant="outline"
                                        className="border-border bg-background/60 px-1.5 py-0 font-mono text-[10px] uppercase tracking-wide text-muted-foreground"
                                    >
                                        {source.failing_boundary.replace(/_/g, ' ')}
                                    </Badge>
                                </div>
                                <div className="mt-1 text-xs tabular-nums text-muted-foreground">
                                    {source.fetched_candidates_30d} fetched → {source.filtered_candidates_30d} filtered →{' '}
                                    {source.legal_candidates_30d} legal → {source.ready_visible_units_30d} visible / 30d
                                </div>
                            </div>
                            <a
                                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                                href={source.scheduling_diagnostics_url}
                            >
                                Schedule
                                <ExternalLink className="h-3 w-3" />
                            </a>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-4 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
                    All currently inventoried sources satisfy the producing definition.
                </p>
            )}

            <p className="mt-3 text-xs text-muted-foreground">
                Approval remains human-controlled. Discovery links recommend candidates; they do not approve or mutate sources.
            </p>
        </section>
    );
}

function Metric({
    label,
    value,
    valueClass,
}: {
    label: string;
    value: number;
    valueClass?: string;
}) {
    return (
        <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className={cn('mt-0.5 text-xl font-semibold tabular-nums', valueClass)}>{value}</p>
        </div>
    );
}
