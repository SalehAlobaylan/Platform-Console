'use client';

import { ArrowUpRight, Layers } from 'lucide-react';
import Link from '@/lib/console-link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { MediaCirculationStudioBacklog } from '@/types/platform/media-circulation';

interface StudioBacklogOverlayProps {
    backlog?: MediaCirculationStudioBacklog;
}

const STATE_BADGE: Record<string, { label: string; className: string }> = {
    current: { label: 'Live', className: 'bg-emerald-500/15 text-emerald-300' },
    paused: { label: 'Paused', className: 'bg-amber-500/15 text-amber-300' },
    off: { label: 'Helper Off', className: 'bg-muted text-muted-foreground' },
    unavailable: { label: 'Unavailable', className: 'bg-rose-500/15 text-rose-300' },
};

const HEADLINE_BADGE: Record<string, string> = {
    clear: 'bg-emerald-500/15 text-emerald-300',
    manageable: 'bg-amber-500/15 text-amber-300',
    backlog: 'bg-rose-500/15 text-rose-300',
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
        <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2">
                <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#2CBAC6]" />
                    <CardTitle className="text-sm font-semibold">
                        Studio Helper Backlog
                    </CardTitle>
                    <Badge className={stateBadge.className}>{stateBadge.label}</Badge>
                    {!isUnavailable && backlog.headline && (
                        <Badge className={HEADLINE_BADGE[backlog.headline] ?? ''}>
                            {backlog.headline}
                        </Badge>
                    )}
                </div>
                <Link
                    href={inboxHref}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2CBAC6] hover:underline"
                >
                    Open Studio Autopilot
                    <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
            </CardHeader>
            <CardContent className="space-y-3">
                {isUnavailable ? (
                    <p className="text-xs text-muted-foreground">
                        {backlog?.unavailable_reason ||
                            'Studio backlog snapshot is currently unavailable. Counts are not shown as zero.'}
                    </p>
                ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <Metric
                            label="Review queue"
                            value={backlog.review_queue_depth ?? '—'}
                        />
                        <Metric
                            label="Aged cases"
                            value={backlog.aged_count ?? '—'}
                            warn={(backlog.aged_count ?? 0) > 0}
                        />
                        <Metric
                            label="Oldest case"
                            value={
                                backlog.oldest_case_age_hours != null
                                    ? `${Math.round(backlog.oldest_case_age_hours)}h`
                                    : '—'
                            }
                        />
                        <Metric
                            label="Helper state"
                            value={helperLabel}
                        />
                    </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>
                        Visibility only — Studio backlog never throttles, gates, or triggers Circulation.
                    </span>
                    {backlog?.snapshot_at && (
                        <span>Snapshot {new Date(backlog.snapshot_at).toLocaleTimeString()}</span>
                    )}
                </div>
            </CardContent>
        </Card>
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
        <div className="rounded-md border bg-muted/25 px-3 py-2">
            <div className={`font-mono text-lg font-semibold tabular-nums ${warn ? 'text-amber-400' : ''}`}>
                {value}
            </div>
            <div className="text-[11px] text-muted-foreground">{label}</div>
        </div>
    );
}
