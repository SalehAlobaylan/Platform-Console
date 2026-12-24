'use client';

import { useState } from 'react';
import Link from '@/lib/console-link';
import { Check, ExternalLink, Loader2, MousePointerClick, Undo2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '@/lib/utils/format';
import { formatBytes } from '@/hooks/use-storage';
import type { MediaCirculationCockpitRecommendation } from '@/types/platform/media-circulation';
import { formatPrimaryMetric, isRevertible } from './decision-queue';
import { laneChipClass, statusChipClass } from './verdict-styles';

interface InspectorProps {
    rec?: MediaCirculationCockpitRecommendation;
    engineEnabled: boolean;
    acting: boolean;
    actingID?: string | null;
    onApply: (id: string) => void;
    onDismiss: (id: string) => void;
    onRevert: (id: string) => void;
}

/** Score factors surfaced as bars — only when the engine actually computed them. */
const SCORE_FACTORS: Array<{ key: string; label: string }> = [
    { key: 'quality_prior', label: 'Quality prior' },
    { key: 'bucket_demand_match', label: 'Bucket demand' },
    { key: 'freshness', label: 'Freshness' },
    { key: 'cost_headroom', label: 'Cost headroom' },
];

/** Metrics that already render elsewhere in the panel and would be noise here. */
const HIDDEN_METRICS = new Set([
    'quality_prior',
    'bucket_demand_match',
    'freshness',
    'cost_headroom',
    'source_name',
]);

function formatEvidenceValue(key: string, value: unknown): string {
    if (Array.isArray(value)) return value.join(', ');
    if (typeof value === 'number') {
        if (key.endsWith('_bytes') || key === 'bytes') return formatBytes(value);
        if (key.endsWith('_pct') || key.endsWith('_rate')) {
            const pct = value <= 1 && key.endsWith('_rate') ? value * 100 : value;
            return `${pct.toFixed(pct === Math.round(pct) ? 0 : 1)}%`;
        }
        if (key.endsWith('_sec') || key.endsWith('_seconds')) {
            const total = Math.round(value);
            if (total >= 3600) return `${Math.floor(total / 3600)}h ${Math.floor((total % 3600) / 60)}m`;
            if (total >= 60) return `${Math.floor(total / 60)}m ${total % 60}s`;
            return `${total}s`;
        }
        return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(2);
    }
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'object' && value !== null) return JSON.stringify(value);
    return String(value);
}

function subjectDeepLink(rec: MediaCirculationCockpitRecommendation): { href: string; label: string } | null {
    if (!rec.subject_id) return null;
    const kind = (rec.subject_kind || '').toLowerCase();
    if (kind === 'source' || kind === 'content_source' || kind === 'media_source') {
        return { href: `/platform/media/sources?highlight=${encodeURIComponent(rec.subject_id)}`, label: 'Open in Media Sources' };
    }
    if (kind === 'item' || kind === 'content_item' || kind === 'item_family') {
        return { href: `/platform/media?highlight=${encodeURIComponent(rec.subject_id)}`, label: 'Open in Media Library' };
    }
    return null;
}

export function Inspector({ rec, engineEnabled, acting, actingID, onApply, onDismiss, onRevert }: InspectorProps) {
    const [confirmingEvict, setConfirmingEvict] = useState(false);

    if (!rec) {
        return (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-14 text-center">
                <MousePointerClick className="h-6 w-6 text-muted-foreground" />
                <p className="mt-3 text-sm text-muted-foreground">
                    Select a recommendation to read its proof.
                </p>
            </div>
        );
    }

    const proofPoints = rec.proof_points?.length ? rec.proof_points : rec.reasons ?? [];
    const scoreFactors = SCORE_FACTORS.map(({ key, label }) => ({
        label,
        value: typeof rec.metrics?.[key] === 'number' ? (rec.metrics[key] as number) : undefined,
    })).filter((f) => f.value !== undefined);
    const extraMetrics = Object.entries(rec.metrics ?? {}).filter(
        ([key, value]) => !HIDDEN_METRICS.has(key) && value !== null && value !== undefined && value !== ''
    );
    const deepLink = subjectDeepLink(rec);
    const isDestructive = rec.action_lane === 'cool';
    const isActingRow = actingID === rec.id;

    return (
        <div className="rounded-xl border border-border bg-card">
            <div className="border-b border-border p-4">
                <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className={cn('px-1.5 py-0 text-[10px] font-semibold uppercase tracking-wide', laneChipClass(rec.action_lane))}>
                        {rec.verdict.replace(/_/g, ' ')}
                    </Badge>
                    <Badge variant="outline" className={cn('px-1.5 py-0 text-[10px] capitalize', statusChipClass(rec.status))}>
                        {rec.status}
                    </Badge>
                </div>
                <h2 className="mt-2 text-left text-base font-semibold leading-snug">
                    <bdi dir="auto">{rec.display_title}</bdi>
                </h2>
                <p className="mt-0.5 text-left text-sm text-muted-foreground">
                    <bdi dir="auto">{rec.display_subtitle}</bdi>
                </p>
                {deepLink ? (
                    <Link
                        href={deepLink.href}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-news hover:underline"
                    >
                        {deepLink.label}
                        <ExternalLink className="h-3 w-3" />
                    </Link>
                ) : null}
                <div className="mt-3 flex items-baseline justify-between rounded-lg border border-border bg-background px-3 py-2">
                    <span className="text-xs uppercase tracking-wide text-muted-foreground">{rec.priority_label}</span>
                    <span className="text-lg font-semibold tabular-nums">{formatPrimaryMetric(rec)}</span>
                </div>
            </div>

            <div className="space-y-5 p-4">
                <section>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Why the engine says this</h3>
                    <ul className="mt-2 space-y-1.5">
                        {proofPoints.map((point, index) => (
                            <li key={`${index}-${point.slice(0, 24)}`} className="flex gap-2 text-sm leading-5">
                                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-news" />
                                <span className="text-left">
                                    <bdi dir="auto">{point}</bdi>
                                </span>
                            </li>
                        ))}
                        {proofPoints.length === 0 && (
                            <li className="text-sm text-muted-foreground">No proof points were recorded.</li>
                        )}
                    </ul>
                </section>

                {scoreFactors.length > 0 && (
                    <section>
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Score factors · {rec.score.toFixed(3)}
                        </h3>
                        <div className="mt-2 space-y-2">
                            {scoreFactors.map(({ label, value }) => (
                                <div key={label}>
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="text-muted-foreground">{label}</span>
                                        <span className="font-medium tabular-nums">{Math.round((value ?? 0) * 100)}%</span>
                                    </div>
                                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-news transition-all duration-300"
                                            style={{ width: `${Math.min(100, Math.max(0, (value ?? 0) * 100))}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {extraMetrics.length > 0 && (
                    <section>
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Evidence</h3>
                        <dl className="mt-2 divide-y divide-border/60">
                            {extraMetrics.slice(0, 10).map(([key, value]) => (
                                <div key={key} className="flex items-center justify-between gap-3 py-1.5 text-xs">
                                    <dt className="truncate capitalize text-muted-foreground">{key.replace(/_/g, ' ')}</dt>
                                    <dd className="max-w-[55%] truncate font-medium tabular-nums">
                                        <bdi dir="auto">{formatEvidenceValue(key, value)}</bdi>
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                )}

                {rec.status === 'pending' ? (
                    confirmingEvict ? (
                        <div className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
                            <p className="text-xs text-destructive">
                                This action reclaims media bytes from storage. Confirm eviction?
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                                <Button variant="outline" size="sm" disabled={acting} onClick={() => setConfirmingEvict(false)}>
                                    Cancel
                                </Button>
                                <Button
                                    size="sm"
                                    disabled={acting || !engineEnabled}
                                    onClick={() => {
                                        setConfirmingEvict(false);
                                        onApply(rec.id);
                                    }}
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                    {isActingRow ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
                                    Confirm evict
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-2">
                            <Button variant="outline" disabled={acting} onClick={() => onDismiss(rec.id)}>
                                <X className="mr-2 h-4 w-4" />
                                Dismiss
                            </Button>
                            <Button
                                disabled={acting || !engineEnabled}
                                onClick={() => (isDestructive ? setConfirmingEvict(true) : onApply(rec.id))}
                                className="bg-news text-news-foreground hover:bg-news/90 active:scale-[0.98]"
                            >
                                {isActingRow ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                                Apply
                            </Button>
                        </div>
                    )
                ) : (
                    <div className="rounded-lg border border-border bg-background p-3 text-sm">
                        <p>
                            Outcome: <span className="font-medium capitalize">{(rec.outcome ?? rec.status).replace(/_/g, ' ')}</span>
                        </p>
                        {rec.applied_at && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                {formatRelativeTime(rec.applied_at)}
                                {rec.applied_by ? ` by ${rec.applied_by}` : ''}
                            </p>
                        )}
                    </div>
                )}
                {isRevertible(rec) && (
                    <Button className="w-full" variant="outline" disabled={acting} onClick={() => onRevert(rec.id)}>
                        {isActingRow ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Undo2 className="mr-2 h-4 w-4" />}
                        Revert this action
                    </Button>
                )}
            </div>
        </div>
    );
}
