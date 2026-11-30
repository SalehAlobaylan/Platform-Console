'use client';

import {
  Check,
  Database,
  HardDrive,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type {
  RetentionDBSample,
  RetentionExecutionControl,
  RetentionPolicy,
} from '@/types/platform/retention';

const MIB = 1024 * 1024;

export function formatRetentionBytes(value?: number | null) {
  if (value == null) return 'Unavailable';
  if (value > 0 && value < 1024) return `${value} B`;
  if (value >= 1024 && value < MIB) return `${(value / 1024).toFixed(1)} KiB`;
  return `${(value / MIB).toFixed(value < 10 * MIB ? 1 : 0)} MiB`;
}

/* -------------------------------------------------------------------------- */
/* 1. Capacity Pressure Rail (Multi-Zone Threshold Gauge)                     */
/* -------------------------------------------------------------------------- */

export function CapacityPressureRail({
  current,
  target,
  warning,
  action,
  critical,
}: {
  current: number;
  target: number;
  warning?: number;
  action: number;
  critical: number;
}) {
  const scale = Math.max(critical * 1.12, current * 1.05, 1);
  const pct = (value: number) => Math.min(100, Math.max(0, (value / scale) * 100));
  const currentPct = pct(current);
  const fillTone =
    current >= critical
      ? 'from-emerald-500 via-amber-400 to-rose-500'
      : current >= action
        ? 'from-emerald-500 via-amber-400 to-orange-500'
        : current >= target
          ? 'from-emerald-500 to-amber-400'
          : 'from-emerald-500 to-emerald-400';

  const markers = [
    { label: 'Target', value: target, tone: 'bg-emerald-400/80' },
    ...(warning && warning !== target
      ? [{ label: 'Warn', value: warning, tone: 'bg-amber-400/80' }]
      : []),
    { label: 'Action', value: action, tone: 'bg-orange-400/80' },
    { label: 'Critical', value: critical, tone: 'bg-rose-500' },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">
          Capacity pressure vs. thresholds
        </span>
        <span className="tabular-nums text-muted-foreground">
          {current > 0
            ? `${Math.round((current / Math.max(critical, 1)) * 100)}% of critical limit`
            : 'Awaiting measurement'}
        </span>
      </div>

      <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-muted/80 ring-1 ring-inset ring-border/60">
        {current > 0 && (
          <div
            className={`absolute inset-y-0 start-0 rounded-full bg-gradient-to-r ${fillTone} transition-[width] duration-500`}
            style={{ width: `${currentPct}%` }}
          />
        )}
        {markers.map((marker) => (
          <span
            key={marker.label}
            title={`${marker.label}: ${formatRetentionBytes(marker.value)}`}
            className={`absolute inset-y-0 w-0.5 ${marker.tone}`}
            style={{ insetInlineStart: `${pct(marker.value)}%` }}
          />
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 text-xs text-muted-foreground">
        <div>
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Working target
          </span>
          <span className="mt-0.5 block tabular-nums">
            {formatRetentionBytes(target)}
          </span>
        </div>
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="h-2 w-2 rounded-full bg-orange-400" />
            Action
          </span>
          <span className="mt-0.5 block tabular-nums">
            {formatRetentionBytes(action)}
          </span>
        </div>
        <div className="text-end">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Critical
          </span>
          <span className="mt-0.5 block tabular-nums">
            {formatRetentionBytes(critical)}
          </span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Storage Anatomy Segmented Bar                                           */
/* -------------------------------------------------------------------------- */

export function StorageAnatomyBar({
  sample,
}: {
  sample?: RetentionDBSample | null;
}) {
  if (!sample) return null;
  const relation = Math.max(0, sample.relation_bytes ?? 0);
  const indexes = Math.max(0, sample.index_bytes ?? 0);
  const toast = Math.max(0, sample.toast_bytes ?? 0);
  const accounted = relation + indexes + toast;
  const total = Math.max(sample.database_bytes ?? 0, accounted);
  if (total <= 0) return null;

  const other = Math.max(0, total - accounted);
  const segments = [
    { label: 'Tables', bytes: relation, color: 'bg-blue-500' },
    { label: 'Indexes', bytes: indexes, color: 'bg-violet-500' },
    { label: 'TOAST', bytes: toast, color: 'bg-amber-500' },
    ...(other > 0
      ? [{ label: 'System / WAL', bytes: other, color: 'bg-slate-400/70' }]
      : []),
  ].filter((seg) => seg.bytes > 0);

  if (!segments.length) return null;

  const live = sample.live_tuples ?? 0;
  const dead = sample.dead_tuples ?? 0;
  const deadRatio = live + dead > 0 ? Math.round((dead / (live + dead)) * 100) : null;

  return (
    <div className="space-y-2.5 rounded-lg border border-border/60 bg-muted/20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <HardDrive className="h-3.5 w-3.5 text-muted-foreground" />
          Storage composition
        </span>
        {deadRatio !== null && (
          <span className="tabular-nums text-[11px] text-muted-foreground">
            Dead tuple ratio:{' '}
            <strong
              className={
                deadRatio >= 20
                  ? 'font-semibold text-amber-600 dark:text-amber-300'
                  : 'font-semibold text-foreground'
              }
            >
              {deadRatio}%
            </strong>
          </span>
        )}
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
        {segments.map((seg) => (
          <div
            key={seg.label}
            title={`${seg.label}: ${formatRetentionBytes(seg.bytes)}`}
            className={`${seg.color} transition-all duration-300`}
            style={{ width: `${(seg.bytes / total) * 100}%` }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {segments.map((seg) => (
          <span key={seg.label} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${seg.color}`} />
            <span>{seg.label}</span>
            <span className="font-medium tabular-nums text-foreground">
              {formatRetentionBytes(seg.bytes)}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Execution Gate Readiness Matrix                                         */
/* -------------------------------------------------------------------------- */

export function ExecutionGateMatrix({
  policy,
  controls,
}: {
  policy?: RetentionPolicy;
  controls?: RetentionExecutionControl;
}) {
  const gates = [
    {
      label: 'Retention schedule',
      open: Boolean(policy?.enabled),
      detail: policy?.enabled ? 'Enabled' : 'Disabled',
    },
    {
      label: 'Assist mode',
      open: policy?.mode === 'assist',
      detail: policy?.mode === 'assist' ? 'Assist active' : 'Observe only',
    },
    {
      label: 'Current-month gate',
      open: Boolean(controls?.canonical_compaction_enabled),
      detail: controls?.canonical_compaction_enabled ? 'Allowed' : 'Locked',
    },
    {
      label: 'Archived-month gate',
      open: Boolean(controls?.historical_enabled),
      detail: controls?.historical_enabled ? 'Allowed' : 'Locked',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {gates.map((gate) => (
        <div
          key={gate.label}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
            gate.open
              ? 'border-emerald-500/30 bg-emerald-500/5 text-foreground'
              : 'border-border/70 bg-muted/20 text-muted-foreground'
          }`}
        >
          {gate.open ? (
            <Unlock className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          ) : (
            <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0">
            <p className="truncate font-medium">{gate.label}</p>
            <p className="truncate text-[11px] opacity-80">{gate.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Manifest Impact Breakdown Bar                                           */
/* -------------------------------------------------------------------------- */

export function ManifestImpactBar({
  retireCount,
  anchorCount,
  protectedCount,
}: {
  retireCount: number;
  anchorCount?: number;
  protectedCount?: number;
}) {
  const anchors = anchorCount ?? 0;
  const prot = protectedCount ?? 0;
  const total = Math.max(1, retireCount + anchors + prot);

  return (
    <div className="space-y-2 rounded-lg border border-border/60 bg-background/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <Database className="h-3.5 w-3.5 text-muted-foreground" />
          Manifest row split
        </span>
        <span className="tabular-nums text-muted-foreground">
          {retireCount} remove
          {anchorCount !== undefined ? ` · ${anchors} keep · ${prot} shielded` : ''}
        </span>
      </div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
        {retireCount > 0 && (
          <div
            className="h-full bg-rose-500"
            style={{ width: `${(retireCount / total) * 100}%` }}
          />
        )}
        {anchors > 0 && (
          <div
            className="h-full bg-emerald-500"
            style={{ width: `${(anchors / total) * 100}%` }}
          />
        )}
        {prot > 0 && (
          <div
            className="h-full bg-amber-500"
            style={{ width: `${(prot / total) * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Compact Policy Threshold Preview                                        */
/* -------------------------------------------------------------------------- */

export function PolicyThresholdMiniBar({
  target,
  warning,
  action,
  critical,
}: {
  target: number;
  warning: number;
  action: number;
  critical: number;
}) {
  const max = Math.max(critical, 1);
  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  return (
    <div className="space-y-1.5 rounded-lg border border-border/60 bg-muted/20 p-2.5">
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="absolute inset-y-0 start-0 bg-emerald-500/70"
          style={{ width: pct(target) }}
        />
        <div
          className="absolute inset-y-0 bg-amber-400/70"
          style={{
            insetInlineStart: pct(target),
            width: `${Math.max(0, ((action - target) / max) * 100)}%`,
          }}
        />
        <div
          className="absolute inset-y-0 bg-rose-500/70"
          style={{
            insetInlineStart: pct(action),
            width: `${Math.max(0, ((critical - action) / max) * 100)}%`,
          }}
        />
      </div>
      <div className="flex items-center justify-between text-[10px] tabular-nums text-muted-foreground">
        <span>Target {formatRetentionBytes(target)}</span>
        <span>Warn {formatRetentionBytes(warning)}</span>
        <span>Act {formatRetentionBytes(action)}</span>
        <span>Crit {formatRetentionBytes(critical)}</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Stepper Step Icon Helper                                                */
/* -------------------------------------------------------------------------- */

export function StepperStatusBadge({
  stepNumber,
  currentStage,
}: {
  stepNumber: number;
  currentStage: number;
}) {
  const done = stepNumber < currentStage;
  const active = stepNumber === currentStage;
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
        done
          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
          : active
            ? 'bg-primary text-primary-foreground'
            : 'bg-muted text-muted-foreground'
      }`}
    >
      {done ? <Check className="h-3.5 w-3.5" /> : stepNumber}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. Guarantees Compact Grid                                                 */
/* -------------------------------------------------------------------------- */

export function CustodyGuaranteesStrip({
  fullFidelityDays,
  historyDays,
  timezone,
}: {
  fullFidelityDays: number;
  historyDays: number;
  timezone: string;
}) {
  return (
    <div className="space-y-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
        Non-negotiable custody guarantees
      </div>
      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-md bg-background/70 px-2.5 py-2">
          <p className="text-muted-foreground">Full-fidelity News</p>
          <p className="mt-0.5 font-medium tabular-nums text-foreground">
            {fullFidelityDays} days
          </p>
        </div>
        <div className="rounded-md bg-background/70 px-2.5 py-2">
          <p className="text-muted-foreground">History telemetry</p>
          <p className="mt-0.5 font-medium tabular-nums text-foreground">
            {historyDays} days
          </p>
        </div>
        <div className="rounded-md bg-background/70 px-2.5 py-2">
          <p className="text-muted-foreground">Sources</p>
          <p className="mt-0.5 font-medium text-foreground">Always preserved</p>
        </div>
        <div className="rounded-md bg-background/70 px-2.5 py-2">
          <p className="text-muted-foreground">Physical rewrites</p>
          <p className="mt-0.5 font-medium text-foreground">Operator only</p>
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Time boundaries follow <bdi dir="ltr">{timezone}</bdi>. These product
        guarantees cannot be weakened from this dashboard.
      </p>
    </div>
  );
}
