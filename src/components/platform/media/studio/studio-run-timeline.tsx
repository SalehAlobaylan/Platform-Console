'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import type { StudioRunHistoryEntry } from '@/types/platform/media-studio-autopilot';

interface Props {
    runs: StudioRunHistoryEntry[];
}

const OUTCOME = {
    rejected: { key: 'rejected', color: '#34d399', label: 'Rejected' },
    published: { key: 'published', color: '#22c55e', label: 'Published' },
    stt: { key: 'stt', color: '#38bdf8', label: 'STT re-run' },
    held_approval: { key: 'held_approval', color: '#e0a92e', label: 'Held pods' },
    skipped: { key: 'skipped', color: '#64748b', label: 'Skipped' },
    errored: { key: 'errored', color: '#fb7185', label: 'Errors' },
} as const;

const TRIGGER_MARK: Record<string, string> = {
    chained: '⛓',
    interval: '↻',
    manual: '▶',
};

/**
 * Run activity over time: each bar is one run, segmented by what it did.
 * Collapses cleanly when all recent runs were idle 0-case sweeps.
 */
export function StudioRunTimeline({ runs }: Props) {
    const [showIdleChart, setShowIdleChart] = useState(false);

    if (runs.length === 0) {
        return (
            <section className="rounded-xl border border-border bg-card p-4">
                <h2 className="text-sm font-semibold"><span className="font-editorial">Run activity</span></h2>
                <p className="mt-1 text-xs text-muted-foreground">
                    No runs yet — enable the autopilot or click Run now.
                </p>
            </section>
        );
    }

    const totalActions = runs.reduce((sum, r) => {
        const b = r.buckets;
        return sum + b.rejected + b.published + b.stt + b.held_approval + b.skipped + b.errored;
    }, 0);
    const allIdle = totalActions === 0;

    // Oldest → newest, left → right.
    const data = [...runs].reverse().map((r, i) => ({
        idx: i,
        when: new Date(r.started_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
        trigger: r.trigger,
        mode: r.mode,
        mark: TRIGGER_MARK[r.trigger] ?? '•',
        ...r.buckets,
    }));

    return (
        <section className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-sm font-semibold"><span className="font-editorial">Run activity</span></h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        {allIdle
                            ? `${runs.length} recent ${runs.length === 1 ? 'run' : 'runs'} — all idle (0 review cases).`
                            : `Each bar is one run. ${TRIGGER_MARK.chained} chained · ${TRIGGER_MARK.interval} interval · ${TRIGGER_MARK.manual} manual.`}
                    </p>
                </div>
                {allIdle ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1 px-2 text-xs text-muted-foreground"
                        onClick={() => setShowIdleChart((prev) => !prev)}
                    >
                        {showIdleChart ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        {showIdleChart ? 'Hide chart' : 'Show chart'}
                    </Button>
                ) : (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                        {Object.values(OUTCOME).map((o) => (
                            <span key={o.key} className="flex items-center gap-1">
                                <span className="inline-block h-2 w-2 rounded-sm" style={{ background: o.color }} />
                                {o.label}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {(!allIdle || showIdleChart) && (
                <ResponsiveContainer width="100%" height={170} className="mt-2">
                    <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                        <XAxis dataKey="mark" tick={{ fontSize: 13 }} axisLine={false} tickLine={false}
                            interval={0} stroke="hsl(var(--muted-foreground))" />
                        <YAxis allowDecimals={false} tick={{ fontSize: 10 }} axisLine={false} tickLine={false}
                            stroke="hsl(var(--muted-foreground))" />
                        <Tooltip
                            cursor={{ fill: 'hsl(var(--muted) / 0.3)' }}
                            contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }}
                            labelFormatter={(_l, p) => {
                                const row = p?.[0]?.payload as { when?: string; trigger?: string; mode?: string } | undefined;
                                return row ? `${row.when} · ${row.trigger} · ${row.mode}` : '';
                            }}
                        />
                        {Object.values(OUTCOME).map((o) => (
                            <Bar key={o.key} dataKey={o.key} stackId="a" fill={o.color} name={o.label} radius={o.key === 'errored' ? [3, 3, 0, 0] : undefined}>
                                {data.map((_, i) => <Cell key={i} />)}
                            </Bar>
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            )}
        </section>
    );
}
