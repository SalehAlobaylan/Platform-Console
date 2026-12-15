'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Columns3,
  LayoutGrid,
  Newspaper,
  Search,
  X,
} from 'lucide-react';

import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  useBulkDeleteNews,
  useBulkStatus,
  useDeleteStoryOverride,
  useStoryOverrides,
  useTopics,
  useUpsertStoryOverride,
} from '@/hooks/use-news';
import { useFeeds } from '@/hooks/use-feeds';
import { bulkSetStatus, previewNewsDelete } from '@/lib/api/cms/news';
import { TopicStageCard } from '@/components/platform/news/topic-stage-card';
import { TopicEditDialog } from '@/components/platform/news/topic-edit-dialog';
import {
  BulkConfirmDialog,
  type BulkConfirmConfig,
} from '@/components/platform/news/bulk-confirm-dialog';
import type { ContentStatus } from '@/types/platform/content';
import type {
  NewsStoryOverride,
  TopicSelection,
  TopicSummary,
} from '@/types/platform/news';

type Stage = 'PENDING' | 'READY' | 'ARCHIVED';
type StageFilter = Stage | 'ALL';
type ClusterFilter = 'all' | 'multi' | 'singletons' | 'overridden';
type SortMode = 'most' | 'views' | 'fewest' | 'alpha';
type ViewMode = 'grid' | 'board';

const COLUMNS: { status: Stage; title: string; accent: string }[] = [
  { status: 'READY', title: 'Live', accent: 'bg-emerald-500' },
  { status: 'PENDING', title: 'Queue', accent: 'bg-blue-500' },
  { status: 'ARCHIVED', title: 'Archived', accent: 'bg-slate-400' },
];

const KANBAN_COLUMNS: { status: Stage; title: string; accent: string }[] = [
  { status: 'PENDING', title: 'Queue', accent: 'bg-blue-500' },
  { status: 'READY', title: 'Live', accent: 'bg-emerald-500' },
  { status: 'ARCHIVED', title: 'Archived', accent: 'bg-slate-400' },
];

const TRANSITION: Record<
  Stage,
  { from: ContentStatus; to: ContentStatus; verb: string }
> = {
  PENDING: { from: 'PENDING', to: 'READY', verb: 'Publish' },
  READY: { from: 'READY', to: 'ARCHIVED', verb: 'Archive' },
  ARCHIVED: { from: 'ARCHIVED', to: 'READY', verb: 'Restore' },
};

function countFor(
  t: { ready: number; pending: number; archived: number },
  s: Stage
): number {
  return s === 'PENDING' ? t.pending : s === 'READY' ? t.ready : t.archived;
}

interface StoryEntry {
  key: string;
  id: string;
  label: string;
  count: number;
  avgViews: number;
  status: Stage;
  isUncategorized?: boolean;
  topic?: TopicSummary;
}

export function TopicBoard({
  onOpenTopic,
}: {
  onOpenTopic: (sel: TopicSelection) => void;
}) {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>('READY');
  const [clusterFilter, setClusterFilter] = useState<ClusterFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('most');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [confirm, setConfirm] = useState<BulkConfirmConfig | null>(null);
  const [edit, setEdit] = useState<{
    topic: { id: string; label: string };
    mode: 'rename' | 'merge';
  } | null>(null);

  const bulkStatus = useBulkStatus();
  const bulkDelete = useBulkDeleteNews();
  const overridesQuery = useStoryOverrides();
  const upsertOverride = useUpsertStoryOverride();
  const deleteOverride = useDeleteStoryOverride();

  const busy =
    bulkStatus.isPending ||
    bulkDelete.isPending ||
    upsertOverride.isPending ||
    deleteOverride.isPending;

  const overrideByStory = useMemo(() => {
    const map = new Map<string, NewsStoryOverride>();
    for (const ov of overridesQuery.data?.data ?? []) map.set(ov.story_id, ov);
    return map;
  }, [overridesQuery.data]);

  const { data: feedsData } = useFeeds();
  const publicBase = feedsData?.public_base;
  const rssUrlFor = (topicId: string): string | undefined =>
    publicBase
      ? `${publicBase}/api/v1/feed/rss.xml?story_id=${encodeURIComponent(topicId)}`
      : undefined;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useTopics({
    search: debounced || undefined,
    limit: 200,
  });
  const topics = useMemo(() => data?.data ?? [], [data]);
  const unc = data?.uncategorized;

  const sortEntries = useMemo(() => {
    return (entries: StoryEntry[]) => {
      const next = [...entries];
      if (sortMode === 'most') {
        next.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
      } else if (sortMode === 'views') {
        next.sort(
          (a, b) => b.avgViews - a.avgViews || b.count - a.count
        );
      } else if (sortMode === 'fewest') {
        next.sort((a, b) => a.count - b.count || a.label.localeCompare(b.label));
      } else {
        next.sort((a, b) => a.label.localeCompare(b.label));
      }
      return next;
    };
  }, [sortMode]);

  const entriesByStage = useMemo(() => {
    const map: Record<Stage, StoryEntry[]> = {
      PENDING: [],
      READY: [],
      ARCHIVED: [],
    };
    (['PENDING', 'READY', 'ARCHIVED'] as Stage[]).forEach((s) => {
      const uncCount = unc ? countFor(unc, s) : 0;
      const list: StoryEntry[] = [];
      if (uncCount > 0) {
        list.push({
          key: `none-${s}`,
          id: 'none',
          label: 'Uncategorized',
          count: uncCount,
          avgViews: 0,
          status: s,
          isUncategorized: true,
        });
      }
      for (const t of topics) {
        const c = countFor(t, s);
        if (c > 0) {
          list.push({
            key: `${t.id}-${s}`,
            id: t.id,
            label: t.label,
            count: c,
            avgViews: t.avg_views ?? 0,
            status: s,
            topic: t,
          });
        }
      }
      map[s] = sortEntries(list);
    });
    return map;
  }, [topics, unc, sortEntries]);

  const counts = {
    PENDING: entriesByStage.PENDING.length,
    READY: entriesByStage.READY.length,
    ARCHIVED: entriesByStage.ARCHIVED.length,
    ALL:
      entriesByStage.PENDING.length +
      entriesByStage.READY.length +
      entriesByStage.ARCHIVED.length,
  };

  const stageScopedEntries = useMemo(() => {
    if (stageFilter === 'ALL') {
      return sortEntries([
        ...entriesByStage.READY,
        ...entriesByStage.PENDING,
        ...entriesByStage.ARCHIVED,
      ]);
    }
    return entriesByStage[stageFilter];
  }, [stageFilter, entriesByStage, sortEntries]);

  const clusterCounts = useMemo(() => {
    let multi = 0;
    let singletons = 0;
    let overridden = 0;
    for (const e of stageScopedEntries) {
      if (!e.isUncategorized && e.count >= 2) multi += 1;
      if (!e.isUncategorized && e.count === 1) singletons += 1;
      if (overrideByStory.has(e.id)) overridden += 1;
    }
    return { multi, singletons, overridden };
  }, [stageScopedEntries, overrideByStory]);

  const visibleGridEntries = useMemo(() => {
    if (clusterFilter === 'multi') {
      return stageScopedEntries.filter(
        (e) => !e.isUncategorized && e.count >= 2
      );
    }
    if (clusterFilter === 'singletons') {
      return stageScopedEntries.filter(
        (e) => !e.isUncategorized && e.count === 1
      );
    }
    if (clusterFilter === 'overridden') {
      return stageScopedEntries.filter((e) => overrideByStory.has(e.id));
    }
    return stageScopedEntries;
  }, [stageScopedEntries, clusterFilter, overrideByStory]);

  const totalVisibleArticles = useMemo(
    () => visibleGridEntries.reduce((acc, e) => acc + e.count, 0),
    [visibleGridEntries]
  );

  const stageConfig = (
    topicId: string,
    label: string,
    status: Stage
  ): BulkConfirmConfig => {
    const tr = TRANSITION[status];
    return {
      title: `${tr.verb} all in "${label}"`,
      actionLabel: tr.verb,
      noun: 'article',
      preview: () =>
        bulkSetStatus({
          from_status: tr.from,
          to_status: tr.to,
          story_id: topicId,
          type: 'NEWS',
          dry_run: true,
        }).then((r) => r.updated_count),
      commit: () =>
        bulkStatus.mutateAsync({
          from_status: tr.from,
          to_status: tr.to,
          story_id: topicId,
          type: 'NEWS',
        }),
    };
  };

  const deleteAllConfig = (
    topicId: string,
    label: string
  ): BulkConfirmConfig => ({
    title: `Delete all content in "${label}"`,
    actionLabel: 'Delete',
    destructive: true,
    preview: async () => {
      const result = await previewNewsDelete({
        story_id: topicId,
        type: 'NEWS',
      });
      const id = result.id;
      if (!id) {
        if (result.count === 0) return 0;
        throw new Error('The owner did not return a review.');
      }
      return {
        count: result.count,
        expiresAt: result.expires_at,
        apply: () => bulkDelete.mutateAsync({ review_id: id }),
      };
    },
  });

  const renderEntryCard = (entry: StoryEntry, compact = false) => (
    <TopicStageCard
      key={entry.key}
      id={entry.id}
      label={entry.label}
      count={entry.count}
      avgViews={entry.avgViews}
      status={entry.status}
      override={overrideByStory.get(entry.id)}
      isUncategorized={entry.isUncategorized}
      busy={busy}
      compact={compact}
      rssUrl={rssUrlFor(entry.id)}
      onManage={() => onOpenTopic({ id: entry.id, label: entry.label })}
      onPrimary={() =>
        setConfirm(stageConfig(entry.id, entry.label, entry.status))
      }
      onPin={
        entry.isUncategorized
          ? undefined
          : () =>
              upsertOverride.mutate({
                storyId: entry.id,
                data: {
                  pin_to_top: true,
                  suppress: false,
                  exclude_from_feed: false,
                  importance_boost: 1.4,
                  notes: entry.label,
                },
              })
      }
      onSuppress={
        entry.isUncategorized
          ? undefined
          : () =>
              upsertOverride.mutate({
                storyId: entry.id,
                data: {
                  pin_to_top: false,
                  suppress: true,
                  exclude_from_feed: false,
                  importance_boost: 0.65,
                  notes: entry.label,
                },
              })
      }
      onExclude={
        entry.isUncategorized
          ? undefined
          : () =>
              upsertOverride.mutate({
                storyId: entry.id,
                data: {
                  pin_to_top: false,
                  suppress: false,
                  exclude_from_feed: true,
                  notes: entry.label,
                },
              })
      }
      onClearOverride={
        entry.isUncategorized ? undefined : () => deleteOverride.mutate(entry.id)
      }
      onRename={
        entry.isUncategorized
          ? undefined
          : () =>
              setEdit({
                topic: { id: entry.id, label: entry.label },
                mode: 'rename',
              })
      }
      onMerge={
        entry.isUncategorized
          ? undefined
          : () =>
              setEdit({
                topic: { id: entry.id, label: entry.label },
                mode: 'merge',
              })
      }
      onDeleteAll={
        entry.isUncategorized
          ? undefined
          : () => setConfirm(deleteAllConfig(entry.id, entry.label))
      }
    />
  );

  return (
    <div className="space-y-4">
      {/* Story Cluster & Steering Toolbar */}
      <div className="space-y-3 rounded-xl border border-border/80 bg-card p-3.5 shadow-sm">
        {/* Top Row: Stage Pills + Cluster Shape Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filter stories by stage"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-background p-0.5"
          >
            {COLUMNS.map((col) => {
              const active = viewMode === 'grid' && stageFilter === col.status;
              return (
                <button
                  key={col.status}
                  type="button"
                  onClick={() => {
                    setViewMode('grid');
                    setStageFilter(col.status);
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      active ? 'bg-primary-foreground' : col.accent
                    )}
                  />
                  <span>{col.title}</span>
                  <span
                    className={cn(
                      'rounded px-1 text-[10px] tabular-nums',
                      active
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-muted text-foreground/80'
                    )}
                  >
                    {counts[col.status]}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setViewMode('grid');
                setStageFilter('ALL');
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                viewMode === 'grid' && stageFilter === 'ALL'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <span>All</span>
              <span
                className={cn(
                  'rounded px-1 text-[10px] tabular-nums',
                  viewMode === 'grid' && stageFilter === 'ALL'
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-muted text-foreground/80'
                )}
              >
                {counts.ALL}
              </span>
            </button>
          </div>

          {viewMode === 'grid' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All clusters', count: stageScopedEntries.length },
                  { id: 'multi', label: 'Multi-article (2+)', count: clusterCounts.multi },
                  { id: 'singletons', label: 'Singletons (1)', count: clusterCounts.singletons },
                  { id: 'overridden', label: 'Overridden', count: clusterCounts.overridden },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setClusterFilter(chip.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
                    clusterFilter === chip.id
                      ? 'border-news/50 bg-news/12 text-foreground'
                      : 'border-border/70 bg-background text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span>{chip.label}</span>
                  <span className="text-[10px] tabular-nums opacity-75">
                    {chip.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Row: Search + Sort + Grid/Board Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3">
          <div className="relative min-w-[220px] max-w-md flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setConfirm(null);
                setSearch(e.target.value);
              }}
              placeholder="Search story clusters…"
              className="ps-9 pe-8"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setConfirm(null);
                  setSearch('');
                }}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'grid' && !isLoading && (
              <span className="hidden text-xs tabular-nums text-muted-foreground md:inline">
                {visibleGridEntries.length.toLocaleString()} stor
                {visibleGridEntries.length === 1 ? 'y' : 'ies'} ·{' '}
                {totalVisibleArticles.toLocaleString()} item
                {totalVisibleArticles === 1 ? '' : 's'}
              </span>
            )}

            <Select
              value={sortMode}
              onValueChange={(v) => setSortMode(v as SortMode)}
            >
              <SelectTrigger className="w-[165px]">
                <ArrowUpDown className="me-1.5 h-3.5 w-3.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="most">Largest clusters</SelectItem>
                <SelectItem value="views">Most viewed</SelectItem>
                <SelectItem value="fewest">Smallest clusters</SelectItem>
                <SelectItem value="alpha">Title A–Z</SelectItem>
              </SelectContent>
            </Select>

            <div
              role="group"
              aria-label="Layout view"
              className="inline-flex items-center rounded-lg border border-border/80 bg-background p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === 'grid'
                    ? 'bg-muted text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title="Grid view"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'board'}
                onClick={() => setViewMode('board')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === 'board'
                    ? 'bg-muted text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title="3-column stage board"
              >
                <Columns3 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Board</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {viewMode === 'grid' ? (
        isLoading ? (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <Skeleton key={i} className="h-36 w-full rounded-xl" />
            ))}
          </div>
        ) : visibleGridEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-card/40 px-4 py-16 text-center">
            <Newspaper className="mb-2 h-7 w-7 text-muted-foreground opacity-40" />
            <p className="text-sm font-medium text-foreground">
              {debounced
                ? `No story clusters matching "${debounced}"`
                : 'No stories match this filter'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Adjust the stage or cluster filter above to view other stories.
            </p>
          </div>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleGridEntries.map((entry) => renderEntryCard(entry, false))}
          </div>
        )
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {KANBAN_COLUMNS.map((col) => {
            const list = entriesByStage[col.status];
            return (
              <div
                key={col.status}
                className="flex min-h-[22rem] flex-col rounded-xl border border-border/80 bg-muted/20 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2 rounded-t-xl border-b border-border/60 bg-card/80 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className={cn('h-2 w-2 rounded-full', col.accent)} />
                    <h3 className="text-sm font-semibold text-foreground">
                      {col.title}
                    </h3>
                  </div>
                  <Badge
                    variant="secondary"
                    className="tabular-nums text-[11px]"
                  >
                    {list.length}
                  </Badge>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5 lg:max-h-[calc(100vh-16rem)]">
                  {isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-28 w-full rounded-xl" />
                    ))
                  ) : list.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border/70 px-3 py-10 text-center text-xs text-muted-foreground">
                      <Newspaper className="mb-1.5 h-5 w-5 opacity-40" />
                      No stories in {col.title.toLowerCase()}.
                    </div>
                  ) : (
                    list.map((entry) => renderEntryCard(entry, true))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BulkConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      <TopicEditDialog
        topic={edit?.topic ?? null}
        mode={edit?.mode ?? 'rename'}
        onClose={() => setEdit(null)}
      />
    </div>
  );
}
