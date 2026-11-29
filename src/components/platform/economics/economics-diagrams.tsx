'use client';

import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { ArrowRight, BarChart3, Grid2x2, PieChart as PieIcon, ScatterChart as ScatterIcon, Table2, TrendingUp, Wallet } from 'lucide-react';
import type {
  AISpendBudget,
  AISpendDimension,
  AISpendForecast,
  AISpendStatus,
} from '@/lib/api/cms/ai-spend';
import type { ReportRow } from '@/lib/api/cms/platform-economics';

const CLASS_KEYS = [
  'llm',
  'stt_api',
  'embedding',
  'rerank',
  'image_embed',
  'stt_local',
  'other',
];

const PALETTE = [
  '#3b82f6',
  '#f59e0b',
  '#10b981',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#64748b',
];

const tooltipBoxStyle = {
  background: 'hsl(var(--popover))',
  color: 'hsl(var(--popover-foreground))',
  borderColor: 'hsl(var(--border))',
  borderRadius: 10,
  fontSize: 12,
  boxShadow: '0 8px 24px -4px rgba(0,0,0,0.22)',
};

const shortDate = (v: unknown) =>
  new Date(String(v).slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

const fmtUsd = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: n !== 0 && Math.abs(n) < 0.01 ? 7 : 3,
  }).format(n);

/* -------------------------------------------------------------------------- */
/* 1. Spend Over Time: Daily | Cumulative + Cap Pace | Composition Donut      */
/* -------------------------------------------------------------------------- */

export type SpendLens = 'daily' | 'cumulative' | 'mix';

export function SpendOverTimeChart({
  status: s,
  label,
  onFilter,
}: {
  status: AISpendStatus;
  label: (value?: string) => string;
  onFilter: (
    key: 'trigger_source' | 'spend_class' | 'provider' | 'model',
    value: string
  ) => void;
}) {
  const dailyRows = useMemo(() => {
    const daily = new Map<string, Record<string, string | number>>();
    for (const cell of s.daily_by_class ?? []) {
      const key = CLASS_KEYS.includes(cell.spend_class)
        ? cell.spend_class
        : 'other';
      const row = daily.get(cell.day) ?? { day: cell.day };
      row[key] = Number(row[key] ?? 0) + cell.cost_usd;
      daily.set(cell.day, row);
    }
    for (const cell of s.breakdown?.day ?? []) {
      const row = daily.get(cell.key) ?? { day: cell.key, other: cell.cost_usd };
      row.measured_savings =
        (cell.avoided_cost_usd ?? 0) - (cell.avoided_estimated_usd ?? 0);
      row.estimated_savings = cell.avoided_estimated_usd ?? 0;
      daily.set(cell.key, row);
    }
    return [...daily.values()].sort((a, b) =>
      String(a.day).localeCompare(String(b.day))
    );
  }, [s.daily_by_class, s.breakdown?.day]);

  const cumulativeRows = useMemo(() => {
    let runningSpend = 0;
    let runningSavings = 0;
    return dailyRows.map((row) => {
      const daySpend = CLASS_KEYS.reduce(
        (sum, k) => sum + Number(row[k] ?? 0),
        0
      );
      const daySavings =
        Number(row.measured_savings ?? 0) + Number(row.estimated_savings ?? 0);
      runningSpend += daySpend;
      runningSavings += daySavings;
      return {
        day: String(row.day),
        cumulative_spend: Number(runningSpend.toFixed(6)),
        cumulative_savings: Number(runningSavings.toFixed(6)),
      };
    });
  }, [dailyRows]);

  // Default to 'mix' only if user hasn't picked and there are 1-2 days with breakdown data; otherwise 'daily'
  const [lens, setLens] = useState<SpendLens>('daily');
  const [mixDim, setMixDim] = useState<
    'spend_class' | 'trigger_source' | 'provider' | 'model'
  >('spend_class');

  const llmBudget = s.budgets.find((b) => b.scope === 'class:llm');
  const llmForecast = llmBudget ? s.forecasts?.[llmBudget.scope] : undefined;
  const paidClasses = [...(s.breakdown?.spend_class ?? [])].sort(
    (a, b) => b.cost_usd - a.cost_usd
  );

  const mixData = useMemo(() => {
    const raw = [...(s.breakdown?.[mixDim] ?? [])]
      .filter((r) => r.cost_usd > 0)
      .sort((a, b) => b.cost_usd - a.cost_usd);
    if (raw.length <= 6) {
      return raw.map((r, i) => ({
        key: r.key,
        name: label(r.key),
        value: r.cost_usd,
        events: r.events,
        color: PALETTE[i % PALETTE.length],
      }));
    }
    const top = raw.slice(0, 5);
    const rest = raw.slice(5);
    return [
      ...top.map((r, i) => ({
        key: r.key,
        name: label(r.key),
        value: r.cost_usd,
        events: r.events,
        color: PALETTE[i % PALETTE.length],
      })),
      {
        key: '__other__',
        name: `Other (${rest.length})`,
        value: rest.reduce((sum, r) => sum + r.cost_usd, 0),
        events: rest.reduce((sum, r) => sum + r.events, 0),
        color: PALETTE[6],
      },
    ];
  }, [s.breakdown, mixDim, label]);

  const mixTotal = mixData.reduce((sum, d) => sum + d.value, 0);

  return (
    <section className="min-w-0 rounded-xl border border-border/80 bg-card shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/50 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Spend over time
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {lens === 'daily'
              ? 'Daily recorded spend by class, with cache savings overlaid.'
              : lens === 'cumulative'
                ? 'Running cumulative burn against budget cap and savings.'
                : 'Proportional cost share — click any slice to filter activity.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Spend chart view"
            className="inline-flex rounded-lg bg-muted/70 p-0.5"
          >
            {(
              [
                ['daily', 'Daily', BarChart3],
                ['cumulative', 'Cumulative', TrendingUp],
                ['mix', 'Mix', PieIcon],
              ] as const
            ).map(([key, title, Icon]) => (
              <button
                key={key}
                type="button"
                aria-pressed={lens === key}
                onClick={() => setLens(key)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  lens === key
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
      </div>

      <div className="p-5">
        {lens === 'daily' && (
          <>
            <div
              className="h-[250px] w-full"
              aria-label="Daily AI spend and cache savings chart"
            >
              {dailyRows.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={dailyRows}
                    margin={{ left: -16, right: 4, top: 8, bottom: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="hsl(var(--border))"
                      strokeOpacity={0.6}
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="day"
                      tickFormatter={shortDate}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fontSize: 11,
                        fill: 'hsl(var(--muted-foreground))',
                      }}
                      minTickGap={35}
                    />
                    <YAxis
                      tickFormatter={(v) => `$${v}`}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fontSize: 11,
                        fill: 'hsl(var(--muted-foreground))',
                      }}
                    />
                    <Tooltip
                      cursor={{ fill: 'hsl(var(--muted))', opacity: 0.35 }}
                      contentStyle={tooltipBoxStyle}
                      formatter={(v, name) => [fmtUsd(Number(v)), name]}
                    />
                    {CLASS_KEYS.map((key, i) => (
                      <Bar
                        key={key}
                        name={label(key)}
                        dataKey={key}
                        stackId="spend"
                        fill={PALETTE[i]}
                        radius={[2, 2, 0, 0]}
                        maxBarSize={28}
                        isAnimationActive={false}
                      />
                    ))}
                    <Line
                      type="monotone"
                      name="Measured cache savings"
                      dataKey="measured_savings"
                      stroke="#10b981"
                      dot={false}
                      isAnimationActive={false}
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      name="Estimated cache savings"
                      dataKey="estimated_savings"
                      stroke="#94a3b8"
                      strokeDasharray="4 4"
                      dot={false}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChartState />
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
              {paidClasses.map((cell) => (
                <button
                  key={cell.key}
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors hover:bg-muted hover:text-foreground"
                  onClick={() => onFilter('spend_class', cell.key)}
                >
                  <span
                    className="h-2 w-2 rounded-sm"
                    style={{
                      background:
                        PALETTE[Math.max(0, CLASS_KEYS.indexOf(cell.key))],
                    }}
                  />
                  {label(cell.key)}
                </button>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-emerald-500" />
                Measured cache savings
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t border-dashed border-slate-400" />
                Estimated cache savings
              </span>
            </div>
          </>
        )}

        {lens === 'cumulative' && (
          <>
            <div
              className="h-[250px] w-full"
              aria-label="Cumulative AI spend and budget cap chart"
            >
              {cumulativeRows.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={cumulativeRows}
                    margin={{ left: -16, right: 8, top: 12, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="econCumSpend" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="econCumSave" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      vertical={false}
                      stroke="hsl(var(--border))"
                      strokeOpacity={0.6}
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="day"
                      tickFormatter={shortDate}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fontSize: 11,
                        fill: 'hsl(var(--muted-foreground))',
                      }}
                      minTickGap={35}
                    />
                    <YAxis
                      tickFormatter={(v) => `$${v}`}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fontSize: 11,
                        fill: 'hsl(var(--muted-foreground))',
                      }}
                    />
                    <Tooltip
                      contentStyle={tooltipBoxStyle}
                      formatter={(v, name) => [fmtUsd(Number(v)), name]}
                    />
                    {llmBudget?.cap_usd != null && llmBudget.cap_usd > 0 && (
                      <ReferenceLine
                        y={llmBudget.cap_usd}
                        stroke="#f59e0b"
                        strokeDasharray="5 4"
                        label={{
                          value: `LLM Cap ${fmtUsd(llmBudget.cap_usd)}`,
                          position: 'insideTopRight',
                          fill: '#f59e0b',
                          fontSize: 10,
                        }}
                      />
                    )}
                    <Area
                      type="monotone"
                      name="Cumulative spend"
                      dataKey="cumulative_spend"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      fill="url(#econCumSpend)"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      name="Cumulative savings"
                      dataKey="cumulative_savings"
                      stroke="#10b981"
                      strokeWidth={1.75}
                      fill="url(#econCumSave)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChartState />
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-blue-500" />
                  Cumulative spend
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                  Cumulative cache savings
                </span>
                {llmBudget?.cap_usd != null && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 border-t border-dashed border-amber-500" />
                    LLM budget cap ({fmtUsd(llmBudget.cap_usd)})
                  </span>
                )}
              </div>
              {llmForecast?.status === 'estimate' &&
                llmForecast.projected_window_usd != null && (
                  <span className="tabular-nums text-foreground/80">
                    Projected window end:{' '}
                    <strong>{fmtUsd(llmForecast.projected_window_usd)}</strong>
                  </span>
                )}
            </div>
          </>
        )}

        {lens === 'mix' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['spend_class', 'Class'],
                  ['trigger_source', 'Workflow'],
                  ['provider', 'Provider'],
                  ['model', 'Model'],
                ] as const
              ).map(([dim, title]) => (
                <button
                  key={dim}
                  type="button"
                  onClick={() => setMixDim(dim)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    mixDim === dim
                      ? 'bg-primary/15 text-primary'
                      : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {title}
                </button>
              ))}
            </div>
            {mixData.length > 0 ? (
              <div className="grid items-center gap-4 sm:grid-cols-[220px_minmax(0,1fr)]">
                <div
                  className="relative h-[210px] w-full"
                  aria-label={`Spend mix donut by ${mixDim}`}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={mixData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={86}
                        paddingAngle={2}
                        isAnimationActive={false}
                        onClick={(entry) => {
                          if (entry?.key && entry.key !== '__other__') {
                            onFilter(mixDim, String(entry.key));
                          }
                        }}
                      >
                        {mixData.map((entry) => (
                          <Cell
                            key={entry.key}
                            fill={entry.color}
                            className="cursor-pointer outline-none"
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipBoxStyle}
                        formatter={(v, name) => [fmtUsd(Number(v)), name]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Total
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-foreground">
                      {fmtUsd(mixTotal)}
                    </span>
                  </div>
                </div>
                <div className="space-y-2">
                  {mixData.map((item) => {
                    const pct = mixTotal > 0 ? (item.value / mixTotal) * 100 : 0;
                    const clickable = item.key !== '__other__';
                    return (
                      <button
                        key={item.key}
                        type="button"
                        disabled={!clickable}
                        onClick={() =>
                          clickable && onFilter(mixDim, item.key)
                        }
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-start text-xs transition-colors ${
                          clickable
                            ? 'hover:bg-muted/50'
                            : 'cursor-default opacity-80'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ background: item.color }}
                          />
                          <span className="truncate font-medium text-foreground">
                            {item.name}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          <strong className="font-semibold text-foreground">
                            {fmtUsd(item.value)}
                          </strong>{' '}
                          · {pct.toFixed(0)}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="h-[210px]">
                <EmptyChartState />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function EmptyChartState() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/80 bg-muted/20 text-center">
      <Wallet className="h-6 w-6 text-muted-foreground/60" />
      <p className="text-sm font-medium">No spend recorded in this period</p>
      <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
        Try another date range or clear filters. Provider and workflow details
        appear as receipts arrive.
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Budget Bullet / Pacing Gauge (Actual + Reserved + Warn Tick + Forecast) */
/* -------------------------------------------------------------------------- */

export function BudgetBulletGauge({
  budget,
  forecast,
  verdict,
  scopeTitle,
}: {
  budget: AISpendBudget;
  forecast?: AISpendForecast;
  verdict?: string;
  scopeTitle: string;
}) {
  if (budget.cap_usd == null) return null;
  const cap = budget.cap_usd;
  const used = budget.spend_usd + budget.reserved_usd;
  const totalPct =
    cap === 0 ? (used > 0 ? 100 : 0) : Math.min(100, (used / cap) * 100);
  const spendPct =
    cap === 0
      ? budget.spend_usd > 0
        ? 100
        : 0
      : Math.min(100, (budget.spend_usd / cap) * 100);
  const reservedPct = Math.max(0, Math.min(100 - spendPct, totalPct - spendPct));
  const warnPos = Math.max(0, Math.min(100, budget.warn_pct));
  const forecastPct =
    forecast?.status === 'estimate' &&
    forecast.projected_window_usd != null &&
    cap > 0
      ? Math.min(100, (forecast.projected_window_usd / cap) * 100)
      : null;

  const fillTone =
    verdict === 'bounded_stop'
      ? 'bg-rose-500'
      : verdict === 'warning'
        ? 'bg-amber-500'
        : 'bg-primary';

  return (
    <div className="space-y-2">
      <div
        role="meter"
        aria-label={`${scopeTitle} used`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(totalPct)}
        className="relative h-3 w-full overflow-hidden rounded-full bg-muted"
      >
        {/* Actual spend bar */}
        <div
          className={`absolute inset-y-0 start-0 transition-all ${fillTone}`}
          style={{ width: `${spendPct}%` }}
        />
        {/* Reserved spend segment */}
        {reservedPct > 0 && (
          <div
            className="absolute inset-y-0 bg-primary/35 transition-all"
            style={{
              insetInlineStart: `${spendPct}%`,
              width: `${reservedPct}%`,
            }}
          />
        )}
        {/* Warning threshold tick */}
        {warnPos > 0 && warnPos < 100 && (
          <div
            title={`Warning threshold: ${warnPos}%`}
            className="absolute inset-y-0 w-0.5 bg-amber-400/90"
            style={{ insetInlineStart: `${warnPos}%` }}
          />
        )}
        {/* Forecast marker */}
        {forecastPct != null && (
          <div
            title={`Projected window end: ${fmtUsd(forecast?.projected_window_usd ?? 0)}`}
            className="absolute top-1/2 h-2.5 w-1 -translate-y-1/2 rounded-full bg-foreground ring-1 ring-background"
            style={{ insetInlineStart: `${Math.min(98, forecastPct)}%` }}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="tabular-nums">
          {fmtUsd(budget.reserved_usd)} reserved · warn {budget.warn_pct}%
        </span>
        <span className="tabular-nums">
          {fmtUsd(Math.max(0, cap - used))} available
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Cost Drivers Explorer: Table | Cost vs. Volume Scatter | Treemap        */
/* -------------------------------------------------------------------------- */

type DriverLens = 'table' | 'scatter' | 'treemap';

function TreemapCell(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  name?: string;
  size?: number;
  index?: number;
  keyId?: string;
  onSelect?: (key: string) => void;
}) {
  const {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
    name = '',
    size = 0,
    index = 0,
    keyId = '',
    onSelect,
  } = props;
  if (width < 4 || height < 4) return null;
  const fill = PALETTE[index % PALETTE.length];
  const showText = width > 64 && height > 34;
  return (
    <g
      onClick={() => keyId && onSelect?.(keyId)}
      style={{ cursor: keyId ? 'pointer' : 'default' }}
    >
      <rect
        x={x + 2}
        y={y + 2}
        width={Math.max(0, width - 4)}
        height={Math.max(0, height - 4)}
        rx={6}
        fill={fill}
        fillOpacity={0.85}
        stroke="hsl(var(--card))"
        strokeWidth={2}
      />
      {showText && (
        <>
          <text
            x={x + 10}
            y={y + 20}
            fill="#ffffff"
            fontSize={11}
            fontWeight={600}
          >
            {name.length > Math.floor(width / 7)
              ? `${name.slice(0, Math.max(4, Math.floor(width / 7) - 1))}…`
              : name}
          </text>
          {height > 46 && (
            <text
              x={x + 10}
              y={y + 36}
              fill="rgba(255,255,255,0.85)"
              fontSize={10}
            >
              {fmtUsd(size)}
            </text>
          )}
        </>
      )}
    </g>
  );
}

export function CostDriversExplorer({
  rows,
  dimension,
  onDimensionChange,
  label,
  onDrill,
}: {
  rows: AISpendDimension[];
  dimension: string;
  onDimensionChange: (dim: string) => void;
  label: (value?: string) => string;
  onDrill: (dimension: string, key: string) => void;
}) {
  const [lens, setLens] = useState<DriverLens>('table');
  const sorted = useMemo(
    () => [...rows].sort((a, b) => b.cost_usd - a.cost_usd),
    [rows]
  );
  const totalCost = sorted.reduce((sum, r) => sum + r.cost_usd, 0);

  const scatterData = useMemo(
    () =>
      sorted.map((r, i) => ({
        key: r.key,
        name: label(r.key) || 'Unknown',
        events: r.events,
        cost_usd: r.cost_usd,
        cost_per_op: r.events > 0 ? r.cost_usd / r.events : 0,
        color: PALETTE[i % PALETTE.length],
      })),
    [sorted, label]
  );

  const treemapData = useMemo(
    () =>
      sorted
        .filter((r) => r.cost_usd > 0)
        .map((r, i) => ({
          keyId: r.key,
          name: label(r.key) || 'Unknown',
          size: r.cost_usd,
          events: r.events,
          index: i,
        })),
    [sorted, label]
  );

  return (
    <section className="min-w-0 rounded-xl border border-border/80 bg-card shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/50 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            AI cost drivers
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {lens === 'table'
              ? 'Choose a grouping, then click a row to filter recorded activity.'
              : lens === 'scatter'
                ? 'Top-left items are expensive per call; bottom-right items are high-volume candidates for caching.'
                : 'Tile area represents recorded spend share — click any tile to filter.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Cost drivers view"
            className="inline-flex rounded-lg bg-muted/70 p-0.5"
          >
            {(
              [
                ['table', 'Table', Table2],
                ['scatter', 'Scatter', ScatterIcon],
                ['treemap', 'Treemap', Grid2x2],
              ] as const
            ).map(([key, title, Icon]) => (
              <button
                key={key}
                type="button"
                aria-pressed={lens === key}
                onClick={() => setLens(key)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  lens === key
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-3 w-3" />
                {title}
              </button>
            ))}
          </div>
          <select
            aria-label="Group activity by"
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={dimension}
            onChange={(e) => onDimensionChange(e.target.value)}
          >
            {[
              ['trigger_source', 'Workflow'],
              ['spend_class', 'Spend class'],
              ['operation', 'Operation'],
              ['provider', 'Provider'],
              ['model', 'Model'],
            ].map(([key, title]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="p-5">
        {!sorted.length ? (
          <p className="py-8 text-center text-xs text-muted-foreground">
            No matching activity. Try clearing filters or changing the date
            range.
          </p>
        ) : lens === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead>
                <tr className="border-b border-border/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="pb-2.5 font-medium">{label(dimension)}</th>
                  <th className="pb-2.5 text-end font-medium">Operations</th>
                  <th className="pb-2.5 text-end font-medium">Share</th>
                  <th className="pb-2.5 text-end font-medium">Recorded cost</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => {
                  const pct =
                    totalCost > 0 ? (r.cost_usd / totalCost) * 100 : 0;
                  return (
                    <tr
                      className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                      key={r.key}
                    >
                      <td className="py-3">
                        <button
                          type="button"
                          className="font-medium text-primary hover:underline"
                          onClick={() => onDrill(dimension, r.key)}
                        >
                          {label(r.key) || 'Unknown'}
                        </button>
                      </td>
                      <td className="py-3 text-end tabular-nums text-muted-foreground">
                        {r.events.toLocaleString()}
                      </td>
                      <td className="py-3 text-end text-xs tabular-nums text-muted-foreground">
                        {pct.toFixed(0)}%
                      </td>
                      <td className="py-3 text-end font-semibold tabular-nums">
                        {fmtUsd(r.cost_usd)}
                      </td>
                      <td className="ps-3 text-end">
                        <ArrowRight className="inline h-3 w-3 text-muted-foreground" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : lens === 'scatter' ? (
          <div
            className="h-[260px] w-full"
            aria-label="Cost versus operation volume scatter plot"
          >
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart
                margin={{ top: 12, right: 16, bottom: 16, left: -12 }}
              >
                <CartesianGrid
                  stroke="hsl(var(--border))"
                  strokeOpacity={0.6}
                  strokeDasharray="3 3"
                />
                <XAxis
                  type="number"
                  dataKey="events"
                  name="Operations"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  label={{
                    value: 'Operations',
                    position: 'insideBottom',
                    offset: -8,
                    fill: 'hsl(var(--muted-foreground))',
                    fontSize: 10,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="cost_usd"
                  name="Cost"
                  tickFormatter={(v) => `$${v}`}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                />
                <ZAxis type="number" dataKey="cost_per_op" range={[60, 320]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  contentStyle={tooltipBoxStyle}
                  content={({ payload }) => {
                    const item = payload?.[0]?.payload as
                      | (typeof scatterData)[number]
                      | undefined;
                    if (!item) return null;
                    return (
                      <div
                        style={tooltipBoxStyle}
                        className="border px-3 py-2 text-xs"
                      >
                        <p className="font-semibold text-foreground">
                          {item.name}
                        </p>
                        <p className="mt-1 tabular-nums text-muted-foreground">
                          Cost:{' '}
                          <strong className="text-foreground">
                            {fmtUsd(item.cost_usd)}
                          </strong>
                        </p>
                        <p className="tabular-nums text-muted-foreground">
                          Operations: {item.events.toLocaleString()} ·{' '}
                          {fmtUsd(item.cost_per_op)} / op
                        </p>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={scatterData}
                  isAnimationActive={false}
                  onClick={(entry) =>
                    entry?.key && onDrill(dimension, String(entry.key))
                  }
                >
                  {scatterData.map((entry) => (
                    <Cell
                      key={entry.key}
                      fill={entry.color}
                      className="cursor-pointer"
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div
            className="h-[260px] w-full"
            aria-label="Cost share treemap"
          >
            {treemapData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <Treemap
                  data={treemapData}
                  dataKey="size"
                  nameKey="name"
                  isAnimationActive={false}
                  content={
                    <TreemapCell
                      onSelect={(key) => onDrill(dimension, key)}
                    />
                  }
                >
                  <Tooltip
                    contentStyle={tooltipBoxStyle}
                    formatter={(v, name) => [fmtUsd(Number(v)), name]}
                  />
                </Treemap>
              </ResponsiveContainer>
            ) : (
              <p className="py-10 text-center text-xs text-muted-foreground">
                No positive cost items to display in treemap.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Platform Economics: Direct vs. Shared Bars + Lightweight SVG Cost Flow  */
/* -------------------------------------------------------------------------- */

export function PlatformDirectSharedChart({
  rows,
  label,
}: {
  rows: ReportRow[];
  label: (key: string) => string;
}) {
  const chartData = useMemo(
    () =>
      rows
        .filter((r) => Number(r.direct ?? 0) !== 0 || Number(r.shared ?? 0) !== 0)
        .map((r) => ({
          name: label(r.key),
          direct: Math.max(0, Number(r.direct ?? 0)),
          shared: Math.max(0, Number(r.shared ?? 0)),
        })),
    [rows, label]
  );

  if (!chartData.length) {
    return (
      <p className="py-8 text-center text-xs text-muted-foreground">
        No direct or shared cost values available to chart in this period.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div
        className="h-[220px] w-full"
        aria-label="Direct versus shared infrastructure costs by resource"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
          >
            <CartesianGrid
              horizontal={false}
              stroke="hsl(var(--border))"
              strokeOpacity={0.6}
              strokeDasharray="3 3"
            />
            <XAxis
              type="number"
              tickFormatter={(v) => `$${v}`}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={110}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: 'hsl(var(--foreground))' }}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--muted))', opacity: 0.35 }}
              contentStyle={tooltipBoxStyle}
              formatter={(v, name) => [fmtUsd(Number(v)), name]}
            />
            <Bar
              dataKey="direct"
              name="Direct (owner-attributed)"
              stackId="a"
              fill="#3b82f6"
              radius={[0, 0, 0, 0]}
              barSize={18}
              isAnimationActive={false}
            />
            <Bar
              dataKey="shared"
              name="Shared estimate"
              stackId="a"
              fill="#8b5cf6"
              radius={[0, 4, 4, 0]}
              barSize={18}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
          Direct (owner-attributed)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />
          Shared estimate (allocated)
        </span>
      </div>
    </div>
  );
}

export function PlatformCostFlowDiagram({
  resources,
  destinations,
  label,
}: {
  resources: ReportRow[];
  destinations: ReportRow[];
  label: (key: string) => string;
}) {
  const leftNodes = resources
    .map((r) => ({
      key: r.key,
      name: label(r.key),
      total: Math.max(0, Number(r.total ?? 0)),
      direct: Math.max(0, Number(r.direct ?? 0)),
      shared: Math.max(0, Number(r.shared ?? 0)),
    }))
    .filter((r) => r.total > 0)
    .slice(0, 6);

  const rightNodes = destinations
    .map((d) => ({
      key: d.key,
      name: label(d.key),
      total: Math.max(0, Number(d.total ?? 0)),
    }))
    .filter((d) => d.total > 0)
    .slice(0, 6);

  const totalDirect = leftNodes.reduce((s, r) => s + r.direct, 0);
  const totalShared = leftNodes.reduce((s, r) => s + r.shared, 0);
  const grandTotal = Math.max(
    0.0001,
    leftNodes.reduce((s, r) => s + r.total, 0)
  );
  const rightTotal = Math.max(
    0.0001,
    rightNodes.reduce((s, d) => s + d.total, 0)
  );

  if (!leftNodes.length || !rightNodes.length) {
    return (
      <p className="py-8 text-center text-xs text-muted-foreground">
        Cost flow appears once both resource costs and destination allocations
        are recorded.
      </p>
    );
  }

  const W = 680;
  const H = 220;
  const padY = 26;
  const usableH = H - padY - 12;
  const gap = 8;

  // Layout helper for vertical stacked bars
  const layoutColumn = <T extends { total: number }>(
    items: T[],
    totalSum: number
  ) => {
    const avail = Math.max(40, usableH - gap * Math.max(0, items.length - 1));
    let y = padY;
    return items.map((item) => {
      const h = Math.max(18, (item.total / totalSum) * avail);
      const rect = { ...item, y, h };
      y += h + gap;
      return rect;
    });
  };

  const leftLayout = layoutColumn(leftNodes, grandTotal);
  const midItems = [
    ...(totalDirect > 0
      ? [{ key: 'direct', name: 'Direct', total: totalDirect, color: '#3b82f6' }]
      : []),
    ...(totalShared > 0
      ? [{ key: 'shared', name: 'Shared estimate', total: totalShared, color: '#8b5cf6' }]
      : []),
  ];
  const midLayout = layoutColumn(
    midItems.length ? midItems : [{ key: 'total', name: 'Supported', total: grandTotal, color: '#3b82f6' }],
    Math.max(0.0001, totalDirect + totalShared || grandTotal)
  );
  const rightLayout = layoutColumn(rightNodes, rightTotal);

  const ribbon = (x1: number, y1: number, x2: number, y2: number, strokeW: number) => {
    const cx = (x1 + x2) / 2;
    return {
      d: `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`,
      strokeWidth: Math.max(2, strokeW),
    };
  };

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Platform cost allocation flow from resources through direct and shared pools to destinations"
        className="h-[220px] w-full min-w-[520px]"
      >
        {/* Column headers */}
        <text x={8} y={14} className="fill-muted-foreground text-[10px] font-semibold uppercase">
          Resources
        </text>
        <text x={W / 2 - 40} y={14} className="fill-muted-foreground text-[10px] font-semibold uppercase">
          Allocation Pool
        </text>
        <text x={W - 140} y={14} className="fill-muted-foreground text-[10px] font-semibold uppercase">
          Destinations
        </text>

        {/* Left -> Mid ribbons */}
        {leftLayout.map((l, idx) =>
          midLayout.map((m) => {
            const flow = m.key === 'direct' ? l.direct : m.key === 'shared' ? l.shared : l.total;
            if (flow <= 0) return null;
            const path = ribbon(
              152,
              l.y + l.h / 2,
              W / 2 - 48,
              m.y + m.h / 2,
              (flow / grandTotal) * 26
            );
            return (
              <path
                key={`${l.key}-${m.key}`}
                d={path.d}
                fill="none"
                stroke={PALETTE[idx % PALETTE.length]}
                strokeOpacity={0.28}
                strokeWidth={path.strokeWidth}
              />
            );
          })
        )}

        {/* Mid -> Right ribbons */}
        {midLayout.map((m) =>
          rightLayout.map((r) => {
            const share = (m.total / grandTotal) * (r.total / rightTotal);
            const path = ribbon(
              W / 2 + 52,
              m.y + m.h / 2,
              W - 152,
              r.y + r.h / 2,
              share * 26
            );
            return (
              <path
                key={`${m.key}-${r.key}`}
                d={path.d}
                fill="none"
                stroke={m.color}
                strokeOpacity={0.28}
                strokeWidth={path.strokeWidth}
              />
            );
          })
        )}

        {/* Left nodes */}
        {leftLayout.map((l, idx) => (
          <g key={l.key}>
            <rect
              x={8}
              y={l.y}
              width={144}
              height={l.h}
              rx={5}
              fill={PALETTE[idx % PALETTE.length]}
              fillOpacity={0.18}
              stroke={PALETTE[idx % PALETTE.length]}
              strokeWidth={1}
            />
            <text x={16} y={l.y + l.h / 2 + 4} className="fill-foreground text-[11px] font-medium">
              {l.name.slice(0, 14)} · {fmtUsd(l.total)}
            </text>
          </g>
        ))}

        {/* Mid nodes */}
        {midLayout.map((m) => (
          <g key={m.key}>
            <rect
              x={W / 2 - 48}
              y={m.y}
              width={100}
              height={m.h}
              rx={5}
              fill={m.color}
              fillOpacity={0.22}
              stroke={m.color}
              strokeWidth={1}
            />
            <text x={W / 2 - 40} y={m.y + m.h / 2 + 4} className="fill-foreground text-[11px] font-medium">
              {m.name.slice(0, 12)}
            </text>
          </g>
        ))}

        {/* Right nodes */}
        {rightLayout.map((r) => (
          <g key={r.key}>
            <rect
              x={W - 152}
              y={r.y}
              width={144}
              height={r.h}
              rx={5}
              fill="hsl(var(--muted))"
              stroke="hsl(var(--border))"
              strokeWidth={1}
            />
            <text x={W - 144} y={r.y + r.h / 2 + 4} className="fill-foreground text-[11px] font-medium">
              {r.name.slice(0, 14)} · {fmtUsd(r.total)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
