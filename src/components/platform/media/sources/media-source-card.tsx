'use client';

import Link from '@/lib/console-link';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle, Loader2, Play, Power } from 'lucide-react';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/utils/format';
import { toast } from '@/components/ui/toast';
import { sourceHealth } from '@/lib/sources/health';
import { sourceKeys } from '@/hooks/use-sources';
import { discoveryKeys } from '@/hooks/use-discovery';
import { runSource, updateSource } from '@/lib/api/cms/sources';
import { SOURCE_TYPE_LABELS } from '@/types/platform/source';
import type { ContentSource, PullingEnvironmentResponse, SourceType } from '@/types/platform/source';
import type { NewsSource } from '@/types/platform/discovery';
import { SourceActionMenu } from '@/components/platform/sources/shared/source-action-menu';
import { SourceAvatar } from '@/components/platform/sources/shared/source-avatar';
import { PullOriginBadge } from '@/components/platform/sources/pulling/pull-origin-badge';
import { HEALTH_BG, HEALTH_LABELS, HEALTH_TEXT } from '@/components/platform/sources/shared/health-meta';

interface MediaSourceCardProps {
    source: ContentSource;
    /** Items produced (when this source is a known top producer). */
    output?: { items: number; failed: number };
    sourceContext?: NewsSource;
    profileName?: string;
    selected: boolean;
    selectedForInspect?: boolean;
    onToggleSelect: (id: string) => void;
    onSelectSource?: (id: string) => void;
    onRequestDelete: (id: string) => void;
    onTestPull?: (source: ContentSource) => void;
    pullingEnv?: PullingEnvironmentResponse | null;
    returnTo: string;
}

function cadence(minutes: number): string {
    if (minutes < 60) return `${minutes}m`;
    const h = minutes / 60;
    return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
}

export function MediaSourceCard({
    source,
    output,
    sourceContext,
    profileName,
    selected,
    selectedForInspect,
    onToggleSelect,
    onSelectSource,
    onRequestDelete,
    onTestPull,
    pullingEnv,
    returnTo,
}: MediaSourceCardProps) {
    const queryClient = useQueryClient();
    const [running, setRunning] = useState(false);
    const [enabling, setEnabling] = useState(false);
    const health = sourceHealth(source);
    const editHref = `/platform/sources/${source.id}?from=${encodeURIComponent(returnTo)}`;

    const itemsCount = sourceContext?.items_count ?? output?.items;
    const readyCount = sourceContext?.ready;
    const failedCount = sourceContext?.failed ?? output?.failed ?? 0;

    const failureStreak = source.failure_streak ?? 0;
    const circuitUntil = source.intake_circuit_until ? new Date(source.intake_circuit_until) : null;
    const circuitOpen = Boolean(circuitUntil && circuitUntil.getTime() > Date.now());

    const invalidateAll = () => {
        queryClient.invalidateQueries({ queryKey: sourceKeys.all });
        queryClient.invalidateQueries({ queryKey: [...discoveryKeys.all, 'media-sources-context'] });
    };

    const handleRun = async () => {
        if (!source.is_active) return;
        setRunning(true);
        try {
            await runSource(source.id);
            invalidateAll();
            toast({ title: 'Ingestion queued', variant: 'success' });
        } catch (e) {
            toast({
                title: 'Failed to run',
                description: e instanceof Error ? e.message : undefined,
                variant: 'destructive',
            });
        } finally {
            setRunning(false);
        }
    };

    const handleEnable = async () => {
        setEnabling(true);
        try {
            await updateSource(source.id, { is_active: true });
            invalidateAll();
            toast({ title: 'Source enabled', variant: 'success' });
        } catch (e) {
            toast({
                title: 'Failed to enable source',
                description: e instanceof Error ? e.message : undefined,
                variant: 'destructive',
            });
        } finally {
            setEnabling(false);
        }
    };

    const downloadMode = source.resolved_media_acquisition_mode === 'manual' ? 'Manual download' : 'Auto download';

    return (
        <Card
            className={cn(
                'group relative flex flex-col overflow-hidden transition-all hover:border-cyan-500/40 hover:shadow-md',
                onSelectSource && 'cursor-pointer',
                !source.is_active && 'opacity-85',
                selected && 'ring-2 ring-cyan-500',
                selectedForInspect && 'border-cyan-500/70 bg-cyan-500/5'
            )}
            onClick={() => onSelectSource?.(source.id)}
        >
            {/* Select + actions overlay */}
            <div className="absolute left-3 top-3 z-10" onClick={(e) => e.stopPropagation()}>
                <Checkbox
                    checked={selected}
                    onCheckedChange={() => onToggleSelect(source.id)}
                    aria-label={`Select ${source.name}`}
                    className={cn(
                        'border-muted-foreground/50 bg-background/80 backdrop-blur transition-opacity',
                        selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                    )}
                />
            </div>
            <div className="absolute right-2 top-2 z-10" onClick={(e) => e.stopPropagation()}>
                <SourceActionMenu source={source} returnTo={returnTo} onRequestDelete={onRequestDelete} onTestPull={onTestPull} />
            </div>

            <div className="flex gap-3.5 p-4 pr-11">
                {/* Artwork with health ring */}
                <Link href={editHref} aria-label={`Edit ${source.name}`} onClick={(e) => e.stopPropagation()}>
                    <SourceAvatar source={source} ring className="h-14 w-14 text-lg" />
                </Link>

                {/* Identity */}
                <div className="min-w-0 flex-1">
                    <Link
                        href={editHref}
                        className="block truncate font-semibold leading-tight hover:underline"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <bdi dir="auto">{source.name}</bdi>
                    </Link>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                        <Badge variant="outline" className="h-5 px-1.5 text-[11px] font-normal">
                            {SOURCE_TYPE_LABELS[source.type as SourceType] ?? source.type}
                        </Badge>
                        <PullOriginBadge sourceType={source.type} apiConfig={source.api_config} pullingEnv={pullingEnv} compact />
                        <span className={cn('inline-flex items-center gap-1 text-[11px] font-medium', HEALTH_TEXT[health.status])}>
                            <span className={cn('h-1.5 w-1.5 rounded-full', HEALTH_BG[health.status])} />
                            {HEALTH_LABELS[health.status]}
                        </span>
                    </div>

                    {(circuitOpen || failureStreak > 0) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {circuitOpen && circuitUntil && (
                                <span
                                    title={`Intake circuit paused until ${circuitUntil.toLocaleString()}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300"
                                >
                                    <AlertTriangle className="h-3 w-3" />
                                    Circuit open {formatDistanceToNow(circuitUntil, { addSuffix: true })}
                                </span>
                            )}
                            {failureStreak > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                    {failureStreak} failed {failureStreak === 1 ? 'run' : 'runs'}
                                </span>
                            )}
                        </div>
                    )}

                    <p className="mt-2 truncate text-[11px] text-muted-foreground">
                        <span>{downloadMode}</span>
                        {sourceContext?.discovery_profile_id && (
                            <>
                                {' · '}
                                <span>
                                    Discovery{profileName ? <> · <bdi dir="auto">{profileName}</bdi></> : ''}
                                </span>
                            </>
                        )}
                    </p>

                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {source.active_run
                            ? `Run ${source.active_run.state} ${formatDistanceToNow(new Date(source.active_run.requested_at), { addSuffix: true })}`
                            : source.last_fetched_at
                              ? `Fetched ${formatDistanceToNow(new Date(source.last_fetched_at), { addSuffix: true })}`
                              : 'Never fetched'}
                        {' · every '}
                        {cadence(source.fetch_interval_minutes)}
                    </p>
                </div>
            </div>

            {/* Footer */}
            <div className="mt-auto flex items-center justify-between gap-2 border-t bg-muted/20 px-4 py-2">
                <span className="truncate text-xs text-muted-foreground tabular-nums">
                    {itemsCount !== undefined && itemsCount > 0 ? (
                        <>
                            {formatNumber(itemsCount)} {itemsCount === 1 ? 'item' : 'items'}
                            {readyCount !== undefined && readyCount > 0 && (
                                <span className="text-emerald-700 dark:text-emerald-400"> · {formatNumber(readyCount)} ready</span>
                            )}
                            {failedCount > 0 && (
                                <span className="text-rose-600 dark:text-rose-400"> · {formatNumber(failedCount)} failed</span>
                            )}
                        </>
                    ) : !source.is_active ? (
                        'Disabled'
                    ) : (
                        'No items yet'
                    )}
                </span>

                {source.is_active ? (
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                            e.stopPropagation();
                            void handleRun();
                        }}
                        disabled={running || Boolean(source.active_run)}
                        className="h-7 shrink-0 px-2.5 text-xs"
                    >
                        {running || source.active_run ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <Play className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {source.active_run ? 'Running' : 'Run'}
                    </Button>
                ) : (
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                            e.stopPropagation();
                            void handleEnable();
                        }}
                        disabled={enabling}
                        className="h-7 shrink-0 border-emerald-500/30 px-2.5 text-xs text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                    >
                        {enabling ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <Power className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Enable
                    </Button>
                )}
            </div>
        </Card>
    );
}
