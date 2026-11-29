'use client';
import { cloneElement, useId, useState, type ReactElement } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/hooks/use-auth';
import { Check, ChevronDown, CircleAlert, Copy } from 'lucide-react';
import { money } from './economics-ui';
import type { ReportRow, UsageRow } from '@/lib/api/cms/platform-economics';

export const name = (s: string) =>
  ({
    ai: 'AI & paid models',
    database: 'Database',
    app_compute: 'Application compute',
    storage: 'Stored data',
    delivery: 'Media delivery',
    communications: 'Identity & messages',
    overhead: 'Platform overhead',
    public: 'Public access',
    system: 'Shared operations',
    removed: 'Removed attribution',
    unallocated: 'Unallocated',
    unknown: 'Unattributed',
    admin: 'Administration',
    accounts: 'Signed-in accounts',
    pods: 'Pods listening',
    news: 'News browsing',
    transcription: 'Transcription',
    upload: 'Uploads',
    serving: 'Product serving',
  })[s] ?? s.replaceAll('_', ' ');

export const usd = (s?: string | null) =>
  s == null || s === '' ? 'Unavailable' : money(Number(s));

export const number = (n: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(n);

export const date = (s?: string | null) =>
  s ? new Date(s).toLocaleString() : 'Unavailable';

export const field =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export function CopyIdButton({
  value,
  label = 'Copy ID',
}: {
  value: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={copied ? 'Copied' : label}
      onClick={(e) => {
        e.stopPropagation();
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          void navigator.clipboard.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }
      }}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-500" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </button>
  );
}

export function exportCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
) {
  const escape = (v: string | number | null | undefined) => {
    const str = v == null ? '' : String(v);
    return /[",\n]/.test(str) ? `"${str.replaceAll('"', '""')}"` : str;
  };
  const csv = [headers, ...rows]
    .map((line) => line.map(escape).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function Problem({ error }: { error: unknown }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <span className="leading-relaxed">
        {typeof error === 'object' &&
        error !== null &&
        'message' in error &&
        typeof error.message === 'string'
          ? error.message
          : 'The report could not be loaded. Check collection, migrations and source readiness.'}
      </span>
    </div>
  );
}

export function resourceUsage(resource: string, usage: UsageRow[]): string {
  const unitMap: Record<string, string[]> = {
    ai: ['tokens', 'audio_seconds'],
    database: ['requests'],
    app_compute: ['requests', 'work_ms', 'job_elapsed_ms'],
    storage: ['owned_byte_seconds'],
    delivery: ['response_bytes'],
    communications: ['requests'],
  };
  const sums = new Map<string, number>();
  for (const u of usage) {
    if (
      !(unitMap[resource] ?? []).includes(u.unit) ||
      (resource === 'communications' && u.operation !== 'auth')
    )
      continue;
    sums.set(u.unit, (sums.get(u.unit) ?? 0) + u.value);
  }
  return (
    [...sums]
      .map(([unit, value]) => `${number(value)} ${name(unit)}`)
      .join(' · ') || 'Unavailable'
  );
}

export function ResourceTable({
  rows,
  usage,
}: {
  rows: ReportRow[];
  usage?: UsageRow[];
}) {
  return (
    <div className="overflow-x-auto">
      <table role="table" className="block w-full text-start text-sm sm:table">
        <thead className="hidden border-b border-border/70 text-[11px] uppercase tracking-wider text-muted-foreground sm:table-header-group">
          <tr>
            <th className="pb-2.5 font-medium">Resource / activity</th>
            {usage && <th className="pb-2.5 pe-4 font-medium">Observed use</th>}
            <th className="pb-2.5 text-end font-medium">Direct</th>
            <th className="pb-2.5 text-end font-medium">Shared estimate</th>
            <th className="pb-2.5 text-end font-medium">Supported total</th>
          </tr>
        </thead>
        <tbody className="block sm:table-row-group">
          {rows.map((r) => {
            const directText = usd(r.direct);
            const sharedText = usd(r.shared);
            const totalText = usd(r.total);
            return (
              <tr
                key={r.key}
                role="row"
                className="mb-3 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border bg-card/50 p-4 transition-colors sm:mb-0 sm:table-row sm:rounded-none sm:border-0 sm:border-b sm:border-border/60 sm:bg-transparent sm:p-0 sm:last:border-0 sm:hover:bg-muted/30"
              >
                <td
                  role="cell"
                  className="col-span-2 block sm:table-cell sm:py-3.5 sm:pe-4"
                >
                  <div className="font-medium text-foreground">
                    {name(r.key)}
                  </div>
                  {r.methods && (
                    <details className="group mt-1 text-xs text-muted-foreground">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[11px] hover:text-foreground">
                        <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                        Allocation method
                      </summary>
                      <p className="mt-1.5 max-w-md rounded-md bg-muted/40 px-2.5 py-2 text-[11px] leading-relaxed">
                        {name(r.methods)}. Shared estimates do not establish
                        avoidable cost.
                      </p>
                    </details>
                  )}
                </td>
                {usage && (
                  <td
                    role="cell"
                    className="col-span-2 block text-xs text-muted-foreground sm:table-cell sm:max-w-52 sm:py-3.5 sm:pe-4"
                  >
                    <span className="font-medium text-foreground/85">
                      {resourceUsage(r.key, usage)}
                    </span>
                    {r.key === 'database' && (
                      <span className="mt-1 block text-[11px] leading-snug">
                        API workload proxy; query count unavailable
                      </span>
                    )}
                    {r.key === 'delivery' && (
                      <span className="mt-1 block text-[11px] leading-snug">
                        CMS response bytes; excludes media CDN transfer
                      </span>
                    )}
                  </td>
                )}
                <td
                  role="cell"
                  className={`block tabular-nums sm:table-cell sm:px-2 sm:py-3.5 sm:text-end ${directText === 'Unavailable' ? 'text-xs text-muted-foreground' : 'text-foreground'}`}
                >
                  <span className="mb-1 block text-[11px] text-muted-foreground sm:hidden">
                    Direct
                  </span>
                  {directText}
                </td>
                <td
                  role="cell"
                  className={`block tabular-nums sm:table-cell sm:px-2 sm:py-3.5 sm:text-end ${sharedText === 'Unavailable' ? 'text-xs text-muted-foreground' : 'text-foreground'}`}
                >
                  <span className="mb-1 block text-[11px] text-muted-foreground sm:hidden">
                    Shared estimate
                  </span>
                  {sharedText}
                </td>
                <td
                  role="cell"
                  className="col-span-2 block border-t pt-3 tabular-nums sm:table-cell sm:border-0 sm:py-3.5 sm:ps-2 sm:text-end"
                >
                  <span className="mb-1 block text-[11px] text-muted-foreground sm:hidden">
                    Supported total
                  </span>
                  <span
                    className={
                      totalText === 'Unavailable'
                        ? 'text-xs text-muted-foreground'
                        : 'font-semibold text-foreground'
                    }
                  >
                    {totalText}
                  </span>
                  {r.total != null && r.total !== '' && (
                    <span className="mt-0.5 block text-[10px] text-muted-foreground">
                      {r.reconciled
                        ? 'Reconciled source'
                        : 'Provisional estimate'}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && (
        <div className="rounded-lg border border-dashed border-border/80 bg-muted/20 px-4 py-6 text-center">
          <p className="text-sm text-muted-foreground">
            No supported cost evidence for this period. Missing costs are not
            zero.
          </p>
        </div>
      )}
    </div>
  );
}

export function Trend({ rows }: { rows: ReportRow[] }) {
  if (!rows.length) return null;
  const negative = Math.max(0, ...rows.map((r) => -Number(r.total ?? 0)));
  const chartData = rows.slice(-90).map((r) => ({
    day: r.key,
    value: Number(r.total ?? 0),
  }));
  return (
    <div className="rounded-lg border border-border/60 bg-muted/20 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Daily supported cost trend
        </span>
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {rows.length} {rows.length === 1 ? 'day' : 'days'}
        </span>
      </div>
      <div
        role="img"
        aria-label="Supported cost trend; refunds extend below zero; tabular values available below"
        className="h-36 w-full"
      >
        {typeof ResizeObserver !== 'undefined' ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="hsl(var(--border))"
                strokeOpacity={0.5}
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                minTickGap={28}
              />
              <YAxis
                tickFormatter={(v) => `$${v}`}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
              />
              <Tooltip
                cursor={{ fill: 'hsl(var(--muted))', opacity: 0.35 }}
                contentStyle={{
                  background: 'hsl(var(--popover))',
                  color: 'hsl(var(--popover-foreground))',
                  borderColor: 'hsl(var(--border))',
                  borderRadius: 8,
                  fontSize: 12,
                }}
                formatter={(v) => [money(Number(v)), 'Supported cost']}
              />
              <ReferenceLine
                y={0}
                stroke="hsl(var(--muted-foreground))"
                strokeOpacity={0.5}
              />
              <Bar dataKey="value" maxBarSize={28} isAnimationActive={false}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.day}
                    fill={entry.value < 0 ? '#f59e0b' : '#3b82f6'}
                    radius={2}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <BarChart
            width={420}
            height={144}
            data={chartData}
            margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
          >
            <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" />
            <Bar dataKey="value" maxBarSize={28} isAnimationActive={false}>
              {chartData.map((entry) => (
                <Cell
                  key={entry.day}
                  fill={entry.value < 0 ? '#f59e0b' : '#3b82f6'}
                />
              ))}
            </Bar>
          </BarChart>
        )}
      </div>
      {negative > 0 && (
        <p className="mt-2.5 text-xs text-amber-700 dark:text-amber-300">
          Refunds and negative corrections appear below zero.
        </p>
      )}
      <details className="group mt-3 text-xs text-muted-foreground">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
          View trend values
        </summary>
        <dl className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {rows.map((r) => (
            <div
              key={r.key}
              className="rounded-md border border-border/60 bg-background/60 px-2.5 py-1.5"
            >
              <dt className="font-mono text-[11px] text-muted-foreground">
                <bdi dir="ltr">{r.key}</bdi>
              </dt>
              <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                {usd(r.total)}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

export function Metric({
  title,
  value,
  note,
}: {
  title: string;
  value: string;
  note: string;
}) {
  const isMutedState =
    value === 'Unavailable' || value === 'Not enough history';
  return (
    <div className="rounded-lg border border-border/60 bg-background/60 p-4">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <p
        className={`mt-2 tabular-nums tracking-tight ${
          isMutedState
            ? 'text-base font-medium text-muted-foreground'
            : 'text-2xl font-semibold text-foreground'
        }`}
      >
        {value}
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
        {note}
      </p>
    </div>
  );
}

export function Labeled({
  label,
  children,
}: {
  label: string;
  children: ReactElement<{ id?: string }>;
}) {
  const generated = useId();
  const id = children.props.id ?? generated;
  return (
    <div className="block space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      {cloneElement(children, { id })}
    </div>
  );
}

export type Action = (
  work: () => Promise<unknown>,
  message: string
) => Promise<void>;

export function useEconomicsScope() {
  const { user } = useAuth();
  return `${user?.tenant_id ?? 'unknown'}:${user?.id ?? 'unavailable'}:${user?.role ?? 'unavailable'}`;
}
