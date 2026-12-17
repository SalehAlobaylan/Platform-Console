'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
} from 'react';
import { useRouter, useSearchParams } from '@/lib/navigation';
import { queueViewFilters, queueViewHref } from '@/lib/saved-console-views';
import { SaveQueueView } from '@/components/shared/save-queue-view';
import Link from '@/lib/console-link';
import { formatDistanceToNow } from 'date-fns';
import {
  Archive,
  ArrowUpDown,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  FolderInput,
  Instagram,
  LayoutGrid,
  List as ListIcon,
  MessageSquare,
  MessagesSquare,
  MoreHorizontal,
  Music2,
  Newspaper,
  PanelRight,
  Radio,
  RotateCcw,
  Rss,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import { toast } from '@/components/ui/toast';
import {
  NewsBulkBar,
  type BulkScope,
} from '@/components/platform/news/news-bulk-bar';
import { MoveToTopicDialog } from '@/components/platform/news/move-to-topic-dialog';
import {
  BulkConfirmDialog,
  type BulkConfirmConfig,
} from '@/components/platform/news/bulk-confirm-dialog';
import { NewsQuickInspectSheet } from '@/components/platform/news/news-quick-inspect';
import {
  useBulkDeleteNews,
  useBulkStatus,
  useDeleteNewsByIds,
  useSetNewsStatus,
  useTopicContent,
  useTopics,
} from '@/hooks/use-news';
import { listSourceNames } from '@/lib/api/cms/content';
import {
  triggerEnrichment,
  triggerBatchEnrichment,
  ENRICHMENT_BATCH_LIMIT,
} from '@/lib/api/cms/enrichment';
import {
  bulkSetStatus,
  previewNewsDelete,
  previewNewsDeleteIds,
} from '@/lib/api/cms/news';
import { cn } from '@/lib/utils';
import type { ContentItem, ContentStatus } from '@/types/platform/content';
import type { BulkSelection } from '@/types/platform/news';

const PAGE_LIMIT = 20;
const VIEW_STORAGE_KEY = 'news_library_view_mode';

export type NewsLibraryType = 'NEWS' | 'ARTICLE' | 'TWEET' | 'COMMENT';
type LibraryViewMode = 'grid' | 'list';

const TYPE_TABS: {
  value: NewsLibraryType;
  label: string;
  desk: string;
  icon: LucideIcon;
}[] = [
  { value: 'NEWS', label: 'News', desk: 'News desk', icon: Newspaper },
  { value: 'ARTICLE', label: 'Articles', desk: 'Articles', icon: FileText },
  { value: 'TWEET', label: 'Tweets', desk: 'Tweets', icon: MessageSquare },
  { value: 'COMMENT', label: 'Comments', desk: 'Comments', icon: MessagesSquare },
];

function isEditorialType(t: NewsLibraryType): boolean {
  return t === 'NEWS' || t === 'ARTICLE';
}

type StatusFilter = 'all' | ContentStatus;

const NEWS_STATUS_LABELS: Record<ContentStatus, string> = {
  PENDING: 'Queue',
  PROCESSING: 'Processing',
  READY: 'Live',
  FAILED: 'Failed',
  ARCHIVED: 'Archived',
};

const NEWS_STATUS_CHIPS: Record<ContentStatus, string> = {
  READY: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500',
  PENDING: 'border-blue-500/40 bg-blue-500/10 text-blue-500',
  PROCESSING: 'border-amber-500/40 bg-amber-500/10 text-amber-500',
  FAILED: 'border-destructive/40 bg-destructive/15 text-destructive',
  ARCHIVED: 'border-border bg-muted/60 text-muted-foreground',
};

const PRIMARY_BY_STATUS: Partial<
  Record<ContentStatus, { label: string; to: ContentStatus }>
> = {
  PENDING: { label: 'Publish', to: 'READY' },
  READY: { label: 'Archive', to: 'ARCHIVED' },
  ARCHIVED: { label: 'Restore', to: 'READY' },
  FAILED: { label: 'Re-queue', to: 'PENDING' },
};

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest', sort: 'created_at', order: 'desc' as const },
  {
    value: 'published',
    label: 'Recently published',
    sort: 'published_at',
    order: 'desc' as const,
  },
  { value: 'oldest', label: 'Oldest', sort: 'created_at', order: 'asc' as const },
  { value: 'title', label: 'Title A–Z', sort: 'title', order: 'asc' as const },
];

export function NewsLibrary() {
  const params = useSearchParams();
  const router = useRouter();
  const applied = queueViewFilters('news', params);
  const type = (applied.type ?? 'NEWS') as NewsLibraryType;
  const status = (applied.status ?? 'all') as StatusFilter;
  const topicId = applied.topic ?? 'all';
  const sourceName = applied.source ?? '';
  const dateFrom = applied.from ?? '';
  const dateTo = applied.to ?? '';
  const sortValue = applied.sort ?? 'newest';
  const debounced = applied.q ?? '';
  const [search, setSearch] = useState(debounced);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [inspectItem, setInspectItem] = useState<ContentItem | null>(null);
  const [viewMode, setViewMode] = useState<LibraryViewMode>('grid');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved === 'grid' || saved === 'list') setViewMode(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const changeViewMode = (mode: LibraryViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const requestedPage = Number(params.get('news_page') ?? '1');
  const page =
    Number.isSafeInteger(requestedPage) &&
    requestedPage > 0 &&
    requestedPage <= 100000
      ? requestedPage
      : 1;

  const pageHref = (next: number) =>
    queueViewHref('news', applied) + (next > 1 ? '&news_page=' + next : '');

  const openPage = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const href = event.currentTarget.getAttribute('href');
    if (!href) return;
    event.preventDefault();
    router.push(href, { scroll: false });
  };

  const isEditorial = isEditorialType(type);
  const setFilters = useCallback(
    (patch: Record<string, string>, replace = false) => {
      const next = queueViewHref('news', {
        ...queueViewFilters('news', params),
        ...patch,
      });
      if (replace)
        router.replace(next, { scroll: false, fromPath: '/platform/news' });
      else router.push(next, { scroll: false });
    },
    [params, router]
  );

  const switchType = (value: NewsLibraryType) => setFilters({ type: value });

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [scope, setScope] = useState<BulkScope>('page');
  const [confirm, setConfirm] = useState<BulkConfirmConfig | null>(null);
  const [move, setMove] = useState<{
    selection: BulkSelection;
    count: number;
  } | null>(null);
  const [sourceNames, setSourceNames] = useState<string[]>([]);

  const bulkStatus = useBulkStatus();
  const bulkDelete = useBulkDeleteNews();
  const deleteByIds = useDeleteNewsByIds();
  const busy =
    bulkStatus.isPending || bulkDelete.isPending || deleteByIds.isPending;

  useEffect(() => setSearch(debounced), [debounced, params]);
  useEffect(() => {
    if (search.trim() === debounced) return;
    const timer = setTimeout(
      () => setFilters({ q: search.trim() }, true),
      250
    );
    return () => clearTimeout(timer);
  }, [search, debounced, setFilters]);

  useEffect(() => {
    setSelected(new Set());
    setScope('page');
    setConfirm(null);
    setMove(null);
  }, [
    type,
    status,
    topicId,
    sourceName,
    search,
    debounced,
    dateFrom,
    dateTo,
    sortValue,
    page,
  ]);

  useEffect(() => {
    listSourceNames()
      .then(setSourceNames)
      .catch(() => setSourceNames([]));
  }, []);

  const topics = useTopics({ limit: 200 });
  const sortOpt =
    SORT_OPTIONS.find((o) => o.value === sortValue) ?? SORT_OPTIONS[0];

  const publishedRange = [
    dateFrom ? `gte:${dateFrom}T00:00:00Z` : '',
    dateTo ? `lte:${dateTo}T23:59:59Z` : '',
  ].filter(Boolean);

  const { data, isLoading, error } = useTopicContent(
    {
      type,
      story_id: topicId === 'all' ? undefined : topicId,
      status: status === 'all' ? undefined : status,
      source_name: sourceName || undefined,
      search: debounced || undefined,
      published_at: publishedRange.length ? publishedRange : undefined,
      sort: sortOpt.sort,
      order: sortOpt.order,
      page,
      limit: PAGE_LIMIT,
    },
    { paused: busy }
  );

  const items: ContentItem[] = useMemo(() => data?.data ?? [], [data]);
  const total = data?.total ?? 0;
  const totalPages = data?.total_pages ?? 1;
  const pageNumbers = useMemo(
    () => buildPagination(page, totalPages),
    [page, totalPages]
  );

  const filterSelection: BulkSelection = {
    type,
    story_id: topicId === 'all' ? undefined : topicId,
    status: status === 'all' ? undefined : status,
    source_name: sourceName || undefined,
  };

  const canSelectAll =
    !search && !debounced && !dateFrom && !dateTo && !error && !isLoading;
  const effectiveCount = scope === 'all' ? total : selected.size;
  const primary = status !== 'all' ? PRIMARY_BY_STATUS[status] : undefined;

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (status !== 'all')
      chips.push({
        key: 'status',
        label: `Status: ${NEWS_STATUS_LABELS[status]}`,
        clear: () => setFilters({ status: 'all' }),
      });
    if (isEditorial && topicId !== 'all') {
      const label =
        topicId === 'none'
          ? 'Uncategorized'
          : (topics.data?.data.find((t) => t.id === topicId)?.label ??
            'Saved story');
      chips.push({
        key: 'topic',
        label: `Story: ${label}`,
        clear: () => setFilters({ topic: 'all' }),
      });
    }
    if (sourceName)
      chips.push({
        key: 'source',
        label: `Source: ${sourceName}`,
        clear: () => setFilters({ source: '' }),
      });
    if (dateFrom || dateTo)
      chips.push({
        key: 'date',
        label: `Published: ${dateFrom || '…'} – ${dateTo || '…'}`,
        clear: () => setFilters({ from: '', to: '' }),
      });
    return chips;
  }, [
    status,
    isEditorial,
    topicId,
    topics.data,
    sourceName,
    dateFrom,
    dateTo,
    setFilters,
  ]);

  const activePreset =
    !sourceName && !dateFrom && !dateTo && topicId === 'all'
      ? status === 'all'
        ? 'all'
        : status
      : !sourceName &&
          !dateFrom &&
          !dateTo &&
          status === 'all' &&
          topicId === 'none'
        ? 'uncategorized'
        : 'custom';

  const applyPreset = (preset: string) => {
    if (preset === 'all') {
      setFilters({ status: 'all', topic: 'all' });
    } else if (preset === 'uncategorized') {
      setFilters({ status: 'all', topic: 'none' });
    } else {
      setFilters({ status: preset, topic: 'all' });
    }
  };

  const resetAllFilters = () => {
    setSearch('');
    router.push(queueViewHref('news', {}), { scroll: false });
  };

  const clearSelection = () => {
    setSelected(new Set());
    setScope('page');
  };

  const toggleOne = (id: string) => {
    setScope('page');
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allOnPage = items.length > 0 && items.every((i) => selected.has(i.id));
  const toggleAllOnPage = () => {
    setScope('page');
    setSelected((prev) => {
      const next = new Set(prev);
      for (const i of items) {
        if (allOnPage) next.delete(i.id);
        else next.add(i.id);
      }
      return next;
    });
  };

  const statusConfig = (to: ContentStatus, label: string): BulkConfirmConfig =>
    scope === 'all'
      ? {
          title: `${label} all matching items`,
          actionLabel: label,
          noun: 'item',
          preview: () =>
            bulkSetStatus({
              ...filterSelection,
              status: undefined,
              from_status: status === 'all' ? undefined : status,
              to_status: to,
              dry_run: true,
            }).then((r) => r.updated_count),
          commit: () =>
            bulkStatus.mutateAsync({
              ...filterSelection,
              status: undefined,
              from_status: status === 'all' ? undefined : status,
              to_status: to,
            }),
        }
      : {
          title: `${label} ${selected.size} selected`,
          actionLabel: label,
          noun: 'item',
          preview: async () => selected.size,
          commit: () =>
            bulkStatus.mutateAsync({ ids: [...selected], to_status: to }),
        };

  const deleteConfig = (): BulkConfirmConfig => {
    const ids = [...selected];
    const all = scope === 'all';
    return {
      title: all ? 'Delete all matching items' : `Delete ${ids.length} selected`,
      actionLabel: 'Delete',
      destructive: true,
      scopeLabel: all
        ? [
            type,
            status,
            sourceName,
            topicId !== 'all' ? `Story ${topicId}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : undefined,
      preview: async () => {
        if (!all) return previewNewsDeleteIds(ids);
        const review = await previewNewsDelete(filterSelection);
        const id = review.id;
        if (!id) {
          if (review.count === 0) return 0;
          throw new Error('The owner did not return a review.');
        }
        return {
          count: review.count,
          expiresAt: review.expires_at,
          apply: () => bulkDelete.mutateAsync({ review_id: id }),
        };
      },
      commit: all ? undefined : () => deleteByIds.mutateAsync(ids),
    };
  };

  const reEnrichConfig = (): BulkConfirmConfig => ({
    title: `Re-enrich ${selected.size} selected`,
    actionLabel: 'Re-enrich',
    noun: 'item',
    preview: async () => selected.size,
    commit: async () => {
      const ids = [...selected];
      for (let i = 0; i < ids.length; i += ENRICHMENT_BATCH_LIMIT) {
        await triggerBatchEnrichment(ids.slice(i, i + ENRICHMENT_BATCH_LIMIT));
      }
      toast({
        title: 'Enrichment triggered',
        description: `${ids.length} item${ids.length === 1 ? '' : 's'} queued.`,
        variant: 'success',
      });
    },
  });

  const singleDeleteConfig = (id: string): BulkConfirmConfig => ({
    title: 'Delete item',
    actionLabel: 'Delete',
    noun: 'item',
    destructive: true,
    preview: () => previewNewsDeleteIds([id]),
    commit: () => deleteByIds.mutateAsync([id]),
  });

  return (
    <div className="space-y-4">
      {/* Unified Editorial Toolbar Card */}
      <div className="space-y-3 rounded-xl border border-border/80 bg-card p-3.5 shadow-sm">
        {/* Top Row: Segmented Content Type Tabs + Count + Saved View + Grid/List Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              role="group"
              aria-label="Content type"
              className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border/80 bg-background p-0.5"
            >
              {TYPE_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={type === tab.value}
                  onClick={() => switchType(tab.value)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    type === tab.value
                      ? 'bg-news text-news-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <tab.icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="ms-1 text-xs tabular-nums text-muted-foreground">
              {isLoading
                ? 'Loading…'
                : `${error ? 'Unavailable' : data ? total.toLocaleString('en-US') : 'Loading…'} item${total === 1 ? '' : 's'}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SaveQueueView
              surface="news"
              filters={applied}
              disabled={search.trim() !== debounced}
            />

            <div
              role="group"
              aria-label="Library view mode"
              className="inline-flex items-center rounded-lg border border-border/80 bg-background p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'grid'}
                onClick={() => changeViewMode('grid')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === 'grid'
                    ? 'bg-muted text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title="Editorial card grid"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => changeViewMode('list')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === 'list'
                    ? 'bg-muted text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title="Compact list"
              >
                <ListIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Primary Search, Source, Sort & Filters Toggle */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search headlines…"
              value={search}
              onChange={(e) => {
                setConfirm(null);
                setMove(null);
                setScope('page');
                setSearch(e.target.value);
              }}
              maxLength={200}
              className="ps-8 pe-8"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearch('');
                  setFilters({ q: '' }, true);
                }}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Select
            value={sourceName || 'all'}
            onValueChange={(v) => setFilters({ source: v === 'all' ? '' : v })}
          >
            <SelectTrigger className="w-[175px]">
              <Rss className="me-1.5 h-3.5 w-3.5 text-muted-foreground" />
              <SelectValue placeholder="Source" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              {sourceName && !sourceNames.includes(sourceName) && (
                <SelectItem value={sourceName}>{sourceName}</SelectItem>
              )}
              {sourceNames.map((n) => (
                <SelectItem key={n} value={n}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={sortValue}
            onValueChange={(value) => setFilters({ sort: value })}
          >
            <SelectTrigger className="w-[165px]">
              <ArrowUpDown className="me-1.5 h-3.5 w-3.5 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            size="sm"
            variant={
              filtersOpen || activeFilterChips.length > 0
                ? 'secondary'
                : 'outline'
            }
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
          >
            <Filter className="me-1.5 h-3.5 w-3.5" />
            Filters
            {activeFilterChips.length > 0 && (
              <span className="ms-1.5 rounded-full bg-primary px-1.5 text-[10px] font-semibold tabular-nums text-primary-foreground">
                {activeFilterChips.length}
              </span>
            )}
          </Button>
        </div>

        {/* 1-Click Quick-Filter Triage Chips */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-2.5">
          <span className="me-1 text-[11px] font-medium text-muted-foreground">
            Quick views:
          </span>
          {[
            { id: 'all', label: 'All' },
            { id: 'READY', label: 'Live' },
            { id: 'PENDING', label: 'Queue' },
            { id: 'FAILED', label: 'Failed' },
            { id: 'ARCHIVED', label: 'Archived' },
            ...(isEditorial
              ? [{ id: 'uncategorized', label: 'Uncategorized' }]
              : []),
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
                activePreset === preset.id
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'border-border/70 bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground'
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Collapsible Advanced Filters Drawer */}
        {filtersOpen && (
          <div className="grid gap-3 border-t border-border/60 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Status
              </span>
              <Select
                value={status}
                onValueChange={(v) => setFilters({ status: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {Object.entries(NEWS_STATUS_LABELS).map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {isEditorial && (
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Story
                </span>
                <Select
                  value={topicId}
                  onValueChange={(value) => setFilters({ topic: value })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Story" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All stories</SelectItem>
                    <SelectItem value="none">Uncategorized</SelectItem>
                    {topicId !== 'all' &&
                      topicId !== 'none' &&
                      !topics.data?.data.some((t) => t.id === topicId) && (
                        <SelectItem value={topicId}>
                          Saved story filter
                        </SelectItem>
                      )}
                    {(topics.data?.data ?? []).map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                Published date range
              </span>
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setFilters({ from: e.target.value })}
                  aria-label="Published from"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setFilters({ to: e.target.value })}
                  aria-label="Published to"
                />
              </div>
            </div>
          </div>
        )}

        {/* Active Removable Filter Chips */}
        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-2.5">
            {activeFilterChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 text-[11px] text-foreground"
              >
                {chip.label}
                <button
                  type="button"
                  aria-label={`Remove ${chip.label}`}
                  onClick={chip.clear}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={resetAllFilters}
              className="ms-1 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <RotateCcw className="h-3 w-3" /> Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Bulk Bar */}
      <NewsBulkBar
        scope={scope}
        pageCount={selected.size}
        matchingTotal={total}
        canSelectAll={canSelectAll}
        busy={busy}
        onScope={(next) => {
          if (next === 'page' || canSelectAll) setScope(next);
        }}
        onClear={clearSelection}
        primaryLabel={primary?.label ?? null}
        onPrimary={
          primary
            ? () => {
                if (scope === 'page' || canSelectAll)
                  setConfirm(statusConfig(primary.to, primary.label));
              }
            : undefined
        }
        onReEnrich={() => setConfirm(reEnrichConfig())}
        onMove={
          isEditorial
            ? () => {
                if (scope === 'all' && !canSelectAll) return;
                setMove({
                  selection:
                    scope === 'all' ? filterSelection : { ids: [...selected] },
                  count: effectiveCount,
                });
              }
            : undefined
        }
        onDelete={() => {
          if (scope === 'page' || canSelectAll) setConfirm(deleteConfig());
        }}
      />

      {/* Selection Header Strip */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-card/70 px-4 py-2.5 shadow-sm">
        <div className="flex items-center gap-3">
          <Checkbox
            checked={allOnPage}
            onCheckedChange={toggleAllOnPage}
            aria-label="Select all on this page"
          />
          <span className="brand-overline text-muted-foreground">
            {TYPE_TABS.find((t) => t.value === type)?.desk}
          </span>
        </div>
        {totalPages > 1 && (
          <span className="text-[11px] tabular-nums text-muted-foreground">
            Page {page} of {totalPages}
          </span>
        )}
      </div>

      {/* Content Area: Visual Editorial Card Grid OR Compact Editorial List */}
      {isLoading ? (
        viewMode === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-xl border border-border/80 bg-card"
              >
                <Skeleton className="aspect-[16/9] w-full rounded-none" />
                <div className="space-y-2.5 p-4">
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y overflow-hidden rounded-xl border border-border/80 bg-card">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-start gap-3 px-4 py-3.5">
                <Skeleton className="mt-1 h-4 w-4" />
                <Skeleton className="h-16 w-24 rounded-md" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        )
      ) : error ? (
        <div className="rounded-xl border border-border/80 bg-card px-4 py-12 text-center text-sm text-destructive">
          Failed to load the library. Please try again.
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-card/40 px-4 py-16 text-center text-sm text-muted-foreground">
          <Newspaper className="h-6 w-6 opacity-40" />
          {data && page > Math.max(1, totalPages) ? (
            <>
              <p>This page is no longer available.</p>
              <Link
                href={pageHref(1)}
                className="text-primary underline underline-offset-4"
              >
                Back to first page
              </Link>
            </>
          ) : (
            <>
              <p className="font-medium text-foreground">
                No stories match your filters
              </p>
              {(activeFilterChips.length > 0 || debounced) && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-1"
                  onClick={resetAllFilters}
                >
                  <RotateCcw className="me-1.5 h-3.5 w-3.5" /> Reset filters
                </Button>
              )}
            </>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <NewsGridCard
              key={item.id}
              item={item}
              selected={selected.has(item.id)}
              onToggle={() => toggleOne(item.id)}
              onInspect={() => setInspectItem(item)}
              onMove={() =>
                setMove({ selection: { ids: [item.id] }, count: 1 })
              }
              onDelete={() => setConfirm(singleDeleteConfig(item.id))}
            />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm">
          <div className="divide-y divide-border/60">
            {items.map((item) => (
              <NewsRow
                key={item.id}
                item={item}
                selected={selected.has(item.id)}
                onToggle={() => toggleOne(item.id)}
                onInspect={() => setInspectItem(item)}
                onMove={() =>
                  setMove({ selection: { ids: [item.id] }, count: 1 })
                }
                onDelete={() => setConfirm(singleDeleteConfig(item.id))}
              />
            ))}
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href={page > 1 ? pageHref(page - 1) : undefined}
                onClick={openPage}
                aria-disabled={page <= 1}
                className={
                  page <= 1
                    ? 'pointer-events-none opacity-50'
                    : 'cursor-pointer'
                }
              />
            </PaginationItem>
            {pageNumbers.map((p, i) =>
              p === '…' ? (
                <PaginationItem key={`e-${i}`}>
                  <PaginationEllipsis />
                </PaginationItem>
              ) : (
                <PaginationItem key={p}>
                  <PaginationLink
                    href={pageHref(p)}
                    onClick={openPage}
                    isActive={p === page}
                    className="cursor-pointer"
                  >
                    {p}
                  </PaginationLink>
                </PaginationItem>
              )
            )}
            <PaginationItem>
              <PaginationNext
                href={page < totalPages ? pageHref(page + 1) : undefined}
                onClick={openPage}
                aria-disabled={page >= totalPages}
                className={
                  page >= totalPages
                    ? 'pointer-events-none opacity-50'
                    : 'cursor-pointer'
                }
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}

      <NewsQuickInspectSheet
        item={inspectItem}
        onClose={() => setInspectItem(null)}
        onMove={(it) => setMove({ selection: { ids: [it.id] }, count: 1 })}
      />

      <BulkConfirmDialog
        config={confirm}
        onClose={() => setConfirm(null)}
        onDone={clearSelection}
      />
      <MoveToTopicDialog
        selection={move?.selection ?? null}
        count={move?.count ?? 0}
        onClose={() => setMove(null)}
        onDone={clearSelection}
      />
    </div>
  );
}

interface NewsItemActionProps {
  item: ContentItem;
  selected: boolean;
  onToggle: () => void;
  onInspect: () => void;
  onMove: () => void;
  onDelete: () => void;
}

function NewsGridCard({
  item,
  selected,
  onToggle,
  onInspect,
  onMove,
  onDelete,
}: NewsItemActionProps) {
  const router = useRouter();
  const setStatus = useSetNewsStatus();
  const editorialItem = item.type === 'NEWS' || item.type === 'ARTICLE';

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(item.id);
      toast({ title: 'ID copied', description: item.id, variant: 'success' });
    } catch {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  const reEnrich = async () => {
    try {
      await triggerEnrichment(item.id, ['transcript', 'embedding', 'news']);
      toast({
        title: 'Enrichment triggered',
        description: item.title,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Enrichment failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'destructive',
      });
    }
  };

  return (
    <article
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-all hover:border-primary/40 hover:shadow-md',
        selected ? 'border-primary ring-1 ring-primary/30' : 'border-border/80'
      )}
    >
      {/* Visual 16:9 Thumbnail Header */}
      <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border/60 bg-muted/60">
        <button
          type="button"
          onClick={onInspect}
          className="block h-full w-full text-start focus-visible:outline-none"
          aria-label={`Quick inspect ${item.title}`}
        >
          {item.thumbnail_url ? (
            <img
              src={item.thumbnail_url}
              alt=""
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-muted/80 to-muted/30">
              <Newspaper className="h-9 w-9 text-muted-foreground/35" />
            </div>
          )}
        </button>

        {/* Top-Start Checkbox Overlay */}
        <div className="absolute start-2.5 top-2.5 rounded-md bg-background/85 p-1 shadow-sm backdrop-blur-sm">
          <Checkbox
            checked={selected}
            onCheckedChange={onToggle}
            aria-label={`Select ${item.title}`}
          />
        </div>

        {/* Top-End Status Pill Overlay */}
        <div className="absolute end-2.5 top-2.5">
          <Badge
            variant="outline"
            className={cn(
              'rounded-md bg-background/85 text-[10px] font-semibold uppercase tracking-wide backdrop-blur-sm',
              NEWS_STATUS_CHIPS[item.status]
            )}
          >
            {NEWS_STATUS_LABELS[item.status]}
          </Badge>
        </div>
      </div>

      {/* Editorial Body */}
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
          <DispatchPlatformBadge item={item} />
          {item.source_name && (
            <span className="font-semibold text-foreground/85">
              {item.source_name}
            </span>
          )}
          {item.published_at && (
            <span>
              ·{' '}
              {formatDistanceToNow(new Date(item.published_at), {
                addSuffix: true,
              })}
            </span>
          )}
        </div>

        <Link
          href={`/platform/content/${item.id}`}
          dir="auto"
          className="font-editorial line-clamp-2 min-h-[2.6rem] text-[15px] font-semibold leading-snug text-foreground hover:text-primary hover:underline"
          title={item.title}
        >
          {item.title || '(untitled)'}
        </Link>

        {item.excerpt && (
          <p
            dir="auto"
            className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground"
          >
            {item.excerpt}
          </p>
        )}

        {(item.topic_tags ?? []).length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {(item.topic_tags ?? []).slice(0, 3).map((tag) => (
              <span
                key={tag}
                dir="auto"
                className="rounded-md border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Card Action Footer */}
        <div className="mt-auto flex items-center justify-between gap-1.5 border-t border-border/50 pt-3">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7 flex-1 gap-1.5 text-xs"
            onClick={onInspect}
          >
            <Eye className="h-3.5 w-3.5" />
            Quick inspect
          </Button>

          {item.status === 'PENDING' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={setStatus.isPending}
              onClick={() =>
                setStatus.mutate({ ids: [item.id], toStatus: 'READY' })
              }
            >
              <Send className="me-1 h-3 w-3" /> Publish
            </Button>
          )}
          {item.status === 'READY' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={setStatus.isPending}
              onClick={() =>
                setStatus.mutate({ ids: [item.id], toStatus: 'ARCHIVED' })
              }
            >
              <Archive className="me-1 h-3 w-3" /> Archive
            </Button>
          )}
          {item.status === 'ARCHIVED' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={setStatus.isPending}
              onClick={() =>
                setStatus.mutate({ ids: [item.id], toStatus: 'READY' })
              }
            >
              <Undo2 className="me-1 h-3 w-3" /> Restore
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  aria-label="Card actions"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem
                onClick={() => router.push(`/platform/content/${item.id}`)}
              >
                <PanelRight className="me-2 h-4 w-4" /> Open detail
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  item.original_url && window.open(item.original_url, '_blank')
                }
                disabled={!item.original_url}
              >
                <ExternalLink className="me-2 h-4 w-4" /> Open original
              </DropdownMenuItem>
              <DropdownMenuItem onClick={copyId}>
                <Copy className="me-2 h-4 w-4" /> Copy ID
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Set status</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {(Object.keys(NEWS_STATUS_LABELS) as ContentStatus[]).map(
                    (s) => (
                      <DropdownMenuItem
                        key={s}
                        disabled={s === item.status || setStatus.isPending}
                        onClick={() =>
                          setStatus.mutate({ ids: [item.id], toStatus: s })
                        }
                      >
                        {NEWS_STATUS_LABELS[s]}
                      </DropdownMenuItem>
                    )
                  )}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              {editorialItem && (
                <DropdownMenuItem onClick={onMove}>
                  <FolderInput className="me-2 h-4 w-4" /> Move to story
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={reEnrich}>
                <Sparkles className="me-2 h-4 w-4" /> Re-enrich
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-destructive">
                <Trash2 className="me-2 h-4 w-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </article>
  );
}

function NewsRow({
  item,
  selected,
  onToggle,
  onInspect,
  onMove,
  onDelete,
}: NewsItemActionProps) {
  const router = useRouter();
  const setStatus = useSetNewsStatus();
  const editorialItem = item.type === 'NEWS' || item.type === 'ARTICLE';

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(item.id);
      toast({ title: 'ID copied', description: item.id, variant: 'success' });
    } catch {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  const reEnrich = async () => {
    try {
      await triggerEnrichment(item.id, ['transcript', 'embedding', 'news']);
      toast({
        title: 'Enrichment triggered',
        description: item.title,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Enrichment failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'destructive',
      });
    }
  };

  return (
    <div
      className={cn(
        'flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-muted/30',
        selected && 'bg-primary/5'
      )}
    >
      <Checkbox
        checked={selected}
        onCheckedChange={onToggle}
        aria-label={`Select ${item.title}`}
        className="mt-1"
      />

      <button
        type="button"
        onClick={onInspect}
        className="relative h-16 w-24 shrink-0 overflow-hidden rounded-md border bg-muted"
        aria-label={`Quick inspect ${item.title}`}
      >
        {item.thumbnail_url ? (
          <img
            src={item.thumbnail_url}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <Newspaper className="absolute inset-0 m-auto h-5 w-5 text-muted-foreground" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <Link
          href={`/platform/content/${item.id}`}
          dir="auto"
          className="font-editorial line-clamp-2 text-[15px] font-semibold leading-snug text-foreground hover:text-primary hover:underline"
          title={item.title}
        >
          {item.title || '(untitled)'}
        </Link>
        {item.excerpt && (
          <p
            dir="auto"
            className="mt-0.5 line-clamp-1 text-xs text-muted-foreground"
          >
            {item.excerpt}
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <DispatchPlatformBadge item={item} />
          {item.source_name && (
            <span className="font-medium text-foreground/85">
              {item.source_name}
            </span>
          )}
          {item.author && <span>· {item.author}</span>}
          {item.published_at && (
            <span>
              ·{' '}
              {formatDistanceToNow(new Date(item.published_at), {
                addSuffix: true,
              })}
            </span>
          )}
          {(item.topic_tags ?? []).slice(0, 2).map((tag) => (
            <span
              key={tag}
              dir="auto"
              className="rounded border border-border/70 bg-muted/40 px-1.5 py-px"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {item.status === 'PENDING' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="hidden h-7 px-2 text-xs sm:inline-flex"
            disabled={setStatus.isPending}
            onClick={() =>
              setStatus.mutate({ ids: [item.id], toStatus: 'READY' })
            }
          >
            <Send className="me-1 h-3 w-3" /> Publish
          </Button>
        )}
        <Badge
          variant="outline"
          className={cn(
            'rounded-sm text-[10px] uppercase tracking-wide',
            NEWS_STATUS_CHIPS[item.status]
          )}
        >
          {NEWS_STATUS_LABELS[item.status]}
        </Badge>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Quick inspect"
          title="Quick inspect"
          onClick={onInspect}
        >
          <Eye className="h-4 w-4" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Row actions"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={onInspect}>
              <Eye className="me-2 h-4 w-4" /> Quick inspect
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => router.push(`/platform/content/${item.id}`)}
            >
              <PanelRight className="me-2 h-4 w-4" /> Open detail
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                item.original_url && window.open(item.original_url, '_blank')
              }
              disabled={!item.original_url}
            >
              <ExternalLink className="me-2 h-4 w-4" /> Open original
            </DropdownMenuItem>
            <DropdownMenuItem onClick={copyId}>
              <Copy className="me-2 h-4 w-4" /> Copy ID
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Set status</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {(Object.keys(NEWS_STATUS_LABELS) as ContentStatus[]).map(
                  (s) => (
                    <DropdownMenuItem
                      key={s}
                      disabled={s === item.status || setStatus.isPending}
                      onClick={() =>
                        setStatus.mutate({ ids: [item.id], toStatus: s })
                      }
                    >
                      {NEWS_STATUS_LABELS[s]}
                    </DropdownMenuItem>
                  )
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {editorialItem && (
              <DropdownMenuItem onClick={onMove}>
                <FolderInput className="me-2 h-4 w-4" /> Move to story
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={reEnrich}>
              <Sparkles className="me-2 h-4 w-4" /> Re-enrich
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onDelete} className="text-destructive">
              <Trash2 className="me-2 h-4 w-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function DispatchPlatformBadge({ item }: { item: ContentItem }) {
  if (item.format !== 'DISPATCH' && item.format !== 'CAROUSEL') return null;
  const platform = String(
    item.source_provenance?.platform ?? item.source ?? ''
  ).toUpperCase();
  const isTikTok = platform === 'TIKTOK';
  const isInstagram = platform === 'INSTAGRAM';
  const isCarousel = item.format === 'CAROUSEL';
  const slideCount = item.slide_gallery?.length ?? 0;

  return (
    <span className="inline-flex items-center gap-1 rounded border border-sky-500/35 bg-sky-500/10 px-1.5 py-px text-[10px] font-semibold text-sky-600 dark:text-sky-400">
      {isTikTok ? (
        <Music2 className="h-3 w-3" />
      ) : isInstagram ? (
        <Instagram className="h-3 w-3" />
      ) : (
        <Radio className="h-3 w-3" />
      )}
      <span>
        {isCarousel
          ? `Carousel${slideCount > 0 ? ` (${slideCount})` : ''}`
          : 'Dispatch'}
        {isTikTok ? ' · TikTok' : isInstagram ? ' · Instagram' : ''}
      </span>
      {item.is_verified_official_source && (
        <ShieldCheck
          className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
          aria-label="Verified official account"
        />
      )}
    </span>
  );
}

function buildPagination(current: number, total: number): Array<number | '…'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const out: Array<number | '…'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push('…');
  for (let p = start; p <= end; p += 1) out.push(p);
  if (end < total - 1) out.push('…');
  out.push(total);
  return out;
}
