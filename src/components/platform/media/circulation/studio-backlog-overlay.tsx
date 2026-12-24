'use client';

import { ArrowUpRight, Layers } from 'lucide-react';
import Link from '@/lib/console-link';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { MediaCirculationStudioBacklog } from '@/types/platform/media-circulation';

interface StudioBacklogOverlayProps {
    backlog?: MediaCirculationStudioBacklog;
}

const STATE_BADGE: Record<string, { label: string; className: string }> = {
    current: { label: 'Live', className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
    paused: { label: 'Paused', className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' },
    off: { label: 'Helper Off', className: 'border-border bg-muted text-muted-foreground' },
    unavailable: { label: 'Unavailable', className: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300' },
};

const HEADLINE_BADGE: Record<string, string> = {
    clear: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    manageable: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    backlog: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
};

/**
 * Strictly read-only visibility overlay showing Media Studio helper queue depth
 * inside the Circulation cockpit. Zero control coupling: Studio never gates,
 * throttles, or triggers Circulation.
 */
export function StudioBacklogOverlay({ backlog }: StudioBacklogOverlayProps) {
    const state = backlog?.state ?? 'unavailable';
    const stateBadge = STATE_BADGE[state] ?? STATE_BADGE.unavailable;
    const isUnavailable = !backlog || state === 'unavailable';
    const inboxHref = backlog?.inbox_url || '/platform/media/atomization?tab=autopilot';

    const helperLabel = !backlog
        ? 'Unavailable'
        : !backlog.helper_enabled
          ? 'Off'
          : backlog.helper_paused
            ? 'Paused'
            : backlog.helper_mode === 'safe_auto'
              ? 'Safe Auto'
              : 'Observe';

    return (
        <section className="rounded-xl border border-border bg-card p-4" aria-labelledby="studio-backlog-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <Layers className="h-4 w-4 text-news" />
                    <h2 id="studio-backlog-title" className="text-base font-semibold tracking-tight">
                        Studio Helper Backlog
                    </h2>
                    <Badge variant="outline" className={cn('border', stateBadge.className)}>
                        {stateBadge.label}
                    </Badge>
                    {!isUnavailable && backlog.headline ? (
                        <Badge variant="outline" className={cn('border capitalize', HEADLINE_BADGE[backlog.headline] ?? '')}>
                            {backlog.headline}
                        </Badge>
                    ) : null}
                </div>
                <Link
                    href={inboxHref}
                    className="inline-flex items-center gap-1 text-xs font-medium text-news hover:underline"
                >
                    Open Studio Autopilot
                    <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
            </div>

            {isUnavailable ? (
                <p className="mt-3 text-sm text-muted-foreground">
                    {backlog?.unavailable_reason ||
                        'Studio backlog snapshot is currently unavailable. Counts are not shown as zero.'}
                </p>
            ) : (
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Metric label="Review queue" value={backlog.review_queue_depth ?? '—'} />
                    <Metric label="Aged cases" value={backlog.aged_count ?? '—'} warn={(backlog.aged_count ?? 0) > 0} />
                    <Metric
                        label="Oldest case"
                        value={
                            backlog.oldest_case_age_hours != null
                                ? `${Math.round(backlog.oldest_case_age_hours)}h`
                                : '—'
                        }
                    />
                    <Metric label="Helper state" value={helperLabel} />
                </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Visibility only — Studio backlog never throttles, gates, or triggers Circulation.</span>
                {backlog?.snapshot_at ? <span>Snapshot {new Date(backlog.snapshot_at).toLocaleTimeString()}</span> : null}
            </div>
        </section>
    );
}

function Metric({
    label,
    value,
    warn,
}: {
    label: string;
    value: number | string;
    warn?: boolean;
}) {
    return (
        <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className={cn('mt-0.5 text-xl font-semibold tabular-nums', warn && 'text-amber-600 dark:text-amber-300')}>
                {value}
            </p>
        </div>
    );
}
