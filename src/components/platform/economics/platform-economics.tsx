'use client';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Download,
  GitBranch,
  RefreshCw,
  Search,
  Server,
  Settings2,
  Table2,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Panel, StatusPill } from './economics-ui';
import {
  PlatformCostFlowDiagram,
  PlatformDirectSharedChart,
} from './economics-diagrams';
import {
  economicsAPI as api,
  type EconomicsPeriod,
  type EconomicsView,
  type EconomicsPolicy,
} from '@/lib/api/cms/platform-economics';
import {
  CopyIdButton,
  exportCsv,
  name,
  useEconomicsScope,
  usd,
  number,
  date,
  field,
  Problem,
  ResourceTable,
  Trend,
  Metric,
} from './platform-economics-shared';
import { Billing } from './platform-economics-billing';
import {
  Profiles,
  ContentPreparationRules,
} from './platform-economics-profiles';

const policyMeta: Record<
  keyof EconomicsPolicy,
  { title: string; hint: string }
> = {
  collection_enabled: {
    title: 'Usage collection',
    hint: 'Capture bounded per-account and feature resource counters.',
  },
  reports_enabled: {
    title: 'Periodic reporting',
    hint: 'Publish coherent platform and account cost snapshots.',
  },
  imports_enabled: {
    title: 'Provider imports',
    hint: 'Pull read-only infrastructure consumption from configured sources.',
  },
  allocation_enabled: {
    title: 'Shared cost allocation',
    hint: 'Distribute qualified shared infrastructure pools using calibrated profiles.',
  },
};

export function PlatformEconomics({
  view,
  period,
  onNavigate,
}: {
  view: EconomicsView;
  period: EconomicsPeriod;
  onNavigate?: (tab: string) => void;
}) {
  const scope = useEconomicsScope();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('cost');
  const [cursor, setCursor] = useState<string | undefined>();
  const [dimension, setDimension] = useState('feature');
  const [platformLens, setPlatformLens] = useState<'table' | 'split' | 'flow'>('table');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search);
      setCursor(undefined);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => setCursor(undefined), [period.from, period.to, sort]);
  useEffect(() => {
    setSelected(null);
    setSearch('');
    setQ('');
    setCursor(undefined);
  }, [scope]);

  const overview = useQuery({
    queryKey: ['platform-economics', scope, 'overview', period],
    queryFn: () => api.overview(period),
    enabled: view === 'overview',
    staleTime: 60000,
  });
  const needsDirectory = q.length >= 2 && !/^[0-9a-f-]+$/i.test(q);
  const identitySearch = useQuery({
    queryKey: ['platform-economics', scope, 'identity-search', q],
    queryFn: () => api.directory(q),
    enabled: view === 'users' && needsDirectory,
    gcTime: 0,
    staleTime: 60000,
  });
  const identityIds = identitySearch.data?.users.map((u) => u.id).join(',');
  const accounts = useQuery({
    queryKey: [
      'platform-economics',
      scope,
      'accounts',
      period,
      q,
      sort,
      cursor,
      identityIds,
    ],
    queryFn: () =>
      api.accounts(
        period,
        needsDirectory && identityIds ? '' : q,
        sort,
        cursor,
        needsDirectory ? identityIds : undefined
      ),
    enabled: view === 'users' && (!needsDirectory || !identitySearch.isPending),
    gcTime: 0,
    staleTime: 0,
    refetchInterval: 60000,
  });
  const pageIdentityIds =
    accounts.data?.accounts.map((a) => a.account_id) ?? [];
  const identities = useQuery({
    queryKey: ['platform-economics', scope, 'identity-labels', pageIdentityIds],
    queryFn: () => api.directory('', pageIdentityIds),
    enabled: view === 'users' && pageIdentityIds.length > 0,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: 60000,
  });
  const identityNames = new Map(
    identities.data?.users.map((u) => [u.id, u.username || u.email]) ?? []
  );
  const detail = useQuery({
    queryKey: ['platform-economics', scope, 'account', selected, period],
    queryFn: () => api.account(selected!, period),
    enabled: !!selected,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: 60000,
  });
  const breakdown = useQuery({
    queryKey: ['platform-economics', scope, 'breakdown', period, dimension],
    queryFn: () => api.breakdown(period, dimension),
    enabled: view === 'activity',
    staleTime: 60000,
  });
  const policy = useQuery({
    queryKey: ['platform-economics', scope, 'policy'],
    queryFn: api.policy,
    enabled: view === 'diagnostics' || view === 'overview',
  });
  const issues = useQuery({
    queryKey: ['platform-economics', scope, 'issues'],
    queryFn: api.issues,
    enabled: view === 'attention',
  });
  const coverage = useQuery({
    queryKey: ['platform-economics', scope, 'coverage'],
    queryFn: api.coverage,
    enabled: view === 'diagnostics',
  });
  const runs = useQuery({
    queryKey: ['platform-economics', scope, 'runs'],
    queryFn: api.runs,
    refetchInterval: 60000,
    enabled: view === 'diagnostics',
  });

  async function action<T>(
    work: () => Promise<T>,
    message: string | ((result: T) => string)
  ) {
    setBusy(true);
    setError(null);
    try {
      const result = await work();
      await qc.invalidateQueries({ queryKey: ['platform-economics'] });
      setNotice(typeof message === 'function' ? message(result) : message);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const data = overview.data;
  const report =
    view === 'overview'
      ? data
      : view === 'users'
        ? accounts.data
        : view === 'activity'
          ? breakdown.data
          : undefined;

  const isReportingOffAndEmpty =
    view === 'overview' &&
    data &&
    policy.data &&
    !policy.data.reports_enabled &&
    data.total.total == null &&
    data.resources.length === 0;

  const destinationTotal =
    data?.destinations.reduce((sum, r) => sum + Math.max(0, Number(r.total ?? 0)), 0) ?? 0;

  return (
    <div className="space-y-4">
      {error != null && <Problem error={error} />}
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200"
        >
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Dismiss status notice"
            onClick={() => setNotice('')}
            className="rounded p-0.5 hover:bg-emerald-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Compact single-line snapshot provenance bar */}
      {report && !isReportingOffAndEmpty && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
          <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-foreground/80">
            {report.environment || 'Unmapped environment'}
          </span>
          <span>
            Effective UTC period{' '}
            <bdi dir="ltr" className="font-mono">
              {report.from.slice(0, 10)}
            </bdi>{' '}
            to{' '}
            <bdi dir="ltr" className="font-mono">
              {report.to.slice(0, 10)}
            </bdi>{' '}
            (exclusive)
          </span>
          <span>·</span>
          <span>
            Data captured {date(report.as_of)} · Published{' '}
            {report.published_at ? date(report.published_at) : 'Unavailable'}
          </span>
          {report.as_of &&
            Date.now() - new Date(report.as_of).getTime() > 20 * 60 * 1000 && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
                Older data snapshot; review Diagnostics
              </span>
            )}
          {report.from.slice(0, 10) !== period.from && (
            <span className="w-full text-[11px] text-muted-foreground">
              Older history uses complete calendar months. {report.period_note}
            </span>
          )}
        </div>
      )}

      {/* OVERVIEW */}
      {view === 'overview' &&
        (isReportingOffAndEmpty ? (
          <section className="rounded-xl border border-dashed border-border bg-card/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Server className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-foreground">
                      Platform & infrastructure economics
                    </h2>
                    <StatusPill value="observe">Reporting off</StatusPill>
                  </div>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                    Reporting is off for{' '}
                    <strong className="font-medium text-foreground">
                      {data.environment || 'this environment'}
                    </strong>
                    . Enable qualified cost sources and collection in
                    Diagnostics to track database, compute, storage, and
                    per-account costs alongside AI spend.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onNavigate && (
                  <Button
                    size="sm"
                    variant="default"
                    onClick={() => onNavigate('Debug')}
                  >
                    <Settings2 className="me-1.5 h-3.5 w-3.5" />
                    Configure in Diagnostics
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || !policy.data?.reports_enabled}
                  onClick={() =>
                    void action(api.run, (result) =>
                      result.published
                        ? 'Published updated economics reports'
                        : 'Report build checkpoint saved. The previous complete report remains visible; background work will continue.'
                    )
                  }
                >
                  <RefreshCw className="me-1.5 h-3.5 w-3.5" />
                  Update report
                </Button>
              </div>
            </div>
          </section>
        ) : (
          <Panel
            title="Platform & infrastructure economics"
            description="Known spending across Wahb, with direct account costs and supported shared estimates."
            action={
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !policy.data?.reports_enabled}
                onClick={() =>
                  void action(api.run, (result) =>
                    result.published
                      ? 'Published updated economics reports'
                      : 'Report build checkpoint saved. The previous complete report remains visible; background work will continue.'
                  )
                }
              >
                <RefreshCw
                  className={`me-1.5 h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`}
                />
                Update report
              </Button>
            }
          >
            {overview.isError ? (
              <Problem error={overview.error} />
            ) : overview.isPending ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-24 rounded-lg" />
                  ))}
                </div>
                <Skeleton className="h-40 rounded-lg" />
              </div>
            ) : (
              data && (
                <>
                  {!policy.data?.reports_enabled && (
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs">
                      <span className="text-foreground">
                        Reporting is off. Enable qualified sources and
                        collection in Diagnostics to refresh evidence.
                      </span>
                      {onNavigate && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onNavigate('Debug')}
                        >
                          Open Diagnostics
                        </Button>
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Metric
                      title="Known platform subtotal"
                      value={usd(data.total.total)}
                      note="Partial coverage · excludes unavailable costs"
                    />
                    <Metric
                      title="Observed accounts with costs"
                      value={number(data.distribution.count)}
                      note="Costs and usage have independent coverage"
                    />
                    <Metric
                      title="Median supported account cost"
                      value={usd(data.distribution.median)}
                      note="Direct + allocated shared estimate"
                    />
                    <Metric
                      title="Upper account cost (p90)"
                      value={usd(data.distribution.p90)}
                      note="At least 30 observed accounts with supported costs"
                    />
                  </div>
                  {data.total.before_benefits && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Before credits / free allowances:{' '}
                      <strong className="font-medium tabular-nums text-foreground">
                        {usd(data.total.before_benefits)}
                      </strong>{' '}
                      · same usage under supported contract pricing; separate
                      from net spending.
                    </p>
                  )}
                  {data.resources.length > 0 && (
                    <div className="mt-5 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Resource & allocation breakdown
                      </span>
                      <div
                        role="group"
                        aria-label="Platform breakdown view"
                        className="inline-flex rounded-lg bg-muted/70 p-0.5"
                      >
                        {([
                          ['table', 'Table', Table2],
                          ['split', 'Direct vs. Shared', BarChart3],
                          ['flow', 'Cost Flow', GitBranch],
                        ] as const).map(([key, title, Icon]) => (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={platformLens === key}
                            onClick={() => setPlatformLens(key)}
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              platformLens === key
                                ? 'bg-card text-foreground shadow-sm'
                                : 'text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <Icon className="h-3 w-3" />
                            {title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {platformLens === 'flow' && data.resources.length > 0 ? (
                    <div className="mt-3 rounded-lg border border-border/60 bg-background/60 p-4">
                      <PlatformCostFlowDiagram
                        resources={data.resources}
                        destinations={data.destinations}
                        label={name}
                      />
                    </div>
                  ) : (
                  <div className="mt-3 grid gap-5 lg:grid-cols-[2fr_1fr]">
                    {platformLens === 'split' && data.resources.length > 0 ? (
                      <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                        <PlatformDirectSharedChart
                          rows={data.resources}
                          label={name}
                        />
                      </div>
                    ) : (
                      <ResourceTable rows={data.resources} />
                    )}
                    <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Where the expense sits
                      </h3>
                      {data.destinations.length > 0 ? (
                        <dl className="mt-3 space-y-3">
                          {data.destinations.map((r) => {
                            const val = Math.max(0, Number(r.total ?? 0));
                            const pct =
                              destinationTotal > 0
                                ? Math.min(100, (val / destinationTotal) * 100)
                                : 0;
                            return (
                              <div key={r.key} className="space-y-1">
                                <div className="flex justify-between gap-3 text-sm">
                                  <dt className="text-foreground/90">
                                    {name(r.key)}
                                  </dt>
                                  <dd className="font-medium tabular-nums">
                                    {usd(r.total)}
                                  </dd>
                                </div>
                                {destinationTotal > 0 && (
                                  <div className="h-1 overflow-hidden rounded-full bg-muted">
                                    <div
                                      className="h-full rounded-full bg-primary/70"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </dl>
                      ) : (
                        <p className="mt-3 text-xs text-muted-foreground">
                          No destination breakdown recorded yet.
                        </p>
                      )}
                      <p className="mt-4 border-t border-border/50 pt-3 text-[11px] leading-relaxed text-muted-foreground">
                        Public access and unattributed spending remain visible.
                        Allocated cost does not establish savings from removing
                        an account.
                      </p>
                    </div>
                  </div>
                  )}
                  <div className="mt-5">
                    <Trend rows={data.trend} />
                  </div>
                  <p className="mt-4 text-[11px] text-muted-foreground">
                    Data captured {date(data.as_of)} · {data.coverage} coverage
                    · USD
                  </p>
                </>
              )
            )}
          </Panel>
        ))}

      {/* USERS */}
      {view === 'users' && (
        <Panel
          title="User economics"
          description="Find an account, understand its resource use, and investigate supported cost drivers."
          action={
            accounts.data?.accounts.length ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  exportCsv(
                    `user-economics-${period.from}-to-${period.to}.csv`,
                    [
                      'Account Name',
                      'Account ID',
                      'Direct USD',
                      'Shared Estimate USD',
                      'Supported Cost USD',
                      'Main Driver',
                      'API Requests',
                      'Evidence',
                    ],
                    accounts.data.accounts.map((a) => [
                      identityNames.get(a.account_id) ?? 'Account',
                      a.account_id,
                      a.direct ?? '',
                      a.shared ?? '',
                      a.total ?? '',
                      a.driver ? name(a.driver) : '',
                      a.requests,
                      a.reconciled ? 'Source reconciled' : 'Estimated',
                    ])
                  )
                }
              >
                <Download className="me-1.5 h-3.5 w-3.5" />
                Export CSV
              </Button>
            ) : undefined
          }
        >
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Search name, email or account ID"
                placeholder="Search name, email or account ID"
                className="pe-8 ps-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                  className="absolute end-2.5 top-2.5 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              aria-label="Sort accounts"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className={`${field} w-full sm:w-auto sm:min-w-[180px]`}
            >
              <option value="cost">Highest supported cost</option>
              <option value="requests">Most API requests</option>
              <option value="account">Account ID</option>
            </select>
          </div>
          {identitySearch.data?.has_more && (
            <p className="mb-3 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              More than 100 identities match. Refine the name or email to
              include the intended accounts.
            </p>
          )}
          {needsDirectory && identitySearch.isError && (
            <p className="mb-3 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              Identity search is unavailable. Account IDs and observed costs
              remain available.
            </p>
          )}
          {accounts.isError ? (
            <Problem error={accounts.error} />
          ) : accounts.isPending ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16 rounded-lg" />
              ))}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="block w-full text-start text-sm md:table">
                  <thead className="hidden border-b border-border/70 text-[11px] uppercase tracking-wider text-muted-foreground md:table-header-group">
                    <tr>
                      <th className="pb-3 pe-4 font-medium">Account</th>
                      <th className="pb-3 pe-4 text-end font-medium">Direct</th>
                      <th className="pb-3 pe-4 text-end font-medium">
                        Shared estimate
                      </th>
                      <th className="pb-3 pe-4 text-end font-medium">
                        Supported cost
                      </th>
                      <th className="pb-3 pe-4 font-medium">Main driver</th>
                      <th className="pb-3 pe-4 text-end font-medium">
                        API requests
                      </th>
                      <th className="pb-3 font-medium">Evidence</th>
                    </tr>
                  </thead>
                  <tbody className="block space-y-3 md:table-row-group md:space-y-0">
                    {accounts.data?.accounts.map((a) => (
                      <tr
                        key={a.account_id}
                        className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg border bg-card/50 p-4 transition-colors md:table-row md:rounded-none md:border-0 md:border-b md:border-border/60 md:bg-transparent md:p-0 md:last:border-0 md:hover:bg-muted/30"
                      >
                        <td className="col-span-2 block md:table-cell md:py-3.5 md:pe-4">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              className="group flex min-w-0 items-center gap-2.5 text-start"
                              onClick={() => setSelected(a.account_id)}
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary">
                                <Users className="h-4 w-4" />
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate font-sans text-sm font-medium text-foreground group-hover:text-primary group-hover:underline">
                                  {identityNames.get(a.account_id) ?? 'Account'}
                                </span>
                                <span className="block max-w-[200px] truncate font-mono text-[11px] text-muted-foreground sm:max-w-[260px]">
                                  <bdi dir="ltr">{a.account_id}</bdi>
                                </span>
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                            </button>
                            <CopyIdButton
                              value={a.account_id}
                              label="Copy account ID"
                            />
                          </div>
                        </td>
                        <td className="block tabular-nums md:table-cell md:py-3.5 md:pe-4 md:text-end">
                          <span className="block text-[11px] text-muted-foreground md:hidden">
                            Direct
                          </span>
                          {usd(a.direct)}
                        </td>
                        <td className="block tabular-nums md:table-cell md:py-3.5 md:pe-4 md:text-end">
                          <span className="block text-[11px] text-muted-foreground md:hidden">
                            Shared estimate
                          </span>
                          {usd(a.shared)}
                        </td>
                        <td className="block font-semibold tabular-nums md:table-cell md:py-3.5 md:pe-4 md:text-end">
                          <span className="block text-[11px] font-normal text-muted-foreground md:hidden">
                            Supported cost
                          </span>
                          {usd(a.total)}
                        </td>
                        <td className="block md:table-cell md:py-3.5 md:pe-4">
                          <span className="block text-[11px] text-muted-foreground md:hidden">
                            Main driver
                          </span>
                          {a.driver ? name(a.driver) : 'Unavailable'}
                        </td>
                        <td className="block tabular-nums md:table-cell md:py-3.5 md:pe-4 md:text-end">
                          <span className="block text-[11px] text-muted-foreground md:hidden">
                            API requests
                          </span>
                          {number(a.requests)}
                        </td>
                        <td className="col-span-2 block border-t pt-2.5 md:table-cell md:border-0 md:py-3.5 md:pt-3.5">
                          <span className="text-xs text-muted-foreground">
                            Partial ·{' '}
                            {a.reconciled ? 'source reconciled' : 'estimated'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {accounts.data?.accounts.length === 0 && (
                <div className="rounded-lg border border-dashed border-border/80 bg-muted/20 py-12 text-center">
                  <Users className="mx-auto mb-3 h-7 w-7 text-muted-foreground/70" />
                  <p className="text-sm font-semibold">
                    No observed accounts in this period
                  </p>
                  <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
                    Account evidence appears after collection is enabled and
                    signed-in activity is received. Public access stays
                    aggregate.
                  </p>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-4">
                <span className="text-xs text-muted-foreground">
                  {number(accounts.data?.total ?? 0)} observed accounts ·
                  missing measurements can make accounts appear cheaper
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!cursor}
                    onClick={() => setCursor(undefined)}
                  >
                    <ArrowLeft className="me-1 h-3 w-3" />
                    First
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!accounts.data?.next_cursor}
                    onClick={() =>
                      setCursor(accounts.data?.next_cursor ?? undefined)
                    }
                  >
                    Next
                    <ArrowRight className="ms-1 h-3 w-3" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </Panel>
      )}

      {/* ACTIVITY */}
      {view === 'activity' && (
        <Panel
          title="Feature & infrastructure costs"
          description="Alternative views of the same expenses; these amounts are not additional charges."
          action={
            <select
              aria-label="Group platform costs"
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={dimension}
              onChange={(e) => setDimension(e.target.value)}
            >
              <option value="feature">By feature</option>
              <option value="resource">By resource</option>
              <option value="content">By content preparation</option>
            </select>
          }
        >
          {breakdown.isError ? (
            <Problem error={breakdown.error} />
          ) : breakdown.isPending ? (
            <div className="space-y-3">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          ) : dimension === 'content' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead>
                  <tr className="border-b border-border/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="pb-2.5 font-medium">Content / story</th>
                    <th className="pb-2.5 text-end font-medium">
                      Period preparation
                    </th>
                    <th className="pb-2.5 text-end font-medium">
                      Lifetime owner estimate
                    </th>
                    <th className="pb-2.5 text-end font-medium">
                      Observed consumption
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {breakdown.data?.content?.map((r) => (
                    <tr
                      key={r.key}
                      className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                    >
                      <td className="py-3 pe-3 font-mono text-xs">
                        <bdi dir="ltr">{r.key}</bdi>
                        <span className="mt-0.5 block font-sans text-muted-foreground">
                          {name(r.kind)}
                        </span>
                      </td>
                      <td className="py-3 text-end tabular-nums">
                        {usd(r.period)}
                      </td>
                      <td className="py-3 text-end tabular-nums">
                        {usd(r.lifetime_estimate)}
                      </td>
                      <td className="py-3 text-end tabular-nums">
                        {r.consumption ?? 'Unavailable'}
                        <span className="block text-[11px] text-muted-foreground">
                          {r.kind === 'news'
                            ? 'distinct opens'
                            : 'media-position seconds'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {breakdown.data?.note && (
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  {breakdown.data.note}
                </p>
              )}
            </div>
          ) : (
            <ResourceTable rows={breakdown.data?.rows ?? []} />
          )}
        </Panel>
      )}

      {/* BILLING */}
      {view === 'billing' && (
        <Billing period={period} onAction={action} busy={busy} />
      )}

      {/* ATTENTION */}
      {view === 'attention' && (
        <Panel
          title="Platform economics attention"
          description="Evidence-backed warnings for administrators. Higher user spending alone does not imply waste."
        >
          {issues.isError ? (
            <Problem error={issues.error} />
          ) : issues.isPending ? (
            <Skeleton className="h-24 rounded-lg" />
          ) : issues.data?.issues.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/80 bg-muted/20 p-6 text-center">
              <p className="text-sm font-medium text-foreground">
                No published platform economics warnings
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Check tracking coverage in Diagnostics before assuming spending
                is healthy.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {issues.data?.issues.map((i) => (
                <div
                  key={i.id}
                  className="rounded-lg border border-border/70 bg-background/60 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{i.headline}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {name(i.kind)} · {i.scope} · observed{' '}
                        {date(i.last_seen_at)}
                      </p>
                    </div>
                    <StatusPill value={i.status} />
                  </div>
                  {i.evidence && (
                    <details className="group mt-3 text-xs">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-muted-foreground hover:text-foreground">
                        <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                        Why this was flagged
                      </summary>
                      <dl className="mt-3 grid gap-3 rounded-md bg-muted/40 p-3 sm:grid-cols-2">
                        {Object.entries(i.evidence).map(([key, value]) => (
                          <div key={key}>
                            <dt className="text-[11px] text-muted-foreground">
                              {name(key)}
                            </dt>
                            <dd className="mt-0.5 break-words font-medium text-foreground">
                              {typeof value === 'number'
                                ? number(value)
                                : Array.isArray(value)
                                  ? value.join(', ') || 'None'
                                  : String(value ?? 'Unavailable')}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                  {i.status !== 'resolved' && (
                    <form
                      className="mt-3 flex flex-wrap gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const reason = new FormData(e.currentTarget).get(
                          'reason'
                        );
                        if (typeof reason === 'string')
                          void action(
                            () => api.closeIssue(i.id, reason),
                            'Issue closed with recorded reason'
                          );
                      }}
                    >
                      <Input
                        name="reason"
                        className="min-w-[200px] flex-1"
                        aria-label="Reason for closing economics issue"
                        placeholder="Review / close reason"
                        required
                        minLength={3}
                      />
                      <Button size="sm" variant="outline" disabled={busy}>
                        Close issue
                      </Button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {/* DIAGNOSTICS */}
      {view === 'diagnostics' && (
        <>
          <Panel
            title="Economics collection & reporting"
            description="Independent controls. Collection adds bounded counters; reports retain the last coherent publication on failure."
            action={
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !policy.data?.reports_enabled}
                onClick={() =>
                  void action(api.run, (result) =>
                    result.published
                      ? 'Updated economics reports'
                      : 'Report build checkpoint saved. The previous complete report remains visible; background work will continue.'
                  )
                }
              >
                <RefreshCw
                  className={`me-1.5 h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`}
                />
                Run reporting now
              </Button>
            }
          >
            {policy.isError ? (
              <Problem error={policy.error} />
            ) : policy.isPending ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20 rounded-lg" />
                ))}
              </div>
            ) : (
              policy.data && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      'collection_enabled',
                      'reports_enabled',
                      'imports_enabled',
                      'allocation_enabled',
                    ] as const
                  ).map((k) => {
                    const meta = policyMeta[k];
                    return (
                      <div
                        key={k}
                        className="flex items-start justify-between gap-4 rounded-lg border border-border/70 bg-background/60 p-4"
                      >
                        <div className="min-w-0">
                          <label
                            htmlFor={`policy-${k}`}
                            className="block cursor-pointer text-sm font-medium text-foreground"
                          >
                            {meta.title}
                          </label>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {meta.hint}
                          </p>
                        </div>
                        <Switch
                          id={`policy-${k}`}
                          aria-label={name(k)}
                          checked={policy.data[k]}
                          disabled={busy}
                          onCheckedChange={(checked) =>
                            void action(
                              () =>
                                api.savePolicy({
                                  ...policy.data!,
                                  [k]: checked,
                                } as EconomicsPolicy),
                              'Economics policy saved'
                            )
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </Panel>
          <Panel
            title="Tracking coverage"
            description="Known gaps remain visible, including collector loss and unsupported billing attribution."
            action={
              coverage.data && (
                <StatusPill
                  value={coverage.data.lifecycle_ready ? 'healthy' : 'warning'}
                >
                  {coverage.data.lifecycle_ready
                    ? 'IAM lifecycle synced'
                    : 'Awaiting IAM proof'}
                </StatusPill>
              )
            }
          >
            {coverage.isError ? (
              <Problem error={coverage.error} />
            ) : (
              <>
                <p className="mb-4 text-xs text-muted-foreground">
                  Account lifecycle:{' '}
                  {coverage.data?.lifecycle_ready
                    ? 'synchronized'
                    : 'awaiting IAM proof'}{' '}
                  · {date(coverage.data?.lifecycle_synced_at)}
                </p>
                {coverage.data?.gaps.length ? (
                  <ul className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3.5 text-xs text-muted-foreground">
                    {coverage.data.gaps.map((g) => (
                      <li key={g} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                        <span>{g}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <dl className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {coverage.data?.collectors.map((c) => (
                    <div
                      key={c.source}
                      className="rounded-lg border border-border/70 bg-background/60 p-3.5 text-xs"
                    >
                      <dt className="font-semibold text-foreground">
                        {c.source}
                      </dt>
                      <dd className="mt-1 text-muted-foreground">
                        Last received {date(c.last_seen_at)}
                      </dd>
                      <dd className="mt-1 tabular-nums text-muted-foreground">
                        {number(c.known_lost)} discarded / uncertain ·{' '}
                        {number(c.open_epochs)} open epochs
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </Panel>
          <Profiles busy={busy} onAction={action} />
          <ContentPreparationRules busy={busy} onAction={action} />
          <Panel
            title="Publication history"
            description="Failed runs keep the previous report, labeled with its actual publication time."
          >
            {runs.isError ? (
              <Problem error={runs.error} />
            ) : runs.data?.runs.length ? (
              <div className="divide-y divide-border/60">
                {runs.data.runs.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs first:pt-0 last:pb-0"
                  >
                    <span className="font-mono text-muted-foreground">
                      <bdi dir="ltr">{date(r.started_at)}</bdi>
                    </span>
                    <span className="tabular-nums text-foreground">
                      {r.rows} report rows
                    </span>
                    <StatusPill value={r.status} />
                    {r.error && (
                      <p className="w-full rounded bg-destructive/10 px-2.5 py-1.5 text-destructive">
                        {r.error}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No publication runs recorded yet.
              </p>
            )}
          </Panel>
        </>
      )}

      {/* ACCOUNT DETAIL MODAL */}
      <Dialog
        open={!!selected}
        onOpenChange={(v) => {
          if (!v) setSelected(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto rounded-xl bg-background p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span>
                Account economics
                {selected && identityNames.has(selected)
                  ? ` · ${identityNames.get(selected)}`
                  : ''}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              <span className="mt-1 flex items-center gap-1.5">
                <bdi dir="ltr" className="break-all font-mono">
                  {selected}
                </bdi>
                {selected && (
                  <CopyIdButton value={selected} label="Copy account ID" />
                )}
              </span>
              <span className="mt-1 block">
                {(detail.data?.from ?? period.from).slice(0, 10)} to{' '}
                {(detail.data?.to ?? period.to).slice(0, 10)} (UTC, end
                exclusive)
              </span>
            </DialogDescription>
          </DialogHeader>
          {detail.isError ? (
            <Problem error={detail.error} />
          ) : detail.isPending ? (
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-3 gap-3">
                <Skeleton className="h-24 rounded-lg" />
                <Skeleton className="h-24 rounded-lg" />
                <Skeleton className="h-24 rounded-lg" />
              </div>
              <Skeleton className="h-40 rounded-lg" />
            </div>
          ) : (
            detail.data && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>div:first-child]:col-span-2 sm:[&>div:first-child]:col-span-1">
                  <Metric
                    title="Supported cost"
                    value={usd(detail.data.total.total)}
                    note="Partial coverage"
                  />
                  <Metric
                    title="Direct"
                    value={usd(detail.data.total.direct)}
                    note="Owner-attributed work"
                  />
                  <Metric
                    title="Shared estimate"
                    value={usd(detail.data.total.shared)}
                    note="Allocated common costs"
                  />
                </div>
                <p className="rounded-lg border border-border/60 bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                  {detail.data.note}
                </p>
                <ResourceTable
                  rows={detail.data.resources}
                  usage={detail.data.usage}
                />
                <div>
                  <h3 className="mb-3 text-sm font-semibold">
                    Observed resource use
                  </h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {detail.data.usage.map((u) => (
                      <div
                        key={`${u.operation}:${u.unit}:${u.variant}`}
                        className="rounded-lg border border-border/70 bg-card p-3.5"
                      >
                        <p className="text-xs text-muted-foreground">
                          {name(u.operation)}
                        </p>
                        <p className="mt-1 text-xl font-semibold tabular-nums">
                          {number(u.value)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {name(u.unit)}
                        </p>
                        {u.variant === 'preparation_owner_receipt' && (
                          <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
                            Shared preparation requested; costs belong to its
                            supported beneficiary pool
                          </p>
                        )}
                        {u.variant === 'preparation_owned_receipt' && (
                          <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
                            Owned content preparation; requester is unavailable.
                            Serving estimates exclude this work.
                          </p>
                        )}
                        {u.variant?.startsWith('elapsed:') && (
                          <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
                            Owned preparation; elapsed time includes IO and
                            waits
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  {!detail.data.usage.length && (
                    <p className="text-sm text-muted-foreground">
                      No supported usage measurements in this period.
                    </p>
                  )}
                </div>
                <Trend rows={detail.data.trend} />
                <details className="group rounded-lg border border-border/70 p-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">
                    Activities, efficiency & evidence
                    <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="mt-4 space-y-4">
                    <ResourceTable rows={detail.data.activities} />
                    {detail.data.requested_work?.length > 0 && (
                      <div className="rounded-lg border border-border/70 bg-muted/20 p-4">
                        <h4 className="text-sm font-semibold">
                          Work this account initiated
                        </h4>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Owner-priced provenance, separate from the account
                          total. Shared work benefits public content and is
                          allocated once through its content pool.
                        </p>
                        <dl className="mt-3 divide-y divide-border/50">
                          {detail.data.requested_work.map((r, i) => (
                            <div
                              key={`${r.occurred_at}:${i}`}
                              className="flex flex-wrap justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                            >
                              <dt className="font-medium text-foreground">
                                {name(r.feature)} · {r.provider} ·{' '}
                                {name(r.benefit)}
                              </dt>
                              <dd className="tabular-nums text-muted-foreground">
                                {usd(r.amount)} · {date(r.occurred_at)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}
                    <div className="text-xs text-muted-foreground">
                      <p>{detail.data.comparisons.reason}</p>
                      {detail.data.efficiency_metrics?.map((m) => (
                        <div
                          key={m.feature}
                          className="mt-3 rounded-lg border border-border/70 p-3"
                        >
                          <p className="font-medium text-foreground">
                            {name(m.feature)} ·{' '}
                            {m.amount == null ? 'Unavailable' : usd(m.amount)}{' '}
                            {m.unit}
                          </p>
                          <p className="mt-1">
                            {m.basis} · {m.reason}
                          </p>
                          {m.peer_median != null && (
                            <p className="mt-1 tabular-nums">
                              Peer median {usd(m.peer_median)} · p90{' '}
                              {usd(m.peer_p90)} · {m.peer_count} comparable
                              accounts
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    <p className="border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
                      Data captured {date(detail.data.as_of)} · Published{' '}
                      {detail.data.published_at
                        ? date(detail.data.published_at)
                        : 'Unavailable'}{' '}
                      · revision {detail.data.revision || 'unavailable'}
                    </p>
                  </div>
                </details>
              </div>
            )
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
