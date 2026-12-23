'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Link from '@/lib/console-link';
import { useRouter } from '@/lib/navigation';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Filter,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  PauseCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Rss,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import {
  useContent,
  useDeleteContentByIds,
  useMediaSizeStats,
} from '@/hooks/use-content';
import {
  useBulkTriggerStt,
  useCancelTranscriptionBatch,
  useTranscriptionBatches,
  useTriggerStt,
} from '@/hooks/use-transcription';
import { listSourceNames } from '@/lib/api/cms/content';
import {
  useBulkRequestMediaAcquisition,
  useHoldMediaAcquisition,
  useMediaAcquisitionConfig,
  useRequestMediaAcquisition,
} from '@/hooks/use-media-acquisition';
import {
  CAPTION_STATE_LABELS,
  CAPTION_STATE_VARIANTS,
  CONTENT_STATUS_LABELS,
  CONTENT_STATUS_VARIANTS,
  type CaptionState,
  type ContentItem,
  type ContentStatus,
  type ContentType,
  type ListContentParams,
  type TranscriptQualityStatus,
  type TranscriptQualitySummary,
  type TranscriptionJobStatus,
  type TranscriptionJobSummary,
} from '@/types/platform/content';
import {
  ActiveTranscriptionBatchBanner,
  formatMediaBytes,
  MediaCorpusOverview,
  MediaGallerySkeleton,
} from './media-library-visuals';
import { MediaQuickInspectSheet } from './media-drawers';

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

function captionStateOf(item: ContentItem): CaptionState {
  if (item.caption_state) return item.caption_state;
  return item.has_transcript ? 'stt_done' : 'none';
}

const UNKNOWN_SOURCE = 'Unknown source';
const STT_ESTIMATED_COST_PER_HOUR_USD = 0.26;
const MB = 1024 * 1024;
const GB = 1024 * MB;
const LARGE_MEDIA_WARNING_BYTES = 500 * MB;

type ItemScope = 'parents' | 'chapters' | 'all';

const ITEM_SCOPE_OPTIONS: { value: ItemScope; label: string }[] = [
  { value: 'parents', label: 'Episodes' },
  { value: 'chapters', label: 'Chapters' },
  { value: 'all', label: 'All' },
];

const STATUS_OPTIONS: (ContentStatus | 'all')[] = [
  'all',
  'READY',
  'PROCESSING',
  'FAILED',
  'PENDING',
];

const CAPTION_FILTERS: { value: CaptionState | 'all'; label: string }[] = [
  { value: 'all', label: 'All transcripts' },
  { value: 'youtube_auto', label: 'Needs enrichment' },
  { value: 'youtube_human', label: 'Human caption' },
  { value: 'stt_done', label: 'STT transcript' },
];

const ACQUISITION_FILTERS = [
  { value: 'all', label: 'All acquisition states' },
  { value: 'awaiting_download', label: 'Awaiting download' },
  { value: 'queued', label: 'Queued' },
  { value: 'downloading', label: 'Downloading' },
  { value: 'preparing', label: 'Preparing media' },
  { value: 'ready', label: 'Media ready' },
  { value: 'reconciling', label: 'Reconciling' },
  { value: 'failed', label: 'Acquisition failed' },
] as const;

type AcquisitionFilterValue = (typeof ACQUISITION_FILTERS)[number]['value'];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest', sort: 'published_at', order: 'desc' as const },
  { value: 'oldest', label: 'Oldest', sort: 'published_at', order: 'asc' as const },
  { value: 'longest', label: 'Longest', sort: 'duration_sec', order: 'desc' as const },
  { value: 'shortest', label: 'Shortest', sort: 'duration_sec', order: 'asc' as const },
  { value: 'largest', label: 'Largest file', sort: 'file_size_bytes', order: 'desc' as const },
  { value: 'smallest', label: 'Smallest file', sort: 'file_size_bytes', order: 'asc' as const },
  { value: 'title', label: 'Title A–Z', sort: 'title', order: 'asc' as const },
];

type SizeFilterValue =
  | 'all'
  | 'untracked'
  | 'lt_100mb'
  | '100_500mb'
  | '500mb_1gb'
  | '1_2gb'
  | 'gt_2gb';

const SIZE_FILTERS: {
  value: SizeFilterValue;
  label: string;
  min?: number;
  max?: number;
  sizeTracked?: 'tracked' | 'untracked' | 'all';
}[] = [
  { value: 'all', label: 'All sizes', sizeTracked: 'all' },
  { value: 'untracked', label: 'Untracked', sizeTracked: 'untracked' },
  { value: 'lt_100mb', label: '<100 MB', min: 1, max: 100 * MB - 1, sizeTracked: 'tracked' },
  { value: '100_500mb', label: '100–500 MB', min: 100 * MB, max: 500 * MB - 1, sizeTracked: 'tracked' },
  { value: '500mb_1gb', label: '500 MB–1 GB', min: 500 * MB, max: GB - 1, sizeTracked: 'tracked' },
  { value: '1_2gb', label: '1–2 GB', min: GB, max: 2 * GB - 1, sizeTracked: 'tracked' },
  { value: 'gt_2gb', label: '>2 GB', min: 2 * GB, sizeTracked: 'tracked' },
];

type JobFilterValue = TranscriptionJobStatus | 'auto_repair_queued' | 'all';

const JOB_FILTERS: { value: JobFilterValue; label: string }[] = [
  { value: 'all', label: 'All jobs' },
  { value: 'auto_repair_queued', label: 'Auto repair queued' },
  { value: 'queued', label: 'Queued' },
  { value: 'running', label: 'Running' },
  { value: 'failed', label: 'Failed' },
  { value: 'writeback_failed', label: 'Writeback failed' },
  { value: 'canceled', label: 'Canceled' },
];

const QUALITY_FILTERS: { value: TranscriptQualityStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All quality' },
  { value: 'needs_review', label: 'Needs review' },
  { value: 'auto_repair', label: 'Auto repair' },
  { value: 'ok', label: 'OK' },
];

const JOB_STATUS_LABELS: Record<TranscriptionJobStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  skipped: 'Skipped',
  succeeded: 'Succeeded',
  failed: 'Failed',
  writeback_failed: 'Writeback failed',
  canceled: 'Canceled',
};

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

const QUALITY_STATUS_LABELS: Record<TranscriptQualityStatus, string> = {
  ok: 'OK',
  needs_review: 'Needs review',
  auto_repair: 'Auto repair',
};

const QUALITY_STATUS_VARIANTS: Record<
  TranscriptQualityStatus,
  'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline' | 'info'
> = {
  ok: 'success',
  needs_review: 'warning',
  auto_repair: 'destructive',
};

function formatUsd(value?: number): string {
  if (!value || value <= 0) return '$0.00';
  return `$${value.toFixed(2)}`;
}

function formatDateShort(value?: string): string {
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

function renderQualitySummary(quality?: TranscriptQualitySummary) {
  if (!quality)
    return <span className="text-xs text-muted-foreground">Not scored</span>;
  const issueLabel = quality.issue_codes.length
    ? `${quality.issue_codes.length} issue${quality.issue_codes.length === 1 ? '' : 's'}`
    : 'No issues';
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      <Badge variant={QUALITY_STATUS_VARIANTS[quality.status]}>
        {QUALITY_STATUS_LABELS[quality.status]} · {Math.round(quality.score * 100)}%
      </Badge>
      <span className="text-xs text-muted-foreground">{issueLabel}</span>
    </div>
  );
}

function renderJobSummary(job?: TranscriptionJobSummary) {
  if (!job)
    return <span className="text-xs text-muted-foreground">No jobs yet</span>;
  const reason = job.error_message || job.skip_reason;
  const cost =
    job.actual_cost_usd > 0
      ? formatUsd(job.actual_cost_usd)
      : job.reserved_cost_usd > 0
        ? `${formatUsd(job.reserved_cost_usd)} reserved`
        : formatUsd(job.estimated_cost_usd);
  return (
    <div className="space-y-1 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={JOB_STATUS_VARIANTS[job.status]}>
          {JOB_STATUS_LABELS[job.status]}
        </Badge>
        {job.provider && (
          <span className="text-muted-foreground">{job.provider}</span>
        )}
      </div>
      <div className="tabular-nums text-muted-foreground">
        <bdi dir="ltr">
          {formatDateShort(job.completed_at || job.started_at || job.created_at)}
        </bdi>{' '}
        · {cost}
      </div>
      {job.writeback_status && (
        <div className="text-muted-foreground">
          Writeback: {job.writeback_status}
          {job.writeback_error ? ` · ${job.writeback_error}` : ''}
        </div>
      )}
      {reason && (
        <div
          className="line-clamp-2 max-w-44 text-muted-foreground"
          title={reason}
        >
          {reason}
        </div>
      )}
    </div>
  );
}

function estimateSttCost(items: ContentItem[]): number {
  return items.reduce(
    (sum, item) =>
      sum + ((item.duration_sec ?? 0) / 3600) * STT_ESTIMATED_COST_PER_HOUR_USD,
    0
  );
}

function readUrlParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(key);
}

export function MediaList({ type }: { type: ContentType }) {
  const router = useRouter();
  const hydratedRef = useRef(false);

  const [page, setPage] = useState(() => {
    const raw = Number(readUrlParam('page'));
    return Number.isInteger(raw) && raw >= 1 ? raw : 1;
  });
  const [itemScope, setItemScope] = useState<ItemScope>(() => {
    const v = readUrlParam('scope');
    return v === 'chapters' || v === 'all' ? v : 'parents';
  });
  const [searchInput, setSearchInput] = useState(() => readUrlParam('q') ?? '');
  const [search, setSearch] = useState(() => (readUrlParam('q') ?? '').trim());
  const [status, setStatus] = useState<ContentStatus | 'all'>(() => {
    const v = readUrlParam('status');
    return v && STATUS_OPTIONS.includes(v as ContentStatus | 'all')
      ? (v as ContentStatus | 'all')
      : 'all';
  });
  const [captionFilter, setCaptionFilter] = useState<CaptionState | 'all'>(() => {
    const v = readUrlParam('caption');
    return v && CAPTION_FILTERS.some((f) => f.value === v)
      ? (v as CaptionState | 'all')
      : 'all';
  });
  const [acquisitionFilter, setAcquisitionFilter] = useState<AcquisitionFilterValue>(
    () => {
      const v = readUrlParam('acq');
      return v && ACQUISITION_FILTERS.some((f) => f.value === v)
        ? (v as AcquisitionFilterValue)
        : 'all';
    }
  );
  const [jobFilter, setJobFilter] = useState<JobFilterValue>(() => {
    const v = readUrlParam('job');
    return v && JOB_FILTERS.some((f) => f.value === v)
      ? (v as JobFilterValue)
      : 'all';
  });
  const [qualityFilter, setQualityFilter] = useState<
    TranscriptQualityStatus | 'all'
  >(() => {
    const v = readUrlParam('quality');
    return v && QUALITY_FILTERS.some((f) => f.value === v)
      ? (v as TranscriptQualityStatus | 'all')
      : 'all';
  });
  const [sizeFilter, setSizeFilter] = useState<SizeFilterValue>(() => {
    const v = readUrlParam('size');
    return v && SIZE_FILTERS.some((f) => f.value === v)
      ? (v as SizeFilterValue)
      : 'all';
  });
  const [source, setSource] = useState<string>(
    () => readUrlParam('source') ?? 'all'
  );
  const [dateFrom, setDateFrom] = useState(() => readUrlParam('from') ?? '');
  const [dateTo, setDateTo] = useState(() => readUrlParam('to') ?? '');
  const [sortValue, setSortValue] = useState(() => {
    const v = readUrlParam('sort');
    return v && SORT_OPTIONS.some((o) => o.value === v) ? v : 'newest';
  });
  const [groupBy, setGroupBy] = useState(() => readUrlParam('group') !== '0');
  const [view, setView] = useState<'gallery' | 'table'>(() =>
    readUrlParam('view') === 'table' ? 'table' : 'gallery'
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sourceNames, setSourceNames] = useState<string[]>([]);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [inspectItem, setInspectItem] = useState<ContentItem | null>(null);
  const [sttConfirm, setSttConfirm] = useState<ContentItem[] | null>(null);
  const [acquisitionConfirm, setAcquisitionConfirm] = useState<
    ContentItem[] | null
  >(null);
  const [deleteConfirm, setDeleteConfirm] = useState<ContentItem[] | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const triggerStt = useTriggerStt();
  const bulkTriggerStt = useBulkTriggerStt();
  const cancelBatch = useCancelTranscriptionBatch();
  const { data: activeBatches } = useTranscriptionBatches({
    status: 'active',
    limit: 5,
  });
  const deleteByIds = useDeleteContentByIds();
  const requestAcquisition = useRequestMediaAcquisition();
  const holdAcquisition = useHoldMediaAcquisition();
  const bulkRequestAcquisition = useBulkRequestMediaAcquisition();
  const acquisitionConfig = useMediaAcquisitionConfig();

  const activeBatch = activeBatches?.data[0];

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      return;
    }
    setPage(1);
    setSelected(new Set());
  }, [
    type,
    itemScope,
    search,
    status,
    captionFilter,
    acquisitionFilter,
    jobFilter,
    qualityFilter,
    sizeFilter,
    source,
    dateFrom,
    dateTo,
    sortValue,
    groupBy,
  ]);

  // Sync active filters, sort, grouping, view mode, and page to URL query params
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const setOrDel = (k: string, val: string | null | undefined, def?: string) => {
      if (!val || val === def) url.searchParams.delete(k);
      else url.searchParams.set(k, val);
    };
    setOrDel('scope', itemScope, 'parents');
    setOrDel('q', search);
    setOrDel('status', status, 'all');
    setOrDel('caption', captionFilter, 'all');
    setOrDel('acq', acquisitionFilter, 'all');
    setOrDel('job', jobFilter, 'all');
    setOrDel('quality', qualityFilter, 'all');
    setOrDel('size', sizeFilter, 'all');
    setOrDel('source', source, 'all');
    setOrDel('from', dateFrom);
    setOrDel('to', dateTo);
    setOrDel('sort', sortValue, 'newest');
    setOrDel('group', groupBy ? '' : '0');
    setOrDel('view', view, 'gallery');
    setOrDel('page', page > 1 ? String(page) : '');
    window.history.replaceState(window.history.state, '', url);
  }, [
    itemScope,
    search,
    status,
    captionFilter,
    acquisitionFilter,
    jobFilter,
    qualityFilter,
    sizeFilter,
    source,
    dateFrom,
    dateTo,
    sortValue,
    groupBy,
    view,
    page,
  ]);

  useEffect(() => {
    listSourceNames()
      .then(setSourceNames)
      .catch(() => setSourceNames([]));
  }, []);

  const sortOpt =
    SORT_OPTIONS.find((o) => o.value === sortValue) ?? SORT_OPTIONS[0];
  const sortParam = groupBy ? `source_name,${sortOpt.sort}` : sortOpt.sort;
  const orderParam = groupBy ? `asc,${sortOpt.order}` : sortOpt.order;
  const sizeOpt =
    SIZE_FILTERS.find((option) => option.value === sizeFilter) ??
    SIZE_FILTERS[0];

  const publishedRange = useMemo(
    () =>
      [
        dateFrom ? `gte:${dateFrom}T00:00:00Z` : '',
        dateTo ? `lte:${dateTo}T23:59:59Z` : '',
      ].filter(Boolean),
    [dateFrom, dateTo]
  );

  const contentFilters = useMemo<ListContentParams>(
    () => ({
      type,
      item_scope: itemScope === 'all' ? undefined : itemScope,
      search: search || undefined,
      published_at: publishedRange.length ? publishedRange : undefined,
      status: status === 'all' ? undefined : status,
      caption_state: captionFilter === 'all' ? undefined : captionFilter,
      media_acquisition_state:
        acquisitionFilter === 'all' ? undefined : acquisitionFilter,
      transcription_status:
        jobFilter === 'all'
          ? undefined
          : jobFilter === 'auto_repair_queued'
            ? 'queued'
            : jobFilter,
      transcription_trigger:
        jobFilter === 'auto_repair_queued' ? 'auto_quality' : undefined,
      quality_status: qualityFilter === 'all' ? undefined : qualityFilter,
      source_name: source === 'all' ? undefined : source,
      min_size_bytes: sizeOpt.min,
      max_size_bytes: sizeOpt.max,
      size_tracked:
        sizeOpt.sizeTracked === 'all' ? undefined : sizeOpt.sizeTracked,
    }),
    [
      type,
      itemScope,
      search,
      publishedRange,
      status,
      captionFilter,
      acquisitionFilter,
      jobFilter,
      qualityFilter,
      source,
      sizeOpt.min,
      sizeOpt.max,
      sizeOpt.sizeTracked,
    ]
  );

  const { data, isLoading } = useContent(
    {
      ...contentFilters,
      page,
      limit: groupBy ? 50 : 20,
      sort: sortParam,
      order: orderParam,
    },
    { paused: bulkBusy }
  );
  const mediaSizeStats = useMediaSizeStats(contentFilters, {
    paused: bulkBusy,
  });

  const items = useMemo(() => data?.data ?? [], [data?.data]);
  const total = data?.total ?? 0;
  const totalPages = data?.total_pages ?? 1;

  const groups = useMemo(() => {
    const map = new Map<string, ContentItem[]>();
    for (const it of items) {
      const key = it.source_name || UNKNOWN_SOURCE;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(it);
    }
    return Array.from(map.entries());
  }, [items]);

  // Smart batch selection helpers for the current page
  const enrichmentEligibleIds = useMemo(
    () =>
      items
        .filter((i) => captionStateOf(i) === 'youtube_auto' && i.media_url)
        .map((i) => i.id),
    [items]
  );
  const awaitingDownloadIds = useMemo(
    () =>
      items
        .filter((i) => i.media_acquisition_state === 'awaiting_download')
        .map((i) => i.id),
    [items]
  );

  const selectedItems = useMemo(
    () => items.filter((i) => selected.has(i.id)),
    [items, selected]
  );
  const selectedBytes = selectedItems.reduce(
    (sum, item) => sum + Math.max(0, item.file_size_bytes ?? 0),
    0
  );
  const selectedUntracked = selectedItems.filter(
    (item) => !item.file_size_bytes || item.file_size_bytes <= 0
  ).length;
  const selectedEstimatedStt = estimateSttCost(
    selectedItems.filter((i) => i.media_url)
  );
  const sttConfirmBytes = (sttConfirm ?? []).reduce(
    (sum, item) => sum + Math.max(0, item.file_size_bytes ?? 0),
    0
  );
  const sttConfirmUntracked = (sttConfirm ?? []).filter(
    (item) => !item.file_size_bytes || item.file_size_bytes <= 0
  ).length;
  const sttConfirmEstimatedCost = estimateSttCost(sttConfirm ?? []);
  const acquisitionDuration = (acquisitionConfirm ?? []).reduce(
    (sum, item) => sum + Math.max(0, item.duration_sec ?? 0),
    0
  );
  const allSelected =
    items.length > 0 && items.every((i) => selected.has(i.id));

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (status !== 'all')
      chips.push({
        key: 'status',
        label: `Status: ${CONTENT_STATUS_LABELS[status]}`,
        clear: () => setStatus('all'),
      });
    if (captionFilter !== 'all')
      chips.push({
        key: 'caption',
        label: `Transcript: ${CAPTION_FILTERS.find((f) => f.value === captionFilter)?.label ?? captionFilter}`,
        clear: () => setCaptionFilter('all'),
      });
    if (qualityFilter !== 'all')
      chips.push({
        key: 'quality',
        label: `Quality: ${QUALITY_STATUS_LABELS[qualityFilter]}`,
        clear: () => setQualityFilter('all'),
      });
    if (jobFilter !== 'all')
      chips.push({
        key: 'job',
        label: `Job: ${JOB_FILTERS.find((f) => f.value === jobFilter)?.label ?? jobFilter}`,
        clear: () => setJobFilter('all'),
      });
    if (sizeFilter !== 'all')
      chips.push({
        key: 'size',
        label: `Size: ${sizeOpt.label}`,
        clear: () => setSizeFilter('all'),
      });
    if (acquisitionFilter !== 'all')
      chips.push({
        key: 'acq',
        label: `Acquisition: ${ACQUISITION_FILTERS.find((f) => f.value === acquisitionFilter)?.label ?? acquisitionFilter}`,
        clear: () => setAcquisitionFilter('all'),
      });
    if (source !== 'all')
      chips.push({
        key: 'source',
        label: `Source: ${source}`,
        clear: () => setSource('all'),
      });
    if (dateFrom || dateTo)
      chips.push({
        key: 'date',
        label: `Published: ${dateFrom || '…'} – ${dateTo || '…'}`,
        clear: () => {
          setDateFrom('');
          setDateTo('');
        },
      });
    return chips;
  }, [
    status,
    captionFilter,
    qualityFilter,
    jobFilter,
    sizeFilter,
    sizeOpt.label,
    acquisitionFilter,
    source,
    dateFrom,
    dateTo,
  ]);

  const resetAllFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatus('all');
    setCaptionFilter('all');
    setQualityFilter('all');
    setJobFilter('all');
    setSizeFilter('all');
    setAcquisitionFilter('all');
    setSource('all');
    setDateFrom('');
    setDateTo('');
  };

  const activePreset =
    status === 'all' &&
    source === 'all' &&
    !dateFrom &&
    !dateTo &&
    captionFilter === 'all' &&
    acquisitionFilter === 'all' &&
    qualityFilter === 'all' &&
    jobFilter === 'all' &&
    sizeFilter === 'all'
      ? 'all'
      : captionFilter === 'youtube_auto' &&
          acquisitionFilter === 'all' &&
          qualityFilter === 'all' &&
          jobFilter === 'all' &&
          sizeFilter === 'all'
        ? 'needs_enrichment'
        : acquisitionFilter === 'awaiting_download' &&
            captionFilter === 'all' &&
            qualityFilter === 'all' &&
            jobFilter === 'all' &&
            sizeFilter === 'all'
          ? 'awaiting_download'
          : qualityFilter === 'needs_review' &&
              captionFilter === 'all' &&
              acquisitionFilter === 'all' &&
              jobFilter === 'all' &&
              sizeFilter === 'all'
            ? 'needs_review'
            : jobFilter === 'failed' &&
                captionFilter === 'all' &&
                acquisitionFilter === 'all' &&
                qualityFilter === 'all' &&
                sizeFilter === 'all'
              ? 'failed_jobs'
              : sizeFilter === 'untracked' &&
                  captionFilter === 'all' &&
                  acquisitionFilter === 'all' &&
                  qualityFilter === 'all' &&
                  jobFilter === 'all'
                ? 'untracked'
                : 'custom';

  const applyPreset = (preset: string) => {
    setStatus('all');
    setCaptionFilter('all');
    setAcquisitionFilter('all');
    setQualityFilter('all');
    setJobFilter('all');
    setSizeFilter('all');
    if (preset === 'needs_enrichment') setCaptionFilter('youtube_auto');
    if (preset === 'awaiting_download')
      setAcquisitionFilter('awaiting_download');
    if (preset === 'needs_review') setQualityFilter('needs_review');
    if (preset === 'failed_jobs') setJobFilter('failed');
    if (preset === 'untracked') setSizeFilter('untracked');
  };

  const setMany = (ids: string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  const toggleAll = () =>
    setMany(
      items.map((i) => i.id),
      !allSelected
    );
  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleCollapse = (src: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(src)) next.delete(src);
      else next.add(src);
      return next;
    });

  const runStt = async (targets: ContentItem[]) => {
    setSttConfirm(null);
    if (targets.length === 1) {
      triggerStt.mutate(targets[0].id);
      return;
    }
    setBulkBusy(true);
    await bulkTriggerStt
      .mutateAsync(targets.map((t) => t.id))
      .catch(() => undefined);
    setBulkBusy(false);
    setSelected(new Set());
  };

  const runDelete = (targets: ContentItem[]) => {
    setDeleteConfirm(null);
    deleteByIds.mutate(targets.map((t) => t.id));
    setSelected(new Set());
  };

  const runAcquisition = async (targets: ContentItem[]) => {
    setAcquisitionConfirm(null);
    if (targets.length === 1) {
      requestAcquisition.mutate(targets[0].id);
      return;
    }
    setBulkBusy(true);
    await bulkRequestAcquisition
      .mutateAsync(targets.map((item) => item.id))
      .catch(() => undefined);
    setBulkBusy(false);
    setSelected(new Set());
  };

  const copyId = (id: string) => {
    navigator.clipboard?.writeText(id);
    toast({ title: 'ID copied', variant: 'success' });
  };

  const colSpan = 8;

  const renderActions = (item: ContentItem, triggerClassName?: string) => {
    const state = captionStateOf(item);
    const hasMedia = !!item.media_url;
    const isReT = state === 'stt_done' || state === 'youtube_human';
    const studioItemId = item.parent_content_item_id || item.id;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className={cn('h-8 w-8', triggerClassName)}
              aria-label="Item actions"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onClick={() => setInspectItem(item)}>
            <Eye className="me-2 h-4 w-4" /> Quick inspect &amp; preview
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              router.push(`/platform/media/atomization?tab=studio&item=${studioItemId}`)
            }
          >
            <Clapperboard className="me-2 h-4 w-4" /> Open in Media Studio
          </DropdownMenuItem>
          {item.media_acquisition_state === 'awaiting_download' && (
            <DropdownMenuItem onClick={() => setAcquisitionConfirm([item])}>
              <Download className="me-2 h-4 w-4" /> Download &amp; process
            </DropdownMenuItem>
          )}
          {item.media_acquisition_state === 'queued' && (
            <DropdownMenuItem
              disabled={holdAcquisition.isPending}
              onClick={() => holdAcquisition.mutate(item.id)}
            >
              <PauseCircle className="me-2 h-4 w-4" /> Hold queue
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            disabled={!hasMedia}
            onClick={() => setSttConfirm([item])}
          >
            {isReT ? (
              <RefreshCw className="me-2 h-4 w-4" />
            ) : (
              <Sparkles className="me-2 h-4 w-4" />
            )}
            {isReT ? 'Re-transcribe with STT' : 'Enrich with STT'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => copyId(item.id)}>
            <Copy className="me-2 h-4 w-4" /> Copy ID
          </DropdownMenuItem>
          {item.original_url && (
            <DropdownMenuItem
              render={
                <a href={item.original_url} target="_blank" rel="noreferrer">
                  <ExternalLink className="me-2 h-4 w-4" /> Open original
                </a>
              }
              nativeButton={false}
            />
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={() => setDeleteConfirm([item])}
          >
            <Trash2 className="me-2 h-4 w-4" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const renderCard = (item: ContentItem) => {
    const state = captionStateOf(item);
    const approved = !!item.transcript_approved_at;
    const job = item.latest_transcription_job;
    const jobIsLive =
      job &&
      ['queued', 'running', 'failed', 'writeback_failed'].includes(job.status);
    const isSelected = selected.has(item.id);
    const sizeText = formatMediaBytes(item.file_size_bytes, '');
    const studioItemId = item.parent_content_item_id || item.id;
    const isAwaitingDownload =
      item.media_acquisition_state === 'awaiting_download';

    return (
      <div
        key={item.id}
        className={cn(
          'group relative flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm transition-all hover:border-border hover:shadow-md',
          isSelected && 'border-primary ring-1 ring-primary'
        )}
      >
        <div className="relative aspect-video w-full overflow-hidden bg-muted">
          <Link
            href={`/platform/media/atomization?tab=studio&item=${studioItemId}`}
            className="absolute inset-0"
          >
            {item.thumbnail_url ? (
              <img
                src={item.thumbnail_url}
                alt=""
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />
            ) : (
              <Clapperboard className="absolute inset-0 m-auto h-6 w-6 text-muted-foreground" />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/70" />
          </Link>

          <div className="absolute start-2 top-2 rounded-md bg-black/50 p-1 backdrop-blur-sm">
            <Checkbox
              checked={isSelected}
              onCheckedChange={() => toggleOne(item.id)}
              aria-label="Select item"
              className="border-white/80"
            />
          </div>

          <div className="absolute end-2 top-2 flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Quick inspect and preview"
              title="Quick inspect & preview"
              onClick={() => setInspectItem(item)}
              className="h-7 w-7 rounded-md bg-black/50 text-white backdrop-blur-sm hover:bg-black/75 hover:text-white"
            >
              {item.media_url ? (
                <Play className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </Button>
            {renderActions(
              item,
              'h-7 w-7 rounded-md bg-black/50 text-white backdrop-blur-sm hover:bg-black/75 hover:text-white'
            )}
          </div>

          {isAwaitingDownload ? (
            <Badge
              variant="info"
              className="pointer-events-none absolute bottom-2 start-2"
            >
              Awaiting download
            </Badge>
          ) : item.status !== 'READY' ? (
            <Badge
              variant={CONTENT_STATUS_VARIANTS[item.status]}
              className="pointer-events-none absolute bottom-2 start-2"
            >
              {CONTENT_STATUS_LABELS[item.status]}
            </Badge>
          ) : null}

          {/* Clean combined bottom-right duration + size chip */}
          <span
            className="pointer-events-none absolute bottom-2 end-2 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[11px] leading-none tabular-nums text-white backdrop-blur-sm"
            title={
              item.file_size_bytes
                ? `${item.file_size_bytes.toLocaleString()} bytes`
                : 'Size not tracked'
            }
          >
            {formatDuration(item.duration_sec)}
            {sizeText ? ` · ${sizeText}` : ''}
          </span>
        </div>

        <div className="flex flex-1 flex-col gap-1.5 p-3.5">
          <Link
            href={`/platform/media/atomization?tab=studio&item=${studioItemId}`}
            dir="auto"
            title={item.title}
            className="line-clamp-2 text-sm font-medium leading-snug text-foreground hover:text-primary hover:underline"
          >
            <bdi dir="auto">{item.title || '(untitled)'}</bdi>
          </Link>
          {item.source_name && (
            <span className="truncate text-xs text-muted-foreground">
              {item.source_name}
            </span>
          )}

          {isAwaitingDownload && (
            <Button
              size="sm"
              className="mt-1 w-full"
              onClick={() => setAcquisitionConfirm([item])}
            >
              <Download className="me-1.5 h-3.5 w-3.5" /> Download &amp; process
            </Button>
          )}
          {item.media_acquisition_state === 'queued' && (
            <Button
              size="sm"
              variant="outline"
              className="mt-1 w-full"
              disabled={holdAcquisition.isPending}
              onClick={() => holdAcquisition.mutate(item.id)}
            >
              <PauseCircle className="me-1.5 h-3.5 w-3.5" /> Hold queue
            </Button>
          )}

          <div className="mt-auto flex flex-wrap items-center gap-1 pt-1.5">
            <Badge variant={CAPTION_STATE_VARIANTS[state]} className="text-[10px]">
              {CAPTION_STATE_LABELS[state]}
            </Badge>
            {(item.child_count ?? 0) > 0 && (
              <Link
                href={`/platform/media/atomization?tab=studio&item=${item.id}`}
                className="inline-flex"
              >
                <Badge
                  variant="secondary"
                  className="cursor-pointer text-[10px] hover:bg-secondary/80"
                  title="Atomized chapters — open in Media Studio"
                >
                  <Scissors className="me-1 h-2.5 w-2.5" />
                  {item.child_count} chapter{item.child_count === 1 ? '' : 's'}
                </Badge>
              </Link>
            )}
            {item.parent_content_item_id && (
              <Badge variant="outline" className="text-[10px]">
                <Scissors className="me-1 h-2.5 w-2.5" /> Chapter
              </Badge>
            )}
            {item.transcript_quality && (
              <Badge
                variant={QUALITY_STATUS_VARIANTS[item.transcript_quality.status]}
                className="text-[10px]"
              >
                {QUALITY_STATUS_LABELS[item.transcript_quality.status]} ·{' '}
                {Math.round(item.transcript_quality.score * 100)}%
              </Badge>
            )}
            {approved && (
              <Badge
                variant="outline"
                className="text-[10px]"
                title={`Approved by ${item.transcript_approved_by || 'admin'}`}
              >
                <ShieldCheck className="me-0.5 h-3 w-3" /> Approved
              </Badge>
            )}
            {item.storage_tier && (
              <Badge variant="outline" className="uppercase text-[10px]">
                {item.storage_tier}
              </Badge>
            )}
            {item.media_suitability &&
              !['suitable', 'unknown'].includes(
                item.media_suitability.toLowerCase()
              ) && (
                <Badge variant="warning" className="capitalize text-[10px]">
                  {item.media_suitability.replaceAll('_', ' ')}
                </Badge>
              )}
            {jobIsLive && job && (
              <Badge variant={JOB_STATUS_VARIANTS[job.status]} className="text-[10px]">
                {JOB_STATUS_LABELS[job.status]}
              </Badge>
            )}
            {item.media_acquisition_state &&
              item.media_acquisition_state !== 'ready' &&
              !isAwaitingDownload && (
                <Badge
                  variant={
                    item.media_acquisition_state === 'failed'
                      ? 'destructive'
                      : 'secondary'
                  }
                  className="text-[10px]"
                >
                  {item.media_acquisition_phase ||
                    item.media_acquisition_state.replaceAll('_', ' ')}
                </Badge>
              )}
          </div>
        </div>
      </div>
    );
  };

  const cardGrid = (cardItems: ContentItem[]) => (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {cardItems.map(renderCard)}
    </div>
  );

  const renderRow = (item: ContentItem) => {
    const state = captionStateOf(item);
    const approved = !!item.transcript_approved_at;
    const studioItemId = item.parent_content_item_id || item.id;
    const isAwaitingDownload =
      item.media_acquisition_state === 'awaiting_download';
    return (
      <TableRow key={item.id} className="hover:bg-muted/30">
        <TableCell>
          <Checkbox
            checked={selected.has(item.id)}
            onCheckedChange={() => toggleOne(item.id)}
            aria-label="Select row"
          />
        </TableCell>
        <TableCell className="max-w-0">
          <div className="flex items-center gap-3">
            <Link
              href={`/platform/media/atomization?tab=studio&item=${studioItemId}`}
              className="relative h-10 w-16 shrink-0 overflow-hidden rounded-md bg-muted"
            >
              {item.thumbnail_url ? (
                <img
                  src={item.thumbnail_url}
                  alt=""
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <Clapperboard className="absolute inset-0 m-auto h-4 w-4 text-muted-foreground" />
              )}
            </Link>
            <div className="min-w-0">
              <Link
                href={`/platform/media/atomization?tab=studio&item=${studioItemId}`}
                dir="auto"
                className="block truncate font-medium text-foreground hover:text-primary hover:underline"
                title={item.title}
              >
                <bdi dir="auto">{item.title || '(untitled)'}</bdi>
              </Link>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                {item.source_name && !groupBy && (
                  <span className="truncate text-xs text-muted-foreground">
                    {item.source_name}
                  </span>
                )}
                {(item.child_count ?? 0) > 0 && (
                  <Badge variant="secondary" className="text-[10px]">
                    <Scissors className="me-1 h-2.5 w-2.5" />
                    {item.child_count} chapter{item.child_count === 1 ? '' : 's'}
                  </Badge>
                )}
                {item.parent_content_item_id && (
                  <Badge variant="outline" className="text-[10px]">
                    <Scissors className="me-1 h-2.5 w-2.5" /> Chapter
                  </Badge>
                )}
                {item.media_suitability &&
                  !['suitable', 'unknown'].includes(
                    item.media_suitability.toLowerCase()
                  ) && (
                    <Badge variant="warning" className="capitalize text-[10px]">
                      {item.media_suitability.replaceAll('_', ' ')}
                    </Badge>
                  )}
              </div>
            </div>
          </div>
        </TableCell>
        <TableCell>
          <div className="space-y-1">
            {isAwaitingDownload ? (
              <Badge variant="info">Awaiting download</Badge>
            ) : (
              <Badge variant={CONTENT_STATUS_VARIANTS[item.status]}>
                {CONTENT_STATUS_LABELS[item.status]}
              </Badge>
            )}
            {item.media_acquisition_state &&
              item.media_acquisition_state !== 'ready' &&
              !isAwaitingDownload && (
                <Badge
                  variant={
                    item.media_acquisition_state === 'failed'
                      ? 'destructive'
                      : 'secondary'
                  }
                  className="block w-fit text-[10px]"
                >
                  {item.media_acquisition_phase ||
                    item.media_acquisition_state.replaceAll('_', ' ')}
                </Badge>
              )}
          </div>
        </TableCell>
        <TableCell className="tabular-nums text-sm">
          {formatDuration(item.duration_sec)}
        </TableCell>
        <TableCell
          className="tabular-nums text-sm"
          title={
            item.file_size_bytes
              ? `${item.file_size_bytes.toLocaleString()} bytes`
              : 'Size not tracked'
          }
        >
          <div>{formatMediaBytes(item.file_size_bytes)}</div>
          {item.storage_tier && (
            <span className="text-[10px] uppercase text-muted-foreground">
              {item.storage_tier}
            </span>
          )}
        </TableCell>
        <TableCell>
          <div className="space-y-1">
            <Badge variant={CAPTION_STATE_VARIANTS[state]}>
              {CAPTION_STATE_LABELS[state]}
            </Badge>
            {renderQualitySummary(item.transcript_quality)}
            {approved && (
              <Badge
                variant="outline"
                title={`Approved by ${item.transcript_approved_by || 'admin'}`}
              >
                <ShieldCheck className="me-1 h-3 w-3" />
                Approved
              </Badge>
            )}
          </div>
        </TableCell>
        <TableCell>{renderJobSummary(item.latest_transcription_job)}</TableCell>
        <TableCell className="text-end">
          <div className="flex items-center justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Quick inspect and preview"
              title="Quick inspect & preview"
              onClick={() => setInspectItem(item)}
            >
              {item.media_url ? (
                <Play className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </Button>
            {item.media_acquisition_state === 'awaiting_download' && (
              <Button size="sm" onClick={() => setAcquisitionConfirm([item])}>
                <Download className="me-1.5 h-3.5 w-3.5" /> Download &amp; process
              </Button>
            )}
            {item.media_acquisition_state === 'queued' && (
              <Button
                size="sm"
                variant="outline"
                disabled={holdAcquisition.isPending}
                onClick={() => holdAcquisition.mutate(item.id)}
              >
                <PauseCircle className="me-1.5 h-3.5 w-3.5" /> Hold queue
              </Button>
            )}
            {renderActions(item)}
          </div>
        </TableCell>
      </TableRow>
    );
  };

  return (
    <div className="space-y-4">
      {activeBatch && (
        <ActiveTranscriptionBatchBanner
          batch={activeBatch}
          onCancel={(id) => cancelBatch.mutate(id)}
          canceling={cancelBatch.isPending}
        />
      )}

      {/* Storage Footprint + Live Transcript/Source Distribution Strip */}
      <MediaCorpusOverview
        stats={mediaSizeStats.data}
        statsLoading={mediaSizeStats.isLoading}
        items={items}
        total={total}
      />

      {acquisitionConfig.data && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-card/80 px-3.5 py-2.5 text-xs shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={acquisitionConfig.data.default_mode === 'manual' ? 'secondary' : 'info'}>
              Acquisition: {acquisitionConfig.data.default_mode === 'manual' ? 'Manual (by request)' : 'Automatic'}
            </Badge>
            <span className="text-muted-foreground">
              {acquisitionConfig.data.default_mode === 'manual'
                ? 'Discovered episodes wait in Awaiting download until you click Download & process.'
                : 'Discovered episodes queue for download automatically.'}
            </span>
          </div>
          <Link
            href="/platform/media/sources?tab=policy"
            className="font-medium text-primary hover:underline"
          >
            Policy settings
          </Link>
        </div>
      )}

      {/* Focused Primary Toolbar + Quick Triage Presets */}
      <div className="space-y-3 rounded-xl border border-border/80 bg-card p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={`Search ${type.toLowerCase()} titles…`}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="ps-8 pe-8"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchInput('');
                  setSearch('');
                }}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            className="flex items-center gap-0.5 rounded-lg border border-border/80 bg-background p-0.5"
            role="group"
            aria-label="Library scope"
          >
            {ITEM_SCOPE_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                type="button"
                size="sm"
                variant="ghost"
                className={cn(
                  'h-7 px-2.5 text-xs',
                  itemScope === opt.value &&
                    'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
                )}
                onClick={() => setItemScope(opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </div>

          {sourceNames.length > 0 && (
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger className="w-[170px]">
                <Rss className="me-1.5 h-3.5 w-3.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sources</SelectItem>
                {sourceNames.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Select value={sortValue} onValueChange={setSortValue}>
            <SelectTrigger className="w-[145px]">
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
            variant={groupBy ? 'secondary' : 'outline'}
            onClick={() => setGroupBy((g) => !g)}
            title="Group items by their source"
          >
            <Layers className="me-1.5 h-3.5 w-3.5" /> Group by source
          </Button>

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

          <div className="flex items-center gap-0.5 rounded-lg border border-border/80 bg-background p-0.5">
            <Button
              size="sm"
              variant="ghost"
              className={cn(
                'h-7 px-2',
                view === 'gallery' &&
                  'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
              )}
              onClick={() => setView('gallery')}
              title="Gallery view"
              aria-label="Gallery view"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={cn(
                'h-7 px-2',
                view === 'table' &&
                  'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
              )}
              onClick={() => setView('table')}
              title="Table view"
              aria-label="Table view"
            >
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* 1-Click Quick-Filter Triage Chips */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-2.5">
          <span className="me-1 text-[11px] font-medium text-muted-foreground">
            Quick views:
          </span>
          {[
            { id: 'all', label: 'All items' },
            { id: 'needs_enrichment', label: 'Needs enrichment' },
            { id: 'awaiting_download', label: 'Awaiting download' },
            { id: 'needs_review', label: 'Weak quality' },
            { id: 'failed_jobs', label: 'Failed jobs' },
            { id: 'untracked', label: 'Untracked size' },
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
                onValueChange={(v) => setStatus(v as ContentStatus | 'all')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s === 'all' ? 'All statuses' : CONTENT_STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Transcript state
              </span>
              <Select
                value={captionFilter}
                onValueChange={(v) =>
                  setCaptionFilter(v as CaptionState | 'all')
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAPTION_FILTERS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Transcript quality
              </span>
              <Select
                value={qualityFilter}
                onValueChange={(v) =>
                  setQualityFilter(v as TranscriptQualityStatus | 'all')
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {QUALITY_FILTERS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                STT job status
              </span>
              <Select
                value={jobFilter}
                onValueChange={(v) => setJobFilter(v as JobFilterValue)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {JOB_FILTERS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                File size
              </span>
              <Select
                value={sizeFilter}
                onValueChange={(v) => setSizeFilter(v as SizeFilterValue)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SIZE_FILTERS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Acquisition state
              </span>
              <Select
                value={acquisitionFilter}
                onValueChange={(value) =>
                  setAcquisitionFilter(value as AcquisitionFilterValue)
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACQUISITION_FILTERS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                Published date range
              </span>
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  aria-label="Published from"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  aria-label="Published to"
                />
              </div>
            </div>
          </div>
        )}

        {/* Active Filter Pills */}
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
              <RotateCcw className="h-3 w-3" /> Reset all
            </button>
          </div>
        )}
      </div>

      {/* Bulk Action Bar OR Result Summary + Smart Selection Helpers */}
      {selected.size > 0 ? (
        <div className="sticky top-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-card/95 px-4 py-2.5 text-sm shadow-md backdrop-blur-sm">
          <span className="font-semibold tabular-nums text-foreground">
            {selected.size} selected
          </span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {formatMediaBytes(selectedBytes, '0 B')} tracked
            {selectedUntracked > 0 ? ` · ${selectedUntracked} untracked` : ''}
            {selectedEstimatedStt > 0
              ? ` · ~${formatUsd(selectedEstimatedStt)} est. STT`
              : ''}
          </span>
          <div className="flex-1" />
          {selectedItems.some(
            (item) => item.media_acquisition_state === 'awaiting_download'
          ) && (
            <Button
              size="sm"
              variant="outline"
              disabled={bulkBusy}
              onClick={() =>
                setAcquisitionConfirm(
                  selectedItems.filter(
                    (item) =>
                      item.media_acquisition_state === 'awaiting_download'
                  )
                )
              }
            >
              <Download className="me-1.5 h-3.5 w-3.5" /> Download &amp; process
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={bulkBusy}
            onClick={() =>
              setSttConfirm(selectedItems.filter((i) => i.media_url))
            }
          >
            {bulkBusy ? (
              <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="me-1.5 h-3.5 w-3.5" />
            )}
            Re-transcribe
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={bulkBusy}
            onClick={() => setDeleteConfirm(selectedItems)}
          >
            <Trash2 className="me-1.5 h-3.5 w-3.5" /> Delete
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            {view === 'gallery' && items.length > 0 && (
              <Checkbox
                checked={allSelected}
                onCheckedChange={toggleAll}
                aria-label="Select all on this page"
              />
            )}
            <p className="tabular-nums">
              {isLoading
                ? 'Loading items…'
                : `${total.toLocaleString('en-US')} ${type.toLowerCase()} ${
                    itemScope === 'parents'
                      ? 'episode'
                      : itemScope === 'chapters'
                        ? 'chapter'
                        : 'item'
                  }${total === 1 ? '' : 's'}${
                    groupBy
                      ? ` · ${groups.length} source${groups.length === 1 ? '' : 's'} on this page`
                      : ''
                  }`}
            </p>
            {!isLoading && enrichmentEligibleIds.length > 0 && (
              <button
                type="button"
                onClick={() => setMany(enrichmentEligibleIds, true)}
                className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
              >
                Select needing enrichment ({enrichmentEligibleIds.length})
              </button>
            )}
            {!isLoading && awaitingDownloadIds.length > 0 && (
              <button
                type="button"
                onClick={() => setMany(awaitingDownloadIds, true)}
                className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/20"
              >
                Select awaiting download ({awaitingDownloadIds.length})
              </button>
            )}
          </div>
          {totalPages > 1 && (
            <span className="tabular-nums">
              Page {page} of {totalPages}
            </span>
          )}
        </div>
      )}

      {/* Main Content Area: Gallery or Table */}
      {view === 'gallery' ? (
        isLoading ? (
          <MediaGallerySkeleton count={8} />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/15 py-16 text-center">
            <Clapperboard className="h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm font-medium text-foreground">
              No matching {type.toLowerCase()} items
            </p>
            <p className="text-xs text-muted-foreground">
              Try adjusting your search or clearing active filters.
            </p>
            {(activeFilterChips.length > 0 || search) && (
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={resetAllFilters}
              >
                <RotateCcw className="me-1.5 h-3.5 w-3.5" /> Reset filters
              </Button>
            )}
          </div>
        ) : groupBy ? (
          <div className="space-y-6">
            {groups.map(([src, gItems]) => {
              const groupIds = gItems.map((i) => i.id);
              const groupAllSelected = groupIds.every((id) => selected.has(id));
              const isCollapsed = collapsed.has(src);
              const sourceAgg = mediaSizeStats.data?.by_source?.[src];
              const groupBytes =
                sourceAgg?.bytes ??
                gItems.reduce(
                  (sum, item) => sum + Math.max(0, item.file_size_bytes ?? 0),
                  0
                );
              const untrackedInGroup = gItems.filter(
                (item) => !item.file_size_bytes || item.file_size_bytes <= 0
              ).length;

              return (
                <section key={src} className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
                    <Checkbox
                      checked={groupAllSelected}
                      onCheckedChange={() =>
                        setMany(groupIds, !groupAllSelected)
                      }
                      aria-label="Select source"
                    />
                    <button
                      type="button"
                      onClick={() => toggleCollapse(src)}
                      className="flex flex-1 flex-wrap items-center gap-2 text-start text-sm font-semibold text-foreground"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      )}
                      <Rss className="h-3.5 w-3.5 text-primary" />
                      <span>{src}</span>
                      <Badge
                        variant="secondary"
                        className="tabular-nums text-[11px]"
                      >
                        {sourceAgg?.count ?? gItems.length}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="tabular-nums text-[11px]"
                      >
                        {formatMediaBytes(groupBytes, '0 B')}
                      </Badge>
                      {untrackedInGroup > 0 && (
                        <Badge
                          variant="outline"
                          className="tabular-nums text-[11px]"
                        >
                          {untrackedInGroup} untracked
                        </Badge>
                      )}
                    </button>
                  </div>
                  {!isCollapsed && cardGrid(gItems)}
                </section>
              );
            })}
          </div>
        ) : (
          cardGrid(items)
        )
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="w-10">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={toggleAll}
                    aria-label="Select all"
                  />
                </TableHead>
                <TableHead>Title</TableHead>
                <TableHead className="w-28">Status</TableHead>
                <TableHead className="w-20">Length</TableHead>
                <TableHead className="w-24">Size</TableHead>
                <TableHead className="w-56">Transcript</TableHead>
                <TableHead className="w-56">Latest job</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={colSpan}
                    className="py-12 text-center text-muted-foreground"
                  >
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={colSpan}
                    className="py-12 text-center text-sm text-muted-foreground"
                  >
                    No matching {type.toLowerCase()} items.
                  </TableCell>
                </TableRow>
              ) : groupBy ? (
                groups.map(([src, gItems]) => {
                  const groupIds = gItems.map((i) => i.id);
                  const groupAllSelected = groupIds.every((id) =>
                    selected.has(id)
                  );
                  const isCollapsed = collapsed.has(src);
                  const sourceAgg = mediaSizeStats.data?.by_source?.[src];
                  const groupBytes =
                    sourceAgg?.bytes ??
                    gItems.reduce(
                      (sum, item) =>
                        sum + Math.max(0, item.file_size_bytes ?? 0),
                      0
                    );
                  const untrackedInGroup = gItems.filter(
                    (item) => !item.file_size_bytes || item.file_size_bytes <= 0
                  ).length;

                  return (
                    <Fragment key={src}>
                      <TableRow className="bg-muted/35 hover:bg-muted/35">
                        <TableCell>
                          <Checkbox
                            checked={groupAllSelected}
                            onCheckedChange={() =>
                              setMany(groupIds, !groupAllSelected)
                            }
                            aria-label="Select source"
                          />
                        </TableCell>
                        <TableCell colSpan={colSpan - 1}>
                          <button
                            type="button"
                            onClick={() => toggleCollapse(src)}
                            className="flex flex-wrap items-center gap-2 text-sm font-semibold"
                          >
                            {isCollapsed ? (
                              <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            )}
                            <Rss className="h-3.5 w-3.5 text-primary" />
                            <span>{src}</span>
                            <Badge
                              variant="secondary"
                              className="tabular-nums text-[11px]"
                            >
                              {sourceAgg?.count ?? gItems.length}
                            </Badge>
                            <Badge
                              variant="outline"
                              className="tabular-nums text-[11px]"
                            >
                              {formatMediaBytes(groupBytes, '0 B')}
                            </Badge>
                            {untrackedInGroup > 0 && (
                              <Badge
                                variant="outline"
                                className="tabular-nums text-[11px]"
                              >
                                {untrackedInGroup} untracked
                              </Badge>
                            )}
                          </button>
                        </TableCell>
                      </TableRow>
                      {!isCollapsed && gItems.map(renderRow)}
                    </Fragment>
                  );
                })
              ) : (
                items.map(renderRow)
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs tabular-nums text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* Quick-Inspect & Inline Media Preview Sheet */}
      <MediaQuickInspectSheet
        item={inspectItem}
        onClose={() => setInspectItem(null)}
        onTriggerStt={(it) => setSttConfirm([it])}
        onRequestAcquisition={(it) => setAcquisitionConfirm([it])}
        onCopyId={copyId}
      />

      {/* Media-acquisition confirmation */}
      <Dialog
        open={!!acquisitionConfirm}
        onOpenChange={(open) => !open && setAcquisitionConfirm(null)}
      >
        <DialogContent className="rounded-xl">
          <DialogHeader>
            <DialogTitle>
              Download and process{' '}
              {(acquisitionConfirm?.length ?? 0) === 1
                ? 'this item'
                : `${acquisitionConfirm?.length ?? 0} items`}
              ?
            </DialogTitle>
            <DialogDescription>
              This starts provider download, probing, R2 upload, rendition or
              analysis-audio preparation, thumbnail generation, and CMS
              verification.
              <span className="mt-2 block">
                If the provider supplies captions, they are imported
                automatically after media acquisition; generated STT remains
                subject to its separate policy.
              </span>
              <span className="mt-2 block tabular-nums">
                Combined provider duration: {formatDuration(acquisitionDuration)}.
              </span>
              <span className="mt-1 block">
                Storage size is unknown until the media probe completes.
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setAcquisitionConfirm(null)}
            >
              Cancel
            </Button>
            <Button
              onClick={() =>
                acquisitionConfirm && runAcquisition(acquisitionConfirm)
              }
              disabled={requestAcquisition.isPending || bulkBusy}
            >
              {(requestAcquisition.isPending || bulkBusy) && (
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
              )}
              Download &amp; process
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* STT confirmation */}
      <Dialog
        open={!!sttConfirm}
        onOpenChange={(o) => !o && setSttConfirm(null)}
      >
        <DialogContent className="rounded-xl">
          <DialogHeader>
            <DialogTitle>
              {(sttConfirm?.length ?? 0) > 1
                ? `Re-transcribe ${sttConfirm?.length} items?`
                : 'Transcribe with STT?'}
            </DialogTitle>
            <DialogDescription>
              Runs the configured STT engine
              {(sttConfirm?.length ?? 0) > 1
                ? ' on the selected items'
                : ` on “${sttConfirm?.[0]?.title || 'this item'}”`}
              , replacing any existing transcript and re-running embeddings. The
              monthly budget cap still applies.
              <span className="mt-2 block tabular-nums">
                Media size: {formatMediaBytes(sttConfirmBytes, '0 B')} tracked
                {sttConfirmUntracked > 0
                  ? ` · ${sttConfirmUntracked} untracked`
                  : ''}
                .
              </span>
              <span className="mt-2 block tabular-nums">
                Estimated STT cost before CMS budget enforcement:{' '}
                {formatUsd(sttConfirmEstimatedCost)}.
              </span>
              {sttConfirmBytes >= LARGE_MEDIA_WARNING_BYTES && (
                <span className="mt-2 block font-medium text-amber-600 dark:text-amber-400">
                  Large media can slow provider upload/download and is more
                  likely to expose pipeline timeouts.
                </span>
              )}
              {sttConfirm?.some((item) => item.transcript_approved_at) && (
                <span className="mt-2 block font-medium text-amber-600 dark:text-amber-400">
                  {
                    sttConfirm.filter((item) => item.transcript_approved_at)
                      .length
                  }{' '}
                  approved transcript
                  {sttConfirm.filter((item) => item.transcript_approved_at)
                    .length === 1
                    ? ''
                    : 's'}{' '}
                  selected. Approval is advisory; this action is still allowed.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSttConfirm(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => sttConfirm && runStt(sttConfirm)}
              disabled={triggerStt.isPending || bulkBusy}
            >
              {(triggerStt.isPending || bulkBusy) && (
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
              )}
              {(sttConfirm?.length ?? 0) > 1
                ? 'Re-transcribe all'
                : 'Transcribe'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog
        open={!!deleteConfirm}
        onOpenChange={(o) => !o && setDeleteConfirm(null)}
      >
        <DialogContent className="rounded-xl">
          <DialogHeader>
            <DialogTitle>
              Delete{' '}
              {deleteConfirm?.length === 1
                ? 'this item'
                : `${deleteConfirm?.length} items`}
              ?
            </DialogTitle>
            <DialogDescription>
              This permanently removes the content{' '}
              {deleteConfirm?.length === 1 ? 'item' : 'items'} and{' '}
              {deleteConfirm?.length === 1 ? 'its' : 'their'} transcript and
              chapters. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteConfirm && runDelete(deleteConfirm)}
              disabled={deleteByIds.isPending}
            >
              {deleteByIds.isPending && (
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
              )}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
