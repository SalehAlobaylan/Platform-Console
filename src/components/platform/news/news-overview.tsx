'use client';

import { useMemo, useState } from 'react';
import Link from '@/lib/console-link';
import { formatDistanceToNow } from 'date-fns';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Ban,
  Clock3,
  Eye,
  EyeOff,
  Layers3,
  Link2,
  Loader2,
  Newspaper,
  Pin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useContent } from '@/hooks/use-content';
import {
  useCirculationAutopilotStatus,
  useCirculationMetrics,
  useCirculationPreview,
  useDeleteStoryOverride,
  useStoryOverrides,
  useTopics,
  useUpsertStoryOverride,
} from '@/hooks/use-news';
import { cn } from '@/lib/utils';
import type { ContentItem, ContentStatus } from '@/types/platform/content';
import type {
  CirculationStorySlide,
  NewsLifecycle,
  NewsStoryOverride,
  NewsWindow,
} from '@/types/platform/news';
import { NewsQuickInspectSheet } from './news-quick-inspect';
import { StorySlidePreviewSheet } from './story-slide-preview-sheet';

const WINDOWS: { value: NewsWindow; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
];

const LIFECYCLE_STYLES: Record<
  NewsLifecycle,
  { label: string; dot: string; badge: string }
> = {
  breaking: {
    label: 'Breaking',
    dot: 'bg-red-500',
    badge: 'border-red-500/40 bg-red-500/10 text-red-400',
  },
  active: {
    label: 'Active',
    dot: 'bg-emerald-500',
    badge: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400',
  },
  cooling: {
    label: 'Cooling',
    dot: 'bg-amber-500',
    badge: 'border-amber-500/40 bg-amber-500/10 text-amber-400',
  },
  historical: {
    label: 'Historical',
    dot: 'bg-slate-400',
    badge: 'border-border bg-muted/60 text-muted-foreground',
  },
};

interface NewsOverviewProps {
  onOpenLibrary: (preset?: { status?: ContentStatus }) => void;
  onOpenTopics: (storyId?: string) => void;
  onClassifyUnsorted?: () => void;
  classifying?: boolean;
}

/**
 * Wahb Newsroom Delivery Desk — shows the actual Story Slides on-air across
 * Today / This Week / This Month, window health, active editorial overrides,
 * and real ingestion/clustering blockers (only when non-zero).
 */
export function NewsOverview({
  onOpenLibrary,
  onOpenTopics,
  onClassifyUnsorted,
  classifying,
}: NewsOverviewProps) {
  const [window, setWindow] = useState<NewsWindow>('today');
  const [previewSlide, setPreviewSlide] = useState<{
    slide: CirculationStorySlide;
    rank: number;
  } | null>(null);
  const [inspectItem, setInspectItem] = useState<ContentItem | null>(null);

  const previewQuery = useCirculationPreview(window);
  const metricsQuery = useCirculationMetrics();
  const overridesQuery = useStoryOverrides();
  const autopilotQuery = useCirculationAutopilotStatus();
  const topicsQuery = useTopics({ limit: 1 });

  const upsertOverride = useUpsertStoryOverride();
  const deleteOverride = useDeleteStoryOverride();
  const overrideBusy = upsertOverride.isPending || deleteOverride.isPending;

  const failedNews = useContent({
    type: 'NEWS',
    status: 'FAILED',
    page: 1,
    limit: 4,
    sort: 'updated_at',
    order: 'desc',
  });
  const pendingNews = useContent({
    type: 'NEWS',
    status: 'PENDING',
    page: 1,
    limit: 1,
  });
  const recentNews = useContent({
    type: 'NEWS',
    page: 1,
    limit: 5,
    sort: 'created_at',
    order: 'desc',
  });

  const slides = useMemo(
    () => previewQuery.data?.slides ?? [],
    [previewQuery.data]
  );
  const metrics = metricsQuery.data?.windows ?? [];
  const overrides = useMemo(
    () => overridesQuery.data?.data ?? [],
    [overridesQuery.data]
  );
  const overrideByStory = useMemo(() => {
    const map = new Map<string, NewsStoryOverride>();
    for (const ov of overrides) map.set(ov.story_id, ov);
    return map;
  }, [overrides]);

  const freshness = autopilotQuery.data?.freshness;
  const totalStories = topicsQuery.data?.total;
  const unclassifiedCount = topicsQuery.data?.uncategorized?.total ?? 0;
  const failedCount = failedNews.data?.total ?? 0;
  const pendingCount = pendingNews.data?.total ?? 0;
  const failedItems = failedNews.data?.data ?? [];
  const recentItems = recentNews.data?.data ?? [];

  const handlePin = (storyId: string) =>
    upsertOverride.mutate({
      storyId,
      data: {
        pin_to_top: true,
        suppress: false,
        exclude_from_feed: false,
        importance_boost: 1.4,
        notes: 'Pinned from News Desk',
      },
    });

  const handleSuppress = (storyId: string) =>
    upsertOverride.mutate({
      storyId,
      data: {
        pin_to_top: false,
        suppress: true,
        exclude_from_feed: false,
        importance_boost: 0.65,
        notes: 'Suppressed from News Desk',
      },
    });

  const handleExclude = (storyId: string) =>
    upsertOverride.mutate({
      storyId,
      data: {
        pin_to_top: false,
        suppress: false,
        exclude_from_feed: true,
        notes: 'Excluded from News Desk',
      },
    });

  const handleClearOverride = (storyId: string) =>
    deleteOverride.mutate(storyId);

  const freshnessTone =
    freshness?.verdict === 'fresh'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
      : freshness?.verdict === 'watching'
        ? 'border-sky-500/30 bg-sky-500/10 text-sky-400'
        : freshness?.verdict === 'thin' || freshness?.verdict === 'stale'
          ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
          : 'border-red-500/30 bg-red-500/10 text-red-400';

  return (
    <div className="space-y-5">
      {/* Compact Edition Pulse Strip — real delivery signals, zero empty KPI boxes */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          {freshness ? (
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums',
                  freshnessTone
                )}
              >
                <Activity className="h-3.5 w-3.5" />
                {freshness.score} ·{' '}
                <span className="capitalize">{freshness.verdict}</span>
              </span>
              <span className="hidden max-w-md truncate text-xs text-muted-foreground lg:inline">
                {freshness.summary}
              </span>
            </div>
          ) : autopilotQuery.isLoading ? (
            <Skeleton className="h-7 w-44" />
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {totalStories !== undefined && (
              <button
                type="button"
                onClick={() => onOpenTopics()}
                className="inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-background/70 px-2.5 py-1 font-medium text-foreground transition-colors hover:border-primary/40"
              >
                <Layers3 className="h-3.5 w-3.5 text-news" />
                <span className="tabular-nums">
                  {totalStories.toLocaleString()}
                </span>
                <span className="text-muted-foreground">stories</span>
              </button>
            )}

            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => onOpenLibrary({ status: 'PENDING' })}
                className="inline-flex items-center gap-1.5 rounded-md border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 font-medium text-blue-400 hover:bg-blue-500/15"
              >
                <Clock3 className="h-3.5 w-3.5" />
                {pendingCount} in queue
              </button>
            )}

            {unclassifiedCount > 0 && (
              <button
                type="button"
                disabled={classifying}
                onClick={onClassifyUnsorted}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-medium text-amber-400 hover:bg-amber-500/15"
              >
                {classifying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {unclassifiedCount} unclassified
              </button>
            )}

            {failedCount > 0 && (
              <button
                type="button"
                onClick={() => onOpenLibrary({ status: 'FAILED' })}
                className="inline-flex items-center gap-1.5 rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1 font-medium text-destructive hover:bg-destructive/15"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {failedCount} failed
              </button>
            )}
          </div>
        </div>

        <Link
          href="/platform/news/circulation"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          Tune circulation
          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </Link>
      </div>

      {/* Main 2-Column Editorial Newsroom Layout */}
      <div className="grid gap-5 xl:grid-cols-[1.55fr_0.95fr]">
        {/* LEFT: On-Air Story Slides (What Readers Actually Receive) */}
        <Card className="border-border/80 shadow-sm">
          <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold">
                <TrendingUp className="h-4 w-4 text-news" />
                On-Air Story Lineup
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Exact slide order delivered to readers — pin, suppress, or
                inspect coverage and digest.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="Edition window"
                className="inline-flex items-center rounded-lg border border-border/80 bg-background p-0.5"
              >
                {WINDOWS.map((w) => (
                  <button
                    key={w.value}
                    type="button"
                    onClick={() => setWindow(w.value)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      window === w.value
                        ? 'bg-news text-news-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Refresh lineup"
                onClick={() => void previewQuery.refetch()}
              >
                <RefreshCw
                  className={cn(
                    'h-3.5 w-3.5',
                    previewQuery.isFetching && 'animate-spin'
                  )}
                />
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {previewQuery.isLoading ? (
              <div className="divide-y divide-border/60">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-3.5 p-4">
                    <Skeleton className="h-7 w-7 rounded-md" />
                    <Skeleton className="h-16 w-24 rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-4/5" />
                      <Skeleton className="h-3 w-2/3" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : previewQuery.isError ? (
              <div className="p-8 text-center text-xs text-destructive">
                Could not load the live story lineup.
              </div>
            ) : slides.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <Newspaper className="mb-2 h-7 w-7 text-muted-foreground opacity-40" />
                <p className="text-sm font-medium text-foreground">
                  No stories in the {window} edition
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Pull fresh sources or switch to This Week / This Month to see
                  older stories.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {slides.map((slide, idx) => {
                  const f = slide.featured;
                  const lc = LIFECYCLE_STYLES[f.lifecycle];
                  const ov = overrideByStory.get(f.story_id);
                  const hasDigest = (f.bullets?.filter(Boolean).length ?? 0) > 0;
                  const sources = f.source_count || f.member_count;

                  return (
                    <div
                      key={slide.slide_id}
                      className="group flex flex-col gap-3 p-4 transition-colors hover:bg-muted/25 sm:flex-row sm:items-start"
                    >
                      {/* Slide Rank + Thumbnail */}
                      <div className="flex items-start gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border/70 bg-muted/50 font-mono text-xs font-semibold text-foreground">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewSlide({ slide, rank: idx + 1 })
                          }
                          className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-border/70 bg-muted"
                        >
                          {f.thumbnail_url ? (
                            <img
                              src={f.thumbnail_url}
                              alt=""
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <Newspaper className="absolute inset-0 m-auto h-5 w-5 text-muted-foreground/40" />
                          )}
                        </button>
                      </div>

                      {/* Story Content & Delivery Signals */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              'gap-1 px-1.5 py-0 text-[10px] font-semibold uppercase',
                              lc.badge
                            )}
                          >
                            <span
                              className={cn('h-1.5 w-1.5 rounded-full', lc.dot)}
                            />
                            {lc.label}
                          </Badge>
                          {f.is_carryover && (
                            <Badge
                              variant="outline"
                              className="border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] text-amber-400"
                            >
                              Carryover
                            </Badge>
                          )}
                          {ov?.pin_to_top && (
                            <Badge className="bg-primary/20 px-1.5 py-0 text-[10px] text-primary">
                              Pinned
                            </Badge>
                          )}
                          {ov?.suppress && (
                            <Badge
                              variant="warning"
                              className="px-1.5 py-0 text-[10px]"
                            >
                              Suppressed
                            </Badge>
                          )}
                          {hasDigest ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                              <Sparkles className="h-2.5 w-2.5" />
                              AI digest
                            </span>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">
                              Excerpt fallback
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setPreviewSlide({ slide, rank: idx + 1 })
                          }
                          className="mt-1 block w-full text-start"
                        >
                          <h3
                            dir="auto"
                            className="font-editorial line-clamp-2 text-[15px] font-semibold leading-snug text-foreground group-hover:text-primary"
                          >
                            {f.title || f.label}
                          </h3>
                        </button>

                        {hasDigest ? (
                          <p
                            dir="auto"
                            className="mt-1 line-clamp-1 text-xs text-muted-foreground"
                          >
                            • {f.bullets?.[0]}
                          </p>
                        ) : f.excerpt ? (
                          <p
                            dir="auto"
                            className="mt-1 line-clamp-1 text-xs text-muted-foreground"
                          >
                            {f.excerpt}
                          </p>
                        ) : null}

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                            <Layers3 className="h-3 w-3 text-news" />
                            {sources} source{sources === 1 ? '' : 's'} ·{' '}
                            {f.member_count} post
                            {f.member_count === 1 ? '' : 's'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Link2 className="h-3 w-3" />
                            {slide.related.length} related
                          </span>
                          {f.last_member_at && (
                            <span>
                              Updated{' '}
                              {formatDistanceToNow(new Date(f.last_member_at), {
                                addSuffix: true,
                              })}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Fast Editorial Steering Controls */}
                      <div className="flex shrink-0 items-center gap-1 sm:flex-col sm:items-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-7 gap-1 px-2.5 text-xs"
                          onClick={() =>
                            setPreviewSlide({ slide, rank: idx + 1 })
                          }
                        >
                          <Eye className="h-3 w-3" />
                          Slide
                        </Button>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant={ov?.pin_to_top ? 'default' : 'ghost'}
                            className="h-7 w-7"
                            title={
                              ov?.pin_to_top ? 'Remove pin' : 'Pin to top'
                            }
                            aria-label="Pin story"
                            disabled={overrideBusy}
                            onClick={() =>
                              ov?.pin_to_top
                                ? handleClearOverride(f.story_id)
                                : handlePin(f.story_id)
                            }
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title="Suppress in feed"
                            aria-label="Suppress story"
                            disabled={overrideBusy}
                            onClick={() => handleSuppress(f.story_id)}
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            title="Exclude from feed"
                            aria-label="Exclude story"
                            disabled={overrideBusy}
                            onClick={() => handleExclude(f.story_id)}
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* RIGHT: Edition Windows, Active Steering & Ingestion Feed */}
        <div className="space-y-5">
          {/* Edition Windows Health (Today / Week / Month) */}
          <Card className="border-border/80 shadow-sm">
            <CardHeader className="flex-row items-center justify-between gap-2 border-b border-border/60 pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="h-4 w-4 text-news" />
                Edition Windows
              </CardTitle>
              <Link
                href="/platform/news/circulation"
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Policy →
              </Link>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {metricsQuery.isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-lg" />
                ))
              ) : metrics.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Window metrics unavailable.
                </p>
              ) : (
                metrics.map((m) => {
                  const total = Math.max(m.stories, 1);
                  const activeWin = m.window === window;
                  return (
                    <button
                      key={m.window}
                      type="button"
                      onClick={() => setWindow(m.window)}
                      className={cn(
                        'block w-full rounded-lg border p-3 text-start transition-colors',
                        activeWin
                          ? 'border-news/50 bg-news/5'
                          : 'border-border/70 bg-background/50 hover:border-border'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold capitalize text-foreground">
                          {m.window === 'today'
                            ? 'Today'
                            : m.window === 'week'
                              ? 'This Week'
                              : 'This Month'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {m.carryover > 0 && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
                              {m.carryover} carryover
                            </span>
                          )}
                          <span className="text-xs font-semibold tabular-nums text-foreground">
                            {m.stories}
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-muted">
                        {m.breaking > 0 && (
                          <div
                            className="bg-red-500"
                            style={{ width: `${(m.breaking / total) * 100}%` }}
                          />
                        )}
                        {m.active > 0 && (
                          <div
                            className="bg-emerald-500"
                            style={{ width: `${(m.active / total) * 100}%` }}
                          />
                        )}
                        {m.cooling > 0 && (
                          <div
                            className="bg-amber-500"
                            style={{ width: `${(m.cooling / total) * 100}%` }}
                          />
                        )}
                        {m.historical > 0 && (
                          <div
                            className="bg-slate-400"
                            style={{
                              width: `${(m.historical / total) * 100}%`,
                            }}
                          />
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] tabular-nums text-muted-foreground">
                        <span>Breaking {m.breaking}</span>
                        <span>Active {m.active}</span>
                        <span>Cooling {m.cooling}</span>
                        {m.historical > 0 && (
                          <span>Historical {m.historical}</span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Active Editorial Overrides (only prominent when overrides exist) */}
          <Card className="border-border/80 shadow-sm">
            <CardHeader className="flex-row items-center justify-between gap-2 border-b border-border/60 pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-news" />
                Editorial Overrides
                {overrides.length > 0 && (
                  <Badge variant="secondary" className="text-[10px] tabular-nums">
                    {overrides.length}
                  </Badge>
                )}
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => onOpenTopics()}
              >
                All stories
              </Button>
            </CardHeader>
            <CardContent className="pt-3.5">
              {overridesQuery.isLoading ? (
                <Skeleton className="h-12 w-full rounded-lg" />
              ) : overrides.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No stories are pinned, suppressed, or excluded. Use the
                  controls on any slide to steer the edition.
                </p>
              ) : (
                <div className="space-y-2">
                  {overrides.slice(0, 6).map((ov) => (
                    <div
                      key={ov.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {ov.pin_to_top && (
                            <Badge className="bg-primary/20 px-1.5 py-0 text-[10px] text-primary">
                              Pinned
                            </Badge>
                          )}
                          {ov.suppress && (
                            <Badge
                              variant="warning"
                              className="px-1.5 py-0 text-[10px]"
                            >
                              Suppressed
                            </Badge>
                          )}
                          {ov.exclude_from_feed && (
                            <Badge
                              variant="destructive"
                              className="px-1.5 py-0 text-[10px]"
                            >
                              Excluded
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 truncate text-xs text-foreground">
                          {ov.notes || ov.story_id}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0"
                        aria-label="Remove override"
                        disabled={overrideBusy}
                        onClick={() => handleClearOverride(ov.story_id)}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Failed Ingestion Alert (only rendered when there are actual failures!) */}
          {failedItems.length > 0 && (
            <Card className="border-destructive/40 shadow-sm">
              <CardHeader className="flex-row items-center justify-between gap-2 border-b border-destructive/20 pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-destructive">
                  <AlertTriangle className="h-4 w-4" />
                  Failed Ingestion ({failedCount})
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => onOpenLibrary({ status: 'FAILED' })}
                >
                  View all
                </Button>
              </CardHeader>
              <CardContent className="space-y-2 pt-3">
                {failedItems.map((item) => (
                  <CompactItemRow
                    key={item.id}
                    item={item}
                    onInspect={() => setInspectItem(item)}
                  />
                ))}
              </CardContent>
            </Card>
          )}

          {/* Latest Arrivals */}
          <Card className="border-border/80 shadow-sm">
            <CardHeader className="flex-row items-center justify-between gap-2 border-b border-border/60 pb-3">
              <CardTitle className="text-sm font-semibold">
                Latest Arrivals
              </CardTitle>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => onOpenLibrary()}
              >
                Library →
              </Button>
            </CardHeader>
            <CardContent className="space-y-2 pt-3">
              {recentNews.isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))
              ) : recentItems.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No items ingested yet.
                </p>
              ) : (
                recentItems.map((item) => (
                  <CompactItemRow
                    key={item.id}
                    item={item}
                    onInspect={() => setInspectItem(item)}
                  />
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <StorySlidePreviewSheet
        slide={previewSlide?.slide ?? null}
        rank={previewSlide?.rank}
        override={
          previewSlide
            ? overrideByStory.get(previewSlide.slide.featured.story_id)
            : undefined
        }
        busy={overrideBusy}
        onClose={() => setPreviewSlide(null)}
        onPin={handlePin}
        onSuppress={handleSuppress}
        onExclude={handleExclude}
        onClearOverride={handleClearOverride}
        onOpenStoryBoard={(storyId) => onOpenTopics(storyId)}
      />

      <NewsQuickInspectSheet
        item={inspectItem}
        onClose={() => setInspectItem(null)}
      />
    </div>
  );
}

function CompactItemRow({
  item,
  onInspect,
}: {
  item: ContentItem;
  onInspect: () => void;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-background/50 p-2 transition-colors hover:border-border hover:bg-muted/30">
      <button
        type="button"
        onClick={onInspect}
        className="relative h-10 w-12 shrink-0 overflow-hidden rounded bg-muted"
      >
        {item.thumbnail_url ? (
          <img
            src={item.thumbnail_url}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <Newspaper className="absolute inset-0 m-auto h-4 w-4 text-muted-foreground/50" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <Link
          href={`/platform/content/${item.id}`}
          dir="auto"
          className="block truncate text-xs font-medium text-foreground hover:text-primary hover:underline"
        >
          {item.title || '(untitled)'}
        </Link>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {item.source_name || item.type} ·{' '}
          {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0"
        aria-label="Quick inspect"
        onClick={onInspect}
      >
        <Eye className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
