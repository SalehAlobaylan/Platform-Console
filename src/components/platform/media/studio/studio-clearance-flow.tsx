'use client';

import { ArrowRight, CheckCircle2, Cpu, Inbox, PauseCircle, ShieldAlert, SkipForward, AlertOctagon } from 'lucide-react';
import type { StudioLatestFlow } from '@/types/platform/media-studio-autopilot';
import { cn } from '@/lib/utils';

interface Props {
    flow: StudioLatestFlow | null;
    mode: string;
    enabled?: boolean;
    paused?: boolean;
}

/**
 * Modern 3-stage Clearance Pipeline visualizer:
 *   [1. Review Intake] ──▶ [2. Policy & Trust Engine] ──▶ [3. Outcome Lanes]
 *
 * Replaces the legacy SVG circle-and-arrow chart with a compact, responsive
 * dark-mode ops pipeline that stays crisp at 0 cases and scales cleanly under load.
 */
export function StudioClearanceFlow({ flow, mode, enabled = true, paused = false }: Props) {
    const observe = flow?.observe ?? mode === 'observe';

    const cleared = (flow?.rejected ?? 0) + (flow?.published ?? 0) + (flow?.stt ?? 0);
    const held = flow?.held_approval ?? 0;
    const skipped = flow?.skipped ?? 0;
    const errored = flow?.errored ?? 0;
    const total = cleared + held + skipped + errored;
    const queueIn = Math.max(total, flow?.cases_before ?? 0);
    const denom = Math.max(1, queueIn);

    const statusBadge = !enabled
        ? { label: 'Off', tone: 'border-border text-muted-foreground' }
        : paused
          ? {
                label: `Paused · ${mode === 'safe_auto' ? 'Safe Auto' : 'Observe'}`,
                tone: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
            }
          : observe
            ? {
                  label: 'Observe · dry run',
                  tone: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
              }
            : {
                  label: 'Safe Auto · live',
                  tone: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
              };

    const lanes = [
        {
            key: 'cleared',
            label: observe ? 'Would clear' : 'Auto-cleared',
            count: cleared,
            pct: Math.round((cleared / denom) * 100),
            detail: buildClearedDetail(flow) || 'reject impossible · publish trusted · STT',
            icon: CheckCircle2,
            accentText: 'text-emerald-400',
            barColor: 'bg-emerald-400',
            borderActive: 'border-emerald-500/35 bg-emerald-500/[0.06]',
            stroke: '#34d399',
        },
        {
            key: 'held',
            label: 'Held for review',
            count: held,
            pct: Math.round((held / denom) * 100),
            detail: buildHeldDetail(flow) || 'trust not earned · editorial · multi-flag',
            icon: ShieldAlert,
            accentText: 'text-[#D7A83E]',
            barColor: 'bg-[#D7A83E]',
            borderActive: 'border-[#D7A83E]/35 bg-[#D7A83E]/[0.06]',
            stroke: '#D7A83E',
        },
        {
            key: 'skipped',
            label: 'Skipped',
            count: skipped,
            pct: Math.round((skipped / denom) * 100),
            detail: 'stale · dirty workbench · no-op',
            icon: SkipForward,
            accentText: 'text-slate-400',
            barColor: 'bg-slate-400',
            borderActive: 'border-slate-500/30 bg-slate-500/[0.06]',
            stroke: '#64748b',
        },
        {
            key: 'errored',
            label: 'Errors',
            count: errored,
            pct: Math.round((errored / denom) * 100),
            detail: errored > 0 ? 'failed tool or guardrail error' : 'no execution errors',
            icon: AlertOctagon,
            accentText: 'text-rose-400',
            barColor: 'bg-rose-400',
            borderActive: 'border-rose-500/35 bg-rose-500/[0.06]',
            stroke: '#fb7185',
        },
    ];

    const connectorDash = observe ? '4 4' : undefined;
    const isDimmed = !enabled || paused;

    return (
        <section className="rounded-xl border border-border bg-card p-4">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-sm font-semibold text-foreground">Clearance decision pipeline</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        {flow
                            ? `Latest ${flow.trigger} run · ${queueIn} ${queueIn === 1 ? 'case' : 'cases'} evaluated (${flow.cases_before} → ${flow.cases_after} remaining)`
                            : 'Waiting for first completed run to populate live flow counts.'}
                    </p>
                </div>
                <span className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-medium', statusBadge.tone)}>
                    {statusBadge.label}
                </span>
            </div>

            {/* 3-Stage Pipeline Grid */}
            <div className="mt-4 grid items-stretch gap-3 lg:grid-cols-[175px_24px_190px_40px_1fr]">
                {/* Stage 1: Intake */}
                <div
                    className={cn(
                        'flex flex-col justify-between rounded-lg border border-border/80 bg-muted/25 p-3.5',
                        isDimmed && 'opacity-75'
                    )}
                >
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                            <Inbox className="h-3.5 w-3.5 text-[#2CBAC6]" />
                            Intake
                        </span>
                        {flow?.trigger && (
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                                {flow.trigger}
                            </span>
                        )}
                    </div>
                    <div className="my-3">
                        <div className="font-mono text-3xl font-bold tabular-nums text-foreground">
                            {queueIn.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                            review {queueIn === 1 ? 'case' : 'cases'} in
                        </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                        <span>After run</span>
                        <span className="font-mono font-semibold text-foreground">
                            {(flow?.cases_after ?? 0).toLocaleString()}
                        </span>
                    </div>
                </div>

                {/* Connector 1 -> 2 */}
                <div className="hidden items-center justify-center lg:flex" aria-hidden="true">
                    <ArrowRight className={cn('h-4 w-4', queueIn > 0 ? 'text-[#2CBAC6]' : 'text-muted-foreground/40')} />
                </div>

                {/* Stage 2: Classifier & Guardrails Hub */}
                <div
                    className={cn(
                        'flex flex-col justify-between rounded-lg border p-3.5',
                        paused
                            ? 'border-amber-500/35 bg-amber-500/[0.05]'
                            : enabled
                              ? 'border-[#2CBAC6]/35 bg-[#2CBAC6]/[0.05]'
                              : 'border-border bg-muted/20 opacity-70'
                    )}
                >
                    <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                            {paused ? (
                                <PauseCircle className="h-3.5 w-3.5 text-amber-400" />
                            ) : (
                                <Cpu className="h-3.5 w-3.5 text-[#2CBAC6]" />
                            )}
                            Classifier
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                            {observe ? 'dry-run' : 'live'}
                        </span>
                    </div>

                    <div className="my-2.5 space-y-1.5">
                        <GatePill label="Duration & bounds" active={enabled && !paused} />
                        <GatePill label="Trust threshold" active={enabled && !paused} />
                        <GatePill label="Per-run caps" active={enabled && !paused} />
                    </div>

                    <p className="border-t border-border/60 pt-2 text-[10px] leading-snug text-muted-foreground">
                        {paused
                            ? 'Execution paused — no actions dispatched.'
                            : observe
                              ? 'Evaluates every case without mutating Pods.'
                              : 'Executes bounded actions on earned codes.'}
                    </p>
                </div>

                {/* Connector 2 -> 3 (Smooth Bezier Fan-out SVG on desktop) */}
                <div className="hidden items-center lg:flex" aria-hidden="true">
                    <svg viewBox="0 0 40 200" className="h-full w-10 overflow-visible" preserveAspectRatio="none">
                        {[25, 75, 125, 175].map((targetY, idx) => {
                            const lane = lanes[idx];
                            const active = lane.count > 0;
                            return (
                                <path
                                    key={lane.key}
                                    d={`M 0 100 C 20 100, 20 ${targetY}, 40 ${targetY}`}
                                    fill="none"
                                    stroke={active ? lane.stroke : 'hsl(var(--border))'}
                                    strokeWidth={active ? 2 : 1.25}
                                    strokeDasharray={connectorDash}
                                    strokeOpacity={active ? 0.9 : 0.55}
                                />
                            );
                        })}
                    </svg>
                </div>

                {/* Stage 3: 4 Outcome Lanes */}
                <div className="grid gap-2">
                    {lanes.map((lane) => {
                        const Icon = lane.icon;
                        const active = lane.count > 0;
                        return (
                            <div
                                key={lane.key}
                                className={cn(
                                    'rounded-lg border px-3 py-2 transition',
                                    active
                                        ? lane.borderActive
                                        : 'border-border/60 bg-muted/15 opacity-70'
                                )}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <Icon className={cn('h-3.5 w-3.5 shrink-0', lane.accentText)} />
                                        <span className="truncate text-xs font-semibold text-foreground">
                                            {lane.label}
                                        </span>
                                        <span className="hidden truncate text-[11px] text-muted-foreground sm:inline">
                                            · {lane.detail}
                                        </span>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2 font-mono text-xs tabular-nums">
                                        <span className={cn('font-bold', active ? 'text-foreground' : 'text-muted-foreground')}>
                                            {lane.count.toLocaleString()}
                                        </span>
                                        {queueIn > 0 && (
                                            <span className="w-8 text-right text-[10px] text-muted-foreground">
                                                {lane.pct}%
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted/60">
                                    <div
                                        className={cn('h-full rounded-full transition-all', lane.barColor)}
                                        style={{ width: active ? `${Math.max(4, lane.pct)}%` : '0%' }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

function GatePill({ label, active }: { label: string; active: boolean }) {
    return (
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span
                className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    active ? 'bg-[#2CBAC6]' : 'bg-muted-foreground/40'
                )}
            />
            <span>{label}</span>
        </div>
    );
}

function buildClearedDetail(f: StudioLatestFlow | null): string {
    if (!f) return '';
    const parts: string[] = [];
    if (f.rejected) parts.push(`${f.rejected} rejected`);
    if (f.published) parts.push(`${f.published} published`);
    if (f.stt) parts.push(`${f.stt} STT`);
    return parts.join(' · ');
}

function buildHeldDetail(f: StudioLatestFlow | null): string {
    if (!f) return '';
    const parts: string[] = [];
    if (f.held_trust) parts.push(`${f.held_trust} trust`);
    if (f.held_editorial) parts.push(`${f.held_editorial} editorial`);
    if (f.held_multicode) parts.push(`${f.held_multicode} multi-flag`);
    if (f.held_upstream) parts.push(`${f.held_upstream} upstream-off`);
    return parts.join(' · ');
}
