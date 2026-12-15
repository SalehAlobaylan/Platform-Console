'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  Download,
  Filter,
  RefreshCw,
  Settings2,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  BudgetEditor,
  EconomicsOverview,
  EpisodeReview,
  Panel,
  RunInspector,
  StatusPill,
  label,
  money as usd,
} from '@/components/platform/economics/economics-ui';
import {
  CopyIdButton,
  exportCsv,
} from '@/components/platform/economics/platform-economics-shared';
import { CostDriversExplorer } from '@/components/platform/economics/economics-diagrams';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/use-auth';
import {
  useAISpendRollups,
  useAISpendRuns,
  useAISpendStatus,
  useRunAISpendGovernor,
} from '@/hooks/use-ai-spend';
import * as api from '@/lib/api/cms/ai-spend';
import { PlatformEconomics } from '@/components/platform/economics/platform-economics';
import { ExternalProvidersPanel } from '@/components/platform/economics/external-providers-panel';
import { DecisionEnginePanel } from '@/components/platform/economics/decision-engine-panel';

const date = (s?: string | null) =>
  s ? new Date(s).toLocaleString() : 'No evidence';
const day = (offset: number) =>
  new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const inputClass =
  'rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
const spendClasses = [
  'llm',
  'decision_s1',
  'stt_api',
  'external_data',
  'embedding',
  'rerank',
  'image_embed',
  'stt_local',
  'other',
];
const requestedItemLabel: Record<string, string> = {
  translate: 'Requested translated item',
  chapter_proposal: 'Requested proposal item',
  topic_digest: 'Requested digest',
};
const admissionLabels: Record<string, string> = {
  governor_disabled: 'Allowed · Observe mode',
  governor_unavailable: 'Allowed · Governor unavailable',
  owner_delegated: 'Managed by the owning system',
  policy_paused: 'Stopped · Governor paused',
  class_paused: 'Stopped · LLM paused',
  no_budget: 'Allowed · No budget configured',
  uncapped: 'Allowed · No cap',
  budget_capped: 'Stopped · Budget reached',
  budget_warning: 'Allowed · Budget warning',
  human_confirmed_override: 'Allowed · Human confirmation',
  within_budget: 'Allowed · Within budget',
};
const admissionLabel = (reason?: string) =>
  admissionLabels[reason ?? ''] ?? 'Admission unavailable';

const tabs = [
  'Overview',
  'Users',
  'Budgets',
  'Usage',
  'External data',
  'Decision engine',
  'Savings & compute',
  'Reconciliation',
  'Episodes',
  'Debug',
] as const;
type Tab = (typeof tabs)[number];
const tabLabels: Record<Tab, string> = {
  Overview: 'Overview',
  Users: 'Users',
  Usage: 'Activity',
  Budgets: 'Budgets',
  'External data': 'External data',
  'Decision engine': 'Decision engine',
  'Savings & compute': 'Savings & compute',
  Reconciliation: 'Billing',
  Episodes: 'Attention',
  Debug: 'Diagnostics',
};

function readInitialSearchParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(key);
}

export default function EconomicsPage() {
  const { user } = useAuth();
  const canEdit =
    user?.role === 'admin' ||
    Boolean(
      user?.permissions?.some(
        (p) => p === 'content:write' || p === '*' || p === '*:*'
      )
    );

  const [tab, setTab] = useState<Tab>(() => {
    const param = readInitialSearchParam('tab') as Tab | null;
    return param && (tabs as readonly string[]).includes(param)
      ? param
      : 'Overview';
  });
  const [from, setFrom] = useState(
    () => readInitialSearchParam('from') || day(-29)
  );
  const [to, setTo] = useState(() => readInitialSearchParam('to') || day(1));
  const [range, setRange] = useState(
    () => readInitialSearchParam('range') || '30'
  );
  const [filter, setFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [usageOperation, setUsageOperation] = useState('');
  const [usageProvider, setUsageProvider] = useState('');
  const [usageModel, setUsageModel] = useState('');
  const [usageTrigger, setUsageTrigger] = useState('');
  const [usageRun, setUsageRun] = useState('');
  const [usageActor, setUsageActor] = useState('');
  const [runOffset, setRunOffset] = useState(0);
  const [runStatus, setRunStatus] = useState('');
  const [confirmRunOpen, setConfirmRunOpen] = useState(false);

  // Sync key navigation state to URL so refresh & shared links preserve context
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (tab === 'Overview') params.delete('tab');
    else params.set('tab', tab);
    if (range === '30') {
      params.delete('range');
      params.delete('from');
      params.delete('to');
    } else {
      params.set('range', range);
      params.set('from', from);
      params.set('to', to);
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [tab, range, from, to]);

  const period = {
    from,
    to,
    spend_class: filter,
    operation: usageOperation,
    provider: usageProvider,
    model: usageModel,
    trigger_source: usageTrigger,
    system_run_id: usageRun,
    human_actor_id: usageActor,
  };
  const status = useAISpendStatus(period);
  const rollups = useAISpendRollups(
    {
      ...period,
      spend_class: filter,
      limit: 50,
      offset,
    },
    tab === 'Usage'
  );
  const runs = useAISpendRuns(
    {
      from,
      to,
      status: runStatus,
      limit: 50,
      offset: runOffset,
    },
    tab === 'Debug'
  );
  const run = useRunAISpendGovernor();
  const qc = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [runNeedsReview, setRunNeedsReview] = useState(false);
  const [checkingRun, setCheckingRun] = useState(false);

  const reviewLatestRun = async () => {
    setCheckingRun(true);
    try {
      const history = await api.getAISpendRuns({ limit: 5 });
      const latest = history.runs[0];
      setNotice(
        latest
          ? `Latest recorded run: ${latest.id} · ${latest.status}`
          : 'No recent accounting run is recorded.'
      );
      setRunNeedsReview(false);
      run.reset();
    } catch {
      setError('Could not verify run history.');
    } finally {
      setCheckingRun(false);
    }
  };

  const [scope, setScope] = useState('class:llm');
  const [cadence, setCadence] = useState('5');
  const [horizon, setHorizon] = useState('30');
  const [retention, setRetention] = useState('90');
  const [spikeMultiplier, setSpikeMultiplier] = useState('4');
  const [computeLimits, setComputeLimits] = useState<Record<string, number>>(
    {}
  );
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('*');
  const [priceClass, setPriceClass] = useState('llm');
  const [inputRate, setInputRate] = useState('');
  const [cachedInputRate, setCachedInputRate] = useState('');
  const [outputRate, setOutputRate] = useState('');
  const [unitRate, setUnitRate] = useState('');
  const [priceDate, setPriceDate] = useState(day(0));
  const [priceNote, setPriceNote] = useState('');
  const [invoiceProvider, setInvoiceProvider] = useState('');
  const [invoiceMonth, setInvoiceMonth] = useState(day(0).slice(0, 7));
  const [invoiceAmount, setInvoiceAmount] = useState('');
  const [invoiceNote, setInvoiceNote] = useState('');
  const [trigger, setTrigger] = useState('manual_chapter_planning');
  const [preview, setPreview] = useState<api.AISpendAllowance | null>(null);
  const [grant, setGrant] = useState<{ id: string; expires_at: string } | null>(
    null
  );
  const [runDetail, setRunDetail] = useState<unknown>(null);
  const [runSpendID, setRunSpendID] = useState('');
  const [runSpendOffset, setRunSpendOffset] = useState(0);
  const [runSpendTotal, setRunSpendTotal] = useState(0);
  const [subject, setSubject] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [datesOpen, setDatesOpen] = useState(false);
  const [dateError, setDateError] = useState('');
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftThrough, setDraftThrough] = useState(day(0));
  const [draftFilters, setDraftFilters] = useState<Record<string, string>>({});
  const [dimension, setDimension] = useState('trigger_source');
  const [showHistory, setShowHistory] = useState(false);
  const [pricesOpen, setPricesOpen] = useState(false);

  function clearFilters() {
    setFilter('');
    setUsageOperation('');
    setUsageProvider('');
    setUsageModel('');
    setUsageTrigger('');
    setUsageRun('');
    setUsageActor('');
    setOffset(0);
  }

  function removeFilter(key: string) {
    if (key === 'spend_class') setFilter('');
    if (key === 'operation') setUsageOperation('');
    if (key === 'provider') setUsageProvider('');
    if (key === 'model') setUsageModel('');
    if (key === 'trigger_source') setUsageTrigger('');
    if (key === 'system_run_id') setUsageRun('');
    if (key === 'human_actor_id') setUsageActor('');
    setOffset(0);
  }

  function drill(key: string, value: string) {
    if (key === 'spend_class') setFilter(value);
    if (key === 'trigger_source') setUsageTrigger(value);
    if (key === 'operation') setUsageOperation(value);
    if (key === 'provider') setUsageProvider(value);
    if (key === 'model') setUsageModel(value);
    setOffset(0);
    setTab('Usage');
  }

  useEffect(() => {
    const cadence = status.data?.policy.aggregation_interval_minutes;
    const horizon = status.data?.policy.forecast_horizon_days;
    if (cadence != null) setCadence(String(cadence));
    if (horizon != null) setHorizon(String(horizon));
    if (status.data?.policy.retention_days != null)
      setRetention(String(status.data.policy.retention_days));
    if (status.data?.policy.spike_multiplier != null)
      setSpikeMultiplier(String(status.data.policy.spike_multiplier));
  }, [
    status.data?.policy.aggregation_interval_minutes,
    status.data?.policy.forecast_horizon_days,
    status.data?.policy.retention_days,
    status.data?.policy.spike_multiplier,
  ]);

  const limitsKey = JSON.stringify(
    status.data?.compute_watch?.map((w) => [
      w.spend_class,
      w.daily_threshold,
    ]) ?? []
  );
  useEffect(() => {
    setComputeLimits(
      Object.fromEntries(JSON.parse(limitsKey) as [string, number][])
    );
  }, [limitsKey]);

  const monthStart = /^\d{4}-\d{2}$/.test(invoiceMonth)
    ? invoiceMonth + '-01'
    : day(0).slice(0, 7) + '-01';
  const monthEnd = new Date(
    Date.UTC(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)), 1)
  )
    .toISOString()
    .slice(0, 10);

  const monthly = useQuery({
    queryKey: ['ai-spend', 'month', monthStart, invoiceProvider],
    queryFn: () =>
      api.getAISpendStatus({
        from: monthStart,
        to: monthEnd,
        provider: invoiceProvider,
      }),
    enabled: tab === 'Reconciliation',
  });
  const prices = useQuery({
    queryKey: ['ai-spend', 'prices'],
    queryFn: api.getAIPrices,
    enabled: tab === 'Budgets',
  });
  const invoices = useQuery({
    queryKey: ['ai-spend', 'invoices'],
    queryFn: api.getAISpendInvoices,
    enabled: tab === 'Reconciliation',
  });
  const episodes = useQuery({
    queryKey: ['ai-spend', 'episodes'],
    queryFn: api.getAISpendEpisodes,
    enabled: tab === 'Episodes',
    refetchInterval: 30000,
  });
  const events = useQuery({
    queryKey: ['ai-spend', 'events', period, offset],
    queryFn: () => api.getAISpendEvents({ ...period, limit: 50, offset }),
    enabled: tab === 'Debug',
  });
  const byRun = useQuery({
    queryKey: ['ai-spend', 'by-run', period],
    queryFn: () => api.getAISpendByRun(period),
    enabled: tab === 'Usage',
  });

  async function action(fn: () => Promise<unknown>, message: string) {
    setPending(true);
    setError('');
    setNotice('');
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ['ai-spend'] });
      setNotice(message);
      return true;
    } catch (e) {
      setError(
        typeof e === 'object' && e && 'message' in e
          ? String(e.message)
          : 'Action failed'
      );
      return false;
    } finally {
      setPending(false);
    }
  }

  async function loadRunSpend(id: string, nextOffset: number) {
    const detail = await api.getAISpendRunSpend(id, nextOffset);
    setRunDetail(detail);
    setRunSpendID(id);
    setRunSpendOffset(nextOffset);
    setRunSpendTotal(
      Math.max(
        Number(detail.rollup_total ?? 0),
        Number(detail.human_total ?? 0)
      )
    );
  }

  const disabled = !canEdit || pending;

  if (status.isLoading)
    return (
      <div
        aria-label="Loading economics"
        className="mx-auto max-w-7xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-9 w-64" />
        </div>
        <Skeleton className="h-10 w-full max-w-xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );

  if (status.isError || !status.data)
    return (
      <div className="mx-auto max-w-7xl space-y-5 pb-8">
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold tracking-tight">
                Economics
              </h1>
              <p role="alert" className="text-sm text-destructive">
                AI spending is unavailable. {status.error?.message}
              </p>
            </div>
            <Button variant="outline" onClick={() => void status.refetch()}>
              <RefreshCw className="me-1.5 h-3.5 w-3.5" />
              Retry AI evidence
            </Button>
          </CardContent>
        </Card>
        {user?.role === 'admin' && (
          <>
            <div
              className="flex flex-wrap items-center justify-between gap-3"
              aria-label="Economics workspaces"
            >
              <nav className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted/60 p-1">
                {(
                  [
                    'Overview',
                    'Users',
                    'Usage',
                    'Reconciliation',
                    'Episodes',
                    'Debug',
                  ] as const
                ).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                      tab === t
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                    onClick={() => setTab(t)}
                  >
                    {tabLabels[t]}
                  </button>
                ))}
              </nav>
              <div className="flex flex-wrap gap-3">
                <label className="text-xs text-muted-foreground">
                  From (UTC)
                  <Input
                    className="mt-1 h-8 text-xs"
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label className="text-xs text-muted-foreground">
                  To (exclusive, UTC)
                  <Input
                    className="mt-1 h-8 text-xs"
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
              </div>
            </div>
            <PlatformEconomics
              key={`${user?.tenant_id}:${user?.id}`}
              view={
                tab === 'Users'
                  ? 'users'
                  : tab === 'Usage'
                    ? 'activity'
                    : tab === 'Reconciliation'
                      ? 'billing'
                      : tab === 'Episodes'
                        ? 'attention'
                        : tab === 'Debug'
                          ? 'diagnostics'
                          : 'overview'
              }
              period={{ from, to }}
              onNavigate={(value) => setTab(value as Tab)}
            />
          </>
        )}
      </div>
    );

  const s = status.data;
  const totals = s.totals;
  const health = s.evidence.ledger_health ?? 'unavailable';
  const openAttentionCount = s.episodes.filter((e) =>
    ['open', 'recovering', 'flapping'].includes(e.status)
  ).length;
  const activeFilterEntries = Object.entries(period).filter(
    ([key, value]) => !['from', 'to'].includes(key) && value
  );
  const paidAudioSeconds = (s.units ?? [])
    .filter((u) => u.spend_class === 'stt_api' && u.key === 'audio_sec')
    .reduce((sum, u) => sum + u.value, 0);

  const section = (
    title: string,
    description: string,
    children: React.ReactNode,
    panelAction?: React.ReactNode
  ) => (
    <Panel
      key={title}
      title={title}
      description={description}
      action={panelAction}
    >
      <div className="space-y-4 text-sm [&_label]:text-xs [&_td]:py-3 [&_td]:pe-4 [&_th]:pb-2.5 [&_th]:text-[11px] [&_th]:font-medium [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-muted-foreground">
        {children}
      </div>
    </Panel>
  );

  const loadError = (q: { isError: boolean; error: Error | null }) =>
    q.isError ? (
      <p
        role="alert"
        className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
      >
        Could not load this section: {q.error?.message}
      </p>
    ) : null;

  const policyPaused =
    s.policy.paused_until && new Date(s.policy.paused_until) > new Date();

  const inclusiveEndDate = new Date(
    new Date(to + 'T00:00:00Z').getTime() - 86400000
  )
    .toISOString()
    .slice(0, 10);

  const navItems: {
    key: Tab;
    label: string;
    badge?: number;
    icon?: typeof Settings2;
  }[] = [
    { key: 'Overview', label: 'Overview' },
    ...(user?.role === 'admin'
      ? [{ key: 'Users' as Tab, label: 'Users' }]
      : []),
    { key: 'Usage', label: 'Activity' },
    { key: 'Budgets', label: 'Budgets' },
    { key: 'Reconciliation', label: 'Billing' },
    { key: 'Episodes', label: 'Attention', badge: openAttentionCount },
    { key: 'External data', label: 'External data' },
    { key: 'Decision engine', label: 'Decision engine' },
    { key: 'Debug', label: 'Diagnostics', icon: Settings2 },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-10">
      {/* Row 1: Unified Executive Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Economics
            </h1>
            <StatusPill value={health} />
          </div>
          <p className="text-sm text-muted-foreground">
            Platform infrastructure costs, account attribution, and AI spend
            governance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={status.isFetching}
            onClick={() => void status.refetch()}
          >
            <RefreshCw
              className={`me-1.5 h-3.5 w-3.5 ${status.isFetching ? 'animate-spin' : ''}`}
            />
            Refresh status
          </Button>
          <Button
            size="sm"
            variant="default"
            disabled={!canEdit || run.isPending || runNeedsReview}
            onClick={() => setConfirmRunOpen(true)}
          >
            <RefreshCw
              className={`me-1.5 h-3.5 w-3.5 ${run.isPending ? 'animate-spin' : ''}`}
            />
            {run.isPending ? 'Running accounting…' : 'Run spend accounting'}
          </Button>
          {runNeedsReview && (
            <Button
              size="sm"
              variant="outline"
              disabled={checkingRun}
              onClick={() => void reviewLatestRun()}
            >
              Check latest run
            </Button>
          )}
        </div>
      </header>

      {/* Row 2: Unified Tab Rail + Compact Period & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div className="relative max-w-full overflow-x-auto scrollbar-thin">
          <nav
            aria-label="Economics sections"
            className="inline-flex items-center gap-1 rounded-lg bg-muted/60 p-1"
          >
            {navItems.map((item) => {
              const active =
                tab === item.key ||
                (item.key === 'Usage' && tab === 'Savings & compute');
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                  onClick={() => {
                    setTab(item.key);
                    setOffset(0);
                  }}
                >
                  {Icon && <Icon className="h-3.5 w-3.5" />}
                  {item.label}
                  {item.badge != null && item.badge > 0 && (
                    <span className="ms-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="economics-period">
            Report period
          </label>
          <select
            id="economics-period"
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={range}
            onChange={(e) => {
              const value = e.target.value;
              if (value === 'custom') {
                setDraftFrom(from);
                setDraftThrough(inclusiveEndDate);
                setDateError('');
                setDatesOpen(true);
                return;
              }
              setRange(value);
              setFrom(
                value === 'month'
                  ? day(0).slice(0, 7) + '-01'
                  : day(value === 'today' ? 0 : 1 - Number(value))
              );
              setTo(day(1));
              setOffset(0);
              setRunOffset(0);
            }}
          >
            <option value="30">Last 30 days</option>
            <option value="7">Last 7 days</option>
            <option value="today">Today</option>
            <option value="month">This month</option>
            <option value="custom">Custom dates…</option>
          </select>
          <Button
            size="sm"
            variant={activeFilterEntries.length > 0 ? 'secondary' : 'outline'}
            onClick={() => {
              setDraftFilters({
                spend_class: filter,
                operation: usageOperation,
                provider: usageProvider,
                model: usageModel,
                trigger_source: usageTrigger,
                system_run_id: usageRun,
                human_actor_id: usageActor,
              });
              setFiltersOpen(true);
            }}
          >
            <Filter className="me-1.5 h-3.5 w-3.5" />
            AI filters
            {activeFilterEntries.length > 0 && (
              <span className="ms-1.5 rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">
                {activeFilterEntries.length}
              </span>
            )}
          </Button>
        </div>
      </div>

      {/* Compact Single-Line Context & Filter Strip */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
        <button
          type="button"
          aria-label="Change report dates"
          className="inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-card px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-border hover:bg-muted/40"
          onClick={() => {
            setDraftFrom(from);
            setDraftThrough(inclusiveEndDate);
            setDateError('');
            setDatesOpen(true);
          }}
        >
          <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
          <bdi dir="ltr" className="font-mono">
            {from} – {inclusiveEndDate}
          </bdi>
          <span className="text-muted-foreground">UTC</span>
        </button>
        <span className="text-[11px]">
          Last ledger update{' '}
          <span className="text-foreground/80">
            {date(s.evidence.last_rollup_at)}
          </span>
        </span>
        {!canEdit && (
          <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium">
            Read-only access
          </span>
        )}
        {activeFilterEntries.map(([key, value]) => (
          <span
            key={key}
            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-foreground"
          >
            <span className="truncate">
              {label(key)}: {label(value)}
            </span>
            <button
              type="button"
              aria-label={`Remove ${label(key)} filter`}
              onClick={() => removeFilter(key)}
              className="rounded-full p-0.5 hover:bg-primary/20"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {activeFilterEntries.length > 0 && (
          <button
            type="button"
            className="text-[11px] font-medium text-primary hover:underline"
            onClick={clearFilters}
          >
            Clear all
          </button>
        )}
      </div>

      {/* Global Alerts & Notices */}
      {(error || run.isError) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive"
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {error ||
              `Accounting run was not confirmed. Check run history before retrying. ${run.error?.message}`}
          </span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200"
        >
          <Check className="h-4 w-4 shrink-0 text-emerald-500" />
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            className="ms-auto rounded p-0.5 hover:bg-emerald-500/20"
            onClick={() => setNotice('')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {s.evidence.legacy_unallocated_present && (
        <details className="group rounded-xl border border-border/70 bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-medium text-foreground">
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
            Historical accounting note
          </summary>
          <p className="mt-2 leading-relaxed">
            Historical rollups contain mixed tenant data. They are retained as
            unallocated history and excluded from this tenant’s totals.
          </p>
        </details>
      )}

      {/* Confirmation Dialog for Run Spend Accounting (replaces window.confirm) */}
      <Dialog open={confirmRunOpen} onOpenChange={setConfirmRunOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Run spend accounting</DialogTitle>
            <DialogDescription>
              This triggers a tenant-wide AI spend accounting run across all
              dates and accounts. If another run is already in progress, the
              server will reject the duplicate request.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmRunOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={run.isPending}
              onClick={() => {
                setConfirmRunOpen(false);
                run.mutate(undefined, {
                  onSuccess: (result) =>
                    setNotice(`Spend accounting completed · Run ${result.id}`),
                  onError: () => setRunNeedsReview(true),
                });
              }}
            >
              Run spend accounting
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AI Filters Dialog */}
      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
          <DialogHeader>
            <DialogTitle>Filter AI activity</DialogTitle>
            <DialogDescription>
              These filters apply to AI totals and activity. Platform and user
              reports use the shared date period. Budget controls always use
              their full anchored window.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFilter(draftFilters.spend_class ?? '');
              setUsageOperation(draftFilters.operation ?? '');
              setUsageProvider(draftFilters.provider ?? '');
              setUsageModel(draftFilters.model ?? '');
              setUsageTrigger(draftFilters.trigger_source ?? '');
              setUsageRun(draftFilters.system_run_id ?? '');
              setUsageActor(draftFilters.human_actor_id ?? '');
              setOffset(0);
              setFiltersOpen(false);
            }}
            className="space-y-4"
          >
            <label className="block text-xs font-medium text-muted-foreground">
              Spend class
              <select
                className={`${inputClass} mt-1.5 block w-full text-foreground`}
                value={draftFilters.spend_class ?? ''}
                onChange={(e) =>
                  setDraftFilters({
                    ...draftFilters,
                    spend_class: e.target.value,
                  })
                }
              >
                <option value="">All classes</option>
                {spendClasses.map((key) => (
                  <option value={key} key={key}>
                    {label(key)}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['Operation', 'operation'],
                ['Provider', 'provider'],
                ['Model', 'model'],
                ['Workflow', 'trigger_source'],
                ['Run ID', 'system_run_id'],
                ['Human actor ID', 'human_actor_id'],
              ].map(([title, key]) => (
                <label
                  className="text-xs font-medium text-muted-foreground"
                  key={key}
                >
                  {title}
                  <Input
                    className="mt-1.5 text-foreground"
                    value={draftFilters[key] ?? ''}
                    onChange={(e) =>
                      setDraftFilters({
                        ...draftFilters,
                        [key]: e.target.value,
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-between border-t pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDraftFilters({})}
              >
                Reset filters
              </Button>
              <Button>Apply filters</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Custom Date Range Dialog */}
      <Dialog open={datesOpen} onOpenChange={setDatesOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Choose report dates</DialogTitle>
            <DialogDescription>
              Both selected dates are included. Reports use UTC and support up
              to 365 days.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const start = new Date(draftFrom + 'T00:00:00Z');
              const end = new Date(draftThrough + 'T00:00:00Z');
              if (
                end < start ||
                (end.getTime() - start.getTime()) / 86400000 >= 365
              ) {
                setDateError(
                  'Choose an ordered date range of at most 365 days.'
                );
                return;
              }
              setFrom(draftFrom);
              setTo(
                new Date(end.getTime() + 86400000).toISOString().slice(0, 10)
              );
              setRange('custom');
              setOffset(0);
              setRunOffset(0);
              setError('');
              setDatesOpen(false);
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-muted-foreground">
                From (UTC)
                <Input
                  className="mt-1.5"
                  required
                  type="date"
                  value={draftFrom}
                  onChange={(e) => setDraftFrom(e.target.value)}
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Through (UTC)
                <Input
                  className="mt-1.5"
                  required
                  type="date"
                  value={draftThrough}
                  min={draftFrom}
                  onChange={(e) => setDraftThrough(e.target.value)}
                />
              </label>
            </div>
            {dateError && (
              <p role="alert" className="text-xs text-destructive">
                {dateError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDatesOpen(false)}
              >
                Cancel
              </Button>
              <Button>Apply dates</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Activity Sub-navigation */}
      {(tab === 'Usage' || tab === 'Savings & compute') && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('Usage')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === 'Usage'
                ? 'bg-primary text-primary-foreground'
                : 'border border-border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            Costs & workflows
          </button>
          <button
            type="button"
            onClick={() => setTab('Savings & compute')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === 'Savings & compute'
                ? 'bg-primary text-primary-foreground'
                : 'border border-border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            Efficiency & compute
          </button>
        </div>
      )}

      {/* OVERVIEW: Live AI Spend Overview FIRST, Smart Adaptive Platform Economics BELOW */}
      {tab === 'Overview' && (
        <div className="space-y-6">
          <EconomicsOverview
            status={s}
            onNavigate={(value) => setTab(value as Tab)}
            onFilter={drill}
          />
          {user?.role === 'admin' && (
            <PlatformEconomics
              key={`${user?.tenant_id}:${user?.id}`}
              view="overview"
              period={{ from, to }}
              onNavigate={(value) => setTab(value as Tab)}
            />
          )}
        </div>
      )}

      {/* USERS */}
      {user?.role === 'admin' && tab === 'Users' && (
        <PlatformEconomics
          key={`${user?.tenant_id}:${user?.id}`}
          view="users"
          period={{ from, to }}
          onNavigate={(value) => setTab(value as Tab)}
        />
      )}

      {/* BUDGETS */}
      {tab === 'Budgets' && (
        <div className="space-y-5">
          {section(
            'Autonomous spend controls',
            'Enable governance to apply the language-model limit to new autonomous paid calls. Metering and owner controls continue.',
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border/70 bg-muted/20 p-4">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {policyPaused
                      ? `Governor paused until ${date(s.policy.paused_until)}`
                      : s.policy.enabled
                        ? 'Governance active · LLM budget enforced'
                        : 'Monitoring only · limits are advisory'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Resume preserves the enabled setting. Existing in-flight
                    work is never cancelled.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={disabled}
                    onClick={() =>
                      void action(
                        () =>
                          api.updateAISpendPolicy({
                            enabled: !s.policy.enabled,
                          }),
                        'Policy saved'
                      )
                    }
                  >
                    {s.policy.enabled
                      ? 'Disable governance'
                      : 'Enable governance'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={disabled}
                    onClick={() =>
                      void action(
                        () =>
                          api.updateAISpendPolicy({
                            paused_until: policyPaused
                              ? null
                              : new Date(Date.now() + 3600000).toISOString(),
                          }),
                        'Schedule updated'
                      )
                    }
                  >
                    {policyPaused
                      ? 'Resume governor'
                      : 'Pause governor for 1 hour'}
                  </Button>
                </div>
              </div>
              <details className="group rounded-lg border border-border/70 p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold">
                  Schedule, retention & detection settings
                  <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <form
                  className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void action(
                      () =>
                        api.updateAISpendPolicy({
                          aggregation_interval_minutes: Number(cadence),
                          forecast_horizon_days: Number(horizon),
                          retention_days: Number(retention),
                          spike_multiplier: Number(spikeMultiplier),
                        }),
                      'Schedule saved'
                    );
                  }}
                >
                  <label className="space-y-1.5 text-muted-foreground">
                    <span>Cadence (minutes)</span>
                    <Input
                      type="number"
                      min="1"
                      max="60"
                      value={cadence}
                      onChange={(e) => setCadence(e.target.value)}
                      disabled={disabled}
                    />
                  </label>
                  <label className="space-y-1.5 text-muted-foreground">
                    <span>Forecast horizon (days)</span>
                    <Input
                      type="number"
                      min="1"
                      max="90"
                      value={horizon}
                      onChange={(e) => setHorizon(e.target.value)}
                      disabled={disabled}
                    />
                  </label>
                  <label className="space-y-1.5 text-muted-foreground">
                    <span>Raw retention (days)</span>
                    <Input
                      type="number"
                      min="90"
                      value={retention}
                      onChange={(e) => setRetention(e.target.value)}
                      disabled={disabled}
                    />
                  </label>
                  <label className="space-y-1.5 text-muted-foreground">
                    <span>Spike multiplier</span>
                    <Input
                      type="number"
                      min="1"
                      step="any"
                      value={spikeMultiplier}
                      onChange={(e) => setSpikeMultiplier(e.target.value)}
                      disabled={disabled}
                    />
                  </label>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <Button size="sm" disabled={disabled}>
                      Save schedule
                    </Button>
                  </div>
                </form>
              </details>
            </div>
          )}

          {section(
            'Budget limits',
            'Platform and system scopes advise. The LLM class stops new autonomous paid calls within a bounded margin.',
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                {s.budgets.map((b) => (
                  <BudgetEditor
                    key={`${b.id}:${b.updated_at ?? ''}`}
                    budget={b}
                    forecast={s.forecasts?.[b.scope]}
                    verdict={s.budget_verdicts?.[b.scope]?.verdict}
                    disabled={disabled}
                    error={error}
                    save={(b) =>
                      action(() => api.saveAISpendBudget(b), 'Budget saved')
                    }
                  />
                ))}
              </div>
              <details className="group rounded-lg border border-border/70 p-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground">
                  Add an advisory budget scope
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <form
                  className="mt-3 flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (s.budgets.some((b) => b.scope === scope.trim())) {
                      setError(
                        'This budget already exists. Use Edit to change its limit.'
                      );
                      return;
                    }
                    void action(
                      () =>
                        api.saveAISpendBudget({
                          scope: scope.trim(),
                          cap_usd: null,
                        }),
                      'Budget scope created'
                    );
                  }}
                >
                  <Input
                    className="max-w-sm"
                    aria-label="New budget scope"
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                    placeholder="class:llm, platform or system:name"
                    disabled={disabled}
                  />
                  <Button size="sm" disabled={disabled}>
                    Add scope
                  </Button>
                </form>
              </details>
              <p className="text-xs text-muted-foreground">
                Editing a limit preserves its current 30-day window and recorded
                spend.
              </p>
              <details className="group rounded-lg border border-border/60 bg-muted/30 p-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium">
                  Allowance safety details
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-3 space-y-2 text-xs text-muted-foreground">
                  <p>
                    Limits stop new autonomous paid LLM calls. Reporting delay
                    and work already admitted can cause spend to exceed the
                    limit; a maximum overshoot has not been qualified.
                  </p>
                  <p>
                    Current admission margin:{' '}
                    {s.allowance?.margin_usd == null
                      ? 'Unavailable'
                      : usd(s.allowance.margin_usd)}{' '}
                    · Reporting delay:{' '}
                    {s.allowance?.reporting_lag_seconds ?? 'Unavailable'}{' '}
                    seconds · Overshoot tolerance:{' '}
                    {label(s.allowance?.tolerance_status)}.
                  </p>
                </div>
              </details>
            </>
          )}

          <details
            open={pricesOpen}
            onToggle={(e) => setPricesOpen(e.currentTarget.open)}
            className="group rounded-xl border border-border/80 bg-card shadow-sm"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between p-5 text-sm font-semibold">
              Shared model prices
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="border-t border-border/50 px-5 pb-5 pt-4">
              {section(
                'Versioned price book',
                'Shared across tenants. Only administrators append corrections. Provider * is the estimated class fallback. Recorded costs retain their original price version.',
                <>
                  {loadError(prices)}
                  <div className="overflow-x-auto">
                    <table className="w-full text-start text-sm">
                      <thead>
                        <tr className="border-b border-border/70">
                          <th>Class / provider</th>
                          <th>Prefix</th>
                          <th>Input / 1M</th>
                          <th>Provider-cached input / 1M</th>
                          <th>Output / 1M</th>
                          <th>Unit USD</th>
                          <th>Effective</th>
                        </tr>
                      </thead>
                      <tbody>
                        {prices.data?.prices.map((p) => (
                          <tr
                            key={p.id}
                            className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                          >
                            <td>
                              {p.spend_class} / {p.provider}
                            </td>
                            <td className="font-mono text-xs">
                              {p.model_pattern}
                            </td>
                            <td className="tabular-nums">
                              {usd(p.input_usd_per_1m)}
                            </td>
                            <td className="tabular-nums">
                              {p.cached_input_usd_per_1m == null
                                ? 'Standard input rate'
                                : usd(p.cached_input_usd_per_1m)}
                            </td>
                            <td className="tabular-nums">
                              {usd(p.output_usd_per_1m)}
                            </td>
                            <td className="tabular-nums">{usd(p.unit_usd)}</td>
                            <td className="text-xs text-muted-foreground">
                              {date(p.effective_from)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <form
                    className="grid gap-3 pt-2 md:grid-cols-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void action(
                        () =>
                          api.appendAIPrice({
                            spend_class: priceClass,
                            provider,
                            model_pattern: model,
                            input_usd_per_1m: Number(inputRate),
                            cached_input_usd_per_1m:
                              cachedInputRate.trim() === ''
                                ? null
                                : Number(cachedInputRate),
                            output_usd_per_1m: Number(outputRate),
                            unit_usd: Number(unitRate),
                            effective_from: new Date(
                              priceDate + 'T00:00:00Z'
                            ).toISOString(),
                            note: priceNote,
                          }),
                        'Price version appended'
                      );
                    }}
                  >
                    {[
                      ['Class', priceClass, setPriceClass],
                      ['Provider', provider, setProvider],
                      ['Model prefix', model, setModel],
                      ['Input USD / 1M', inputRate, setInputRate],
                      [
                        'Provider-cached input USD / 1M (optional)',
                        cachedInputRate,
                        setCachedInputRate,
                      ],
                      ['Output USD / 1M', outputRate, setOutputRate],
                      ['Unit USD', unitRate, setUnitRate],
                      ['Note', priceNote, setPriceNote],
                    ].map(([fieldLabel, value, setter]) => (
                      <label
                        key={fieldLabel as string}
                        className="space-y-1.5 text-muted-foreground"
                      >
                        <span>{fieldLabel as string}</span>
                        <Input
                          value={value as string}
                          type={
                            (fieldLabel as string).includes('USD')
                              ? 'number'
                              : 'text'
                          }
                          min={
                            (fieldLabel as string).includes('USD')
                              ? 0
                              : undefined
                          }
                          step={
                            (fieldLabel as string).includes('USD')
                              ? 'any'
                              : undefined
                          }
                          onChange={(e) =>
                            (setter as (s: string) => void)(e.target.value)
                          }
                          disabled={disabled || user?.role !== 'admin'}
                        />
                      </label>
                    ))}
                    <label className="space-y-1.5 text-muted-foreground">
                      <span>Effective from</span>
                      <Input
                        required
                        type="date"
                        value={priceDate}
                        onChange={(e) => setPriceDate(e.target.value)}
                        disabled={disabled || user?.role !== 'admin'}
                      />
                    </label>
                    <div className="md:col-span-3">
                      <Button
                        size="sm"
                        disabled={disabled || user?.role !== 'admin'}
                      >
                        Append price version
                      </Button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </details>

          <details className="group rounded-xl border border-border/80 bg-card shadow-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between p-5 text-sm font-semibold">
              Run a workflow with human confirmation
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="border-t border-border/50 px-5 pb-5 pt-4">
              {section(
                'Human override',
                'Preview the LLM allowance before confirming a temporary, attributed override. STT owner controls still apply.',
                <>
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Override workflow"
                      className={inputClass}
                      value={trigger}
                      onChange={(e) => {
                        setTrigger(e.target.value);
                        setPreview(null);
                        setGrant(null);
                      }}
                    >
                      {[
                        'manual_chapter_planning',
                        'manual_story_digest',
                        'manual_story_label',
                      ].map((t) => (
                        <option key={t} value={t}>
                          {t.replaceAll('_', ' ')}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      disabled={disabled}
                      onClick={() =>
                        void action(
                          async () =>
                            setPreview(
                              await api.previewAISpendOverride(trigger)
                            ),
                          'Allowance preview loaded'
                        )
                      }
                    >
                      Preview allowance
                    </Button>
                  </div>
                  {preview && (
                    <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
                      <p className="text-xs">
                        <strong>{admissionLabel(preview.reason)}</strong> ·
                        Remaining{' '}
                        {preview.remaining_usd == null
                          ? 'uncapped'
                          : usd(preview.remaining_usd)}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={disabled}
                        onClick={() =>
                          void action(
                            async () =>
                              setGrant(
                                await api.confirmAISpendOverride(trigger)
                              ),
                            'Override confirmed'
                          )
                        }
                      >
                        Confirm paid LLM override
                      </Button>
                    </div>
                  )}
                  {grant && (
                    <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
                      <p className="text-xs">
                        Confirmed until {date(grant.expires_at)}. Execution
                        still checks owner policy and your current authority.
                      </p>
                      {trigger === 'manual_chapter_planning' && (
                        <Input
                          aria-label="Content ID for chapter planning"
                          value={subject}
                          onChange={(e) => setSubject(e.target.value)}
                          placeholder="Episode content UUID"
                        />
                      )}
                      <Button
                        size="sm"
                        disabled={disabled}
                        onClick={() =>
                          void action(
                            () =>
                              api.executeConfirmedAISpendWorkflow(
                                trigger,
                                grant.id,
                                subject
                              ),
                            'Workflow completed'
                          )
                        }
                      >
                        Execute confirmed workflow
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          </details>
        </div>
      )}

      {/* ACTIVITY (USAGE) */}
      {tab === 'Usage' && (
        <div className="space-y-5">
          {user?.role === 'admin' && (
            <PlatformEconomics
              key={`${user?.tenant_id}:${user?.id}`}
              view="activity"
              period={{ from, to }}
              onNavigate={(value) => setTab(value as Tab)}
            />
          )}
          <CostDriversExplorer
            rows={s.breakdown?.[dimension] ?? []}
            dimension={dimension}
            onDimensionChange={setDimension}
            label={label}
            onDrill={drill}
          />

          {section(
            'Recorded activity',
            'Paged detail; headline totals use every matching row.',
            <>
              {loadError(rollups)}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  className={inputClass}
                  aria-label="Spend class filter"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setOffset(0);
                  }}
                >
                  {[
                    '',
                    'llm',
                    'stt_api',
                    'embedding',
                    'rerank',
                    'image_embed',
                    'stt_local',
                  ].map((v) => (
                    <option key={v} value={v}>
                      {v ? label(v) : 'All classes'}
                    </option>
                  ))}
                </select>
                {rollups.data?.rollups.length ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      exportCsv(
                        `ai-activity-${from}-to-${inclusiveEndDate}.csv`,
                        [
                          'Day',
                          'Spend Class',
                          'Operation',
                          'Provider',
                          'Model',
                          'Workflow',
                          'Run ID',
                          'Events',
                          'Cost USD',
                        ],
                        rollups.data.rollups.map((r) => [
                          r.day.slice(0, 10),
                          r.spend_class,
                          r.operation,
                          r.provider,
                          r.model,
                          r.trigger_source,
                          r.system_run_id ?? '',
                          r.events,
                          r.cost_usd,
                        ])
                      )
                    }
                  >
                    <Download className="me-1.5 h-3.5 w-3.5" />
                    Export CSV
                  </Button>
                ) : null}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead>
                    <tr className="border-b border-border/70">
                      <th>Day</th>
                      <th>Class / operation</th>
                      <th>Provider / model</th>
                      <th>Workflow / run</th>
                      <th className="text-end">Events</th>
                      <th className="text-end">USD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rollups.data?.rollups.map((r) => (
                      <tr
                        key={r.id}
                        className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                      >
                        <td className="font-mono text-xs">
                          <bdi dir="ltr">{r.day.slice(0, 10)}</bdi>
                        </td>
                        <td>
                          {label(r.spend_class)} / {label(r.operation)}
                        </td>
                        <td className="text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {r.provider}
                          </span>{' '}
                          / {r.model}
                        </td>
                        <td>
                          <span>{label(r.trigger_source)}</span>
                          {r.system_run_id && (
                            <span className="mt-0.5 block max-w-[200px] truncate font-mono text-[11px] text-muted-foreground">
                              <bdi dir="ltr">{r.system_run_id}</bdi>
                            </span>
                          )}
                        </td>
                        <td className="text-end tabular-nums">
                          {r.events.toLocaleString()}
                        </td>
                        <td className="text-end font-medium tabular-nums">
                          {usd(r.cost_usd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rollups.data?.rollups.length === 0 && (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No recorded activity rows match these filters.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-3">
                <span className="text-xs tabular-nums text-muted-foreground">
                  {(rollups.data?.total ?? 0) > 0 ? offset + 1 : 0}–
                  {Math.min(offset + 50, rollups.data?.total ?? 0)} of{' '}
                  {rollups.data?.total ?? 0}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={offset === 0}
                    onClick={() => setOffset(Math.max(0, offset - 50))}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={offset + 50 >= (rollups.data?.total ?? 0)}
                    onClick={() => setOffset(offset + 50)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}

          {section(
            'Attributed run spend',
            'Rollups retain run attribution after raw retention. Up to 500 runs, ordered by spend.',
            <>
              {loadError(byRun)}
              {byRun.data?.runs.length ? (
                <div className="divide-y divide-border/60">
                  {byRun.data.runs.map((r) => (
                    <div
                      key={`${label(r.trigger_source)}:${r.system_run_id}`}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <span className="block font-medium text-foreground">
                          {label(r.trigger_source)}
                        </span>
                        <div className="mt-0.5 flex items-center gap-1">
                          <span
                            className="block max-w-[260px] truncate font-mono text-[11px] text-muted-foreground"
                            title={r.system_run_id}
                          >
                            <bdi dir="ltr">
                              {r.system_run_id || 'Run unavailable'}
                            </bdi>
                          </span>
                          {r.system_run_id && (
                            <CopyIdButton
                              value={r.system_run_id}
                              label="Copy run ID"
                            />
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="tabular-nums">
                          <strong className="font-semibold">
                            {usd(r.cost_usd)}
                          </strong>{' '}
                          <span className="text-xs text-muted-foreground">
                            · {r.events.toLocaleString()} ops
                          </span>
                        </span>
                        {r.system_run_id && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() =>
                              void action(async () => {
                                await loadRunSpend(r.system_run_id, 0);
                              }, 'Run spend loaded')
                            }
                          >
                            Inspect run
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No attributed runs recorded in this period.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* SAVINGS & COMPUTE */}
      {tab === 'Savings & compute' && (
        <div className="space-y-5">
          {section(
            'Cache savings',
            'Measured provider usage and estimated legacy-cache usage are shown separately.',
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">
                  Measured savings
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {totals
                    ? usd(
                        totals.avoided_cost_usd - totals.avoided_estimated_usd
                      )
                    : 'Unavailable'}
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">
                  Estimated savings
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {totals ? usd(totals.avoided_estimated_usd) : 'Unavailable'}
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">Cache hits</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {totals ? totals.cache_hits.toLocaleString() : 'Unavailable'}
                </p>
              </div>
            </div>
          )}

          {section(
            'Local compute demand',
            'Local compute has zero provider price. It still consumes capacity.',
            <div className="divide-y divide-border/60">
              {s.units
                ?.filter((u) => !['llm', 'stt_api'].includes(u.spend_class))
                .map((u) => (
                  <div
                    key={`${u.spend_class}:${u.operation}:${u.key}`}
                    className="flex justify-between py-2.5 first:pt-0 last:pb-0"
                  >
                    <span>
                      {label(u.spend_class)} / {label(u.operation)} ·{' '}
                      <span className="text-muted-foreground">
                        {u.key.replaceAll('_', ' ')}
                      </span>
                    </span>
                    <span className="font-medium tabular-nums">
                      {u.value.toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                ))}
              {!s.units?.length && (
                <p className="text-xs text-muted-foreground">
                  No compute units captured in this period.
                </p>
              )}
            </div>
          )}

          {section(
            'Unit economics',
            'Denominators use captured operations and audio duration, rather than claiming uncaptured content coverage.',
            <div className="space-y-3">
              <div className="grid gap-3 md:grid-cols-3">
                {['translate', 'chapter_proposal', 'topic_digest'].map(
                  (operation) => {
                    const unit = s.item_economics?.find(
                      (u) => u.operation === operation
                    );
                    return (
                      <div
                        key={operation}
                        className="rounded-lg border border-border/70 bg-background/60 p-4"
                      >
                        <p className="text-xs font-medium text-muted-foreground">
                          {requestedItemLabel[operation]}
                        </p>
                        <p className="mt-2 text-base font-semibold tabular-nums">
                          {unit && unit.items > 0
                            ? `${usd(unit.cost_usd / unit.items)} / item`
                            : 'Unavailable'}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {unit && unit.items > 0
                            ? `${unit.items.toLocaleString()} captured`
                            : 'Item denominator not captured'}
                          {unit && unit.total_events > unit.captured_events
                            ? ` · ${unit.total_events - unit.captured_events} ops uncaptured`
                            : ''}
                        </p>
                      </div>
                    );
                  }
                )}
              </div>
              <div className="divide-y divide-border/60 rounded-lg border border-border/60 px-4">
                {s.breakdown?.operation?.map((o) => (
                  <div
                    key={o.key}
                    className="flex flex-wrap justify-between gap-2 py-3 text-xs"
                  >
                    <span className="font-medium text-foreground">
                      {label(o.key)}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      <strong className="font-medium text-foreground">
                        {o.events > 0
                          ? usd(o.cost_usd / o.events)
                          : 'Unavailable'}
                      </strong>{' '}
                      per op · {o.events.toLocaleString()} ops
                    </span>
                  </div>
                ))}
                <div className="flex flex-wrap justify-between gap-2 py-3 text-xs">
                  <span className="font-medium text-foreground">
                    USD per metered operation
                  </span>
                  <span className="font-semibold tabular-nums">
                    {totals && totals.events > 0
                      ? usd(totals.cost_usd / totals.events)
                      : 'Unavailable'}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 py-3 text-xs">
                  <span className="font-medium text-foreground">
                    USD per captured audio hour
                  </span>
                  <span className="font-semibold tabular-nums">
                    {totals && paidAudioSeconds > 0
                      ? usd(
                          (s.breakdown?.spend_class?.find(
                            (r) => r.key === 'stt_api'
                          )?.cost_usd ?? 0) /
                            (paidAudioSeconds / 3600)
                        )
                      : 'Unavailable — audio duration not captured'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {section(
            'Compute volume watches',
            'Daily UTC thresholds are advisory. They do not stop compute or charge provider dollars.',
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {s.compute_watch?.map((w) => (
                  <div
                    key={w.spend_class}
                    className="rounded-lg border border-border/70 bg-background/60 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold">
                        {label(w.spend_class)}
                      </p>
                      <StatusPill value={w.status} />
                    </div>
                    <p className="mt-3 text-lg font-semibold tabular-nums">
                      {w.used.toLocaleString()}{' '}
                      <span className="text-xs font-normal text-muted-foreground">
                        / {w.daily_threshold.toLocaleString()} {label(w.unit)}
                      </span>
                    </p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${
                          w.status === 'warning' ? 'bg-amber-500' : 'bg-primary'
                        }`}
                        style={{
                          width: `${Math.min(100, (w.used / Math.max(1, w.daily_threshold)) * 100)}%`,
                        }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {w.day} · UTC daily usage
                    </p>
                  </div>
                ))}
              </div>
              <details className="group rounded-lg border border-border/70 p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold">
                  Edit compute watch thresholds
                  <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <form
                  className="mt-4 space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void action(
                      () =>
                        api.updateAISpendPolicy({
                          compute_watch_limits: computeLimits,
                        }),
                      'Compute watches saved'
                    );
                  }}
                >
                  {s.compute_watch?.map((w) => (
                    <label
                      key={w.spend_class}
                      className="block space-y-1.5 text-muted-foreground"
                    >
                      <span>
                        {label(w.spend_class)}: {w.used.toLocaleString()}{' '}
                        {w.unit.replaceAll('_', ' ')} · {label(w.status)} ·{' '}
                        {w.day}
                      </span>
                      <Input
                        aria-label={`${w.spend_class} daily watch threshold`}
                        type="number"
                        min="1"
                        value={
                          computeLimits[w.spend_class] ?? w.daily_threshold
                        }
                        onChange={(e) =>
                          setComputeLimits({
                            ...computeLimits,
                            [w.spend_class]: Number(e.target.value),
                          })
                        }
                        disabled={disabled}
                      />
                    </label>
                  ))}
                  <Button
                    size="sm"
                    disabled={disabled || !s.compute_watch?.length}
                  >
                    Save compute watches
                  </Button>
                </form>
              </details>
            </div>
          )}
        </div>
      )}

      {/* BILLING (RECONCILIATION) */}
      {tab === 'Reconciliation' && (
        <div className="space-y-5">
          {user?.role === 'admin' && (
            <PlatformEconomics
              key={`${user?.tenant_id}:${user?.id}`}
              view="billing"
              period={{ from, to }}
              onNavigate={(value) => setTab(value as Tab)}
            />
          )}
          {section(
            'AI provider invoice reconciliation',
            'Calendar-month invoice versus recorded provider spend. Differences include missing usage, credits and provider billing rules.',
            <>
              <div className="grid max-w-lg gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 text-muted-foreground">
                  <span>Provider</span>
                  <Input
                    value={invoiceProvider}
                    onChange={(e) => setInvoiceProvider(e.target.value)}
                    placeholder="All providers"
                  />
                </label>
                <label className="space-y-1.5 text-muted-foreground">
                  <span>Calendar month</span>
                  <Input
                    type="month"
                    required
                    value={invoiceMonth}
                    onChange={(e) => setInvoiceMonth(e.target.value)}
                  />
                </label>
              </div>
              {loadError(invoices)}
              {loadError(monthly)}
              {monthly.isLoading ? (
                <Skeleton className="h-24 rounded-lg" />
              ) : (
                monthly.data?.totals && (
                  <div
                    aria-label="Calendar-month ledger"
                    className="grid gap-3 rounded-lg border border-border/70 bg-muted/20 p-4 sm:grid-cols-3"
                  >
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        {invoiceProvider || 'All providers'} · [{monthStart},{' '}
                        {monthEnd}) UTC
                      </p>
                      <p className="mt-1.5 text-xl font-semibold tabular-nums">
                        {usd(monthly.data.totals.cost_usd)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Measured / estimated savings
                      </p>
                      <p className="mt-1.5 text-sm font-medium tabular-nums">
                        {usd(
                          monthly.data.totals.avoided_cost_usd -
                            monthly.data.totals.avoided_estimated_usd
                        )}{' '}
                        / {usd(monthly.data.totals.avoided_estimated_usd)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Evidence gaps
                      </p>
                      <p className="mt-1.5 text-sm font-medium tabular-nums">
                        {monthly.data.totals.unpriced_events} unpriced ·{' '}
                        {monthly.data.totals.usage_unavailable_events}{' '}
                        unavailable
                      </p>
                    </div>
                  </div>
                )
              )}
              <details className="group rounded-lg border border-border/70 bg-muted/20 p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
                  Record a provider invoice
                  <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <p className="my-3 text-xs text-muted-foreground">
                  Uses the provider and calendar month selected above. Enter the
                  invoice total to compare it with recorded spend.
                </p>
                <form
                  className="grid items-end gap-3 md:grid-cols-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void action(
                      () =>
                        api.saveAISpendInvoice({
                          provider: invoiceProvider,
                          month: invoiceMonth + '-01T00:00:00Z',
                          amount_usd: Number(invoiceAmount),
                          note: invoiceNote,
                        }),
                      'Invoice saved'
                    );
                  }}
                >
                  <label className="space-y-1.5 text-muted-foreground">
                    <span>Invoice USD</span>
                    <Input
                      required
                      type="number"
                      step="any"
                      value={invoiceAmount}
                      onChange={(e) => setInvoiceAmount(e.target.value)}
                      disabled={disabled}
                    />
                  </label>
                  <label className="space-y-1.5 text-muted-foreground">
                    <span>Note</span>
                    <Input
                      value={invoiceNote}
                      onChange={(e) => setInvoiceNote(e.target.value)}
                      disabled={disabled}
                    />
                  </label>
                  <Button
                    className="w-full md:w-fit"
                    disabled={disabled || !invoiceProvider.trim()}
                  >
                    Save invoice
                  </Button>
                </form>
              </details>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead>
                    <tr className="border-b border-border/70">
                      <th>Provider / month</th>
                      <th className="text-end">Invoice</th>
                      <th className="text-end">Ledger</th>
                      <th className="text-end">Difference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.data?.invoices.map((i) => (
                      <tr
                        key={i.id}
                        className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                      >
                        <td className="font-medium">
                          {i.provider} /{' '}
                          <span className="font-mono text-xs text-muted-foreground">
                            {i.month.slice(0, 7)}
                          </span>
                        </td>
                        <td className="text-end tabular-nums">
                          {usd(i.amount_usd)}
                        </td>
                        <td className="text-end tabular-nums">
                          {usd(i.ledger_usd)}
                        </td>
                        <td className="text-end">
                          <span
                            className={`font-semibold tabular-nums ${
                              i.delta_usd === 0
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {usd(Math.abs(i.delta_usd))}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {i.delta_usd === 0
                              ? 'Matches ledger'
                              : i.delta_usd > 0
                                ? 'Invoice higher'
                                : 'Ledger higher'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {invoices.data?.invoices.length === 0 && (
                <p className="rounded-lg border border-dashed bg-muted/20 p-4 text-center text-xs text-muted-foreground">
                  No invoices recorded yet. You can still inspect monthly spend
                  above.
                </p>
              )}
            </>,
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setPricesOpen(true);
                setTab('Budgets');
              }}
            >
              Review shared price book
            </Button>
          )}
        </div>
      )}

      {/* ATTENTION (EPISODES) */}
      {tab === 'Episodes' && (
        <div className="space-y-5">
          {user?.role === 'admin' && (
            <PlatformEconomics
              key={`${user?.tenant_id}:${user?.id}`}
              view="attention"
              period={{ from, to }}
              onNavigate={(value) => setTab(value as Tab)}
            />
          )}
          <Panel
            title="AI spend attention"
            description="Issues confirm after two affected accounting runs and recover after three healthy runs. Recurring issues need human review."
            action={
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input accent-primary"
                  checked={showHistory}
                  onChange={(e) => setShowHistory(e.target.checked)}
                />
                Include resolved history
              </label>
            }
          >
            <div className="space-y-4">
              {loadError(episodes)}
              {episodes.isLoading && <Skeleton className="h-32 rounded-lg" />}
              {episodes.data?.episodes
                .filter((e) => showHistory || e.status !== 'resolved')
                .map((e) => (
                  <EpisodeReview
                    key={e.id}
                    episode={e}
                    disabled={disabled}
                    onClose={(id, reason, falsePositive) =>
                      action(
                        () =>
                          api.closeAISpendEpisode(id, reason, falsePositive),
                        falsePositive
                          ? 'Episode marked false positive'
                          : 'Episode closed'
                      )
                    }
                    onInspect={(id) =>
                      void action(() => loadRunSpend(id, 0), 'Run spend loaded')
                    }
                  />
                ))}
              {episodes.data &&
                episodes.data.episodes.filter(
                  (e) => showHistory || e.status !== 'resolved'
                ).length === 0 && (
                  <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 p-10 text-center">
                    <Check className="mx-auto h-6 w-6 text-emerald-500" />
                    <p className="mt-3 text-sm font-semibold">
                      No spend issues to review
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      New confirmed issues appear here. Include resolved history
                      to review past outcomes.
                    </p>
                  </div>
                )}
            </div>
          </Panel>
        </div>
      )}

      {/* EXTERNAL DATA (PLAN 01 PROVIDER MESH) */}
      {tab === 'External data' && <ExternalProvidersPanel />}
      {tab === 'Decision engine' && <DecisionEnginePanel canEdit={canEdit} />}

      {/* DIAGNOSTICS (DEBUG) */}
      {tab === 'Debug' && (
        <div className="space-y-5">
          {user?.role === 'admin' && (
            <PlatformEconomics
              key={`${user?.tenant_id}:${user?.id}`}
              view="diagnostics"
              period={{ from, to }}
              onNavigate={(value) => setTab(value as Tab)}
            />
          )}
          <Panel
            title="AI spend evidence quality"
            description="Missing prices or usage can make recorded totals incomplete."
            action={<StatusPill value={health} />}
          >
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Unpriced operations', totals?.unpriced_events],
                ['Estimated usage', totals?.estimated_events],
                ['Unattributed operations', totals?.unknown_events],
                ['Unavailable usage', totals?.usage_unavailable_events],
              ].map(([title, value]) => (
                <div
                  key={title}
                  className="rounded-lg border border-border/70 bg-background/60 p-4"
                >
                  <p className="text-xs text-muted-foreground">{title}</p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">
                    {value ?? 'Unavailable'}
                  </p>
                </div>
              ))}
            </div>
          </Panel>

          {section(
            'Execution coverage',
            'Registered owners, execution roles, and their admission contracts.',
            <div className="divide-y divide-border/60">
              {s.coverage?.map((c) => (
                <div
                  key={c.workflow}
                  className="py-3 text-sm first:pt-0 last:pb-0"
                >
                  <strong className="font-semibold text-foreground">
                    {c.workflow}
                  </strong>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {c.class} · {c.owner} · {c.guard}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Deferred work: {c.skip}
                  </p>
                </div>
              ))}
            </div>
          )}

          {section(
            'Emitter delivery',
            'Each process reports cumulative loss and unobservable provider attempts.',
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {Object.entries(s.evidence.hygiene ?? {}).map(
                  ([key, value]) => (
                    <div
                      key={key}
                      className="rounded-lg border border-border/60 bg-muted/30 p-3.5"
                    >
                      <p className="text-[11px] text-muted-foreground">
                        {label(key)}
                      </p>
                      <p className="mt-1.5 text-base font-semibold tabular-nums">
                        {typeof value === 'number'
                          ? value.toLocaleString()
                          : String(value)}
                      </p>
                    </div>
                  )
                )}
              </div>
              <div className="divide-y divide-border/60">
                {s.evidence.emitters?.map((e) => (
                  <div
                    key={e.process_id}
                    className="py-2.5 text-sm first:pt-0 last:pb-0"
                  >
                    <strong className="font-semibold">
                      {e.source_service}
                    </strong>{' '}
                    ·{' '}
                    <span className="font-mono text-xs text-muted-foreground">
                      <bdi dir="ltr">{e.process_id}</bdi>
                    </span>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {e.emitted} emitted / {e.accepted} acknowledged /{' '}
                      {e.dropped} dropped / {e.unobservable} unobservable ·{' '}
                      {date(e.updated_at)}
                    </p>
                  </div>
                ))}
              </div>
              {!s.evidence.emitters?.length && (
                <p className="text-xs text-muted-foreground">
                  No delivery health received.
                </p>
              )}
            </>
          )}

          {section(
            'Governor runs',
            'Failed runs remain visible. Select a run to inspect watermarks and hygiene evidence.',
            <>
              <div>
                <select
                  aria-label="Run status"
                  className={inputClass}
                  value={runStatus}
                  onChange={(e) => {
                    setRunStatus(e.target.value);
                    setRunOffset(0);
                  }}
                >
                  <option value="">All statuses</option>
                  <option value="completed">Completed</option>
                  <option value="failed">Failed</option>
                  <option value="running">Running</option>
                </select>
              </div>
              {loadError(runs)}
              <div className="divide-y divide-border/60">
                {runs.data?.runs.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          <bdi dir="ltr">{date(r.started_at)}</bdi>
                        </span>
                        <StatusPill value={r.status} />
                        <span className="text-xs text-muted-foreground">
                          {r.trigger} · {r.events_folded} ops
                        </span>
                      </div>
                      {r.error && (
                        <p className="mt-1 text-xs text-destructive">
                          {r.error}
                        </p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void action(async () => {
                          setRunSpendID('');
                          setRunDetail(await api.getAISpendRun(r.id));
                        }, 'Run detail loaded')
                      }
                    >
                      Inspect
                    </Button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-3">
                <span className="text-xs text-muted-foreground">
                  {runs.data?.total ?? 0} accounting runs
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={runOffset === 0}
                    onClick={() => setRunOffset(Math.max(0, runOffset - 50))}
                  >
                    Previous runs
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={runOffset + 50 >= (runs.data?.total ?? 0)}
                    onClick={() => setRunOffset(runOffset + 50)}
                  >
                    Next runs
                  </Button>
                </div>
              </div>
            </>
          )}

          {section(
            'Raw event audit',
            'Raw rows are retained for the configured period. Permanent rollups survive sweeping.',
            <>
              {loadError(events)}
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead>
                    <tr className="border-b border-border/70">
                      <th>Occurred</th>
                      <th>Class / provider</th>
                      <th>Workflow</th>
                      <th className="text-end">USD</th>
                      <th>Evidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.data?.events.map((e) => (
                      <tr
                        key={e.event_id}
                        className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                      >
                        <td className="font-mono text-xs text-muted-foreground">
                          <bdi dir="ltr">{date(e.occurred_at)}</bdi>
                        </td>
                        <td>
                          {e.spend_class} / {e.provider}
                        </td>
                        <td>
                          {e.trigger_source}
                          {e.system_run_id && (
                            <span className="block font-mono text-[11px] text-muted-foreground">
                              <bdi dir="ltr">{e.system_run_id}</bdi>
                            </span>
                          )}
                        </td>
                        <td className="text-end font-medium tabular-nums">
                          {usd(e.cost_usd)}
                        </td>
                        <td className="text-xs">
                          {[
                            e.cached && 'cached',
                            e.estimated && 'estimated',
                            e.unpriced && 'unpriced',
                            e.over_cap_human && 'human override',
                          ]
                            .filter(Boolean)
                            .join(', ') || 'measured'}
                          <details className="mt-1">
                            <summary className="cursor-pointer text-[11px] text-primary hover:underline">
                              Units
                            </summary>
                            <pre className="mt-1 rounded bg-muted/40 p-2 text-[11px]">
                              {JSON.stringify(e.units, null, 2)}
                            </pre>
                          </details>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-3">
                <span className="text-xs text-muted-foreground">
                  {events.data?.total ?? 0} matching rows
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={offset === 0}
                    onClick={() => setOffset(Math.max(0, offset - 50))}
                  >
                    Previous events
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={offset + 50 >= (events.data?.total ?? 0)}
                    onClick={() => setOffset(offset + 50)}
                  >
                    Next events
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <RunInspector
        detail={runDetail}
        onClose={() => setRunDetail(null)}
        offset={runSpendOffset}
        total={runSpendTotal}
        pending={pending}
        error={error}
        onPage={
          runSpendID
            ? (next) =>
                void action(
                  () => loadRunSpend(runSpendID, next),
                  'Run spend loaded'
                )
            : undefined
        }
      />
    </div>
  );
}
