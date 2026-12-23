'use client';

import { useMemo, useState } from 'react';
import {
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock,
    Loader2,
    Pause,
    Play,
    Settings2,
    ShieldAlert,
    Sparkles,
    X,
} from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from '@/lib/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    usePauseStudioAutopilot,
    useResumeStudioAutopilot,
    useRunStudioAutopilotNow,
    useStudioAutopilotAction,
    useStudioAutopilotInsights,
    useStudioAutopilotProposals,
    useStudioAutopilotRun,
    useStudioAutopilotRuns,
    useStudioAutopilotStatus,
    useUpdateStudioAutopilotPolicy,
} from '@/hooks/use-media-studio-autopilot';
import type {
    MediaStudioAction,
    MediaStudioAutopilotPolicy,
    MediaStudioAutopilotPolicyPatch,
} from '@/types/platform/media-studio-autopilot';
import { cn } from '@/lib/utils';
import { StudioClearanceFlow } from './studio-clearance-flow';
import { StudioQueueComposition } from './studio-queue-composition';
import { StudioRunTimeline } from './studio-run-timeline';
import { StudioTrustProgress } from './studio-trust-progress';
import { StudioProposalInbox } from './studio-proposal-inbox';

const HEADLINE_TONE: Record<string, string> = {
    clear: 'bg-emerald-500/15 text-emerald-300',
    manageable: 'bg-amber-500/15 text-amber-300',
    backlog: 'bg-red-500/15 text-red-300',
};

type NumericPolicyKey =
    | 'interval_minutes'
    | 'chain_debounce_minutes'
    | 'max_clears_per_run'
    | 'max_publishes_per_run'
    | 'max_rejects_per_run'
    | 'max_stt_per_run'
    | 'max_proposals_per_run'
    | 'aged_threshold_days'
    | 'dirty_workbench_minutes'
    | 'trust_min_decisions'
    | 'trust_min_approve_pct'
    | 'trust_max_reversal_pct';

const POLICY_NUMBER_FIELDS: Array<{
    key: NumericPolicyKey;
    label: string;
    min: number;
    max: number;
}> = [
    { key: 'interval_minutes', label: 'Interval (min)', min: 15, max: 1440 },
    { key: 'chain_debounce_minutes', label: 'Chain debounce (min)', min: 0, max: 240 },
    { key: 'max_clears_per_run', label: 'Max clears / run', min: 1, max: 50 },
    { key: 'max_publishes_per_run', label: 'Max publishes / run', min: 0, max: 50 },
    { key: 'max_rejects_per_run', label: 'Max rejects / run', min: 0, max: 50 },
    { key: 'max_stt_per_run', label: 'Max STT / run', min: 0, max: 20 },
    { key: 'max_proposals_per_run', label: 'Max proposals / run', min: 0, max: 15 },
    { key: 'aged_threshold_days', label: 'Aged threshold (days)', min: 1, max: 90 },
    { key: 'dirty_workbench_minutes', label: 'Dirty workbench (min)', min: 0, max: 240 },
    { key: 'trust_min_decisions', label: 'Trust min decisions', min: 1, max: 1000 },
    { key: 'trust_min_approve_pct', label: 'Trust min approve %', min: 0, max: 100 },
    { key: 'trust_max_reversal_pct', label: 'Trust max reversal %', min: 0, max: 100 },
];

function formatRemainingPause(pausedUntil: string): string {
    const ms = new Date(pausedUntil).getTime() - Date.now();
    if (ms <= 0) return 'resuming shortly';
    const totalMinutes = Math.ceil(ms / 60_000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
}

export function StudioAutopilotPanel() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const deepLinkedActionId = searchParams.get('actionId');

    const { data: status, isLoading } = useStudioAutopilotStatus();
    const { data: insights } = useStudioAutopilotInsights();
    const { data: runs } = useStudioAutopilotRuns();
    const { data: proposalsData } = useStudioAutopilotProposals();
    const updatePolicy = useUpdateStudioAutopilotPolicy();
    const runNow = useRunStudioAutopilotNow();
    const pause = usePauseStudioAutopilot();
    const resume = useResumeStudioAutopilot();

    const [openRunId, setOpenRunId] = useState<string | null>(null);
    const [showPolicyForm, setShowPolicyForm] = useState(false);
    const [showRunTable, setShowRunTable] = useState(false);
    const [nonEmptyRunsOnly, setNonEmptyRunsOnly] = useState(false);
    const [promoteOpen, setPromoteOpen] = useState(false);
    const [promoteAck, setPromoteAck] = useState(false);
    const [resumingAndRunning, setResumingAndRunning] = useState(false);

    const observeSummary = useMemo(() => {
        const history = insights?.run_history ?? [];
        const observeRuns = history.filter((r) => r.mode === 'observe');
        const wouldApply = observeRuns.reduce(
            (sum, r) =>
                sum + (r.buckets.published ?? 0) + (r.buckets.rejected ?? 0) + (r.buckets.stt ?? 0),
            0
        );
        const errors = observeRuns.reduce((sum, r) => sum + (r.buckets.errored ?? 0), 0);
        return { count: observeRuns.length, wouldApply, errors };
    }, [insights?.run_history]);

    const runActionCounts = useMemo(() => {
        const map = new Map<string, number>();
        for (const h of insights?.run_history ?? []) {
            const b = h.buckets;
            map.set(
                h.id,
                b.rejected + b.published + b.stt + b.held_approval + b.skipped + b.errored + b.proposals
            );
        }
        return map;
    }, [insights?.run_history]);

    const filteredRuns = useMemo(() => {
        const list = runs ?? [];
        if (!nonEmptyRunsOnly) return list;
        return list.filter((r) => (runActionCounts.get(r.id) ?? 0) > 0 || r.status === 'failed');
    }, [runs, nonEmptyRunsOnly, runActionCounts]);

    const clearDeepLink = () => {
        const next = new URLSearchParams(Array.from(searchParams.entries()));
        next.delete('actionId');
        const qs = next.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    };

    const handleResumeAndRun = async () => {
        if (resumingAndRunning || resume.isPending || runNow.isPending) return;
        setResumingAndRunning(true);
        try {
            await resume.mutateAsync();
            await runNow.mutateAsync();
        } catch {
            // Toast notifications handled by mutations
        } finally {
            setResumingAndRunning(false);
        }
    };

    if (isLoading || !status) {
        return <div className="p-6 text-sm text-muted-foreground">Loading autopilot…</div>;
    }

    const { policy, health, trust, lead, pending_proposals, next_run_at, last_run } = status;
    const paused = Boolean(policy.paused_until && new Date(policy.paused_until) > new Date());
    const livePendingProposals = proposalsData !== undefined ? proposalsData.length : pending_proposals;
    const earnedCodes = trust.filter((t) => t.earned).map((t) => t.code);
    const lockedCodes = trust.filter((t) => t.locked_off).map((t) => t.code);

    return (
        <div className="space-y-4">
            {/* Deep-linked action attribution detail */}
            {deepLinkedActionId && (
                <ActionDeepLinkCard
                    actionId={deepLinkedActionId}
                    onClose={clearDeepLink}
                    onOpenRun={(runId) => {
                        setOpenRunId(runId);
                        setShowRunTable(true);
                    }}
                />
            )}

            {/* 1. Unified Hero Command Strip (zero nested-box bloat) */}
            <section
                className={cn(
                    'overflow-hidden rounded-xl border bg-card',
                    paused ? 'border-amber-500/40' : 'border-border'
                )}
            >
                {/* Top bar: Identity, Mode switcher, Run/Pause/Resume, Master Switch */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <Sparkles className="h-4 w-4 text-[#D7A83E]" />
                            <h1 className="text-base font-semibold text-foreground">
                                Studio Clearance Autopilot
                            </h1>
                            <Badge className={HEADLINE_TONE[health.headline] ?? ''}>{health.headline}</Badge>
                            {paused && policy.paused_until && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                                    <Clock className="h-3 w-3" />
                                    Paused · {formatRemainingPause(policy.paused_until)} left
                                </span>
                            )}
                            {!policy.autopilot_enabled && (
                                <Badge variant="outline" className="text-muted-foreground">Off</Badge>
                            )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {lead.chain_idle
                                ? 'Interval sweep only'
                                : 'Chained after atomize_now'}
                            {last_run && <> · Last run ({last_run.trigger}): {last_run.summary || last_run.status}</>}
                            {paused && policy.paused_until && (
                                <> · Resumes {new Date(policy.paused_until).toLocaleTimeString()}</>
                            )}
                            {!paused && policy.autopilot_enabled && next_run_at && (
                                <> · Next ~{new Date(next_run_at).toLocaleTimeString()}</>
                            )}
                        </p>
                    </div>

                    {/* Right action cluster */}
                    <div className="flex flex-wrap items-center gap-2">
                        {/* Segmented Mode Switcher */}
                        <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5 text-xs">
                            <button
                                type="button"
                                disabled={updatePolicy.isPending}
                                onClick={() => {
                                    setPromoteOpen(false);
                                    if (policy.autopilot_mode !== 'observe') {
                                        updatePolicy.mutate({ autopilot_mode: 'observe' });
                                    }
                                }}
                                className={cn(
                                    'rounded px-2.5 py-1 font-medium transition',
                                    policy.autopilot_mode === 'observe'
                                        ? 'bg-background text-foreground shadow-sm'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                Observe
                            </button>
                            <button
                                type="button"
                                disabled={updatePolicy.isPending}
                                onClick={() => {
                                    if (policy.autopilot_mode !== 'safe_auto') {
                                        setPromoteAck(false);
                                        setPromoteOpen((v) => !v);
                                    }
                                }}
                                className={cn(
                                    'rounded px-2.5 py-1 font-medium transition',
                                    policy.autopilot_mode === 'safe_auto'
                                        ? 'bg-[#2CBAC6]/20 text-[#2CBAC6] shadow-sm'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                Safe Auto
                            </button>
                        </div>

                        <span className="hidden h-5 w-px bg-border sm:inline-block" aria-hidden="true" />

                        {/* Primary Execution Action */}
                        {!policy.autopilot_enabled ? null : paused ? (
                            <>
                                <Button
                                    size="sm"
                                    className="h-8"
                                    onClick={() => resume.mutate()}
                                    disabled={resume.isPending || resumingAndRunning}
                                >
                                    {resume.isPending && !resumingAndRunning ? (
                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Play className="mr-1.5 h-3.5 w-3.5" />
                                    )}
                                    Resume
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8"
                                    onClick={() => void handleResumeAndRun()}
                                    disabled={resume.isPending || runNow.isPending || resumingAndRunning}
                                >
                                    {resumingAndRunning && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                                    Resume &amp; run
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button
                                    size="sm"
                                    className="h-8"
                                    onClick={() => runNow.mutate()}
                                    disabled={runNow.isPending}
                                >
                                    {runNow.isPending ? (
                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Play className="mr-1.5 h-3.5 w-3.5" />
                                    )}
                                    Run now
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 px-2.5 text-xs"
                                    onClick={() => pause.mutate(60)}
                                    disabled={pause.isPending}
                                >
                                    <Pause className="mr-1 h-3 w-3" />
                                    1h
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 px-2.5 text-xs"
                                    onClick={() => pause.mutate(720)}
                                    disabled={pause.isPending}
                                >
                                    <Pause className="mr-1 h-3 w-3" />
                                    12h
                                </Button>
                            </>
                        )}

                        <span className="hidden h-5 w-px bg-border sm:inline-block" aria-hidden="true" />

                        {/* Master Enabled Switch */}
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
                            <span>{policy.autopilot_enabled ? 'On' : 'Off'}</span>
                            <Switch
                                checked={policy.autopilot_enabled}
                                disabled={updatePolicy.isPending}
                                onCheckedChange={(v) => updatePolicy.mutate({ autopilot_enabled: v })}
                            />
                        </label>
                    </div>
                </div>

                {/* Inline Safe Auto Promotion Gate (opens only when clicking Safe Auto from Observe) */}
                {promoteOpen && policy.autopilot_mode !== 'safe_auto' && (
                    <div className="border-t border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 space-y-2.5">
                        <div className="flex items-start gap-2 text-xs">
                            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                            <div className="space-y-1">
                                <p className="font-semibold text-foreground">
                                    Confirm promotion from Observe to Safe Auto
                                </p>
                                <p className="text-muted-foreground">
                                    Observe runs: <strong>{observeSummary.count}</strong> · Would-apply:{' '}
                                    <strong>{observeSummary.wouldApply}</strong> · Errors:{' '}
                                    <strong>{observeSummary.errors}</strong> · Caps: {policy.max_clears_per_run} clears /{' '}
                                    {policy.max_publishes_per_run} publishes / {policy.max_rejects_per_run} rejects.
                                </p>
                                <p className="text-muted-foreground">
                                    Trust earned: {earnedCodes.length > 0 ? earnedCodes.join(', ') : 'none yet'}
                                    {lockedCodes.length > 0 && ` · Locked off: ${lockedCodes.join(', ')}`}
                                </p>
                            </div>
                        </div>
                        <label className="flex items-start gap-2 text-xs">
                            <input
                                type="checkbox"
                                className="mt-0.5"
                                checked={promoteAck}
                                onChange={(e) => setPromoteAck(e.target.checked)}
                            />
                            <span>
                                I have reviewed the Observe evidence, per-run caps, and trust locks, and authorize Safe Auto.
                            </span>
                        </label>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="button"
                                size="sm"
                                className="h-7 text-xs"
                                disabled={!promoteAck || updatePolicy.isPending}
                                onClick={() => {
                                    updatePolicy.mutate(
                                        {
                                            autopilot_mode: 'safe_auto',
                                            confirm_safe_auto_promotion: true,
                                        },
                                        {
                                            onSuccess: () => {
                                                setPromoteOpen(false);
                                                setPromoteAck(false);
                                            },
                                        }
                                    );
                                }}
                            >
                                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                Confirm Safe Auto
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => {
                                    setPromoteOpen(false);
                                    setPromoteAck(false);
                                }}
                            >
                                Cancel
                            </Button>
                        </div>
                    </div>
                )}

                {/* Hairline 4-KPI Footer Bar */}
                <div className="grid grid-cols-2 divide-y border-t border-border/80 bg-muted/15 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <MetricCell label="Review queue" value={health.review_queue_depth} />
                    <MetricCell
                        label="Aged cases"
                        value={health.aged_count}
                        tone={health.aged_count > 0 ? 'warn' : undefined}
                    />
                    <MetricCell
                        label="Pending proposals"
                        value={livePendingProposals}
                        tone={livePendingProposals > 0 ? 'warn' : undefined}
                    />
                    <MetricCell label="Transcript repairs" value={health.transcript_auto_repair} />
                </div>
            </section>

            {/* 2. Main 2-Column Operational Cockpit */}
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.75fr)]">
                {/* Left Column: Proposals (when active) + New Pipeline Diagram + Unified Activity & Run Ledger */}
                <div className="min-w-0 space-y-4">
                    {livePendingProposals > 0 && <StudioProposalInbox />}

                    <StudioClearanceFlow
                        flow={insights?.latest_flow ?? null}
                        mode={policy.autopilot_mode}
                        enabled={policy.autopilot_enabled}
                        paused={paused}
                    />

                    {/* Unified Run Activity & Ledger Card */}
                    <div className="space-y-4">
                        <StudioRunTimeline runs={insights?.run_history ?? []} />

                        <Card>
                            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 py-3">
                                <button
                                    type="button"
                                    className="flex items-center gap-2 text-left"
                                    onClick={() => setShowRunTable((v) => !v)}
                                >
                                    {showRunTable ? (
                                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                    ) : (
                                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                    )}
                                    <CardTitle className="text-sm">
                                        Run history &amp; action ledger ({(runs ?? []).length})
                                    </CardTitle>
                                </button>
                                <div className="flex items-center gap-2">
                                    {showRunTable && (runs ?? []).length > 0 && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant={nonEmptyRunsOnly ? 'secondary' : 'outline'}
                                            className="h-7 text-xs"
                                            onClick={() => setNonEmptyRunsOnly((prev) => !prev)}
                                        >
                                            {nonEmptyRunsOnly ? 'Active only' : 'All runs'}
                                        </Button>
                                    )}
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 px-2 text-xs text-muted-foreground"
                                        onClick={() => setShowRunTable((v) => !v)}
                                    >
                                        {showRunTable ? 'Hide' : 'Inspect'}
                                    </Button>
                                </div>
                            </CardHeader>
                            {showRunTable && (
                                <CardContent className="space-y-3 pt-0">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>When</TableHead>
                                                <TableHead>Trigger</TableHead>
                                                <TableHead>Mode</TableHead>
                                                <TableHead>Status</TableHead>
                                                <TableHead>Summary</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredRuns.map((run) => (
                                                <TableRow
                                                    key={run.id}
                                                    className={
                                                        openRunId === run.id
                                                            ? 'cursor-pointer bg-muted/50'
                                                            : 'cursor-pointer'
                                                    }
                                                    onClick={() =>
                                                        setOpenRunId(openRunId === run.id ? null : run.id)
                                                    }
                                                >
                                                    <TableCell className="whitespace-nowrap text-xs">
                                                        {new Date(run.started_at).toLocaleString()}
                                                    </TableCell>
                                                    <TableCell className="text-xs">{run.trigger}</TableCell>
                                                    <TableCell className="text-xs">{run.mode}</TableCell>
                                                    <TableCell className="text-xs">{run.status}</TableCell>
                                                    <TableCell className="max-w-[260px] truncate text-xs">
                                                        {run.summary}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                            {filteredRuns.length === 0 && (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="text-xs text-muted-foreground">
                                                        {nonEmptyRunsOnly
                                                            ? 'No runs with actions or failures in the recent window.'
                                                            : 'No runs yet.'}
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                    {openRunId && (
                                        <RunLedger runId={openRunId} highlightActionId={deepLinkedActionId} />
                                    )}
                                </CardContent>
                            )}
                        </Card>
                    </div>

                    {livePendingProposals === 0 && <StudioProposalInbox />}
                </div>

                {/* Right Column: Queue Breakdown + Trust Gate + Policy Config */}
                <div className="min-w-0 space-y-4">
                    <StudioQueueComposition
                        byCode={health.by_code}
                        total={health.review_queue_depth}
                        aged={health.aged_count}
                    />

                    <StudioTrustProgress trust={trust} policy={policy} />

                    <Card>
                        <CardHeader className="py-3">
                            <button
                                type="button"
                                className="flex w-full items-center justify-between text-left"
                                onClick={() => setShowPolicyForm((v) => !v)}
                            >
                                <span className="flex items-center gap-2">
                                    <Settings2 className="h-4 w-4 text-muted-foreground" />
                                    <CardTitle className="text-sm">Policy limits &amp; thresholds</CardTitle>
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {showPolicyForm ? 'Hide' : 'Configure'}
                                </span>
                            </button>
                        </CardHeader>
                        {showPolicyForm && (
                            <CardContent className="space-y-4 pt-0">
                                <ToggleRow
                                    label="Generate proposals in Observe"
                                    checked={policy.observe_proposals}
                                    onChange={(v) => updatePolicy.mutate({ observe_proposals: v })}
                                />
                                <StudioPolicyForm
                                    policy={policy}
                                    saving={updatePolicy.isPending}
                                    onSave={(patch) => updatePolicy.mutateAsync(patch)}
                                />
                            </CardContent>
                        )}
                    </Card>
                </div>
            </div>
        </div>
    );
}

function MetricCell({ label, value, tone }: { label: string; value: number; tone?: 'warn' }) {
    return (
        <div className="flex items-baseline justify-between gap-2 px-4 py-2.5">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span
                className={cn(
                    'font-mono text-lg font-semibold tabular-nums',
                    tone === 'warn' ? 'text-amber-400' : 'text-foreground'
                )}
            >
                {value}
            </span>
        </div>
    );
}

function StudioPolicyForm({
    policy,
    saving,
    onSave,
}: {
    policy: MediaStudioAutopilotPolicy;
    saving: boolean;
    onSave: (patch: MediaStudioAutopilotPolicyPatch) => Promise<unknown>;
}) {
    const [draft, setDraft] = useState<Partial<Record<NumericPolicyKey, string>>>({});

    const { patch, invalid, changedCount } = useMemo(() => {
        const nextPatch: MediaStudioAutopilotPolicyPatch = {};
        let hasInvalid = false;
        let count = 0;

        for (const field of POLICY_NUMBER_FIELDS) {
            const raw = draft[field.key];
            if (raw === undefined) continue;
            const parsed = Number(raw);
            if (!raw.trim() || !Number.isInteger(parsed) || parsed < field.min || parsed > field.max) {
                hasInvalid = true;
            } else if (parsed !== policy[field.key]) {
                nextPatch[field.key] = parsed;
                count += 1;
            }
        }
        return { patch: nextPatch, invalid: hasInvalid, changedCount: count };
    }, [draft, policy]);

    const dirty = Object.keys(draft).length > 0;

    return (
        <form
            className="space-y-3 border-t border-border/70 pt-3"
            onSubmit={async (e) => {
                e.preventDefault();
                if (saving || invalid || changedCount === 0) return;
                try {
                    await onSave(patch);
                    setDraft({});
                } catch {
                    // Error toast handled by mutation
                }
            }}
        >
            <div className="grid grid-cols-2 gap-2.5">
                {POLICY_NUMBER_FIELDS.map((field) => (
                    <label key={field.key} className="grid gap-1 text-[11px]">
                        <span className="truncate text-muted-foreground">{field.label}</span>
                        <Input
                            type="number"
                            min={field.min}
                            max={field.max}
                            step={1}
                            value={draft[field.key] ?? String(policy[field.key])}
                            disabled={saving}
                            onChange={(e) =>
                                setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            className="h-7 font-mono text-xs"
                        />
                    </label>
                ))}
            </div>
            {invalid && (
                <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Enter a valid whole number within allowed bounds.
                </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" size="sm" className="h-7 text-xs" disabled={saving || invalid || changedCount === 0}>
                    {saving ? 'Saving…' : `Save (${changedCount})`}
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={!dirty || saving}
                    onClick={() => setDraft({})}
                >
                    Discard
                </Button>
            </div>
        </form>
    );
}

function ActionDeepLinkCard({
    actionId,
    onClose,
    onOpenRun,
}: {
    actionId: string;
    onClose: () => void;
    onOpenRun: (runId: string) => void;
}) {
    const { data, isLoading, isError } = useStudioAutopilotAction(actionId);

    return (
        <Card className="border-[#2CBAC6]/45 bg-[#2CBAC6]/5">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm">Autopilot Action Attribution</CardTitle>
                <Button type="button" size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={onClose}>
                    <X className="h-4 w-4" />
                </Button>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
                {isLoading && <p className="text-muted-foreground">Loading action detail…</p>}
                {isError && (
                    <p className="text-destructive">
                        Could not load action detail (it may not belong to this tenant or no longer exists).
                    </p>
                )}
                {data && (
                    <>
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="font-mono">
                                {data.action.verdict}
                            </Badge>
                            <Badge variant="outline">{data.action.status}</Badge>
                            {data.action.guardrail && (
                                <Badge variant="secondary">guardrail: {data.action.guardrail}</Badge>
                            )}
                            {data.action.human_outcome && (
                                <Badge variant="secondary">outcome: {data.action.human_outcome}</Badge>
                            )}
                            <span className="text-muted-foreground">
                                {new Date(data.action.started_at).toLocaleString()}
                            </span>
                        </div>
                        {data.action.reason && (
                            <p className="text-foreground">{data.action.reason}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="font-mono text-[11px] text-muted-foreground">
                                tool: {data.action.tool_name}
                            </span>
                            {data.run_id && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    onClick={() => onOpenRun(data.run_id)}
                                >
                                    Inspect full run ledger
                                </Button>
                            )}
                        </div>
                    </>
                )}
            </CardContent>
        </Card>
    );
}

function RunLedger({ runId, highlightActionId }: { runId: string; highlightActionId?: string | null }) {
    const { data } = useStudioAutopilotRun(runId);
    if (!data) return <p className="mt-3 text-xs text-muted-foreground">Loading ledger…</p>;
    return (
        <div className="mt-3 rounded-md border p-2">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Verdict</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Guardrail</TableHead>
                        <TableHead>Reason</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {data.actions.map((a: MediaStudioAction) => (
                        <TableRow
                            key={a.id}
                            className={highlightActionId === a.id ? 'bg-[#2CBAC6]/10' : undefined}
                        >
                            <TableCell className="font-mono text-xs">{a.verdict}</TableCell>
                            <TableCell>
                                <Badge variant="outline" className="text-xs">
                                    {a.status}
                                </Badge>
                            </TableCell>
                            <TableCell className="text-xs">{a.guardrail || '—'}</TableCell>
                            <TableCell className="max-w-[360px] truncate text-xs text-muted-foreground">
                                {a.reason}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}

function ToggleRow({
    label,
    checked,
    onChange,
}: {
    label: string;
    checked: boolean;
    onChange: (v: boolean) => void;
}) {
    return (
        <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">{label}</span>
            <Switch checked={checked} onCheckedChange={onChange} />
        </div>
    );
}
