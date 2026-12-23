'use client';

import { useState } from 'react';
import Link from '@/lib/console-link';
import {
    Activity,
    AlertTriangle,
    Download,
    Layers,
    Loader2,
    Pause,
    Play,
    Settings2,
    ShieldCheck,
    Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { usePodsAutomation, useSetPodsAutomation } from '@/hooks/use-pods-automation';
import { useMediaAcquisitionConfig } from '@/hooks/use-media-acquisition';
import { useStudioAutopilotStatus } from '@/hooks/use-media-studio-autopilot';
import { cn } from '@/lib/utils';

export function MediaStudioCommandBar({
    activeTab,
    onOpenControls,
    onOpenAutopilot,
}: {
    activeTab?: string;
    onOpenControls: () => void;
    onOpenAutopilot: () => void;
}) {
    const automation = usePodsAutomation();
    const update = useSetPodsAutomation();
    const acquisition = useMediaAcquisitionConfig();
    const autopilot = useStudioAutopilotStatus();
    const [confirmResume, setConfirmResume] = useState(false);

    const data = automation.data;
    const paused = Boolean(data?.paused);
    const singletonEnabled = data?.phase_singleton_enabled !== false;
    const canManage = data?.can_manage === true;
    const unavailable = !data || automation.isError;
    const busy = update.isPending;

    const runningCount = (data?.activity?.running_steps ?? 0) + (data?.activity?.running_source_runs ?? 0);
    const queuedCount = data?.queued_steps ?? 0;
    const acqMode = acquisition.data?.default_mode ?? data?.processing_mode ?? 'manual';
    const autopilotPolicy = autopilot.data?.policy;
    const autopilotPaused = Boolean(
        autopilotPolicy?.paused_until && new Date(autopilotPolicy.paused_until) > new Date()
    );
    const autopilotLabel = !autopilotPolicy
        ? '…'
        : !autopilotPolicy.autopilot_enabled
          ? 'Off'
          : autopilotPaused
            ? 'Paused'
            : autopilotPolicy.autopilot_mode === 'safe_auto'
              ? 'Safe Auto'
              : 'Observe';

    const togglePause = async () => {
        if (!data || busy || !canManage) return;
        if (paused) {
            setConfirmResume(true);
            return;
        }
        await update.mutateAsync({ paused: true, version: data.version }).catch(() => undefined);
    };

    const confirmResumePipeline = async () => {
        if (!data || busy || !canManage) return;
        const latest = await automation.refetch();
        if (latest.isError || !latest.data) return;
        try {
            await update.mutateAsync({ paused: false, version: latest.data.version });
            setConfirmResume(false);
        } catch {
            // Error handled via mutation state
        }
    };

    const toggleSingleton = async (next: boolean) => {
        if (!data || busy || !canManage) return;
        const message = next
            ? 'Enable per-phase singleton? At most 1 episode will run at a time in each heavy phase (Preparing media, Awaiting transcript, Planning + cutting).'
            : 'Disable per-phase singleton? Multiple episodes will be allowed to run concurrently inside the same phase, bounded by worker concurrency and CMS workload limits.';
        if (!window.confirm(message)) return;
        const latest = await automation.refetch();
        const version = latest.data?.version ?? data.version;
        await update
            .mutateAsync({ phase_singleton_enabled: next, version })
            .catch(() => undefined);
    };

    return (
        <>
            <section
                aria-label="Media Studio pipeline controls"
                className="rounded-xl border border-border/80 bg-card px-3.5 py-2.5 shadow-sm"
            >
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Left: Direct Execution Controls */}
                    <div className="flex flex-wrap items-center gap-2.5">
                        {/* Pipeline status + Pause/Resume */}
                        <div className="flex items-center gap-2">
                            <span
                                className={cn(
                                    'h-2 w-2 rounded-full',
                                    unavailable
                                        ? 'bg-muted-foreground'
                                        : paused
                                          ? 'bg-amber-400'
                                          : runningCount > 0
                                            ? 'bg-emerald-400 animate-pulse'
                                            : 'bg-[#2CBAC6]'
                                )}
                            />
                            <span className="text-xs font-semibold text-foreground">
                                {unavailable
                                    ? automation.isPending
                                        ? 'Checking pipeline…'
                                        : 'Pipeline unavailable'
                                    : paused
                                      ? 'Pipeline paused'
                                      : runningCount > 0
                                        ? `Active · ${runningCount} running`
                                        : 'Pipeline ready'}
                            </span>
                            {!unavailable && queuedCount > 0 && (
                                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                    · {queuedCount} queued
                                </span>
                            )}
                            <Button
                                size="sm"
                                variant={paused ? 'default' : 'outline'}
                                className="h-7 px-2.5 text-xs"
                                disabled={unavailable || busy || !canManage || (paused && !data?.ready)}
                                onClick={() => void togglePause()}
                            >
                                {busy ? (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : paused ? (
                                    <Play className="mr-1.5 h-3.5 w-3.5" />
                                ) : (
                                    <Pause className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                {paused ? 'Resume' : 'Pause'}
                            </Button>
                        </div>

                        <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />

                        {/* Per-phase Singleton Switch */}
                        <div className="flex items-center gap-2 rounded-md border border-border/70 bg-muted/30 px-2.5 py-1">
                            <Layers className="h-3.5 w-3.5 text-[#2CBAC6]" />
                            <span className="text-xs font-medium text-foreground">Singleton</span>
                            <Switch
                                aria-label="Toggle per-phase singleton"
                                checked={singletonEnabled}
                                disabled={unavailable || busy || !canManage}
                                onCheckedChange={(checked) => void toggleSingleton(checked)}
                            />
                            <Badge
                                variant={singletonEnabled ? 'info' : 'warning'}
                                className="h-5 whitespace-nowrap px-1.5 text-[10px] font-medium"
                            >
                                {singletonEnabled ? '1 / phase' : 'Parallel'}
                            </Badge>
                        </div>
                    </div>

                    {/* Right: Live Policy Pills + Quick Jump */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={onOpenControls}
                            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border/70 bg-muted/30 px-2.5 text-xs transition hover:border-[#2CBAC6] hover:bg-muted"
                        >
                            <Download className="h-3 w-3 text-muted-foreground" />
                            <span className="text-muted-foreground">Acquisition:</span>
                            <span className="font-medium text-foreground">
                                {acqMode === 'automatic' ? 'Auto' : 'Manual'}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={onOpenAutopilot}
                            className={cn(
                                'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs transition hover:border-[#2CBAC6] hover:bg-muted',
                                autopilotPaused
                                    ? 'border-amber-500/35 bg-amber-500/10'
                                    : autopilotPolicy?.autopilot_enabled && autopilotPolicy.autopilot_mode === 'safe_auto'
                                      ? 'border-emerald-500/30 bg-emerald-500/10'
                                      : 'border-border/70 bg-muted/30'
                            )}
                        >
                            <Sparkles
                                className={cn(
                                    'h-3 w-3',
                                    autopilotPaused
                                        ? 'text-amber-400'
                                        : autopilotPolicy?.autopilot_enabled && autopilotPolicy.autopilot_mode === 'safe_auto'
                                          ? 'text-emerald-400'
                                          : 'text-[#D7A83E]'
                                )}
                            />
                            <span className="text-muted-foreground">Autopilot:</span>
                            <span
                                className={cn(
                                    'font-medium',
                                    autopilotPaused
                                        ? 'text-amber-300'
                                        : autopilotPolicy?.autopilot_enabled && autopilotPolicy.autopilot_mode === 'safe_auto'
                                          ? 'text-emerald-300'
                                          : 'text-foreground'
                                )}
                            >
                                {autopilotLabel}
                            </span>
                            {(autopilot.data?.pending_proposals ?? 0) > 0 && (
                                <span className="rounded-full bg-[#D7A83E]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#D7A83E]">
                                    {autopilot.data?.pending_proposals}
                                </span>
                            )}
                        </button>

                        {activeTab !== 'policy' && (
                            <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                onClick={onOpenControls}
                            >
                                <Settings2 className="mr-1 h-3.5 w-3.5" />
                                All controls
                            </Button>
                        )}
                    </div>
                </div>

                {update.isError && (
                    <p role="alert" className="mt-2 text-xs text-destructive">
                        {update.error instanceof Error
                            ? update.error.message
                            : 'Control update failed. Refresh and try again.'}
                    </p>
                )}
            </section>

            <Dialog
                open={confirmResume}
                onOpenChange={(open) => {
                    if (!open && !busy) setConfirmResume(false);
                }}
            >
                <DialogContent className="sm:max-w-[440px]">
                    <DialogHeader>
                        <DialogTitle>Resume Pods pipeline?</DialogTitle>
                        <DialogDescription>
                            {data?.environment || 'Environment'} · Tenant: {data?.tenant_id}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 text-sm text-muted-foreground">
                        <p>
                            <strong className="text-foreground">{data?.active_sources ?? 0}</strong> enabled sources
                            and <strong className="text-foreground">{data?.queued_steps ?? 0}</strong> queued steps
                            will resume.
                        </p>
                        <p>
                            Execution mode:{' '}
                            <strong className="text-foreground">
                                {singletonEnabled ? 'Per-phase singleton (1 / phase)' : 'Parallel (singleton off)'}
                            </strong>{' '}
                            · Acquisition:{' '}
                            <strong className="text-foreground">
                                {acqMode === 'automatic' ? 'Automatic' : 'Manual'}
                            </strong>
                            .
                        </p>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="ghost" disabled={busy} onClick={() => setConfirmResume(false)}>
                            Cancel
                        </Button>
                        <Button disabled={busy || !data?.ready} onClick={() => void confirmResumePipeline()}>
                            {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            Resume pipeline
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

export function ExecutionControlsCard() {
    const automation = usePodsAutomation();
    const update = useSetPodsAutomation();
    const data = automation.data;
    const paused = Boolean(data?.paused);
    const singletonEnabled = data?.phase_singleton_enabled !== false;
    const canManage = data?.can_manage === true;
    const unavailable = !data || automation.isError;
    const busy = update.isPending;

    const handlePauseToggle = async () => {
        if (!data || busy || !canManage) return;
        if (paused) {
            if (!window.confirm('Resume the Pods pipeline so enabled sources and queued processing steps continue?')) return;
        }
        const latest = await automation.refetch();
        const version = latest.data?.version ?? data.version;
        await update.mutateAsync({ paused: !paused, version }).catch(() => undefined);
    };

    const handleSingletonToggle = async (next: boolean) => {
        if (!data || busy || !canManage) return;
        const message = next
            ? 'Enable per-phase singleton (1 active episode per heavy phase: media, transcript, cutting)?'
            : 'Disable per-phase singleton? Multiple episodes can run concurrently inside the same phase, bounded by worker concurrency and CMS workload limits.';
        if (!window.confirm(message)) return;
        const latest = await automation.refetch();
        const version = latest.data?.version ?? data.version;
        await update
            .mutateAsync({ phase_singleton_enabled: next, version })
            .catch(() => undefined);
    };

    const readinessMessage = (() => {
        if (!data || data.ready) return null;
        if (data.cutover_mode && data.cutover_mode !== 'durable_required') {
            return `Durable Pods cutover is ${data.cutover_mode} (expected durable_required).`;
        }
        if (data.source_admission_ready === false) {
            return 'Source admission check is not ready yet (cutover is durable_required).';
        }
        return 'Pipeline readiness check is degraded — review System Health before resuming.';
    })();

    return (
        <section className="flex flex-col justify-between overflow-hidden rounded-xl border border-border/80 bg-card">
            <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/15 px-4 py-3">
                    <div className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-[#2CBAC6]" />
                        <div>
                            <h2 className="text-sm font-semibold text-foreground">Execution &amp; Concurrency</h2>
                            <p className="text-[11px] text-muted-foreground">Pause/resume pipeline and per-phase singleton pacing.</p>
                        </div>
                    </div>
                    {data?.cutover_mode && (
                        <Badge
                            variant={data.cutover_mode === 'durable_required' ? 'success' : 'warning'}
                            className="h-5 whitespace-nowrap px-2 text-[10px]"
                        >
                            {data.cutover_mode}
                        </Badge>
                    )}
                </div>

                {automation.isPending && !data ? (
                    <p className="px-4 py-6 text-xs text-muted-foreground">Loading execution controls…</p>
                ) : (
                    <div className="divide-y divide-border/60">
                        {/* Row 1: Pods Pipeline */}
                        <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-semibold text-foreground">Pods Pipeline</span>
                                    <Badge variant={paused ? 'warning' : 'success'} className="h-5 whitespace-nowrap px-2 text-[10px]">
                                        {paused ? 'Paused' : 'Running'}
                                    </Badge>
                                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                        {data?.active_sources ?? 0} sources · {data?.queued_steps ?? 0} queued
                                    </span>
                                </div>
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                    {paused
                                        ? 'New source runs, downloads, cutting, and publication are held until resumed. Published Pods stay live.'
                                        : 'Enabled sources and queued stages execute according to your saved policies.'}
                                </p>
                            </div>
                            <Button
                                size="sm"
                                variant={paused ? 'default' : 'outline'}
                                className="h-8 shrink-0 px-3 text-xs"
                                disabled={unavailable || busy || !canManage || (paused && !data?.ready)}
                                onClick={() => void handlePauseToggle()}
                            >
                                {busy ? (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : paused ? (
                                    <Play className="mr-1.5 h-3.5 w-3.5" />
                                ) : (
                                    <Pause className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                {paused ? 'Resume pipeline' : 'Pause pipeline'}
                            </Button>
                        </div>

                        {/* Row 2: Per-Phase Singleton */}
                        <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-semibold text-foreground">Per-Phase Singleton</span>
                                    <Badge variant={singletonEnabled ? 'info' : 'warning'} className="h-5 whitespace-nowrap px-2 text-[10px]">
                                        {singletonEnabled ? '1 / phase' : 'Parallel'}
                                    </Badge>
                                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                        <ShieldCheck className="h-3 w-3 text-[#2CBAC6]" />
                                        Live on next claim
                                    </span>
                                </div>
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                    {singletonEnabled
                                        ? 'Max 1 active episode per heavy phase (media, transcript, cutting) to protect host CPU/memory. Different phases pipeline and embeddings run independently.'
                                        : 'Multiple episodes can run concurrently in the same phase, bounded by worker concurrency and CMS workload limits.'}
                                </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <Switch
                                    aria-label="Enable per-phase singleton"
                                    checked={singletonEnabled}
                                    disabled={unavailable || busy || !canManage}
                                    onCheckedChange={(checked) => void handleSingletonToggle(checked)}
                                />
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div>
                {readinessMessage && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs">
                        <span className="flex items-center gap-2 text-amber-200">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                            {readinessMessage}
                        </span>
                        <Link href="/platform/system-health" className="shrink-0 font-medium text-amber-200 underline underline-offset-4 hover:text-amber-100">
                            System Health
                        </Link>
                    </div>
                )}

                {data?.updated_by && (
                    <div className="border-t border-border/60 bg-muted/15 px-4 py-2.5 text-[11px] text-muted-foreground">
                        Updated by <span className="font-medium text-foreground">{data.updated_by}</span> ·{' '}
                        <span className="font-mono tabular-nums">{new Date(data.updated_at).toLocaleString()}</span>
                        {data.pause_reason ? ` · ${data.pause_reason}` : ''}
                    </div>
                )}
            </div>
        </section>
    );
}
