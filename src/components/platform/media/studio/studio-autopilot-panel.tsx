'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Pause, Play, ShieldAlert, X } from 'lucide-react';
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
    { key: 'interval_minutes', label: 'Interval (min)', min: 5, max: 1440 },
    { key: 'chain_debounce_minutes', label: 'Chain debounce (min)', min: 1, max: 120 },
    { key: 'max_clears_per_run', label: 'Max clears / run', min: 1, max: 200 },
    { key: 'max_publishes_per_run', label: 'Max publishes / run', min: 0, max: 100 },
    { key: 'max_rejects_per_run', label: 'Max rejects / run', min: 0, max: 100 },
    { key: 'max_stt_per_run', label: 'Max STT / run', min: 0, max: 50 },
    { key: 'max_proposals_per_run', label: 'Max proposals / run', min: 0, max: 100 },
    { key: 'aged_threshold_days', label: 'Aged threshold (days)', min: 1, max: 90 },
    { key: 'dirty_workbench_minutes', label: 'Dirty workbench (min)', min: 1, max: 240 },
    { key: 'trust_min_decisions', label: 'Trust min decisions', min: 1, max: 500 },
    { key: 'trust_min_approve_pct', label: 'Trust min approve %', min: 50, max: 100 },
    { key: 'trust_max_reversal_pct', label: 'Trust max reversal %', min: 0, max: 50 },
];

function formatRemainingPause(pausedUntil: string): string {
    const ms = new Date(pausedUntil).getTime() - Date.now();
    if (ms <= 0) return 'resuming shortly';
    const totalMinutes = Math.ceil(ms / 60_000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0) return `${hours}h ${minutes}m remaining`;
    return `${minutes}m remaining`;
}

export function StudioAutopilotPanel() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const deepLinkedActionId = searchParams.get('actionId');

    const { data: status, isLoading } = useStudioAutopilotStatus();
    const { data: insights } = useStudioAutopilotInsights();
    const { data: runs } = useStudioAutopilotRuns();
    const updatePolicy = useUpdateStudioAutopilotPolicy();
    const runNow = useRunStudioAutopilotNow();
    const pause = usePauseStudioAutopilot();
    const resume = useResumeStudioAutopilot();

    const [openRunId, setOpenRunId] = useState<string | null>(null);
    const [showDetails, setShowDetails] = useState(false);
    const [promoteOpen, setPromoteOpen] = useState(false);
    const [promoteAck, setPromoteAck] = useState(false);

    const observeSummary = useMemo(() => {
        const history = insights?.run_history ?? [];
        const observeRuns = history.filter((r) => r.mode === 'observe');
        const wouldApply = observeRuns.reduce(
            (sum, r) => sum + (r.buckets.published ?? 0) + (r.buckets.rejected ?? 0),
            0
        );
        const errors = observeRuns.reduce((sum, r) => sum + (r.buckets.errored ?? 0), 0);
        return { count: observeRuns.length, wouldApply, errors };
    }, [insights?.run_history]);

    const clearDeepLink = () => {
        const next = new URLSearchParams(Array.from(searchParams.entries()));
        next.delete('actionId');
        const qs = next.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    };

    if (isLoading || !status) {
        return <div className="p-6 text-sm text-muted-foreground">Loading autopilot…</div>;
    }

    const { policy, health, trust, lead, pending_proposals, next_run_at, last_run } = status;
    const paused = Boolean(policy.paused_until && new Date(policy.paused_until) > new Date());
    const stateLabel = !policy.autopilot_enabled
        ? 'Off'
        : paused
          ? 'Paused'
          : policy.autopilot_mode === 'safe_auto'
            ? 'Safe Auto'
            : 'Observe';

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
                        setShowDetails(true);
                    }}
                />
            )}

            {/* Headline strip */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-base">Studio Clearance Autopilot</CardTitle>
                    <div className="flex items-center gap-2">
                        <Badge className={HEADLINE_TONE[health.headline] ?? ''}>{health.headline}</Badge>
                        <Badge variant="outline">{stateLabel}</Badge>
                    </div>
                </CardHeader>
                <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <Stat label="Review queue" value={health.review_queue_depth} />
                        <Stat label="Aged" value={health.aged_count} tone={health.aged_count > 0 ? 'warn' : undefined} />
                        <Stat label="Pending proposals" value={pending_proposals} />
                        <Stat label="Auto-repair transcripts" value={health.transcript_auto_repair} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {last_run && <>Last run ({last_run.trigger}): {last_run.summary || last_run.status}. </>}
                        {lead.chain_idle
                            ? 'Lead autopilot off — chain idle; interval sweep only.'
                            : 'Lead autopilot on — chains after each atomize_now.'}
                        {paused && policy.paused_until && (
                            <>
                                {' '}· Paused ({formatRemainingPause(policy.paused_until)}, until{' '}
                                {new Date(policy.paused_until).toLocaleTimeString()}).
                            </>
                        )}
                        {!paused && next_run_at && ` · Next interval ~${new Date(next_run_at).toLocaleTimeString()}`}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            size="sm"
                            onClick={() => runNow.mutate()}
                            disabled={runNow.isPending || !policy.autopilot_enabled || paused}
                            title={paused ? 'Resume autopilot before triggering a manual run' : undefined}
                        >
                            <Play className="mr-1.5 h-3.5 w-3.5" />
                            Run now
                        </Button>
                        {paused ? (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => resume.mutate()}
                                disabled={resume.isPending}
                            >
                                Resume
                            </Button>
                        ) : (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => pause.mutate(720)}
                                disabled={pause.isPending || !policy.autopilot_enabled}
                            >
                                <Pause className="mr-1.5 h-3.5 w-3.5" />
                                Pause 12h
                            </Button>
                        )}
                        {paused && (
                            <span className="text-xs text-amber-400">
                                Manual runs are blocked while paused — click Resume to clear the pause window.
                            </span>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* HERO — decision flow with live counts */}
            <StudioClearanceFlow flow={insights?.latest_flow ?? null} mode={policy.autopilot_mode} />

            {/* Composition + trust progress */}
            <div className="grid gap-4 lg:grid-cols-2">
                <StudioQueueComposition byCode={health.by_code} total={health.review_queue_depth} aged={health.aged_count} />
                <StudioTrustProgress trust={trust} policy={policy} />
            </div>

            <StudioProposalInbox />

            {/* Run activity over time */}
            <StudioRunTimeline runs={insights?.run_history ?? []} />

            {/* Details & controls */}
            <Card>
                <CardHeader className="pb-2">
                    <button
                        type="button"
                        className="flex w-full items-center justify-between text-left"
                        onClick={() => setShowDetails((v) => !v)}
                    >
                        <CardTitle className="text-sm">Details &amp; controls</CardTitle>
                        <span className="text-xs text-muted-foreground">{showDetails ? 'Hide' : 'Show'}</span>
                    </button>
                </CardHeader>
                {showDetails && (
                    <CardContent className="space-y-6">
                        {/* Mode & Safety Controls */}
                        <div className="space-y-3">
                            <ToggleRow
                                label="Enabled"
                                checked={policy.autopilot_enabled}
                                onChange={(v) => updatePolicy.mutate({ autopilot_enabled: v })}
                            />
                            <ToggleRow
                                label="Generate proposals in Observe"
                                checked={policy.observe_proposals}
                                onChange={(v) => updatePolicy.mutate({ observe_proposals: v })}
                            />

                            {/* Deliberate Observe -> Safe Auto promotion gate */}
                            <div className="rounded-lg border border-border bg-muted/25 p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="text-sm font-medium">
                                            Mode:{' '}
                                            <span className="font-mono">
                                                {policy.autopilot_mode === 'safe_auto' ? 'Safe Auto' : 'Observe'}
                                            </span>
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {policy.autopilot_mode === 'safe_auto'
                                                ? 'Bounded mutations are active for earned, unlocked reason codes.'
                                                : 'Dry-run only. Promoting to Safe Auto requires explicit confirmation.'}
                                        </p>
                                    </div>
                                    {policy.autopilot_mode === 'safe_auto' ? (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={updatePolicy.isPending}
                                            onClick={() =>
                                                updatePolicy.mutate({ autopilot_mode: 'observe' })
                                            }
                                        >
                                            Downgrade to Observe
                                        </Button>
                                    ) : (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                                setPromoteAck(false);
                                                setPromoteOpen((v) => !v);
                                            }}
                                        >
                                            <ShieldAlert className="mr-1.5 h-3.5 w-3.5 text-amber-400" />
                                            Promote to Safe Auto…
                                        </Button>
                                    )}
                                </div>

                                {promoteOpen && policy.autopilot_mode !== 'safe_auto' && (
                                    <div className="mt-3 space-y-3 rounded-md border border-amber-500/35 bg-amber-500/5 p-3">
                                        <div className="flex items-start gap-2 text-xs">
                                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                                            <div className="space-y-1">
                                                <p className="font-medium text-foreground">
                                                    Review Observe evidence before enabling Safe Auto
                                                </p>
                                                <p className="text-muted-foreground">
                                                    Observe runs recorded: <strong>{observeSummary.count}</strong> ·
                                                    Would-apply actions: <strong>{observeSummary.wouldApply}</strong> ·
                                                    Errors: <strong>{observeSummary.errors}</strong>
                                                </p>
                                                <p className="text-muted-foreground">
                                                    Active caps: {policy.max_clears_per_run} clears,{' '}
                                                    {policy.max_publishes_per_run} publishes,{' '}
                                                    {policy.max_rejects_per_run} rejects,{' '}
                                                    {policy.max_stt_per_run} STT,{' '}
                                                    {policy.max_proposals_per_run} proposals per run.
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
                                                I have reviewed the Observe run history, per-run caps, and trust locks,
                                                and authorize promoting Studio Autopilot to Safe Auto.
                                            </span>
                                        </label>
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                type="button"
                                                size="sm"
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
                                                variant="outline"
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
                            </div>
                        </div>

                        {/* Editable H8 Policy Knobs */}
                        <StudioPolicyForm
                            policy={policy}
                            saving={updatePolicy.isPending}
                            onSave={(patch) => updatePolicy.mutateAsync(patch)}
                        />

                        {/* Runs + ledger */}
                        <div>
                            <p className="mb-2 text-xs font-medium text-muted-foreground">
                                Recent runs — click for the action ledger
                            </p>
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
                                    {(runs ?? []).map((run) => (
                                        <TableRow
                                            key={run.id}
                                            className="cursor-pointer"
                                            onClick={() => setOpenRunId(openRunId === run.id ? null : run.id)}
                                        >
                                            <TableCell>{new Date(run.started_at).toLocaleString()}</TableCell>
                                            <TableCell>{run.trigger}</TableCell>
                                            <TableCell>{run.mode}</TableCell>
                                            <TableCell>{run.status}</TableCell>
                                            <TableCell className="max-w-[280px] truncate">{run.summary}</TableCell>
                                        </TableRow>
                                    ))}
                                    {(runs ?? []).length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={5} className="text-muted-foreground">
                                                No runs yet.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                            {openRunId && <RunLedger runId={openRunId} highlightActionId={deepLinkedActionId} />}
                        </div>
                    </CardContent>
                )}
            </Card>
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
            className="space-y-3 rounded-lg border border-border p-3"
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
            <div>
                <h3 className="text-sm font-medium">Policy limits &amp; thresholds</h3>
                <p className="text-xs text-muted-foreground">
                    Only modified fields are sent in the patch. All values are bounded by CMS server limits.
                </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {POLICY_NUMBER_FIELDS.map((field) => (
                    <label key={field.key} className="grid gap-1 text-xs">
                        <span className="text-muted-foreground">{field.label}</span>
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
                            className="h-8 font-mono text-xs"
                        />
                    </label>
                ))}
            </div>
            {invalid && (
                <p role="alert" className="text-xs text-destructive">
                    Enter a valid whole number within allowed bounds for every modified field.
                </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" size="sm" disabled={saving || invalid || changedCount === 0}>
                    {saving ? 'Saving…' : `Save policy (${changedCount})`}
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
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

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'warn' }) {
    return (
        <div className="rounded-md border p-2">
            <div
                className={`text-xl font-semibold ${tone === 'warn' ? 'text-amber-400' : ''}`}
            >
                {value}
            </div>
            <div className="text-xs text-muted-foreground">{label}</div>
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
            <span className="text-sm">{label}</span>
            <Switch checked={checked} onCheckedChange={onChange} />
        </div>
    );
}
