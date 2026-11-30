'use client';

import Link from '@/lib/console-link';
import {
  AlertTriangle,
  ExternalLink,
  FileAudio,
  HardDrive,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ContentItem, MediaSizeStats } from '@/types/platform/content';
import type { TranscriptionBatch } from '@/lib/api/cms/transcription';

export function formatMediaBytes(bytes?: number, emptyLabel = 'Untracked'): string {
  if (!bytes || bytes <= 0) return emptyLabel;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const precision = value >= 10 || unit === 0 ? 0 : 1;
  return `${value.toFixed(precision)} ${units[unit]}`;
}

/* -------------------------------------------------------------------------- */
/* 1. Active Transcription Batch Progress Banner                              */
/* -------------------------------------------------------------------------- */

export function ActiveTranscriptionBatchBanner({
  batch,
  onCancel,
  canceling,
}: {
  batch: TranscriptionBatch;
  onCancel: (id: string) => void;
  canceling: boolean;
}) {
  const running = batch.status === 'queued' || batch.status === 'running';
  const activeCount = Math.max(
    0,
    batch.accepted_count -
      batch.completed_count -
      batch.failed_count -
      batch.canceled_count
  );
  const doneCount =
    batch.completed_count +
    batch.skipped_count +
    batch.failed_count +
    batch.canceled_count;
  const pct = Math.min(
    100,
    Math.round((doneCount / Math.max(1, batch.total_count)) * 100)
  );

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="font-semibold text-foreground">
            Transcription batch
          </span>
          <Badge
            variant={
              batch.status === 'failed'
                ? 'destructive'
                : batch.status === 'canceled'
                  ? 'outline'
                  : 'secondary'
            }
          >
            {batch.status}
          </Badge>
          <span className="text-xs tabular-nums text-muted-foreground">
            {batch.accepted_count} accepted · {activeCount} active ·{' '}
            {batch.completed_count} done · {batch.skipped_count} skipped ·{' '}
            {batch.failed_count} failed · {batch.canceled_count} canceled
          </span>
        </div>
        {running && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onCancel(batch.id)}
            disabled={canceling}
          >
            {canceling ? (
              <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <X className="me-1.5 h-3.5 w-3.5" />
            )}
            Cancel batch
          </Button>
        )}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-xs font-medium tabular-nums text-muted-foreground">
          {pct}%
        </span>
      </div>

      {batch.latest_error && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-destructive">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="line-clamp-2">{batch.latest_error}</span>
        </p>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Storage & Transcript Health Visual Strip                                */
/* -------------------------------------------------------------------------- */

export function MediaCorpusOverview({
  stats,
  statsLoading,
  items,
  total,
}: {
  stats?: MediaSizeStats;
  statsLoading: boolean;
  items: ContentItem[];
  total: number;
}) {
  // Transcript coverage of visible items
  let readyTranscript = 0;
  let needsEnrichment = 0;
  let missingTranscript = 0;
  for (const item of items) {
    const state = item.caption_state ?? (item.has_transcript ? 'stt_done' : 'none');
    if (state === 'stt_done' || state === 'youtube_human') readyTranscript++;
    else if (state === 'youtube_auto') needsEnrichment++;
    else missingTranscript++;
  }
  const sampleCount = items.length;

  // Top storage sources from stats.by_source
  const topSources = Object.entries(stats?.by_source ?? {})
    .filter(([, agg]) => agg.bytes > 0)
    .sort(([, a], [, b]) => b.bytes - a.bytes)
    .slice(0, 4);
  const totalTrackedBytes = Math.max(1, stats?.total_bytes ?? 0);
  const sourceColors = [
    'bg-blue-500',
    'bg-violet-500',
    'bg-amber-500',
    'bg-emerald-500',
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-[1.25fr_1fr]">
      {/* 4 Storage KPI Tiles */}
      <div className="rounded-xl border border-border/80 bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <HardDrive className="h-3.5 w-3.5 text-primary" />
            Storage footprint
          </span>
          <Link
            href="/platform/storage?section=candidates"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Storage candidates
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border/60 bg-background/60 p-3">
            <p className="text-[11px] text-muted-foreground">Tracked size</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-foreground">
              {statsLoading ? '…' : formatMediaBytes(stats?.total_bytes, '0 B')}
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-background/60 p-3">
            <p className="text-[11px] text-muted-foreground">Largest item</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-foreground">
              {statsLoading ? '…' : formatMediaBytes(stats?.max_bytes, '0 B')}
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-background/60 p-3">
            <p className="text-[11px] text-muted-foreground">Average size</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-foreground">
              {statsLoading ? '…' : formatMediaBytes(stats?.avg_bytes, '0 B')}
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-background/60 p-3">
            <p className="text-[11px] text-muted-foreground">Untracked</p>
            <p
              className={`mt-1 text-base font-semibold tabular-nums ${
                (stats?.untracked_count ?? 0) > 0
                  ? 'text-amber-600 dark:text-amber-300'
                  : 'text-foreground'
              }`}
            >
              {statsLoading ? '…' : (stats?.untracked_count ?? 0)}
            </p>
          </div>
        </div>
      </div>

      {/* Live Visual Breakdowns: Transcript Coverage + Top Storage Sources */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-sm">
        {/* Transcript Coverage Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <FileAudio className="h-3.5 w-3.5 text-primary" />
              Transcript readiness
            </span>
            <span className="tabular-nums text-[11px] text-muted-foreground">
              {sampleCount > 0
                ? `${sampleCount} shown${total > sampleCount ? ` of ${total}` : ''}`
                : 'No items'}
            </span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
            {sampleCount > 0 && (
              <>
                {readyTranscript > 0 && (
                  <div
                    title={`STT / Human: ${readyTranscript}`}
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${(readyTranscript / sampleCount) * 100}%` }}
                  />
                )}
                {needsEnrichment > 0 && (
                  <div
                    title={`Needs enrichment: ${needsEnrichment}`}
                    className="h-full bg-amber-500 transition-all"
                    style={{ width: `${(needsEnrichment / sampleCount) * 100}%` }}
                  />
                )}
                {missingTranscript > 0 && (
                  <div
                    title={`No transcript: ${missingTranscript}`}
                    className="h-full bg-slate-400/70 transition-all"
                    style={{
                      width: `${(missingTranscript / sampleCount) * 100}%`,
                    }}
                  />
                )}
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Ready <strong className="tabular-nums text-foreground">{readyTranscript}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Needs enrichment{' '}
              <strong className="tabular-nums text-foreground">{needsEnrichment}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-slate-400/70" />
              Missing{' '}
              <strong className="tabular-nums text-foreground">{missingTranscript}</strong>
            </span>
          </div>
        </div>

        {/* Top Storage Sources Bar */}
        {topSources.length > 0 && (
          <div className="space-y-1.5 border-t border-border/50 pt-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Top storage sources
            </p>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
              {topSources.map(([name, agg], idx) => (
                <div
                  key={name}
                  title={`${name}: ${formatMediaBytes(agg.bytes, '0 B')}`}
                  className={sourceColors[idx % sourceColors.length]}
                  style={{ width: `${(agg.bytes / totalTrackedBytes) * 100}%` }}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
              {topSources.map(([name, agg], idx) => (
                <span key={name} className="inline-flex items-center gap-1">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${sourceColors[idx % sourceColors.length]}`}
                  />
                  <span className="max-w-[110px] truncate">{name}</span>
                  <span className="tabular-nums text-foreground">
                    {formatMediaBytes(agg.bytes, '0 B')}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Gallery Skeleton Grid                                                   */
/* -------------------------------------------------------------------------- */

export function MediaGallerySkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-xl border border-border/70 bg-card"
        >
          <Skeleton className="aspect-video w-full rounded-none" />
          <div className="space-y-2 p-3">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
            <div className="flex gap-1.5 pt-1">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
