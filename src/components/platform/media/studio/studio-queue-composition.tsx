'use client';

import { CheckCircle2 } from 'lucide-react';

interface Props {
    byCode: Record<string, number>;
    total: number;
    aged: number;
}

const CODE_COLOR: Record<string, string> = {
    merged_short: '#e0a92e',
    short_unmergeable: '#94a3b8',
    sponsor_intro: '#fb7185',
    planner_fallback: '#c084fc',
    low_confidence: '#38bdf8',
    below_min: '#64748b',
    above_hard_max: '#64748b',
    unclassified: '#475569',
};

const CODE_LABEL: Record<string, string> = {
    merged_short: 'Merged-short',
    short_unmergeable: 'Short (unmergeable)',
    sponsor_intro: 'Sponsor intro',
    planner_fallback: 'Planner fallback',
    low_confidence: 'Low confidence',
    below_min: 'Below minimum',
    above_hard_max: 'Above hard max',
    unclassified: 'Unclassified',
};

export function StudioQueueComposition({ byCode, total, aged }: Props) {
    const data = Object.entries(byCode)
        .filter(([, v]) => v > 0)
        .map(([code, value]) => ({
            code,
            value,
            pct: total > 0 ? Math.round((value / total) * 100) : 0,
            label: CODE_LABEL[code] ?? code,
        }))
        .sort((a, b) => b.value - a.value);

    return (
        <section className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
                <div>
                    <h2 className="text-sm font-semibold text-foreground">Review queue breakdown</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        Open chapters grouped by flag reason.
                    </p>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    {total}
                </span>
            </div>

            {total === 0 ? (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2.5 text-xs text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Queue is clear — no chapters waiting for review.</span>
                </div>
            ) : (
                <div className="mt-3 space-y-3">
                    {/* Horizontal proportional bar */}
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        {data.map((d) => (
                            <div
                                key={d.code}
                                title={`${d.label}: ${d.value} (${d.pct}%)`}
                                style={{
                                    width: `${(d.value / total) * 100}%`,
                                    background: CODE_COLOR[d.code] ?? '#64748b',
                                }}
                            />
                        ))}
                    </div>

                    {/* Ranked rows */}
                    <div className="space-y-1.5">
                        {data.map((d) => (
                            <div key={d.code} className="flex items-center gap-2 text-xs">
                                <span
                                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                                    style={{ background: CODE_COLOR[d.code] ?? '#64748b' }}
                                />
                                <span className="truncate text-foreground">{d.label}</span>
                                <span className="ml-auto font-mono tabular-nums text-foreground">
                                    {d.value}
                                </span>
                                <span className="w-8 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                                    {d.pct}%
                                </span>
                            </div>
                        ))}
                    </div>

                    {aged > 0 && (
                        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-300">
                            {aged} {aged === 1 ? 'case' : 'cases'} aged past threshold
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
