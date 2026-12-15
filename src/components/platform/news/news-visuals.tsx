'use client';

import { FolderKanban, Layers, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

/* -------------------------------------------------------------------------- */
/* 1. News Lineup Proportional Distribution Bar                               */
/* -------------------------------------------------------------------------- */

export function NewsLineupBar({
  ready,
  pending,
  failed,
  archived,
}: {
  ready?: number;
  pending?: number;
  failed?: number;
  archived?: number;
}) {
  if (
    ready === undefined ||
    pending === undefined ||
    failed === undefined ||
    archived === undefined
  ) {
    return null;
  }
  const total = ready + pending + failed + archived;
  if (total <= 0) return null;

  const segments = [
    { label: 'Live', count: ready, color: 'bg-emerald-500' },
    { label: 'Queue', count: pending, color: 'bg-blue-500' },
    { label: 'Failed', count: failed, color: 'bg-rose-500' },
    { label: 'Archived', count: archived, color: 'bg-slate-400/70' },
  ].filter((s) => s.count > 0);

  return (
    <div className="space-y-2.5 rounded-xl border border-border/80 bg-card px-4 py-3.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <Layers className="h-3.5 w-3.5 text-primary" />
          Editorial lineup distribution
        </span>
        <span className="tabular-nums text-muted-foreground">
          {total.toLocaleString('en-US')} total items
        </span>
      </div>

      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
        {segments.map((seg) => (
          <div
            key={seg.label}
            title={`${seg.label}: ${seg.count.toLocaleString('en-US')} (${Math.round((seg.count / total) * 100)}%)`}
            className={`${seg.color} transition-all duration-300`}
            style={{ width: `${(seg.count / total) * 100}%` }}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {segments.map((seg) => (
          <span key={seg.label} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${seg.color}`} />
            <span>{seg.label}</span>
            <strong className="font-medium tabular-nums text-foreground">
              {seg.count.toLocaleString('en-US')}
            </strong>
            <span className="tabular-nums">
              ({Math.round((seg.count / total) * 100)}%)
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Story Coverage & Classification Progress Bar                            */
/* -------------------------------------------------------------------------- */

export function StoryCoverageBar({
  storyCount,
  unclassifiedCount,
  stale,
  classifying,
  onClassify,
  onOpenBoard,
}: {
  storyCount: number | string;
  unclassifiedCount: number | string;
  stale?: boolean;
  classifying?: boolean;
  onClassify?: () => void;
  onOpenBoard: () => void;
}) {
  const numUnc = typeof unclassifiedCount === 'number' ? unclassifiedCount : 0;
  const hasBacklog = numUnc > 0;

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-lg border border-border/70 bg-background/60 p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <FolderKanban className="h-3.5 w-3.5 text-primary" />
            Active stories
          </div>
          <p className="mt-1.5 text-xl font-semibold tabular-nums text-foreground">
            {typeof storyCount === 'number'
              ? storyCount.toLocaleString('en-US')
              : storyCount}
            {stale ? ' · Stale' : ''}
          </p>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/60 p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            Unclassified
          </div>
          <p
            className={`mt-1.5 text-xl font-semibold tabular-nums ${
              hasBacklog
                ? 'text-amber-600 dark:text-amber-300'
                : 'text-foreground'
            }`}
          >
            {typeof unclassifiedCount === 'number'
              ? unclassifiedCount.toLocaleString('en-US')
              : unclassifiedCount}
            {stale ? ' · Stale' : ''}
          </p>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {hasBacklog
          ? `${numUnc.toLocaleString('en-US')} item${numUnc === 1 ? '' : 's'} waiting for story assignment. Run classification to group them automatically.`
          : 'All recent news items are clustered into stories. Open the story board to publish or rotate.'}
      </p>

      <div className="flex flex-wrap gap-2">
        {onClassify && (
          <Button
            size="sm"
            variant={hasBacklog ? 'default' : 'outline'}
            className="flex-1"
            disabled={classifying}
            onClick={onClassify}
          >
            {classifying ? (
              <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="me-1.5 h-3.5 w-3.5" />
            )}
            {classifying ? 'Classifying…' : 'Classify unsorted'}
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          className="flex-1"
          onClick={onOpenBoard}
        >
          Open story board
        </Button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Kanban Stage Distribution Summary Strip                                 */
/* -------------------------------------------------------------------------- */

export function KanbanStageSummary({
  queueCount,
  liveCount,
  archivedCount,
  noun = 'stories',
}: {
  queueCount: number;
  liveCount: number;
  archivedCount: number;
  noun?: string;
}) {
  const total = queueCount + liveCount + archivedCount;
  if (total <= 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/70 bg-card px-4 py-2.5 text-xs shadow-sm">
      <div className="flex h-2 w-36 overflow-hidden rounded-full bg-muted sm:w-48">
        {queueCount > 0 && (
          <div
            className="h-full bg-blue-500"
            style={{ width: `${(queueCount / total) * 100}%` }}
          />
        )}
        {liveCount > 0 && (
          <div
            className="h-full bg-emerald-500"
            style={{ width: `${(liveCount / total) * 100}%` }}
          />
        )}
        {archivedCount > 0 && (
          <div
            className="h-full bg-slate-400/70"
            style={{ width: `${(archivedCount / total) * 100}%` }}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 tabular-nums text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-blue-500" />
          Queue <strong className="text-foreground">{queueCount}</strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Live <strong className="text-foreground">{liveCount}</strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-slate-400/70" />
          Archived <strong className="text-foreground">{archivedCount}</strong>
        </span>
        <span className="hidden text-[11px] sm:inline">
          · {total} {noun} across stages
        </span>
      </div>
    </div>
  );
}
