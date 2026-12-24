'use client';

import Link from '@/lib/console-link';
import {
    AlertTriangle,
    ArrowRight,
    Boxes,
    Database,
    ExternalLink,
    Gauge,
    Loader2,
    MoreHorizontal,
    RefreshCw,
    Workflow,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '@/lib/utils/format';
import { formatBytes } from '@/hooks/use-storage';
import type { MediaCirculationCockpit, MediaCirculationPolicy } from '@/types/platform/media-circulation';
import { bucketBarClass, headlineClass } from './verdict-styles';

interface CockpitHeroProps {
    cockpit: MediaCirculationCockpit;
    fetching: boolean;
    generating: boolean;
    savingPolicy: boolean;
    showModeInHeader?: boolean;
    supplyAlertLabel?: string;
    supplyOpenEpisodes?: number;
    onGenerate: () => void;
    onToggleEngine: (enabled: boolean) => void;
    onSelectPreset: (preset: MediaCirculationPolicy['preset']) => void;
    onJumpToAttention?: () => void;
    onJumpToAtomize?: () => void;
    onJumpToDiagnostics?: () => void;
}

const PRESET_LABELS: Record<MediaCirculationPolicy['preset'], string> = {
    conservative: 'Conservative',
    balanced: 'Balanced',
    intake_hungry: 'Intake hungry',
};

const DIAGNOSTIC_LINKS = [
    { href: '/platform/intelligence', label: 'Intelligence control room' },
    { href: '/platform/storage', label: 'Storage health' },
    { href: '/platform/media/atomization', label: 'Atomization runs' },
    { href: '/platform/quality', label: 'Quality profiles' },
];

export function CockpitHero({
    cockpit,
    fetching,
    generating,
    savingPolicy,
    showModeInHeader = false,
    supplyAlertLabel,
    supplyOpenEpisodes = 0,
    onGenerate,
    onToggleEngine,
    onSelectPreset,
    onJumpToAttention,
    onJumpToAtomize,
    onJumpToDiagnostics,
}: CockpitHeroProps) {
    const { health, policy, storage, op_budget: op, atomization_backlog: backlog, summary } = cockpit;
    const utilization = Math.min(100, Math.max(0, storage.utilization_pct || 0));

    return (
        <section className="overflow-hidden rounded-xl border border-border bg-card">
            {/* Top control header */}
            <div className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                            Media Circulation
                        </h1>
                        {health.enabled ? (
                            <Badge variant="outline" className={cn('uppercase tracking-wide', headlineClass(health.headline))}>
                                {health.headline.replace(/_/g, ' ')}
                            </Badge>
                        ) : (
                            <Badge
                                variant="outline"
                                className="border-amber-500/40 bg-amber-500/10 uppercase tracking-wide text-amber-300"
                            >
                                Workflow off
                            </Badge>
                        )}
                        <span className="text-xs text-muted-foreground/75">
                            Updated {formatRelativeTime(health.generated_at)}
                            {fetching ? ' · refreshing' : ''}
                        </span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {health.enabled
                            ? health.summary
                            : 'Engine is toggled off — circulation recommendations and automated intake cycles are stopped.'}
                    </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {/* Prominent Engine On/Off switch with unified semantic color */}
                    <label
                        className={cn(
                            'flex h-9 cursor-pointer items-center gap-2.5 rounded-lg border px-3 transition-colors',
                            health.enabled
                                ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-300'
                                : 'border-amber-500/35 bg-amber-500/[0.08] text-amber-300'
                        )}
                    >
                        <span
                            className={cn(
                                'h-2 w-2 shrink-0 rounded-full',
                                health.enabled ? 'bg-emerald-400' : 'bg-amber-400'
                            )}
                            aria-hidden="true"
                        />
                        <span className="text-sm font-semibold">
                            {health.enabled ? 'Engine on' : 'Engine off'}
                        </span>
                        <Switch
                            checked={health.enabled}
                            disabled={savingPolicy}
                            onCheckedChange={onToggleEngine}
                            aria-label="Engine enabled"
                            className="data-[checked]:bg-emerald-500 data-[state=checked]:bg-emerald-500"
                        />
                    </label>

                    {/* Quick operating mode selector — shown when cards aren't visible (Decisions / Diagnostics) */}
                    {showModeInHeader ? (
                        <Select
                            value={policy.preset}
                            disabled={savingPolicy}
                            onValueChange={(value) => onSelectPreset(value as MediaCirculationPolicy['preset'])}
                        >
                            <SelectTrigger
                                className="h-9 w-[144px] text-xs font-medium"
                                aria-label="Operating mode"
                            >
                                <SelectValue>{PRESET_LABELS[policy.preset]}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="conservative">Conservative</SelectItem>
                                <SelectItem value="balanced">Balanced</SelectItem>
                                <SelectItem value="intake_hungry">Intake hungry</SelectItem>
                            </SelectContent>
                        </Select>
                    ) : null}

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onGenerate}
                        disabled={generating || !health.enabled}
                        className="h-9"
                    >
                        {generating ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                        Run check
                    </Button>

                    <DropdownMenu>
                        <DropdownMenuTrigger
                            render={
                                <Button variant="outline" size="icon" className="h-9 w-9">
                                    <MoreHorizontal className="h-4 w-4" />
                                    <span className="sr-only">Related workspaces</span>
                                </Button>
                            }
                        />
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuLabel className="text-xs text-muted-foreground">Related workspaces</DropdownMenuLabel>
                            {DIAGNOSTIC_LINKS.map((link) => (
                                <DropdownMenuItem
                                    key={link.href}
                                    render={
                                        <Link href={link.href}>
                                            <ExternalLink className="mr-2 h-4 w-4" />
                                            {link.label}
                                        </Link>
                                    }
                                    nativeButton={false}
                                />
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {/* Quiet 1-line vital strip */}
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border/70 bg-muted/20 px-5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                    <VitalChip
                        icon={Database}
                        label="Storage"
                        value={`${utilization.toFixed(1)}%`}
                        detail={`${formatBytes(storage.used_bytes)} / ${formatBytes(storage.quota_bytes)}`}
                        tone={utilization >= 90 ? 'alert' : utilization >= 75 ? 'warn' : 'ok'}
                        href="/platform/storage"
                    />
                    <VitalChip
                        icon={Gauge}
                        label="Budget"
                        value={op?.class_a_status === 'cap' ? 'At cap' : op?.class_a_status === 'warn' ? 'Warn' : 'OK'}
                        detail={`${(op?.class_a_remaining ?? 0).toLocaleString()} left`}
                        tone={op?.class_a_status === 'cap' ? 'alert' : op?.class_a_status === 'warn' ? 'warn' : 'neutral'}
                    />
                    <VitalChip
                        icon={Workflow}
                        label="Atomization"
                        value={`${backlog?.backlog_depth ?? 0}`}
                        detail={
                            (backlog?.intake_dampening_factor ?? 1) < 1
                                ? `damping ${Math.round((backlog?.intake_dampening_factor ?? 1) * 100)}%`
                                : `${backlog?.transcript_wait_count ?? 0} waiting`
                        }
                        tone={(backlog?.intake_dampening_factor ?? 1) < 1 ? 'warn' : 'neutral'}
                        onClick={onJumpToAtomize}
                    />
                    <VitalChip
                        icon={Boxes}
                        label="Decisions"
                        value={`${summary.pending}`}
                        detail={summary.needs_attention > 0 ? `${summary.needs_attention} need attention` : 'clear'}
                        tone={summary.needs_attention > 0 ? 'alert' : 'neutral'}
                        onClick={onJumpToAttention}
                    />
                </div>

                {supplyAlertLabel && onJumpToDiagnostics ? (
                    <button
                        type="button"
                        onClick={onJumpToDiagnostics}
                        className="group inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/15"
                    >
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span className="truncate">{supplyAlertLabel}</span>
                        {supplyOpenEpisodes > 0 ? (
                            <span className="rounded bg-amber-500/20 px-1 py-0 text-[10px] tabular-nums">
                                {supplyOpenEpisodes}
                            </span>
                        ) : null}
                        <ArrowRight className="h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </button>
                ) : null}
            </div>
        </section>
    );
}

function VitalChip({
    icon: Icon,
    label,
    value,
    detail,
    tone,
    href,
    onClick,
}: {
    icon: typeof Database;
    label: string;
    value: string;
    detail: string;
    tone: 'neutral' | 'ok' | 'warn' | 'alert';
    href?: string;
    onClick?: () => void;
}) {
    const valueClass =
        tone === 'alert'
            ? 'text-news'
            : tone === 'warn'
              ? 'text-amber-400'
              : tone === 'ok'
                ? 'text-emerald-400'
                : 'text-foreground';

    const content = (
        <>
            <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">{label}</span>
            <span className={cn('font-semibold tabular-nums', valueClass)}>{value}</span>
            <span className="hidden text-muted-foreground/75 sm:inline">({detail})</span>
        </>
    );

    const cls = cn(
        'inline-flex items-center gap-1.5 rounded-md py-0.5 transition-colors',
        (href || onClick) && 'cursor-pointer hover:text-foreground hover:underline underline-offset-4'
    );

    if (href) {
        return (
            <Link href={href} className={cls}>
                {content}
            </Link>
        );
    }

    if (onClick) {
        return (
            <button type="button" onClick={onClick} className={cls}>
                {content}
            </button>
        );
    }

    return <span className={cls}>{content}</span>;
}

/**
 * The library shelf — the six Pods duration buckets rendered as a
 * demand-vs-coverage skyline. Lives in Diagnostics so the main Controls surface
 * stays calm; clicking a shelf filters the Decisions queue.
 */
export function LibraryShelfCard({
    cockpit,
    activeBucket,
    onBucket,
}: {
    cockpit: MediaCirculationCockpit;
    activeBucket: string;
    onBucket: (bucket: string) => void;
}) {
    const thinCount = cockpit.buckets.filter((b) => b.state === 'thin').length;
    const measured = cockpit.buckets.some((b) => b.measured);
    const maxUnits = Math.max(1, ...cockpit.buckets.map((b) => b.visible_units));

    return (
        <section className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                    <h3 className="text-sm font-semibold text-foreground">Library shelf · demand vs coverage</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        Click any duration bucket to filter matching items in Decisions.
                    </p>
                </div>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span
                        className={cn(
                            'rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide',
                            measured
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                                : 'border-border bg-muted/40 text-muted-foreground'
                        )}
                        title={
                            measured
                                ? 'Demand is measured from real feed serves (serve share, exhaustions, repeats)'
                                : 'Not enough serve telemetry yet — demand is estimated from supply counts'
                        }
                    >
                        {measured ? 'measured' : 'estimated'}
                    </span>
                    {thinCount > 0 ? `${thinCount} thin` : 'all stocked'}
                </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {cockpit.buckets.map((bucket) => {
                    const active = activeBucket === bucket.bucket;
                    const demandH = Math.min(100, Math.max(6, bucket.demand_score * 100));
                    const coverageH = Math.min(100, Math.max(6, bucket.coverage_score * 100));
                    const supplyH = Math.min(100, Math.max(10, (bucket.visible_units / maxUnits) * 100));
                    return (
                        <button
                            key={bucket.bucket}
                            type="button"
                            onClick={() => onBucket(active ? 'all' : bucket.bucket)}
                            title={
                                bucket.measured
                                    ? `${bucket.bucket}: demand ${(bucket.demand_score * 100).toFixed(0)} vs coverage ${(bucket.coverage_score * 100).toFixed(0)} — gap ${bucket.gap >= 0 ? '+' : ''}${(bucket.gap * 100).toFixed(0)} (${bucket.state}); ${bucket.visible_units} visible units`
                                    : `${bucket.bucket}: ${bucket.visible_units} visible units (${bucket.state}, estimated)`
                            }
                            className={cn(
                                'group rounded-lg border p-2 transition-colors',
                                active
                                    ? 'border-news bg-news/10'
                                    : 'border-border/60 bg-muted/20 hover:border-border hover:bg-muted/40'
                            )}
                        >
                            <div className="flex h-14 items-end justify-center gap-0.5">
                                {bucket.measured ? (
                                    <>
                                        <div
                                            className="w-2.5 rounded-sm bg-muted-foreground/50 transition-all duration-300"
                                            style={{ height: `${demandH}%` }}
                                        />
                                        <div
                                            className={cn('w-2.5 rounded-sm transition-all duration-300', bucketBarClass(bucket.state))}
                                            style={{ height: `${coverageH}%` }}
                                        />
                                    </>
                                ) : (
                                    <div
                                        className={cn('w-5 rounded-sm transition-all duration-300', bucketBarClass(bucket.state))}
                                        style={{ height: `${supplyH}%` }}
                                    />
                                )}
                            </div>
                            <p className={cn('mt-1.5 text-center text-xs font-semibold', active ? 'text-news' : 'text-foreground')}>
                                {bucket.bucket}
                            </p>
                            <p className="text-center text-[10px] tabular-nums text-muted-foreground">{bucket.visible_units}</p>
                        </button>
                    );
                })}
            </div>
            {measured && (
                <p className="mt-2.5 flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                        <span className="inline-block h-2 w-2 rounded-sm bg-muted-foreground/50" /> demand
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="inline-block h-2 w-2 rounded-sm bg-emerald-500" /> coverage (value-weighted)
                    </span>
                </p>
            )}
        </section>
    );
}
