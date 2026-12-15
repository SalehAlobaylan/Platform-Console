'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    DollarSign,
    FlaskConical,
    Loader2,
    Play,
    Save,
    Sparkles,
    Trash2,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { PreviewTable } from '@/components/platform/sources/wizard/preview-table';
import { usePreviewSource } from '@/hooks/use-source-preview';
import {
    pullingEnvKeys,
    useReconcilePullingBudget,
} from '@/hooks/use-pulling-environment';
import { sourceKeys } from '@/hooks/use-sources';
import { runSource, updateSource } from '@/lib/api/cms/sources';
import {
    SOURCE_TYPE_LABELS,
    type ContentSource,
    type PreviewSourceResponse,
    type PullingEnvironmentResponse,
    type SourceType,
} from '@/types/platform/source';
import {
    findRouteForSourceType,
    PullOriginBadge,
    readPullModeOverride,
    type PullModeOverride,
} from './pull-origin-badge';

interface SourcePullWorkbenchDrawerProps {
    source: ContentSource | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    pullingEnv?: PullingEnvironmentResponse | null;
    onChanged?: () => void;
}

const PULL_MODE_OPTIONS: { value: PullModeOverride; label: string; hint: string }[] = [
    { value: 'auto', label: 'Auto (env policy)', hint: 'Follow the environment pulling route and fallback chain.' },
    { value: 'monid', label: 'Force Monid Mesh', hint: 'Prefer Monid adapter when enabled for this platform.' },
    { value: 'native', label: 'Force Native', hint: 'Use built-in direct/RSS/yt-dlp fetcher.' },
    { value: 'official', label: 'Force Official API', hint: 'Use configured official platform API credentials.' },
];

export function SourcePullWorkbenchDrawer({
    source,
    open,
    onOpenChange,
    pullingEnv,
    onChanged,
}: SourcePullWorkbenchDrawerProps) {
    const queryClient = useQueryClient();
    const preview = usePreviewSource();
    const reconcile = useReconcilePullingBudget();

    const [mode, setMode] = useState<PullModeOverride>('auto');
    const [savingMode, setSavingMode] = useState(false);
    const [running, setRunning] = useState(false);
    const [previewResult, setPreviewResult] = useState<PreviewSourceResponse | null>(null);
    const [previewError, setPreviewError] = useState<string | null>(null);

    useEffect(() => {
        if (!source) return;
        setMode(readPullModeOverride(source.api_config));
        setPreviewResult(null);
        setPreviewError(null);
    }, [source]);

    if (!source) return null;

    const currentSavedMode = readPullModeOverride(source.api_config);
    const modeDirty = mode !== currentSavedMode;
    const route = findRouteForSourceType(source.type, pullingEnv);
    const budget = pullingEnv?.budget;

    const handleSaveMode = async () => {
        setSavingMode(true);
        try {
            const nextConfig: Record<string, unknown> = { ...(source.api_config ?? {}) };
            if (mode === 'auto') {
                delete nextConfig.pull_mode;
            } else {
                nextConfig.pull_mode = mode;
            }
            await updateSource(source.id, { api_config: nextConfig });
            queryClient.invalidateQueries({ queryKey: sourceKeys.all });
            onChanged?.();
            toast({
                title: 'Pulling mode updated',
                description: `${source.name} now uses "${mode}" pulling mode.`,
                variant: 'success',
            });
        } catch (err) {
            toast({
                title: 'Failed to update pulling mode',
                description: err instanceof Error ? err.message : undefined,
                variant: 'destructive',
            });
        } finally {
            setSavingMode(false);
        }
    };

    const handleTestPull = () => {
        if (!source.feed_url && source.type !== 'REDDIT') {
            setPreviewError('This source has no feed URL configured.');
            return;
        }
        setPreviewError(null);
        const settings: Record<string, unknown> = { ...(source.api_config ?? {}) };
        if (mode !== 'auto') settings.pull_mode = mode;
        else delete settings.pull_mode;

        preview.mutate(
            {
                sourceType: source.type as SourceType,
                url: source.feed_url ?? '',
                name: source.name,
                settings,
                limit: 5,
            },
            {
                onSuccess: (res) => {
                    setPreviewResult(res);
                    queryClient.invalidateQueries({ queryKey: pullingEnvKeys.all });
                },
                onError: (err) => {
                    setPreviewError(err instanceof Error ? err.message : 'Preview request failed');
                },
            }
        );
    };

    const handleDurableRun = async () => {
        setRunning(true);
        try {
            const res = await runSource(source.id);
            queryClient.invalidateQueries({ queryKey: sourceKeys.all });
            queryClient.invalidateQueries({ queryKey: pullingEnvKeys.all });
            onChanged?.();
            toast({
                title: 'Durable ingest queued',
                description: `Request ${res.source_run_request_id} (${res.state})`,
                variant: 'success',
            });
        } catch (err) {
            toast({
                title: 'Failed to queue ingest',
                description: err instanceof Error ? err.message : undefined,
                variant: 'destructive',
            });
        } finally {
            setRunning(false);
        }
    };

    const trace = previewResult?.pull_trace;

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                side="end"
                className="flex w-full flex-col gap-5 overflow-y-auto sm:max-w-xl"
            >
                <SheetHeader>
                    <div className="flex flex-wrap items-center gap-2 pr-8">
                        <SheetTitle className="truncate">{source.name}</SheetTitle>
                        <PullOriginBadge
                            sourceType={source.type}
                            apiConfig={source.api_config}
                            pullingEnv={pullingEnv}
                        />
                    </div>
                    <SheetDescription className="truncate">
                        {SOURCE_TYPE_LABELS[source.type as SourceType] ?? source.type}
                        {source.feed_url ? ` · ${source.feed_url}` : ''}
                    </SheetDescription>
                </SheetHeader>

                {/* Resolved Route & Fallback Chain */}
                <div className="rounded-lg border bg-muted/20 p-3.5 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-foreground">Resolved pulling route</span>
                        {route && route.calls_24h > 0 && (
                            <span className="text-muted-foreground tabular-nums">
                                24h: {route.ok_24h}/{route.calls_24h} ok · $
                                {Number(route.settled_cost_24h_usd || 0).toFixed(4)}
                            </span>
                        )}
                    </div>
                    {route?.fallback_chain && route.fallback_chain.length > 0 ? (
                        <p className="text-muted-foreground">
                            Order:{' '}
                            <span className="font-medium text-foreground">
                                {route.fallback_chain.join(' → ')}
                            </span>
                        </p>
                    ) : (
                        <p className="text-muted-foreground">
                            Direct environment route for {source.type}.
                        </p>
                    )}
                    {route?.blocker_reason && (
                        <p className="flex items-center gap-1.5 text-destructive">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            Blocker: {route.blocker_reason}
                        </p>
                    )}
                </div>

                {/* Per-source Pulling Mode Override */}
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                        <label htmlFor="pull-mode-select" className="text-xs font-medium text-foreground">
                            Per-source pulling mode
                        </label>
                        {modeDirty && (
                            <Button
                                type="button"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                disabled={savingMode}
                                onClick={handleSaveMode}
                            >
                                {savingMode ? (
                                    <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                                ) : (
                                    <Save className="mr-1.5 h-3 w-3" />
                                )}
                                Save mode
                            </Button>
                        )}
                    </div>
                    <select
                        id="pull-mode-select"
                        value={mode}
                        onChange={(e) => setMode(e.target.value as PullModeOverride)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                        {PULL_MODE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                                {opt.label}
                            </option>
                        ))}
                    </select>
                    <p className="text-xs text-muted-foreground">
                        {PULL_MODE_OPTIONS.find((o) => o.value === mode)?.hint}
                    </p>
                </div>

                {/* Primary Actions */}
                <div className="flex flex-wrap items-center gap-2 border-y py-3">
                    <Button
                        type="button"
                        onClick={handleTestPull}
                        disabled={preview.isPending || source.type === 'MANUAL'}
                    >
                        {preview.isPending ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Testing pull…
                            </>
                        ) : (
                            <>
                                <FlaskConical className="mr-2 h-4 w-4" />
                                Test Pull (Live Preview)
                            </>
                        )}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={running || !source.is_active}
                        onClick={handleDurableRun}
                    >
                        {running ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Queueing…
                            </>
                        ) : (
                            <>
                                <Play className="mr-2 h-4 w-4" />
                                Run durable ingest now
                            </>
                        )}
                    </Button>
                </div>

                {/* Rolling Budget Context */}
                {budget && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-2 text-xs">
                        <span className="text-muted-foreground">
                            Rolling budget:{' '}
                            <strong className="font-mono text-foreground">
                                {budget.reserved_provider_calls} / {budget.max_provider_calls}
                            </strong>{' '}
                            calls reserved
                            {budget.stale_count > 0 && (
                                <span className="ml-1.5 text-amber-700 dark:text-amber-300">
                                    ({budget.stale_count} stale)
                                </span>
                            )}
                        </span>
                        {budget.stale_count > 0 && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                disabled={reconcile.isPending}
                                onClick={() => reconcile.mutate()}
                            >
                                {reconcile.isPending ? (
                                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                ) : (
                                    <Trash2 className="mr-1 h-3 w-3" />
                                )}
                                Release stale budget
                            </Button>
                        )}
                    </div>
                )}

                {/* Preview Error */}
                {previewError && (
                    <div
                        role="alert"
                        className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
                    >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{previewError}</span>
                    </div>
                )}

                {/* Live Pull Trace & Preview Items */}
                {previewResult && (
                    <div className="space-y-3">
                        {trace && (
                            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                                        <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                        Live pull trace
                                    </span>
                                    <PullOriginBadge
                                        sourceType={source.type}
                                        originCode={trace.origin}
                                        originLabel={trace.origin_label}
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                                    <div>
                                        <span className="block text-muted-foreground">Adapter</span>
                                        <span className="font-mono text-foreground break-all">
                                            {trace.adapter_id || 'direct'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="block text-muted-foreground">Latency</span>
                                        <span className="inline-flex items-center gap-1 font-mono text-foreground">
                                            <Clock className="h-3 w-3 text-muted-foreground" />
                                            {trace.latency_ms}ms
                                        </span>
                                    </div>
                                    <div>
                                        <span className="block text-muted-foreground">Cost</span>
                                        <span className="inline-flex items-center gap-0.5 font-mono text-foreground">
                                            <DollarSign className="h-3 w-3 text-muted-foreground" />
                                            {Number(trace.settled_cost_usd || 0).toFixed(6)}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="block text-muted-foreground">Freshness</span>
                                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                            {trace.cached ? 'Cached' : 'Live fetch'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {previewResult.errors > 0 &&
                            previewResult.fetched === 0 &&
                            previewResult.message && (
                                <div
                                    role="alert"
                                    className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
                                >
                                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span>{previewResult.message}</span>
                                </div>
                            )}

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge variant="success">Fetched: {previewResult.fetched}</Badge>
                            <Badge variant="secondary">Normalized: {previewResult.normalized}</Badge>
                            <Badge variant="secondary">Skipped: {previewResult.skipped}</Badge>
                            {previewResult.errors > 0 && (
                                <Badge variant="destructive">Errors: {previewResult.errors}</Badge>
                            )}
                        </div>

                        <PreviewTable items={previewResult.items} />
                    </div>
                )}
            </SheetContent>
        </Sheet>
    );
}
