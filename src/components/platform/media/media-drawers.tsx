'use client';

import { useState } from 'react';
import Link from '@/lib/console-link';
import {
  Activity,
  AlertTriangle,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Heart,
  Loader2,
  Mic,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useCancelTranscriptionBatch,
  useRepairTranscriptionSweep,
  useTranscriptionBatches,
  useTranscriptionJobs,
} from '@/hooks/use-transcription';
import {
  CAPTION_STATE_LABELS,
  CAPTION_STATE_VARIANTS,
  CONTENT_STATUS_LABELS,
  CONTENT_STATUS_VARIANTS,
  type CaptionState,
  type ContentItem,
  type TranscriptQualityStatus,
  type TranscriptionJobStatus,
} from '@/types/platform/content';
import { formatMediaBytes } from './media-library-visuals';

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

function formatUsd(value?: number): string {
  if (!value || value <= 0) return '$0.00';
  return `$${value.toFixed(2)}`;
}

function formatDate(value?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const JOB_STATUS_VARIANTS: Record<
  TranscriptionJobStatus,
  'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline' | 'info'
> = {
  queued: 'secondary',
  running: 'info',
  skipped: 'outline',
  succeeded: 'success',
  failed: 'destructive',
  writeback_failed: 'destructive',
  canceled: 'outline',
};

const QUALITY_VARIANTS: Record<
  TranscriptQualityStatus,
  'success' | 'warning' | 'destructive'
> = {
  ok: 'success',
  needs_review: 'warning',
  auto_repair: 'destructive',
};

function captionStateOf(item: ContentItem): CaptionState {
  if (item.caption_state) return item.caption_state;
  return item.has_transcript ? 'stt_done' : 'none';
}

/* -------------------------------------------------------------------------- */
/* 1. STT Batch & Job Activity Slide-Over Drawer                              */
/* -------------------------------------------------------------------------- */

export function MediaActivityDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [tab, setTab] = useState<'batches' | 'jobs'>('batches');
  const [jobStatusFilter, setJobStatusFilter] = useState<
    TranscriptionJobStatus | 'all'
  >('all');

  const batchesQuery = useTranscriptionBatches(
    open ? { status: 'all', limit: 20 } : undefined
  );
  const jobsQuery = useTranscriptionJobs(
    open
      ? {
          status: jobStatusFilter === 'all' ? undefined : jobStatusFilter,
          limit: 30,
        }
      : undefined
  );
  const cancelBatch = useCancelTranscriptionBatch();
  const repairSweep = useRepairTranscriptionSweep();

  const batches = batchesQuery.data?.data ?? [];
  const jobs = jobsQuery.data ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="end"
        className="flex w-full flex-col overflow-hidden p-0 sm:max-w-xl"
      >
        <div className="border-b border-border/60 px-6 py-4">
          <SheetHeader>
            <div className="flex items-center gap-2 pe-6">
              <Activity className="h-4 w-4 text-primary" />
              <SheetTitle>STT batches &amp; job activity</SheetTitle>
            </div>
            <SheetDescription>
              Monitor active, completed, and failed transcription batches and
              inspect writeback errors or job costs.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={repairSweep.isPending}
              onClick={() => repairSweep.mutate(100)}
            >
              {repairSweep.isPending ? (
                <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wrench className="me-1.5 h-3.5 w-3.5" />
              )}
              Run quality repair sweep
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={batchesQuery.isFetching || jobsQuery.isFetching}
              onClick={() => {
                void batchesQuery.refetch();
                void jobsQuery.refetch();
              }}
            >
              <RefreshCw
                className={`me-1.5 h-3.5 w-3.5 ${
                  batchesQuery.isFetching || jobsQuery.isFetching
                    ? 'animate-spin'
                    : ''
                }`}
              />
              Refresh
            </Button>
          </div>
        </div>

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as 'batches' | 'jobs')}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="border-b border-border/50 px-6 py-2.5">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="batches" className="text-xs">
                Batches ({batches.length})
              </TabsTrigger>
              <TabsTrigger value="jobs" className="text-xs">
                Recent jobs ({jobs.length})
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent
            value="batches"
            className="mt-0 flex-1 space-y-3 overflow-y-auto px-6 py-4"
          >
            {batchesQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 rounded-xl" />
                <Skeleton className="h-24 rounded-xl" />
              </div>
            ) : batches.length === 0 ? (
              <p className="rounded-xl border border-dashed bg-muted/20 py-10 text-center text-xs text-muted-foreground">
                No transcription batches recorded yet.
              </p>
            ) : (
              batches.map((batch) => {
                const running =
                  batch.status === 'queued' || batch.status === 'running';
                const doneCount =
                  batch.completed_count +
                  batch.skipped_count +
                  batch.failed_count +
                  batch.canceled_count;
                const pct = Math.min(
                  100,
                  Math.round(
                    (doneCount / Math.max(1, batch.total_count)) * 100
                  )
                );
                return (
                  <div
                    key={batch.id}
                    className="space-y-2.5 rounded-xl border border-border/80 bg-card p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            batch.status === 'failed'
                              ? 'destructive'
                              : batch.status === 'completed'
                                ? 'success'
                                : batch.status === 'canceled'
                                  ? 'outline'
                                  : 'secondary'
                          }
                        >
                          {batch.status}
                        </Badge>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          <bdi dir="ltr">{batch.id.slice(0, 8)}</bdi>
                        </span>
                        <span className="text-muted-foreground">
                          · <bdi dir="ltr">{formatDate(batch.created_at)}</bdi>
                        </span>
                      </div>
                      {running && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          disabled={cancelBatch.isPending}
                          onClick={() => cancelBatch.mutate(batch.id)}
                        >
                          <X className="me-1 h-3 w-3" /> Cancel
                        </Button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className={`h-full rounded-full transition-all ${
                            batch.failed_count > 0
                              ? 'bg-amber-500'
                              : 'bg-primary'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="tabular-nums text-[11px] text-muted-foreground">
                        {pct}%
                      </span>
                    </div>

                    <p className="tabular-nums text-muted-foreground">
                      {batch.total_count} total · {batch.completed_count} done ·{' '}
                      {batch.skipped_count} skipped ·{' '}
                      <span
                        className={
                          batch.failed_count > 0
                            ? 'font-medium text-destructive'
                            : ''
                        }
                      >
                        {batch.failed_count} failed
                      </span>{' '}
                      · {batch.canceled_count} canceled
                    </p>

                    {batch.latest_error && (
                      <p className="flex items-start gap-1.5 rounded-md bg-destructive/10 p-2 text-[11px] text-destructive">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{batch.latest_error}</span>
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </TabsContent>

          <TabsContent
            value="jobs"
            className="mt-0 flex min-h-0 flex-1 flex-col"
          >
            <div className="flex flex-wrap gap-1.5 border-b border-border/50 px-6 py-2.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'failed', label: 'Failed' },
                  { id: 'writeback_failed', label: 'Writeback failed' },
                  { id: 'running', label: 'Running' },
                  { id: 'queued', label: 'Queued' },
                  { id: 'succeeded', label: 'Succeeded' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setJobStatusFilter(opt.id)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    jobStatusFilter === opt.id
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border/70 bg-background text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto px-6 py-4">
              {jobsQuery.isLoading ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-20 rounded-xl" />
                  <Skeleton className="h-20 rounded-xl" />
                </div>
              ) : jobs.length === 0 ? (
                <p className="rounded-xl border border-dashed bg-muted/20 py-10 text-center text-xs text-muted-foreground">
                  No jobs match this filter.
                </p>
              ) : (
                jobs.map((job) => {
                  const cost =
                    job.actual_cost_usd > 0
                      ? formatUsd(job.actual_cost_usd)
                      : job.reserved_cost_usd > 0
                        ? `${formatUsd(job.reserved_cost_usd)} reserved`
                        : formatUsd(job.estimated_cost_usd);
                  return (
                    <div
                      key={job.id}
                      className="space-y-1.5 rounded-xl border border-border/80 bg-card p-3.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/platform/media/atomization?tab=studio&item=${job.content_item_id}`}
                            className="block truncate font-medium text-foreground hover:text-primary hover:underline"
                          >
                            {job.content_title ||
                              `Item ${job.content_item_id.slice(0, 8)}`}
                          </Link>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {job.provider || 'STT'}
                            {job.model ? ` · ${job.model}` : ''} ·{' '}
                            <span className="tabular-nums">{cost}</span> ·{' '}
                            <bdi dir="ltr">
                              {formatDate(
                                job.completed_at ||
                                  job.started_at ||
                                  job.created_at
                              )}
                            </bdi>
                          </p>
                        </div>
                        <Badge variant={JOB_STATUS_VARIANTS[job.status]}>
                          {job.status.replaceAll('_', ' ')}
                        </Badge>
                      </div>

                      {job.writeback_status && (
                        <p className="text-[11px] text-muted-foreground">
                          Writeback: {job.writeback_status}
                          {job.writeback_error
                            ? ` · ${job.writeback_error}`
                            : ''}
                        </p>
                      )}

                      {(job.error_message || job.skip_reason) && (
                        <p className="rounded-md bg-destructive/10 p-2 text-[11px] text-destructive">
                          {job.error_message || job.skip_reason}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Media Quick-Inspect & Inline Preview Slide-Over Sheet                   */
/* -------------------------------------------------------------------------- */

export function MediaQuickInspectSheet({
  item,
  onClose,
  onTriggerStt,
  onRequestAcquisition,
  onCopyId,
}: {
  item: ContentItem | null;
  onClose: () => void;
  onTriggerStt: (item: ContentItem) => void;
  onRequestAcquisition: (item: ContentItem) => void;
  onCopyId: (id: string) => void;
}) {
  if (!item) return null;
  const state = captionStateOf(item);
  const isReT = state === 'stt_done' || state === 'youtube_human';
  const quality = item.transcript_quality;
  const job = item.latest_transcription_job;

  return (
    <Sheet open={!!item} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="end"
        className="flex w-full flex-col overflow-y-auto p-0 sm:max-w-lg"
      >
        {/* Header */}
        <div className="border-b border-border/60 px-6 py-4">
          <SheetHeader>
            <div className="flex flex-wrap items-center gap-1.5 pe-6">
              <Badge variant={CONTENT_STATUS_VARIANTS[item.status]}>
                {CONTENT_STATUS_LABELS[item.status]}
              </Badge>
              <Badge variant={CAPTION_STATE_VARIANTS[state]}>
                {CAPTION_STATE_LABELS[state]}
              </Badge>
              {item.storage_tier && (
                <Badge variant="outline" className="uppercase text-[10px]">
                  {item.storage_tier}
                </Badge>
              )}
            </div>
            <SheetTitle dir="auto" className="pt-1 text-base leading-snug">
              {item.title || '(untitled)'}
            </SheetTitle>
            <SheetDescription>
              {item.source_name || 'Unknown source'} ·{' '}
              <bdi dir="ltr">{formatDate(item.published_at || item.created_at)}</bdi>
            </SheetDescription>
          </SheetHeader>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 px-6 py-5">
          {/* Inline Media Preview Player */}
          <div className="overflow-hidden rounded-xl border border-border/80 bg-muted">
            {item.media_url ? (
              item.type === 'PODCAST' ? (
                <div className="space-y-3 p-4">
                  <div className="flex items-center gap-3">
                    {item.thumbnail_url ? (
                      <img
                        src={item.thumbnail_url}
                        alt=""
                        className="h-14 w-14 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Mic className="h-6 w-6" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground">
                        Audio preview
                      </p>
                      <p className="text-[11px] tabular-nums text-muted-foreground">
                        {formatDuration(item.duration_sec)} ·{' '}
                        {formatMediaBytes(item.file_size_bytes)}
                      </p>
                    </div>
                  </div>
                  <audio
                    controls
                    preload="metadata"
                    src={item.media_url}
                    className="w-full"
                  />
                </div>
              ) : (
                <video
                  controls
                  preload="metadata"
                  poster={item.thumbnail_url}
                  src={item.media_url}
                  className="aspect-video w-full bg-black"
                />
              )
            ) : (
              <div className="relative aspect-video w-full">
                {item.thumbnail_url ? (
                  <img
                    src={item.thumbnail_url}
                    alt=""
                    className="h-full w-full object-cover opacity-80"
                  />
                ) : (
                  <Clapperboard className="absolute inset-0 m-auto h-8 w-8 text-muted-foreground" />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-black/70 px-3 py-2 text-xs text-white">
                  Media file not downloaded yet — preview unavailable.
                </div>
              </div>
            )}
          </div>

          {/* Core Metrics Grid */}
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-lg border border-border/70 bg-background/60 p-2.5">
              <p className="text-[11px] text-muted-foreground">Duration</p>
              <p className="mt-1 font-semibold tabular-nums">
                {formatDuration(item.duration_sec)}
              </p>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/60 p-2.5">
              <p className="text-[11px] text-muted-foreground">File size</p>
              <p className="mt-1 font-semibold tabular-nums">
                {formatMediaBytes(item.file_size_bytes)}
              </p>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/60 p-2.5">
              <p className="text-[11px] text-muted-foreground">Acquisition</p>
              <p className="mt-1 truncate font-semibold capitalize">
                {(
                  item.media_acquisition_phase ||
                  item.media_acquisition_state ||
                  'ready'
                ).replaceAll('_', ' ')}
              </p>
            </div>
          </div>

          {/* Engagement Strip */}
          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border/60 bg-muted/20 px-3.5 py-2.5 text-xs tabular-nums text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              {item.view_count.toLocaleString('en-US')} views
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5" />
              {item.like_count.toLocaleString('en-US')} likes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Share2 className="h-3.5 w-3.5" />
              {item.share_count.toLocaleString('en-US')} shares
            </span>
          </div>

          {/* Transcript Quality Diagnostics */}
          <div className="space-y-2 rounded-xl border border-border/80 bg-card p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">
                Transcript &amp; quality
              </span>
              {item.transcript_approved_at && (
                <Badge variant="outline" className="text-[10px]">
                  <ShieldCheck className="me-1 h-3 w-3 text-emerald-500" />
                  Approved by {item.transcript_approved_by || 'admin'}
                </Badge>
              )}
            </div>
            {quality ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={QUALITY_VARIANTS[quality.status]}>
                    {quality.status.replaceAll('_', ' ')} ·{' '}
                    {Math.round(quality.score * 100)}%
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">
                    Scored <bdi dir="ltr">{formatDate(quality.computed_at)}</bdi>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full ${
                      quality.status === 'ok'
                        ? 'bg-emerald-500'
                        : quality.status === 'needs_review'
                          ? 'bg-amber-500'
                          : 'bg-destructive'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.round(quality.score * 100))}%`,
                    }}
                  />
                </div>
                {quality.issue_codes.length > 0 ? (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {quality.issue_codes.map((code) => (
                      <Badge
                        key={code}
                        variant="outline"
                        className="font-mono text-[10px]"
                      >
                        {code}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    No quality issues flagged.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground">
                Transcript has not been quality-scored yet.
              </p>
            )}
          </div>

          {/* Media Suitability Diagnostics */}
          {item.media_suitability && (
            <div className="space-y-2 rounded-xl border border-border/80 bg-card p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  Media suitability
                </span>
                <Badge variant="secondary" className="capitalize">
                  {item.media_suitability.replaceAll('_', ' ')}
                  {item.media_suitability_confidence != null
                    ? ` · ${Math.round(item.media_suitability_confidence * 100)}%`
                    : ''}
                </Badge>
              </div>
              {item.media_suitability_reasons &&
                item.media_suitability_reasons.length > 0 && (
                  <ul className="list-disc space-y-1 ps-4 text-[11px] text-muted-foreground">
                    {item.media_suitability_reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                )}
            </div>
          )}

          {/* Latest STT Job Diagnostics */}
          {job && (
            <div className="space-y-1.5 rounded-xl border border-border/80 bg-card p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  Latest STT job
                </span>
                <Badge variant={JOB_STATUS_VARIANTS[job.status]}>
                  {job.status.replaceAll('_', ' ')}
                </Badge>
              </div>
              <p className="tabular-nums text-[11px] text-muted-foreground">
                {job.provider || 'STT'}
                {job.model ? ` · ${job.model}` : ''}
                {job.language ? ` · ${job.language}` : ''} · Retries:{' '}
                {job.retry_count}
              </p>
              <p className="tabular-nums text-[11px] text-muted-foreground">
                Cost: {formatUsd(job.actual_cost_usd || job.reserved_cost_usd || job.estimated_cost_usd)}{' '}
                · <bdi dir="ltr">{formatDate(job.completed_at || job.started_at || job.created_at)}</bdi>
              </p>
              {job.writeback_status && (
                <p className="text-[11px] text-muted-foreground">
                  Writeback: {job.writeback_status}
                  {job.writeback_error ? ` · ${job.writeback_error}` : ''}
                </p>
              )}
              {(job.error_message || job.skip_reason) && (
                <p className="rounded-md bg-destructive/10 p-2 text-[11px] text-destructive">
                  {job.error_message || job.skip_reason}
                </p>
              )}
            </div>
          )}

          {/* Topic Tags */}
          {item.topic_tags && item.topic_tags.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Topic tags
              </p>
              <div className="flex flex-wrap gap-1.5">
                {item.topic_tags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-[11px]">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Item ID */}
          <div className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-[11px]">
            <code className="truncate font-mono text-muted-foreground">
              <bdi dir="ltr">{item.id}</bdi>
            </code>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={() => onCopyId(item.id)}
            >
              <Copy className="me-1 h-3 w-3" /> Copy ID
            </Button>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 bg-card px-6 py-3.5">
          <Button
            size="sm"
            render={
              <Link
                href={`/platform/media/atomization?tab=studio&item=${item.id}`}
              >
                <Clapperboard className="me-1.5 h-3.5 w-3.5" />
                Open in Media Studio
              </Link>
            }
          />
          {item.media_acquisition_state === 'awaiting_download' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onRequestAcquisition(item)}
            >
              <Download className="me-1.5 h-3.5 w-3.5" />
              Download &amp; process
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={!item.media_url}
            onClick={() => onTriggerStt(item)}
          >
            {isReT ? (
              <RefreshCw className="me-1.5 h-3.5 w-3.5" />
            ) : (
              <Sparkles className="me-1.5 h-3.5 w-3.5" />
            )}
            {isReT ? 'Re-transcribe' : 'Enrich with STT'}
          </Button>
          {item.original_url && (
            <Button
              size="sm"
              variant="ghost"
              render={
                <a href={item.original_url} target="_blank" rel="noreferrer">
                  <ExternalLink className="me-1.5 h-3.5 w-3.5" />
                  Original
                </a>
              }
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
