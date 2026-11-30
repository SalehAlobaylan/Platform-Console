'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from '@/lib/console-link';
import {
  AlertTriangle,
  ArchiveRestore,
  ChevronDown,
  Clock3,
  Database,
  ExternalLink,
  Gauge,
  History,
  Lock,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { OperatorLaunchLink } from '@/components/operator/operator-launch-link';
import { createRouteVisibleContext } from '@/lib/operator/route-manifest';
import {
  useApproveRetentionAction,
  useExecuteRetentionAction,
  usePauseRetention,
  usePrepareRetentionCompaction,
  useRetentionHolds,
  useRetentionRunActions,
  useRetentionRuns,
  useRetentionRun,
  useRetentionActionReview,
  useRetentionStatus,
  useRunRetention,
  useUpdateRetentionPolicy,
  useUpdateRetentionExecutionControl,
  useMonthlyReviewPolicy,
  useMonthlyReviewArchives,
  useBuildMonthlyReview,
  useUpdateMonthlyReviewPolicy,
  useVerifyMonthlyReview,
  usePrepareHistoricalRetention,
  useExecuteHistoricalRetention,
  useRetentionMaintenanceReport,
} from '@/hooks/use-retention';
import type {
  RetentionAction,
  RetentionActionReview,
  RetentionExecutionControl,
  RetentionPolicyPatch,
  RetentionVerdict,
} from '@/types/platform/retention';
import {
  CapacityPressureRail,
  CustodyGuaranteesStrip,
  ExecutionGateMatrix,
  formatRetentionBytes,
  ManifestImpactBar,
  PolicyThresholdMiniBar,
  StepperStatusBadge,
  StorageAnatomyBar,
} from './_components/retention-visuals';

const MIB = 1024 * 1024;

const CAPACITY_SETTINGS = [
  { key: 'database_target_bytes', label: 'Working target (MiB)', scale: MIB, min: 1 },
  { key: 'database_warning_bytes', label: 'Warning threshold (MiB)', scale: MIB, min: 1 },
  { key: 'database_action_bytes', label: 'Action threshold (MiB)', scale: MIB, min: 1 },
  { key: 'database_critical_bytes', label: 'Critical threshold (MiB)', scale: MIB, min: 1 },
] as const;

const LIMIT_SETTINGS = [
  { key: 'schedule_interval_minutes', label: 'Observation interval (minutes)', scale: 1, min: 15, max: 10080 },
  { key: 'max_rows_per_run', label: 'Maximum rows per cleanup', scale: 1, min: 1, max: 10000 },
  { key: 'max_bytes_per_run', label: 'Maximum estimated cleanup (MiB)', scale: MIB, min: 1 },
] as const;

const RETENTION_SETTINGS = [...CAPACITY_SETTINGS, ...LIMIT_SETTINGS] as const;
type RetentionSettingKey = (typeof RETENTION_SETTINGS)[number]['key'];

const CLEANUP_GATES = [
  { key: 'canonical_compaction_enabled', label: 'Allow current-month cleanup' },
  { key: 'historical_enabled', label: 'Allow archived-month cleanup' },
] as const;

const CLEANUP_STEPS = [
  { label: 'Observe', href: '#database-measurements' },
  { label: 'Prepare', href: '#prepare-cleanup' },
  { label: 'Review & approve', href: '#saved-cleanup' },
  { label: 'Enable & execute', href: '#execution-settings' },
  { label: 'Verify', href: '#saved-cleanup' },
];

const isCleanup = (action: RetentionAction) =>
  [
    'news_database.prepare_compaction',
    'news_database.compact_story',
    'news_database.prepare_historical_purge',
    'news_database.execute_historical_purge',
  ].includes(action.action_class);

const cleanupLabel = (action: RetentionAction) =>
  action.action_class.includes('historical')
    ? 'Archived-month News cleanup'
    : 'Current-month News cleanup';

const needsVerification = (action: RetentionAction) =>
  ['tool_succeeded', 'verifying', 'verification_failed'].includes(action.outcome);

const actionStatus: Record<string, string> = {
  approval_required: 'Awaiting approval',
  approved: 'Approved',
  tool_succeeded: 'Cleanup applied',
  verifying: 'Verification pending',
  verification_failed: 'Verification needs attention',
  verification_passed: 'Verified',
  tool_failed: 'Execution blocked',
  expired: 'Expired',
};

const retentionOperatorContext = (type: string, id: string, label: string) =>
  createRouteVisibleContext('/platform/retention', {
    subjects: [{ type, id, label }],
  });

function verdictTone(verdict?: RetentionVerdict | string) {
  if (verdict === 'healthy' || verdict === 'completed') return 'success' as const;
  if (
    verdict === 'critical' ||
    verdict === 'failed' ||
    verdict === 'blocked' ||
    verdict === 'recovery_required'
  )
    return 'destructive' as const;
  if (
    verdict === 'warning' ||
    verdict === 'action_required' ||
    verdict === 'maintenance_required' ||
    verdict === 'compaction_due' ||
    verdict === 'archive_blocked' ||
    verdict === 'cleanup_due' ||
    verdict === 'recovery_in_progress'
  )
    return 'warning' as const;
  return 'secondary' as const;
}

const selectClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

export default function RetentionPage() {
  const status = useRetentionStatus();
  const readErrors = status.data?.historical?.status_read_errors;
  const previewUnavailable =
    status.isError ||
    (Array.isArray(readErrors) && readErrors.includes('news_preview_unavailable'));
  const candidateRows = previewUnavailable
    ? undefined
    : status.data?.preview.candidate_rows;

  const runs = useRetentionRuns();
  const holds = useRetentionHolds();
  const run = useRunRetention();
  const pause = usePauseRetention();
  const prepareCompaction = usePrepareRetentionCompaction();
  const approveAction = useApproveRetentionAction();
  const executeAction = useExecuteRetentionAction();
  const savePolicy = useUpdateRetentionPolicy();
  const saveExecutionPolicy = useUpdateRetentionPolicy();
  const saveControls = useUpdateRetentionExecutionControl();
  const policy = status.data?.policy;

  const [selectedRunId, setSelectedRunId] = useState<string>();
  const [selectedActionId, setSelectedActionId] = useState<string>();
  const selectedRun = useRetentionRun(selectedRunId);
  const actions = useRetentionRunActions(selectedRunId);
  const review = useRetentionActionReview(selectedActionId);

  const [mode, setMode] = useState<'observe' | 'assist'>();
  const selectedMode = mode ?? (policy?.mode === 'assist' ? 'assist' : 'observe');
  const [enabledDraft, setEnabledDraft] = useState<boolean>();
  const [gateDraft, setGateDraft] = useState<Partial<RetentionExecutionControl>>({});
  const [executionReason, setExecutionReason] = useState('');
  const controls = status.data?.execution_controls;

  const executionPolicyPatch: RetentionPolicyPatch = {};
  if (mode !== undefined && mode !== policy?.mode) executionPolicyPatch.mode = mode;
  if (enabledDraft !== undefined && enabledDraft !== policy?.enabled)
    executionPolicyPatch.enabled = enabledDraft;

  const executionChanged =
    Object.keys(executionPolicyPatch).length > 0 ||
    CLEANUP_GATES.some(
      ({ key }) => gateDraft[key] !== undefined && gateDraft[key] !== controls?.[key]
    );
  const savingExecution =
    savePolicy.isPending || saveExecutionPolicy.isPending || saveControls.isPending;

  const discardExecutionEdits = () => {
    setMode(undefined);
    setEnabledDraft(undefined);
    setGateDraft({});
    setExecutionReason('');
    saveControls.reset();
    saveExecutionPolicy.reset();
  };

  const saveExecutionSettings = async () => {
    if (
      !policy ||
      !controls ||
      status.isError ||
      !executionChanged ||
      executionReason.trim().length < 10 ||
      savingExecution
    )
      return;
    const gatePatch = Object.fromEntries(
      CLEANUP_GATES.filter(
        ({ key }) => gateDraft[key] !== undefined && gateDraft[key] !== controls[key]
      ).map(({ key }) => [key, gateDraft[key]])
    );
    try {
      const disablingPolicy =
        executionPolicyPatch.enabled === false ||
        executionPolicyPatch.mode === 'observe';
      if (disablingPolicy)
        await saveExecutionPolicy.mutateAsync(executionPolicyPatch);
      await saveControls.mutateAsync({
        ...gatePatch,
        reason: executionReason.trim(),
      });
      if (!disablingPolicy && Object.keys(executionPolicyPatch).length)
        await saveExecutionPolicy.mutateAsync(executionPolicyPatch);
      discardExecutionEdits();
    } catch {
      /* The mutation error and saved readiness remain visible. */
    }
  };

  const [policyDraft, setPolicyDraft] = useState<
    Partial<Record<RetentionSettingKey, string>>
  >({});

  const policyEdit = useMemo(() => {
    const patch: RetentionPolicyPatch = {};
    if (!policy) return { patch, error: undefined };
    for (const field of RETENTION_SETTINGS) {
      const raw = policyDraft[field.key];
      if (raw === undefined) continue;
      const value = Number(raw);
      if (
        !raw.trim() ||
        !Number.isSafeInteger(value) ||
        !Number.isSafeInteger(value * field.scale) ||
        value < field.min ||
        ('max' in field && value > field.max)
      ) {
        return {
          patch,
          error: `${field.label}: enter a whole number from ${field.min}${'max' in field ? ` to ${field.max}` : ''}.`,
        };
      }
      if (value * field.scale !== policy[field.key])
        patch[field.key] = value * field.scale;
    }
    const merged = { ...policy, ...patch };
    if (
      !(
        merged.database_target_bytes <= merged.database_warning_bytes &&
        merged.database_warning_bytes < merged.database_action_bytes &&
        merged.database_action_bytes < merged.database_critical_bytes
      )
    ) {
      return {
        patch,
        error:
          'Capacity levels must follow working target ≤ warning < action < critical.',
      };
    }
    return { patch, error: undefined };
  }, [policy, policyDraft]);

  const policyChanged = Object.keys(policyEdit.patch).length > 0;
  const discardPolicyEdits = () => {
    setPolicyDraft({});
    savePolicy.reset();
  };

  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      setSelectedRunId(params.get('run') || undefined);
      setSelectedActionId(params.get('action') || undefined);
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  const selectWork = (runId: string, actionId?: string) => {
    setSelectedRunId(runId);
    setSelectedActionId(actionId);
    const url = new URL(window.location.href);
    url.searchParams.set('run', runId);
    if (actionId) url.searchParams.set('action', actionId);
    else url.searchParams.delete('action');
    url.hash = '';
    window.history.replaceState(window.history.state, '', url);
    document
      .getElementById('cleanup-workflow')
      ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const sample = status.data?.latest_sample;
  const monthlyPolicy = useMonthlyReviewPolicy();
  const monthlyArchives = useMonthlyReviewArchives();
  const buildMonthlyReview = useBuildMonthlyReview();
  const verifyMonthlyReview = useVerifyMonthlyReview();
  const reviseMonthlyPolicy = useUpdateMonthlyReviewPolicy();
  const prepareHistorical = usePrepareHistoricalRetention();
  const executeHistorical = useExecuteHistoricalRetention();
  const maintenanceReport = useRetentionMaintenanceReport();

  const [monthlyPolicyReason, setMonthlyPolicyReason] = useState('');
  const [providerBytesMiB, setProviderBytesMiB] = useState('');
  const [physicalReclaimConfirmed, setPhysicalReclaimConfirmed] = useState(false);
  const [compactionCursor, setCompactionCursor] = useState<string>();
  const [historicalCursor, setHistoricalCursor] = useState<string>();

  const operatorContext = useMemo(
    () =>
      createRouteVisibleContext('/platform/retention', {
        subjects: [
          {
            type: 'retention_policy',
            id: policy?.id ?? 'current',
            label: 'Retention policy',
          },
        ],
      }),
    [policy?.id]
  );

  const lastCompletedMonth = useMemo(() => {
    const value = new Date();
    value.setMonth(value.getMonth() - 1);
    return value.toISOString().slice(0, 7);
  }, []);

  const forecastReady =
    (status.data?.forecast.sample_count ?? 0) >= 2 &&
    (status.data?.forecast.window_hours ?? 0) >= 1;

  const runwayCopy = useMemo(() => {
    const days = status.data?.forecast.runway_to_critical_days;
    if (
      sample &&
      sample.database_bytes > (policy?.database_critical_bytes ?? 480 * MIB)
    )
      return 'The critical line has already been crossed.';
    if (!forecastReady)
      return 'Growth needs at least two samples spanning one hour.';
    if (days == null)
      return 'No positive growth was measured in this sample window.';
    if (days < 0) return 'The critical line has already been crossed.';
    return `${days.toFixed(days < 10 ? 1 : 0)} days to the critical line at the measured growth rate.`;
  }, [
    forecastReady,
    policy?.database_critical_bytes,
    sample,
    status.data?.forecast.runway_to_critical_days,
  ]);

  const currentAction = actions.data?.items.find(
    (action) => action.id === selectedActionId
  );

  const exactReview = (action: RetentionAction) =>
    selectedActionId === action.id &&
    !selectedRun.isError &&
    !actions.isError &&
    !actions.isFetching &&
    !review.isFetching &&
    !review.isError &&
    review.data?.action_id === action.id &&
    review.data.run_id === selectedRunId &&
    review.data.manifest.manifest_hash === action.manifest_hash;

  const unexpiredReview = (action: RetentionAction) =>
    exactReview(action) &&
    Date.parse(review.data!.manifest.expires_at) > Date.now();

  const executionBlockers = (action: RetentionAction) => {
    const gate = action.action_class.includes('historical')
      ? CLEANUP_GATES[1]
      : CLEANUP_GATES[0];
    return [
      (!policy || !controls || status.isError) &&
        'Execution settings could not be confirmed. Refresh before continuing.',
      !exactReview(action) && 'Load the exact saved manifest before continuing.',
      !controls?.[gate.key] && `Enable “${gate.label}” in Execution settings.`,
      action.outcome === 'approved' &&
        !unexpiredReview(action) &&
        'A current, unexpired manifest is required. Prepare again if it has expired.',
      action.outcome === 'approved' &&
        !policy?.enabled &&
        'Enable Retention in Execution settings.',
      action.outcome === 'approved' &&
        policy?.mode !== 'assist' &&
        'Choose Assist in Execution settings.',
    ].filter(Boolean) as string[];
  };

  const executionAllowed = Boolean(
    policy?.enabled &&
      policy.mode === 'assist' &&
      !status.isError &&
      (controls?.canonical_compaction_enabled || controls?.historical_enabled)
  );

  let stage = sample ? 2 : 1;
  let stageTitle = sample
    ? 'Choose a cleanup to prepare'
    : 'Measure the database first';
  let stageCopy = sample
    ? 'Choose current-month duplicates or archived-month News below. Preparation saves exact rows for review.'
    : 'Run an observation to measure database pressure and preview cleanup candidates.';
  let nextHref = sample ? '#prepare-cleanup' : '#database-measurements';
  let nextLabel = sample ? 'Choose cleanup' : 'Go to observation';

  if (selectedRunId) {
    stage = 3;
    stageTitle = 'Choose a saved action to review';
    stageCopy =
      'Open the exact manifest in Selected cleanup to continue this saved run.';
    nextHref = '#saved-cleanup';
    nextLabel = 'Go to selected cleanup';
    if (
      selectedRun.isLoading ||
      actions.isLoading ||
      (selectedActionId && review.isLoading)
    ) {
      stageTitle = 'Loading selected cleanup';
      stageCopy = 'Checking saved action and manifest evidence.';
    } else if (
      selectedRun.isError ||
      actions.isError ||
      (selectedActionId && (review.isError || !currentAction || !review.data))
    ) {
      stageTitle = 'Saved work needs attention';
      stageCopy =
        'Saved evidence is unavailable. Approval and execution stay blocked; your selection is preserved.';
    } else if (!actions.data?.items.length) {
      stage = 2;
      stageTitle = selectedRun.data?.error
        ? 'Preparation needs attention'
        : 'Observation saved';
      stageCopy =
        selectedRun.data?.error ??
        'This run has no cleanup action. Prepare a cleanup plan to continue.';
      nextHref = '#prepare-cleanup';
      nextLabel = 'Choose cleanup';
    } else if (currentAction) {
      if (!isCleanup(currentAction)) {
        stageTitle = 'Saved evidence only';
        stageCopy =
          'This retired capability cannot execute. Prepare a supported News cleanup below.';
      } else if (needsVerification(currentAction)) {
        stage = 5;
        stageTitle =
          currentAction.outcome === 'verification_failed'
            ? 'Verification needs attention'
            : 'Cleanup applied · verification remains';
        stageCopy =
          'The cleanup already ran. Retry verification checks the original work without deleting the rows again.';
        nextLabel = 'Go to verification';
      } else if (currentAction.outcome === 'verification_passed') {
        stage = 5;
        stageTitle = 'Cleanup verified';
        stageCopy =
          'The saved cleanup and readback checks passed. Observe again to measure current capacity.';
        nextHref = '#database-measurements';
        nextLabel = 'Go to observation';
      } else if (
        ['expired', 'tool_failed', 'rejected', 'skipped'].includes(
          currentAction.outcome
        ) ||
        (exactReview(currentAction) && !unexpiredReview(currentAction))
      ) {
        stage = 2;
        stageTitle = 'A new cleanup plan is required';
        stageCopy =
          'This plan cannot execute. Review its saved evidence and prepare a new bounded plan.';
        nextHref = '#prepare-cleanup';
        nextLabel = 'Choose cleanup';
      } else if (['running', 'claimed'].includes(currentAction.outcome)) {
        stage = 4;
        stageTitle = 'Cleanup execution in progress';
        stageCopy =
          'CMS is processing this saved cleanup. Refresh to read its outcome before starting more work.';
        nextLabel = 'Go to selected cleanup';
      } else if (currentAction.outcome === 'approved') {
        stage = 4;
        stageTitle = executionBlockers(currentAction).length
          ? 'Approved · execution is blocked'
          : 'Approved · ready to execute';
        stageCopy = executionBlockers(currentAction).length
          ? 'Complete the listed requirements in Execution settings, then return to the approved cleanup.'
          : 'Execute the approved exact rows in Selected cleanup. CMS rechecks protections before applying changes.';
        nextHref = executionBlockers(currentAction).length
          ? '#execution-settings'
          : '#saved-cleanup';
        nextLabel = executionBlockers(currentAction).length
          ? 'Open execution settings'
          : 'Go to execution';
      } else {
        stageTitle = 'Review and approve the cleanup';
        stageCopy =
          'Inspect the rows to remove, retained rows, expiry and protection evidence. Approval saves your decision; execution is a separate step.';
      }
    }
  }

  if (run.isPending) {
    stage = 1;
    stageTitle = 'Observing the database';
    stageCopy =
      'Collecting fresh measurements. Your saved cleanup selection stays in place.';
  }
  if (prepareCompaction.isPending || prepareHistorical.isPending) {
    stage = 2;
    stageTitle = 'Preparing exact cleanup rows';
    stageCopy = 'Checking candidates and protections. No rows are being deleted.';
  }
  if (executeAction.isPending || executeHistorical.isPending) {
    stage = currentAction && needsVerification(currentAction) ? 5 : 4;
    stageTitle =
      stage === 5
        ? 'Verifying the original cleanup'
        : 'Executing approved cleanup';
    stageCopy =
      'Wait for CMS to return saved execution and verification evidence.';
  }

  // Gate readiness summary count for pulse strip
  const openGatesCount =
    (policy?.enabled ? 1 : 0) +
    (policy?.mode === 'assist' ? 1 : 0) +
    (controls?.canonical_compaction_enabled || controls?.historical_enabled
      ? 1
      : 0);

  // Live preview values for policy threshold mini-bar
  const previewTarget =
    (policyDraft.database_target_bytes !== undefined
      ? Number(policyDraft.database_target_bytes) * MIB
      : policy?.database_target_bytes) ?? 400 * MIB;
  const previewWarning =
    (policyDraft.database_warning_bytes !== undefined
      ? Number(policyDraft.database_warning_bytes) * MIB
      : policy?.database_warning_bytes) ?? 400 * MIB;
  const previewAction =
    (policyDraft.database_action_bytes !== undefined
      ? Number(policyDraft.database_action_bytes) * MIB
      : policy?.database_action_bytes) ?? 440 * MIB;
  const previewCritical =
    (policyDraft.database_critical_bytes !== undefined
      ? Number(policyDraft.database_critical_bytes) * MIB
      : policy?.database_critical_bytes) ?? 480 * MIB;

  if (!policy && status.isLoading) {
    return (
      <div className="mx-auto max-w-7xl space-y-5 p-4 md:p-8">
        <Skeleton className="h-10 w-64 rounded-lg" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
        <Skeleton className="h-44 rounded-xl" />
        <p className="text-sm text-muted-foreground">
          Loading Retention maintenance…
        </p>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      {/* Executive Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">Database custody</Badge>
            <Badge variant={executionAllowed ? 'warning' : 'secondary'}>
              {executionAllowed
                ? 'Reviewed cleanup enabled'
                : 'New cleanup execution disabled'}
            </Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Retention maintenance
          </h1>
          <p className="text-sm text-muted-foreground">
            Clean up eligible News rows through a reviewed plan. Follow the
            stages below; sources and protected interactions are preserved.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {operatorContext ? (
            <OperatorLaunchLink
              context={operatorContext}
              intent="investigate"
              variant="outline"
            >
              Explain custody
            </OperatorLaunchLink>
          ) : null}
          <Button
            variant="outline"
            onClick={() => {
              void status.refetch();
              void runs.refetch();
              if (selectedRunId) {
                void selectedRun.refetch();
                void actions.refetch();
              }
              if (selectedActionId) void review.refetch();
            }}
            disabled={
              status.isFetching || actions.isFetching || review.isFetching
            }
          >
            <RefreshCw
              className={`me-2 h-4 w-4 ${
                status.isFetching ? 'animate-spin' : ''
              }`}
            />
            Refresh
          </Button>
        </div>
      </header>

      {status.isError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Retention status could not be refreshed. Execution is blocked until
          saved settings can be confirmed.
        </div>
      ) : null}

      {/* 4-Card Operational Pulse Strip */}
      <section
        aria-label="Retention overview"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <a
          href="#database-measurements"
          className="flex items-center justify-between rounded-xl border border-border/80 bg-card px-4 py-3.5 shadow-sm transition-colors hover:border-border hover:bg-muted/30"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              Database size
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-semibold tabular-nums">
                {sample ? `${(sample.database_bytes / MIB).toFixed(0)} MiB` : '—'}
              </span>
            </div>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Database className="h-4 w-4" />
          </span>
        </a>

        <a
          href="#execution-settings"
          className="flex items-center justify-between rounded-xl border border-border/80 bg-card px-4 py-3.5 shadow-sm transition-colors hover:border-border hover:bg-muted/30"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              Execution gates
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-semibold tabular-nums">
                {openGatesCount} / 3
              </span>
              <span className="text-[11px] text-muted-foreground">
                {executionAllowed ? 'ready' : 'locked'}
              </span>
            </div>
          </div>
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              executionAllowed
                ? 'bg-amber-500/15 text-amber-500'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            {executionAllowed ? (
              <Unlock className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
          </span>
        </a>

        <a
          href="#prepare-cleanup"
          className="flex items-center justify-between rounded-xl border border-border/80 bg-card px-4 py-3.5 shadow-sm transition-colors hover:border-border hover:bg-muted/30"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              Candidate pool
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-semibold tabular-nums">
                {candidateRows === undefined
                  ? '—'
                  : candidateRows.toLocaleString('en-US')}
              </span>
              <span className="text-[11px] text-muted-foreground">rows</span>
            </div>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-500">
            <ArchiveRestore className="h-4 w-4" />
          </span>
        </a>

        <a
          href="#retention-history"
          className="flex items-center justify-between rounded-xl border border-border/80 bg-card px-4 py-3.5 shadow-sm transition-colors hover:border-border hover:bg-muted/30"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              Saved runs &amp; holds
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-semibold tabular-nums">
                {runs.data?.items.length ?? 0}
              </span>
              <span className="text-[11px] text-muted-foreground">
                runs · {holds.data?.items.length ?? 0} holds
              </span>
            </div>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
            <History className="h-4 w-4" />
          </span>
        </a>
      </section>

      {/* Hero Guided 5-Stage Pipeline */}
      <Card
        id="cleanup-workflow"
        className="scroll-mt-6 border-border/80 shadow-sm"
        aria-label="Cleanup workflow"
      >
        <CardHeader className="border-b border-border/50 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                CURRENT STAGE · {stage} OF 5
              </p>
              <CardTitle className="mt-1 text-xl font-semibold" aria-live="polite">
                {stageTitle}
              </CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button render={<a href={nextHref}>{nextLabel}</a>} />
              <Button
                variant="outline"
                render={<a href="#execution-settings">Execution settings</a>}
              />
              <Button
                variant="ghost"
                render={<a href="#retention-history">Resume saved work</a>}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          <ol className="grid gap-2.5 sm:grid-cols-5" aria-label="Cleanup stages">
            {CLEANUP_STEPS.map((step, index) => {
              const stepNum = index + 1;
              const active = stage === stepNum;
              const done = stepNum < stage;
              return (
                <li key={step.label}>
                  <a
                    href={step.href}
                    aria-current={active ? 'step' : undefined}
                    className={`flex h-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition-colors sm:text-sm ${
                      active
                        ? 'border-primary/60 bg-primary/10 font-semibold text-foreground shadow-sm'
                        : done
                          ? 'border-emerald-500/25 bg-emerald-500/5 text-foreground/90 hover:border-emerald-500/40'
                          : 'border-border/70 bg-background/40 text-muted-foreground hover:border-border hover:text-foreground'
                    }`}
                  >
                    <StepperStatusBadge
                      stepNumber={stepNum}
                      currentStage={stage}
                    />
                    <span className="truncate">{step.label}</span>
                  </a>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/20 px-4 py-3">
            <div className="space-y-1">
              <p className="text-sm text-foreground/90">{stageCopy}</p>
              {currentAction && isCleanup(currentAction) ? (
                <p className="text-xs font-medium text-primary">
                  {cleanupLabel(currentAction)} · {currentAction.target_count}{' '}
                  rows · {formatRetentionBytes(currentAction.estimated_bytes)}
                </p>
              ) : null}
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground">
            Cleanup removes reviewed rows. Physical storage reclamation and
            other database repairs require separate operator maintenance.
          </p>
        </CardContent>
      </Card>

      {/* Main 2-Column Operational Cockpit */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* ==================== LEFT PRIMARY ACTION COLUMN ==================== */}
        <div className="space-y-6">
          {/* Active Selected Cleanup Workspace (Compact when empty, expanded when active) */}
          <Card
            id="saved-cleanup"
            className={`scroll-mt-6 shadow-sm ${
              selectedRunId
                ? 'border-primary/40 bg-card'
                : 'border-border/70 bg-card/70'
            }`}
          >
            <CardHeader
              className={
                selectedRunId ? 'border-b border-border/50 pb-4' : 'pb-3'
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <Database className="h-4 w-4 text-primary" />
                  Selected cleanup · review, execute &amp; verify
                </CardTitle>
                {selectedRunId && (
                  <Badge variant="outline" className="font-mono text-[11px]">
                    <bdi dir="ltr">{selectedRunId.slice(0, 8)}</bdi>
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className={selectedRunId ? 'space-y-4 pt-5' : 'pt-0'}>
              {!selectedRunId ? (
                <p className="text-xs text-muted-foreground">
                  No cleanup selected. Prepare a plan below or resume a saved
                  run.
                </p>
              ) : (
                <details className="group text-xs text-muted-foreground">
                  <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
                    <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                    Saved run details
                  </summary>
                  <p className="mt-2 break-all rounded-md bg-muted/40 p-2.5 font-mono text-[11px]">
                    Run <bdi dir="ltr">{selectedRunId}</bdi> ·{' '}
                    {selectedRun.data?.status ?? 'loading'}. Cleanup status is
                    shown on its action below.
                  </p>
                </details>
              )}

              {selectedRun.isError || actions.isError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  Saved work could not be loaded. Selection is preserved.
                </p>
              ) : null}

              {(actions.data?.items ?? []).map((action) => {
                const manual = isCleanup(action);
                const blockers = executionBlockers(action);
                return (
                  <div
                    key={action.id}
                    className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-foreground">
                          {manual ? cleanupLabel(action) : action.action_class}
                        </p>
                        <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                          {action.target_count} rows{' '}
                          {needsVerification(action) ||
                          action.outcome === 'verification_passed'
                            ? 'removed'
                            : 'to remove'}{' '}
                          · {formatRetentionBytes(action.estimated_bytes)}
                        </p>
                      </div>
                      <Badge
                        variant={
                          action.outcome === 'verification_passed'
                            ? 'success'
                            : action.outcome === 'verification_failed'
                              ? 'warning'
                              : action.outcome === 'tool_failed'
                                ? 'destructive'
                                : 'secondary'
                        }
                      >
                        {actionStatus[action.outcome] ??
                          action.outcome.replaceAll('_', ' ')}
                      </Badge>
                    </div>

                    {manual && selectedActionId !== action.id ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => selectWork(selectedRunId!, action.id)}
                      >
                        Review cleanup plan
                      </Button>
                    ) : !manual ? (
                      <p className="text-xs text-muted-foreground">
                        Retired capability · saved evidence only
                      </p>
                    ) : null}

                    {review.data &&
                    selectedActionId === action.id &&
                    review.data.action_id === action.id &&
                    review.data.run_id === selectedRunId ? (
                      <FrozenManifest
                        key={review.data.action_id}
                        review={review.data}
                      />
                    ) : null}

                    {manual && action.outcome === 'approval_required' ? (
                      <div className="space-y-2.5 rounded-lg border border-border/60 bg-muted/20 p-3">
                        <p className="text-xs text-muted-foreground">
                          {!exactReview(action)
                            ? 'Review the exact saved rows to unlock approval.'
                            : !unexpiredReview(action)
                              ? 'This manifest expired. Prepare a new plan before approval.'
                              : 'Approval records your decision. Execute separately after enabling the matching cleanup control.'}
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={
                            !unexpiredReview(action) || approveAction.isPending
                          }
                          onClick={() => approveAction.mutate(action.id)}
                        >
                          Approve cleanup plan
                        </Button>
                      </div>
                    ) : null}

                    {manual &&
                    (action.outcome === 'approved' ||
                      needsVerification(action)) ? (
                      <div className="space-y-3">
                        {blockers.length ? (
                          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3.5">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                              <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                              {needsVerification(action)
                                ? 'Verification requirements'
                                : 'Before execution'}
                            </p>
                            <ul className="mt-2 list-disc space-y-1 ps-5 text-xs text-muted-foreground">
                              {blockers.map((blocker) => (
                                <li key={blocker}>{blocker}</li>
                              ))}
                            </ul>
                            <a
                              className="mt-2.5 inline-block text-xs font-medium text-primary underline underline-offset-4"
                              href="#execution-settings"
                            >
                              Open execution settings
                            </a>
                          </div>
                        ) : null}
                        <Button
                          size="sm"
                          variant={
                            action.outcome === 'approved'
                              ? 'destructive'
                              : 'outline'
                          }
                          disabled={
                            blockers.length > 0 ||
                            savingExecution ||
                            executeAction.isPending ||
                            executeHistorical.isPending
                          }
                          onClick={() => {
                            if (
                              action.outcome !== 'approved' ||
                              window.confirm(
                                'Execute the approved exact News manifest after revalidation?'
                              )
                            ) {
                              if (action.action_class.includes('historical'))
                                executeHistorical.mutate(action.id);
                              else executeAction.mutate(action.id);
                            }
                          }}
                        >
                          {executeAction.isPending ||
                          executeHistorical.isPending
                            ? 'Working…'
                            : action.outcome === 'approved'
                              ? 'Execute approved cleanup'
                              : 'Retry verification'}
                        </Button>
                      </div>
                    ) : null}

                    {needsVerification(action) ? (
                      <p className="text-xs text-muted-foreground">
                        Cleanup committed; verification remains. Retry checks
                        the original work.
                      </p>
                    ) : null}

                    {typeof action.verification?.error === 'string' ? (
                      <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        Last check: {action.verification.error}
                      </p>
                    ) : null}

                    {typeof action.verification?.error === 'string' &&
                    action.verification.error.includes('feed integrity') ? (
                      <Link
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-4"
                        href="/platform/feed-integrity"
                      >
                        Inspect Feed Integrity
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    ) : null}

                    {action.outcome === 'verification_failed' &&
                    action.verification ? (
                      <details className="group/ver text-xs text-muted-foreground">
                        <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
                          <ChevronDown className="h-3 w-3 transition-transform group-open/ver:rotate-180" />
                          Verification evidence
                        </summary>
                        <pre className="mt-2 max-h-52 overflow-auto rounded-md bg-muted/40 p-2.5 text-[11px]">
                          {JSON.stringify(action.verification, null, 2)}
                        </pre>
                      </details>
                    ) : null}
                  </div>
                );
              })}

              {selectedActionId &&
              (review.isError || (!review.isLoading && !review.data)) ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
                >
                  Exact manifest is unavailable; approval and execution are
                  blocked.
                </p>
              ) : null}

              {approveAction.isError ||
              executeAction.isError ||
              executeHistorical.isError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
                >
                  {approveAction.error?.message ??
                    executeAction.error?.message ??
                    executeHistorical.error?.message}
                </p>
              ) : null}

              {selectedRunId &&
              !actions.isLoading &&
              !actions.data?.items?.length ? (
                <p className="text-xs text-muted-foreground">
                  No actions in this saved run.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {/* STEP 1: DATABASE OBSERVATION */}
          <Card
            id="database-measurements"
            className="scroll-mt-6 overflow-hidden border-border/80 shadow-sm"
          >
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
              <div>
                <CardTitle className="text-base font-semibold">
                  1. Database observation
                </CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Measure allocated PostgreSQL space, storage composition, and
                  daily growth runway.
                </p>
              </div>
              <Button onClick={() => run.mutate()} disabled={run.isPending}>
                <Play className="me-2 h-4 w-4" />
                {run.isPending ? 'Observing…' : 'Run observation'}
              </Button>
            </CardHeader>

            {run.isError ? (
              <p
                role="alert"
                className="mx-6 mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
              >
                Observation failed: {run.error.message}
              </p>
            ) : null}

            <div className="grid lg:grid-cols-[0.72fr_1.28fr]">
              <div className="border-b border-border/60 bg-muted/15 p-5 lg:border-b-0 lg:border-e">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Allocated database
                  </p>
                  <Badge variant={verdictTone(status.data?.capacity_verdict)}>
                    {status.data?.capacity_verdict ?? 'inconclusive'}
                  </Badge>
                </div>
                <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums">
                  {sample ? (sample.database_bytes / MIB).toFixed(0) : '—'}
                  <span className="ms-1.5 text-sm font-medium tracking-normal text-muted-foreground">
                    MiB
                  </span>
                </p>
                <p className="mt-2.5 text-xs leading-relaxed text-foreground/90">
                  {runwayCopy}
                </p>
                <div className="mt-3 space-y-1 border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
                  <p>Maintenance: {status.data?.verdict ?? 'inconclusive'}</p>
                  <p>
                    Last measured{' '}
                    <bdi dir="ltr">
                      {sample?.measured_at
                        ? new Date(sample.measured_at).toLocaleString()
                        : 'never'}
                    </bdi>
                  </p>
                  <p>
                    Historical signal:{' '}
                    {String(status.data?.historical?.old_news_rows ?? 0)} old
                    News rows ·{' '}
                    {String(status.data?.historical?.finalized_archives ?? 0)}{' '}
                    finalized archives
                  </p>
                </div>
              </div>

              <div className="space-y-5 p-5">
                <CapacityPressureRail
                  current={sample?.database_bytes ?? 0}
                  target={policy?.database_target_bytes ?? 400 * MIB}
                  warning={policy?.database_warning_bytes}
                  action={policy?.database_action_bytes ?? 440 * MIB}
                  critical={policy?.database_critical_bytes ?? 480 * MIB}
                />

                <StorageAnatomyBar sample={sample} />

                <div className="grid grid-cols-2 gap-3 border-t border-border/50 pt-4 sm:grid-cols-4">
                  <Metric
                    label="Indexes"
                    value={formatRetentionBytes(sample?.index_bytes)}
                  />
                  <Metric
                    label="TOAST"
                    value={formatRetentionBytes(sample?.toast_bytes)}
                  />
                  <Metric
                    label="Reusable estimate"
                    value={formatRetentionBytes(sample?.reusable_bytes)}
                  />
                  <Metric
                    label="Growth / day"
                    value={formatRetentionBytes(
                      forecastReady
                        ? status.data?.forecast.growth_bytes_per_day
                        : undefined
                    )}
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* STEP 2: PREPARE CLEANUP PLANS (SIDE-BY-SIDE) */}
          <div id="prepare-cleanup" className="scroll-mt-6 grid gap-5 lg:grid-cols-2">
            {/* Current-Month Compaction Card */}
            <Card className="flex flex-col border-border/80 shadow-sm">
              <CardHeader className="border-b border-border/50 pb-4">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <ArchiveRestore className="h-4 w-4 text-primary" />
                  2. Prepare current-month cleanup
                </CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  Freeze duplicate dormant News rows from the active month for
                  bounded review.
                </p>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between space-y-4 pt-5">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Metric
                      label="Dormant stories"
                      value={
                        previewUnavailable ||
                        status.data?.preview.eligible_stories === undefined
                          ? 'Unavailable'
                          : String(status.data.preview.eligible_stories)
                      }
                    />
                    <Metric
                      label="Inspected rows"
                      value={
                        candidateRows === undefined
                          ? 'Unavailable'
                          : String(candidateRows)
                      }
                    />
                    <Metric
                      label="Inspected bytes"
                      value={
                        previewUnavailable
                          ? 'Unavailable'
                          : formatRetentionBytes(
                              status.data?.preview.estimated_bytes
                            )
                      }
                    />
                    <Metric
                      label="Protection"
                      value="Checked during preparation"
                    />
                  </div>

                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      <strong className="font-medium text-foreground">
                        Human-approved &amp; bounded:
                      </strong>{' '}
                      preparing freezes exact rows without deleting anything.
                      Execution revalidates protections and invalidates News
                      snapshots.
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <Button
                    className="w-full"
                    variant="outline"
                    disabled={prepareCompaction.isPending || !candidateRows}
                    onClick={() =>
                      prepareCompaction.mutate(compactionCursor, {
                        onSuccess: (manifest) => {
                          setCompactionCursor(
                            manifest.evidence?.has_more
                              ? manifest.evidence.next_cursor
                              : undefined
                          );
                          selectWork(manifest.run_id, manifest.action_id);
                        },
                      })
                    }
                  >
                    <ArchiveRestore className="me-2 h-4 w-4" />
                    {prepareCompaction.isPending
                      ? 'Preparing…'
                      : compactionCursor
                        ? 'Continue bounded scan'
                        : 'Prepare current-month plan'}
                  </Button>
                  {candidateRows === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No current-month candidates were found. Run a new
                      observation to refresh the preview.
                    </p>
                  ) : null}
                  {prepareCompaction.isError ? (
                    <p role="alert" className="text-xs text-destructive">
                      Plan preparation failed: {prepareCompaction.error.message}
                    </p>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            {/* Archived-Month Historical Cleanup Card */}
            <Card className="flex flex-col border-border/80 shadow-sm">
              <CardHeader className="border-b border-border/50 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base font-semibold">
                    <Database className="h-4 w-4 text-primary" />
                    2. Prepare archived-month cleanup
                  </CardTitle>
                  <Badge
                    variant={
                      status.data?.historical?.finalized_archives === 0
                        ? 'warning'
                        : 'secondary'
                    }
                  >
                    {String(status.data?.historical?.finalized_archives ?? 0)}{' '}
                    archives
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Retire old News rows only after their month has a verified
                  immutable archive.
                </p>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between space-y-4 pt-5">
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Sources, archive leads, likes, bookmarks, comments, active
                    holds, and recent telemetry are excluded. Each execution
                    writes a verified short-lived recovery artifact and runs
                    deep feed checks.
                  </p>

                  {status.data?.historical?.finalized_archives === 0 ? (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">
                      No finalized monthly archive yet.{' '}
                      <a
                        className="font-medium text-primary underline underline-offset-4"
                        href="#monthly-archive"
                      >
                        Build and verify Month in Review
                      </a>{' '}
                      before preparing archived-month cleanup.
                    </div>
                  ) : null}

                  <details className="group rounded-lg border border-border/60 bg-muted/15 p-3 text-xs">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground">
                      <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                      Advanced provider readiness
                    </summary>
                    <div className="mt-3 space-y-3">
                      <div className="grid gap-3">
                        <label className="space-y-1 text-xs text-muted-foreground">
                          <span className="block font-medium text-foreground">
                            Authoritative provider allocation (MiB)
                          </span>
                          <Input
                            inputMode="numeric"
                            type="number"
                            min="0"
                            value={providerBytesMiB}
                            onChange={(event) =>
                              setProviderBytesMiB(event.target.value)
                            }
                            placeholder="Required for downgrade proof"
                          />
                        </label>
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Switch
                            checked={physicalReclaimConfirmed}
                            onCheckedChange={setPhysicalReclaimConfirmed}
                          />
                          Operator physical reclaim/readback completed
                        </label>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          maintenanceReport.mutate({
                            provider_bytes: providerBytesMiB
                              ? Number(providerBytesMiB) * MIB
                              : undefined,
                            provider_source: providerBytesMiB
                              ? 'operator_readback'
                              : undefined,
                            physical_reclaim_confirmed: physicalReclaimConfirmed,
                          })
                        }
                        disabled={maintenanceReport.isPending}
                      >
                        <Gauge className="me-2 h-3.5 w-3.5" />
                        Measure downgrade readiness
                      </Button>
                      {maintenanceReport.data ? (
                        <div className="rounded-lg border bg-background/70 p-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-foreground">
                              Latest readiness proof
                            </span>
                            <Badge
                              variant={
                                maintenanceReport.data.state ===
                                'free_downgrade_ready'
                                  ? 'success'
                                  : 'warning'
                              }
                            >
                              {maintenanceReport.data.state.replaceAll('_', ' ')}
                            </Badge>
                          </div>
                          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
                            PostgreSQL{' '}
                            {formatRetentionBytes(
                              maintenanceReport.data.database_bytes
                            )}{' '}
                            · provider{' '}
                            {formatRetentionBytes(
                              maintenanceReport.data.provider_bytes
                            )}{' '}
                            · target{' '}
                            {formatRetentionBytes(
                              maintenanceReport.data.target_bytes
                            )}{' '}
                            · sparse values{' '}
                            {maintenanceReport.data.sparse_use_count}
                          </p>
                        </div>
                      ) : null}
                      <p className="text-[11px] text-muted-foreground">
                        Physical HNSW/TOAST reclaim remains an operator action;
                        this report records measured size and confirms zero
                        sparse-vector use before a Free downgrade.
                      </p>
                    </div>
                  </details>
                </div>

                <div className="space-y-2 pt-1">
                  <Button
                    className="w-full"
                    variant="outline"
                    onClick={() =>
                      prepareHistorical.mutate(historicalCursor, {
                        onSuccess: (manifest) => {
                          setHistoricalCursor(
                            manifest.evidence?.has_more
                              ? manifest.evidence.next_cursor
                              : undefined
                          );
                          selectWork(manifest.run_id, manifest.action_id);
                        },
                      })
                    }
                    disabled={
                      prepareHistorical.isPending ||
                      status.data?.historical?.finalized_archives === 0
                    }
                  >
                    <ArchiveRestore className="me-2 h-4 w-4" />
                    {prepareHistorical.isPending
                      ? 'Preparing…'
                      : historicalCursor
                        ? 'Continue historical scan'
                        : 'Prepare archived-month plan'}
                  </Button>
                  {prepareHistorical.isError ? (
                    <p role="alert" className="text-xs text-destructive">
                      Plan preparation failed: {prepareHistorical.error.message}
                    </p>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* STEP 4: EXECUTION SETTINGS */}
          <Card
            id="execution-settings"
            className="scroll-mt-6 border-border/80 shadow-sm"
          >
            <CardHeader className="border-b border-border/50 pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold">
                <SlidersHorizontal className="h-4 w-4 text-primary" />
                4. Execution settings
              </CardTitle>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                To execute a new cleanup, enable Retention, choose Assist, and
                allow its cleanup type. Saving settings never runs a cleanup.
              </p>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              {/* Live 4-Gate Status Matrix */}
              <ExecutionGateMatrix policy={policy} controls={controls} />

              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveExecutionSettings();
                }}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/50 p-3.5 text-sm">
                    <span>
                      <span className="block font-medium text-foreground">
                        Retention enabled
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        Scheduled observations every{' '}
                        {policy?.schedule_interval_minutes ?? 360} minutes.
                      </span>
                    </span>
                    <Switch
                      aria-label="Retention enabled"
                      checked={enabledDraft ?? policy?.enabled ?? false}
                      disabled={!policy || savingExecution}
                      onCheckedChange={setEnabledDraft}
                    />
                  </label>

                  <label className="block rounded-lg border border-border/70 bg-background/50 p-3.5 text-sm">
                    <span className="mb-1.5 block font-medium text-foreground">
                      Operating mode
                    </span>
                    <select
                      className={selectClass}
                      value={selectedMode}
                      disabled={!policy || savingExecution}
                      onChange={(event) =>
                        setMode(event.target.value as 'observe' | 'assist')
                      }
                    >
                      <option value="observe">Observe</option>
                      <option value="assist">Assist</option>
                    </select>
                    <span className="mt-1.5 block text-xs text-muted-foreground">
                      Observe measures only. Assist permits reviewed manual
                      cleanup.
                    </span>
                  </label>

                  {CLEANUP_GATES.map(({ key, label }) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/50 p-3.5 text-sm"
                    >
                      <span>
                        <span className="block font-medium text-foreground">
                          {label}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          Saved: {controls?.[key] ? 'allowed' : 'disabled'}
                        </span>
                      </span>
                      <Switch
                        aria-label={label}
                        checked={gateDraft[key] ?? controls?.[key] ?? false}
                        disabled={!controls || savingExecution}
                        onCheckedChange={(value) =>
                          setGateDraft((draft) => ({ ...draft, [key]: value }))
                        }
                      />
                    </label>
                  ))}
                </div>

                {policy?.mode === 'safe_auto' ? (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 text-xs text-muted-foreground">
                    Saved Safe Auto policy is inactive. Observations use Observe
                    mode; choose Assist explicitly for manual cleanup.
                  </p>
                ) : null}

                <label className="block space-y-1.5 text-sm">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      Reason for execution settings
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-[11px] tabular-nums text-muted-foreground"
                    >
                      {executionReason.trim().length} / 10 min chars
                    </span>
                  </span>
                  <Input
                    value={executionReason}
                    disabled={savingExecution}
                    onChange={(event) => setExecutionReason(event.target.value)}
                    placeholder="Explain the change (at least 10 characters)"
                  />
                </label>

                <p className="text-xs text-muted-foreground">
                  An administrator must save these controls with an audit
                  reason. Verification retries need the matching cleanup type
                  allowed; they do not require Assist or a new approval.
                </p>

                {saveControls.isError || saveExecutionPolicy.isError ? (
                  <p
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
                  >
                    Execution settings were not fully saved:{' '}
                    {(saveControls.error ?? saveExecutionPolicy.error)?.message}.
                    Each setting is persisted separately; readiness reflects
                    saved settings. Your draft is retained.
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="submit"
                    disabled={
                      !policy ||
                      !controls ||
                      status.isError ||
                      !executionChanged ||
                      executionReason.trim().length < 10 ||
                      savingExecution
                    }
                  >
                    {savingExecution ? 'Saving…' : 'Save execution settings'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={
                      savingExecution ||
                      (!executionChanged &&
                        !executionReason &&
                        mode === undefined &&
                        enabledDraft === undefined &&
                        !Object.keys(gateDraft).length)
                    }
                    onClick={discardExecutionEdits}
                  >
                    Discard execution edits
                  </Button>
                  <Button
                    variant="outline"
                    render={<a href="#saved-cleanup">Return to selected cleanup</a>}
                  />
                </div>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-4 text-xs text-muted-foreground">
                <span>
                  Scheduled observations:{' '}
                  <strong className="font-medium text-foreground">
                    {policy?.enabled
                      ? status.data?.paused
                        ? 'paused'
                        : 'enabled'
                      : 'disabled'}
                  </strong>
                  .
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => pause.mutate(120)}
                    disabled={pause.isPending}
                  >
                    <Pause className="me-1.5 h-3.5 w-3.5" />
                    Pause observations 2 hours
                  </Button>
                  <Link
                    className="font-medium text-primary underline underline-offset-4"
                    href="/platform/recovery"
                  >
                    Content recovery / Pods Reset
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* SAVED RUNS TIMELINE */}
          <Card
            id="retention-history"
            className="scroll-mt-6 border-border/80 shadow-sm"
          >
            <CardHeader className="border-b border-border/50 pb-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <Clock3 className="h-4 w-4 text-primary" />
                  Saved runs
                </CardTitle>
                <Badge variant="outline" className="tabular-nums">
                  {runs.data?.items.length ?? 0} total
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {runs.data?.items?.length ? (
                <ul className="divide-y divide-border/60">
                  {runs.data.items.map((item) => {
                    const isSelected = selectedRunId === item.id;
                    return (
                      <li
                        key={item.id}
                        className={`flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm first:pt-0 last:pb-0 ${
                          isSelected ? 'rounded-lg bg-primary/5 px-3 -mx-3' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">
                            {String(
                              item.after_evidence?.operation ?? 'Observation'
                            )}{' '}
                            · {item.trigger} · policy v{item.policy_version}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <bdi dir="ltr">
                              {new Date(item.started_at).toLocaleString()}
                            </bdi>
                          </p>
                          {item.error ? (
                            <p className="mt-1 text-xs text-destructive">
                              {item.error}
                            </p>
                          ) : null}
                        </div>
                        <span className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant={isSelected ? 'default' : 'outline'}
                            onClick={() => selectWork(item.id)}
                          >
                            Open run
                          </Button>
                          <Badge variant={verdictTone(item.verdict)}>
                            {item.verdict}
                          </Badge>
                          {retentionOperatorContext(
                            'retention_run',
                            item.id,
                            'Retention run'
                          ) && (
                            <OperatorLaunchLink
                              context={
                                retentionOperatorContext(
                                  'retention_run',
                                  item.id,
                                  'Retention run'
                                )!
                              }
                              intent="explain"
                              size="sm"
                              variant="outline"
                            >
                              Explain
                            </OperatorLaunchLink>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="rounded-lg border border-dashed bg-muted/20 py-6 text-center text-xs text-muted-foreground">
                  Run the first observation to establish a baseline.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ==================== RIGHT GOVERNANCE SIDEBAR ==================== */}
        <aside className="space-y-5 xl:sticky xl:top-6">
          {/* Policy Thresholds & Limits */}
          <Card className="border-border/80 shadow-sm">
            <CardHeader className="border-b border-border/50 pb-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <Gauge className="h-4 w-4 text-primary" />
                  Policy in force
                </CardTitle>
                <Badge variant="outline" className="tabular-nums">
                  v{policy?.policy_version ?? '—'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              <PolicyThresholdMiniBar
                target={previewTarget}
                warning={previewWarning}
                action={previewAction}
                critical={previewCritical}
              />

              <form
                className="space-y-4"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  if (
                    policy &&
                    policyChanged &&
                    !policyEdit.error &&
                    !savingExecution
                  )
                    savePolicy.mutate(policyEdit.patch, {
                      onSuccess: discardPolicyEdits,
                    });
                }}
              >
                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Capacity thresholds
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {CAPACITY_SETTINGS.map((field) => (
                      <label key={field.key} className="block text-xs">
                        <span className="mb-1 block font-medium text-foreground">
                          {field.label}
                        </span>
                        <Input
                          type="number"
                          min={field.min}
                          step={1}
                          disabled={!policy || savingExecution}
                          value={
                            policyDraft[field.key] ??
                            (policy ? String(policy[field.key] / field.scale) : '')
                          }
                          aria-invalid={Boolean(policyEdit.error)}
                          aria-describedby="retention-settings-help"
                          onChange={(event) =>
                            setPolicyDraft((draft) => ({
                              ...draft,
                              [field.key]: event.target.value,
                            }))
                          }
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-border/50 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Schedule &amp; batch caps
                  </p>
                  <div className="space-y-2.5">
                    {LIMIT_SETTINGS.map((field) => (
                      <label key={field.key} className="block text-xs">
                        <span className="mb-1 block font-medium text-foreground">
                          {field.label}
                        </span>
                        <Input
                          type="number"
                          min={field.min}
                          max={'max' in field ? field.max : undefined}
                          step={1}
                          disabled={!policy || savingExecution}
                          value={
                            policyDraft[field.key] ??
                            (policy ? String(policy[field.key] / field.scale) : '')
                          }
                          aria-invalid={Boolean(policyEdit.error)}
                          aria-describedby="retention-settings-help"
                          onChange={(event) =>
                            setPolicyDraft((draft) => ({
                              ...draft,
                              [field.key]: event.target.value,
                            }))
                          }
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <p
                  id="retention-settings-help"
                  className="text-[11px] leading-relaxed text-muted-foreground"
                >
                  Capacity levels use allocated PostgreSQL size. Cleanup limits
                  bound each reviewed manifest and are rechecked before
                  execution.
                </p>

                {policyEdit.error ? (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {policyEdit.error}
                  </p>
                ) : null}
                {savePolicy.isError ? (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    Policy was not saved: {savePolicy.error.message}
                  </p>
                ) : null}

                <div className="flex gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    className="flex-1"
                    variant="outline"
                    disabled={
                      !policy ||
                      !policyChanged ||
                      Boolean(policyEdit.error) ||
                      savingExecution
                    }
                  >
                    {savePolicy.isPending ? 'Saving…' : 'Save policy'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={
                      savePolicy.isPending || !Object.keys(policyDraft).length
                    }
                    onClick={discardPolicyEdits}
                  >
                    Discard
                  </Button>
                </div>
              </form>

              <CustodyGuaranteesStrip
                fullFidelityDays={status.data?.guarantees.full_fidelity_days ?? 7}
                historyDays={status.data?.guarantees.history_retention_days ?? 90}
                timezone={policy?.news_timezone ?? 'Asia/Riyadh'}
              />
            </CardContent>
          </Card>

          {/* Month in Review Archive & Policy Revision */}
          <Card
            id="monthly-archive"
            className="scroll-mt-6 border-border/80 shadow-sm"
          >
            <CardHeader className="border-b border-border/50 pb-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <ArchiveRestore className="h-4 w-4 text-primary" />
                  Month in Review
                </CardTitle>
                <Badge variant="outline" className="tabular-nums">
                  v{monthlyPolicy.data?.version ?? '—'}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Immutable archive required before closed-month cleanup. Never
                alters the live feed.
              </p>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-md bg-muted/40 p-2.5">
                  <p className="text-muted-foreground">Selection formula</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    60% importance · 40% engagement
                  </p>
                </div>
                <div className="rounded-md bg-muted/40 p-2.5">
                  <p className="text-muted-foreground">Diversity caps</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    30% category · 20% source
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => buildMonthlyReview.mutate(lastCompletedMonth)}
                  disabled={buildMonthlyReview.isPending}
                >
                  <ArchiveRestore className="me-1.5 h-3.5 w-3.5" />
                  Build {lastCompletedMonth} revision
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => verifyMonthlyReview.mutate(lastCompletedMonth)}
                  disabled={verifyMonthlyReview.isPending}
                >
                  Verify &amp; publish
                </Button>
              </div>

              <div className="space-y-2 border-t border-border/50 pt-3">
                {(monthlyArchives.data?.items ?? []).slice(0, 4).map((archive) => (
                  <div
                    key={archive.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-medium text-foreground">
                      {new Date(archive.month_start).toLocaleDateString(
                        undefined,
                        { month: 'long', year: 'numeric' }
                      )}
                    </span>
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      r{archive.revision} · {archive.selected_count} stories
                      {archive.limited_coverage ? ' · limited coverage' : ''}
                      {retentionOperatorContext(
                        'retention_month',
                        archive.id,
                        'Month in Review'
                      ) && (
                        <OperatorLaunchLink
                          context={
                            retentionOperatorContext(
                              'retention_month',
                              archive.id,
                              'Month in Review'
                            )!
                          }
                          intent="explain"
                          size="sm"
                          variant="outline"
                        >
                          Explain
                        </OperatorLaunchLink>
                      )}
                    </span>
                  </div>
                ))}
                {monthlyArchives.data?.items?.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No verified monthly archive yet.
                  </p>
                )}
              </div>

              <div className="space-y-2 border-t border-border/50 pt-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  New archive policy revision
                </p>
                <div className="flex gap-2">
                  <Input
                    className="h-8 text-xs"
                    value={monthlyPolicyReason}
                    onChange={(event) =>
                      setMonthlyPolicyReason(event.target.value)
                    }
                    placeholder="Reason for new revision"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      !monthlyPolicy.data ||
                      !monthlyPolicyReason.trim() ||
                      reviseMonthlyPolicy.isPending
                    }
                    onClick={() =>
                      reviseMonthlyPolicy.mutate({
                        config: monthlyPolicy.data!.config,
                        reason: monthlyPolicyReason.trim(),
                      })
                    }
                  >
                    Create revision
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Active Retention Holds + Related Media Maintenance */}
          <Card className="border-border/80 shadow-sm">
            <CardHeader className="border-b border-border/50 pb-3.5">
              <CardTitle className="text-sm font-semibold">
                Holds &amp; related maintenance
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4 text-xs">
              <div className="space-y-2">
                <p className="text-muted-foreground">
                  {holds.data?.items.length ?? 0} active retention holds are
                  protecting content, stories, or months.
                </p>
                {(holds.data?.items ?? []).slice(0, 4).map((hold) => (
                  <div
                    key={hold.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-background/50 px-3 py-2"
                  >
                    <span className="font-medium capitalize text-foreground">
                      {hold.hold_class} · {hold.target_type}
                    </span>
                    {retentionOperatorContext(
                      'retention_hold',
                      hold.id,
                      'Retention hold'
                    ) && (
                      <OperatorLaunchLink
                        context={
                          retentionOperatorContext(
                            'retention_hold',
                            hold.id,
                            'Retention hold'
                          )!
                        }
                        intent="explain"
                        size="sm"
                        variant="outline"
                      >
                        Explain hold
                      </OperatorLaunchLink>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-border/50 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Native media maintenance
                </p>
                <div className="flex flex-wrap gap-3 text-sm">
                  <Link
                    className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4"
                    href="/platform/storage"
                  >
                    Storage
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                  <Link
                    className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4"
                    href="/platform/media/circulation"
                  >
                    Media Circulation
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              <details className="group border-t border-border/50 pt-3">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-muted-foreground hover:text-foreground">
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                  Advanced allocation advice
                </summary>
                <div className="mt-3 space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                  <p className="font-semibold text-foreground">
                    Heavy-News satellite evaluation
                  </p>
                  <p className="text-muted-foreground">
                    Operator recommendation only. Retention never creates
                    partitions or rewrites tables.
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span>Monthly cycles</span>
                    <Badge
                      variant={
                        status.data?.satellite_evaluation?.state === 'evaluated'
                          ? 'success'
                          : 'warning'
                      }
                    >
                      {status.data?.satellite_evaluation?.completed_cycles ?? 0}{' '}
                      / {status.data?.satellite_evaluation?.required_cycles ?? 2}
                    </Badge>
                  </div>
                  <p className="font-medium capitalize text-foreground">
                    {status.data?.satellite_evaluation?.recommendation?.replaceAll(
                      '_',
                      ' '
                    ) ?? 'waiting for measurements'}
                  </p>
                  <p className="text-muted-foreground">
                    {status.data?.satellite_evaluation?.reason ??
                      'The evaluation will appear after the retention status refreshes.'}
                  </p>
                </div>
              </details>
            </CardContent>
          </Card>
        </aside>
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-background/50 p-3">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
        {value}
      </p>
    </div>
  );
}

function FrozenManifest({ review }: { review: RetentionActionReview }) {
  const [page, setPage] = useState(0);
  const manifest = review.manifest;
  const groups =
    'retire_content_ids' in manifest
      ? {
          stories: manifest.story_ids ?? [],
          anchors: manifest.anchor_content_ids ?? [],
          protected: manifest.protected_content_ids ?? [],
          retire: manifest.retire_content_ids ?? [],
        }
      : {
          stories: manifest.story_ids ?? [],
          retire: manifest.content_ids ?? [],
        };
  const pages = Math.max(
    1,
    ...Object.values(groups).map((ids) => Math.ceil(ids.length / 50))
  );

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-muted/15 p-3.5 text-xs">
      <div className="space-y-1">
        <p className="font-semibold text-foreground">Exact rows in this plan</p>
        <p className="text-muted-foreground">
          Remove {groups.retire.length} rows
          {groups.anchors
            ? ` · retain ${groups.anchors.length} anchors · protect ${groups.protected.length} rows`
            : ''}
          . Expand each group to inspect its IDs.
        </p>
      </div>

      <ManifestImpactBar
        retireCount={groups.retire.length}
        anchorCount={groups.anchors?.length}
        protectedCount={groups.protected?.length}
      />

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span>Policy v{manifest.policy_version}</span>
        <span>· {manifest.timezone}</span>
        <span>· {manifest.state}</span>
        <span>
          · expires <bdi dir="ltr">{new Date(manifest.expires_at).toLocaleString()}</bdi>
        </span>
      </div>

      <p className="text-[11px] text-muted-foreground">
        Approval:{' '}
        <strong className="font-medium text-foreground">
          {review.approved_at
            ? `${review.approved_by} · ${new Date(review.approved_at).toLocaleString()}`
            : 'Awaiting approval'}
        </strong>
      </p>

      <details className="group/id rounded-md border border-border/60 bg-background/60 p-2.5">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-foreground">
          <ChevronDown className="h-3 w-3 transition-transform group-open/id:rotate-180" />
          Plan identity &amp; hash
        </summary>
        <div className="mt-2 space-y-1 font-mono text-[11px] text-muted-foreground">
          <p>Frozen manifest {manifest.id}</p>
          <p className="break-all">Hash {manifest.manifest_hash}</p>
        </div>
      </details>

      <p className="text-[11px] text-muted-foreground">
        Frozen protection evidence; execution rechecks current references.
      </p>

      <div className="space-y-1.5">
        {Object.entries(groups).map(([label, ids]) => (
          <details
            key={label}
            className="group/grp rounded-md border border-border/60 bg-background/60 p-2.5"
          >
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-foreground">
              <ChevronDown className="h-3 w-3 transition-transform group-open/grp:rotate-180" />
              {label === 'retire'
                ? 'Rows to remove'
                : label === 'anchors'
                  ? 'Retained anchors'
                  : label === 'protected'
                    ? 'Protected rows'
                    : 'Stories'}{' '}
              · {ids.length} exact IDs
            </summary>
            <pre className="mt-2 max-h-48 overflow-auto rounded bg-muted/40 p-2 font-mono text-[11px]">
              {ids.slice(page * 50, (page + 1) * 50).join('\n') ||
                'None on this page'}
            </pre>
          </details>
        ))}

        <details className="group/ex rounded-md border border-border/60 bg-background/60 p-2.5">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-foreground">
            <ChevronDown className="h-3 w-3 transition-transform group-open/ex:rotate-180" />
            Frozen exclusions and scan evidence
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto rounded bg-muted/40 p-2 font-mono text-[11px]">
            {JSON.stringify(
              { ...manifest.evidence, stories: undefined },
              null,
              2
            )}
          </pre>
        </details>

        {'retire_content_ids' in manifest ? (
          <details className="group/st rounded-md border border-border/60 bg-background/60 p-2.5">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-foreground">
              <ChevronDown className="h-3 w-3 transition-transform group-open/st:rotate-180" />
              Frozen leads and representatives by story
            </summary>
            <pre className="mt-2 max-h-48 overflow-auto rounded bg-muted/40 p-2 font-mono text-[11px]">
              {JSON.stringify(
                manifest.evidence?.stories?.slice(page * 50, (page + 1) * 50) ??
                  [],
                null,
                2
              )}
            </pre>
          </details>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            Previous IDs
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            Next IDs
          </Button>
        </div>
        <span className="tabular-nums text-muted-foreground">
          Page {page + 1} / {pages}
        </span>
      </div>
    </div>
  );
}
