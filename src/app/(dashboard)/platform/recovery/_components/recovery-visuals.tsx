'use client';

import {
  Check,
  CheckCircle2,
  FileCheck2,
  Film,
  HardDrive,
  Mic,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { PodsResetCandidate } from '@/types/platform/pods-reset';

/* -------------------------------------------------------------------------- */
/* 1. 3-Step Safety Workflow Stepper                                          */
/* -------------------------------------------------------------------------- */

export function RecoveryStepper({
  activeStep,
  completedSteps,
}: {
  activeStep: 1 | 2 | 3;
  completedSteps: number[];
}) {
  const steps = [
    {
      num: 1,
      title: 'Scope & quantity',
      hint: 'Filter inventory and choose batch size',
    },
    {
      num: 2,
      title: 'Review & approve',
      hint: 'Inspect blockers, files, and phrase',
    },
    {
      num: 3,
      title: 'Execute & verify',
      hint: 'Confirm exact count and monitor deletion',
    },
  ];
  return (
    <ol
      aria-label="Deletion workflow steps"
      className="grid gap-2.5 sm:grid-cols-3"
    >
      {steps.map((step) => {
        const done = completedSteps.includes(step.num);
        const current = activeStep === step.num;
        return (
          <li
            key={step.num}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors ${
              current
                ? 'border-primary/50 bg-primary/5'
                : done
                  ? 'border-emerald-500/30 bg-emerald-500/5'
                  : 'border-border/70 bg-card/60'
            }`}
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                done
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  : current
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
              }`}
            >
              {done ? <Check className="h-3.5 w-3.5" /> : step.num}
            </span>
            <div className="min-w-0">
              <p
                className={`truncate text-xs font-semibold ${
                  current || done ? 'text-foreground' : 'text-muted-foreground'
                }`}
              >
                {step.title}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {step.hint}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Deletion Impact Proportion Bar                                          */
/* -------------------------------------------------------------------------- */

export function DeletionImpactBar({
  matchingCount,
  selectedCount,
}: {
  matchingCount?: number;
  selectedCount: number;
}) {
  if (matchingCount == null || matchingCount <= 0) return null;
  const pct = Math.min(100, Math.max(0, (selectedCount / matchingCount) * 100));
  const remaining = Math.max(0, matchingCount - selectedCount);
  return (
    <div className="space-y-1.5 rounded-lg border border-border/60 bg-muted/20 px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-foreground">
          Selection impact
        </span>
        <span className="tabular-nums text-muted-foreground">
          {selectedCount > 0 ? (
            <>
              <strong className="font-semibold text-destructive">
                {pct < 1 ? '<1' : Math.round(pct)}%
              </strong>{' '}
              selected · {remaining.toLocaleString('en-US')} will remain
            </>
          ) : (
            '0% selected · enter a quantity below'
          )}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            pct >= 75
              ? 'bg-destructive'
              : pct > 0
                ? 'bg-amber-500'
                : 'bg-transparent'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Candidate Inventory Composition Sidebar Diagram                         */
/* -------------------------------------------------------------------------- */

const STATUS_COLORS: Record<string, string> = {
  READY: 'bg-emerald-500',
  FAILED: 'bg-rose-500',
  ARCHIVED: 'bg-slate-400',
  PENDING: 'bg-amber-500',
  PROCESSING: 'bg-blue-500',
};

export function CandidateCompositionCard({
  items,
  totalCount,
  isPending,
}: {
  items: PodsResetCandidate[];
  totalCount?: number;
  isPending: boolean;
}) {
  const sampleSize = items.length;
  const videos = items.filter((i) => i.type === 'VIDEO').length;
  const podcasts = items.filter((i) => i.type === 'PODCAST').length;
  const byStatus = new Map<string, number>();
  for (const item of items) {
    byStatus.set(item.status, (byStatus.get(item.status) ?? 0) + 1);
  }
  const statusEntries = [...byStatus.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Filtered inventory mix
        </h3>
        {totalCount != null && sampleSize > 0 && sampleSize < totalCount && (
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
            First {sampleSize}
          </span>
        )}
      </div>

      {isPending ? (
        <div className="mt-4 space-y-2.5">
          <div className="h-3 w-full animate-pulse rounded bg-muted" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
        </div>
      ) : sampleSize === 0 ? (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          No matching items in the current filter window. Adjust content type or
          status to inspect inventory.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Media type split */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-foreground/90">
                <Film className="h-3.5 w-3.5 text-blue-500" />
                Videos
              </span>
              <span className="font-medium tabular-nums">
                {videos} ({Math.round((videos / sampleSize) * 100)}%)
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-foreground/90">
                <Mic className="h-3.5 w-3.5 text-violet-500" />
                Podcasts
              </span>
              <span className="font-medium tabular-nums">
                {podcasts} ({Math.round((podcasts / sampleSize) * 100)}%)
              </span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-muted">
              {videos > 0 && (
                <div
                  className="h-full bg-blue-500"
                  style={{ width: `${(videos / sampleSize) * 100}%` }}
                />
              )}
              {podcasts > 0 && (
                <div
                  className="h-full bg-violet-500"
                  style={{ width: `${(podcasts / sampleSize) * 100}%` }}
                />
              )}
            </div>
          </div>

          {/* Status distribution */}
          <div className="space-y-2 border-t border-border/50 pt-3">
            <p className="text-[11px] font-medium text-muted-foreground">
              By processing status
            </p>
            <div className="flex h-2 overflow-hidden rounded-full bg-muted">
              {statusEntries.map(([status, count]) => (
                <div
                  key={status}
                  title={`${status}: ${count}`}
                  className={STATUS_COLORS[status] ?? 'bg-primary'}
                  style={{ width: `${(count / sampleSize) * 100}%` }}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1">
              {statusEntries.map(([status, count]) => (
                <div
                  key={status}
                  className="flex items-center justify-between text-[11px]"
                >
                  <span className="inline-flex items-center gap-1.5 capitalize text-muted-foreground">
                    <span
                      className={`h-2 w-2 rounded-full ${STATUS_COLORS[status] ?? 'bg-primary'}`}
                    />
                    {status.toLowerCase()}
                  </span>
                  <span className="font-medium tabular-nums text-foreground">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Safety Guardrails Sidebar Card                                          */
/* -------------------------------------------------------------------------- */

export function RecoveryGuardrailsCard() {
  return (
    <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-5">
      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <h3 className="text-xs font-semibold uppercase tracking-wider">
          Safety guardrails
        </h3>
      </div>
      <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
        <li className="flex items-start gap-2">
          <FileCheck2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong className="font-medium text-foreground">
              Immutable manifest:
            </strong>{' '}
            changing filters or quantity immediately invalidates any unapproved
            preview.
          </span>
        </li>
        <li className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong className="font-medium text-foreground">
              Two-step confirmation:
            </strong>{' '}
            approval requires the exact manifest phrase; execution requires
            re-typing the exact item count.
          </span>
        </li>
        <li className="flex items-start gap-2">
          <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong className="font-medium text-foreground">
              Permanent removal:
            </strong>{' '}
            payloads and isolated files are deleted permanently once execution
            begins; retired audit identities remain.
          </span>
        </li>
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Execution Progress Visual Bar                                           */
/* -------------------------------------------------------------------------- */

export function ExecutionProgressBar({
  prepared,
  deleted,
  total,
  complete,
}: {
  prepared: number;
  deleted: number;
  total: number;
  complete: boolean;
}) {
  const safeTotal = Math.max(1, total);
  const prepPct = Math.min(100, (prepared / safeTotal) * 100);
  const delPct = Math.min(100, (deleted / safeTotal) * 100);
  return (
    <div className="space-y-1.5">
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="absolute inset-y-0 start-0 bg-amber-500/45 transition-all duration-300"
          style={{ width: `${prepPct}%` }}
        />
        <div
          className={`absolute inset-y-0 start-0 transition-all duration-300 ${
            complete ? 'bg-emerald-500' : 'bg-primary'
          }`}
          style={{ width: `${delPct}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          {complete ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          ) : (
            <Trash2 className="h-3.5 w-3.5 text-primary" />
          )}
          {complete
            ? '100% completed'
            : `${Math.round(delPct)}% deleted · ${Math.round(prepPct)}% prepared`}
        </span>
        <span className="tabular-nums">
          {deleted} / {total}
        </span>
      </div>
    </div>
  );
}
