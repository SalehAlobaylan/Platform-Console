'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Clock,
  Filter,
  History,
  Layers,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { OperatorLaunchLink } from '@/components/operator/operator-launch-link';
import { createRouteVisibleContext } from '@/lib/operator/route-manifest';
import { podsResetApprovalPhrase } from '@/lib/pods-reset/policy';
import {
  useApproveFeedRecoveryPlan,
  useCancelFeedRecoveryRun,
  useCreateFeedRecoveryPlan,
  useExecuteFeedRecoveryRun,
  useFeedRecoveryActions,
  useFeedRecoveryPlan,
  useFeedRecoveryRuns,
  useRollbackFeedRecoveryRun,
} from '@/hooks/use-feed-recovery';
import {
  useApprovePodsResetPlan,
  useCancelPodsResetPlan,
  useCreatePodsResetPreview,
  useCreatePodsResetProtectionPreview,
  useExecutePodsResetRun,
  usePodsResetPlan,
  usePodsResetRuns,
  useRequestPodsResetPause,
  useResumePodsResetRun,
  usePodsResetCandidates,
} from '@/hooks/use-pods-reset';
import type { FeedRecoveryLane, FeedRecoveryLevel } from '@/types/platform/feed-recovery';
import type {
  PodsResetPreviewResponse,
  PodsResetItem,
  PodsResetRun,
  PodsResetTargetPreview,
  PodsResetCandidateQuery,
} from '@/types/platform/pods-reset';
import {
  CandidateCompositionCard,
  DeletionImpactBar,
  ExecutionProgressBar,
  RecoveryGuardrailsCard,
  RecoveryStepper,
} from './recovery-visuals';

const resumablePhases = [
  'cancel_window',
  'verification_wait',
  'partial',
  'failed',
  'executing',
  'reseeding',
  'purging_news',
  'reseeding_news',
  'purging_media',
  'reseeding_media',
];

const formatCount = (value?: number) =>
  value === undefined ? '—' : value.toLocaleString('en-US');

const formatBytes = (bytes?: number) => {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0)
    return 'Unavailable';
  if (bytes < 1024) return bytes + ' B';
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  return value.toFixed(1) + ' ' + units[index];
};

const dateLabel = (value: string) => new Date(value).toLocaleDateString();

const resetItemLabels: Record<string, string> = {
  planned: 'Waiting',
  fenced: 'Prepared',
  verification_pending: 'Verifying file deletion',
  objects_deleted: 'Clearing content payload',
  complete: 'Deleted',
  blocked: 'Blocked',
};

const stateBadgeVariant = (
  state?: string
): 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' => {
  if (!state) return 'secondary';
  if (['complete', 'succeeded'].includes(state)) return 'success';
  if (['failed', 'blocked'].includes(state)) return 'destructive';
  if (['executing', 'partial', 'approved', 'cancel_window', 'verification_wait'].includes(state))
    return 'warning';
  return 'secondary';
};

const selectClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

const contextFor = (type: string, id: string, label: string) =>
  createRouteVisibleContext('/platform/recovery', {
    subjects: [{ type, id, label }],
  });

function manifestTargets(run?: PodsResetRun): PodsResetTargetPreview[] {
  return Array.isArray(run?.manifest?.targets)
    ? (run.manifest.targets as PodsResetTargetPreview[])
    : [];
}

function manifestCount(run?: PodsResetRun): number | undefined {
  return Array.isArray(run?.manifest?.requested_ids)
    ? run.manifest.requested_ids.length
    : undefined;
}

export default function FeedRecoveryPanel() {
  const [view, setView] = useState('delete');
  const [lane, setLane] = useState<FeedRecoveryLane>('news');
  const [level, setLevel] = useState<FeedRecoveryLevel>('repair');
  const [planID, setPlanID] = useState('');
  const [selectedRunID, setSelectedRunID] = useState<string>();
  const [phrase, setPhrase] = useState('');
  const [executionTarget, setExecutionTarget] = useState<{
    kind: 'feed' | 'pods';
    id: string;
    planID?: string;
  }>();
  const [cancelConfirmID, setCancelConfirmID] = useState<string | null>(null);
  const [executeCount, setExecuteCount] = useState('');
  const [itemCountText, setItemCountText] = useState('');
  const [selectionTitles, setSelectionTitles] = useState<Record<string, string>>({});
  const [resetSelectionReason, setResetSelectionReason] = useState('');
  const [resetRunID, setResetRunID] = useState('');
  const [resetPreview, setResetPreview] = useState<PodsResetPreviewResponse>();
  const [resetPhraseInput, setResetPhraseInput] = useState('');
  const [resetOverrideCodes, setResetOverrideCodes] = useState<string[]>([]);
  const [resetOverrideReason, setResetOverrideReason] = useState('');
  const previewRef = useRef<HTMLDivElement>(null);
  const [candidateType, setCandidateType] = useState('ALL');
  const [candidateStatus, setCandidateStatus] = useState('ALL');
  const [candidateSourceID, setCandidateSourceID] = useState('');
  const [candidateCreatedAfter, setCandidateCreatedAfter] = useState('');
  const [candidateCreatedBefore, setCandidateCreatedBefore] = useState('');
  const [candidateProcessingAfter, setCandidateProcessingAfter] = useState('');
  const [candidateProcessingBefore, setCandidateProcessingBefore] = useState('');
  const [filterError, setFilterError] = useState('');
  const [filters, setFilters] = useState<PodsResetCandidateQuery>({
    type: 'ALL',
    status: 'ALL',
    limit: 50,
  });

  const create = useCreateFeedRecoveryPlan();
  const plan = useFeedRecoveryPlan(planID);
  const approve = useApproveFeedRecoveryPlan();
  const execute = useExecuteFeedRecoveryRun();
  const cancel = useCancelFeedRecoveryRun();
  const rollback = useRollbackFeedRecoveryRun();
  const runs = useFeedRecoveryRuns();
  const actions = useFeedRecoveryActions(selectedRunID);
  const current = plan.data;
  const expectedRecoveryPhrase =
    'APPROVE FEED RECOVERY ' +
    (current?.manifest_hash.slice(0, 12).toUpperCase() ?? '');
  const operatorContext = createRouteVisibleContext('/platform/recovery');

  const createReset = useCreatePodsResetPreview();
  const createProtectionPreview = useCreatePodsResetProtectionPreview();
  const resetPreviewPending =
    createReset.isPending || createProtectionPreview.isPending;
  const approveReset = useApprovePodsResetPlan();
  const cancelReset = useCancelPodsResetPlan();
  const executeReset = useExecutePodsResetRun();
  const pauseReset = useRequestPodsResetPause();
  const resumeReset = useResumePodsResetRun();
  const resetRuns = usePodsResetRuns();
  const resetPlan = usePodsResetPlan(resetRunID);
  const activeResetRun = resetPlan.data?.run ?? resetPreview?.run;
  const resetTargets = resetPreview?.items ?? manifestTargets(activeResetRun);
  const resetProgressItems = (resetPlan.data?.items ?? []).filter(
    (item): item is PodsResetItem => 'state' in item
  );
  const resetCount = manifestCount(activeResetRun) ?? resetTargets.length;
  const resetWorking =
    executeReset.isPending && executeReset.variables?.id === activeResetRun?.id;
  const resetPrepared = resetProgressItems.filter((item) =>
    ['fenced', 'verification_pending', 'objects_deleted', 'complete'].includes(
      item.state
    )
  ).length;
  const resetCompleted = resetProgressItems.filter(
    (item) => item.state === 'complete'
  ).length;
  const resetFilesAbsent =
    resetPlan.data?.objects?.filter((object) => object.state === 'deleted')
      .length ?? 0;
  const resetItemStates = new Map(
    resetProgressItems.map((item) => [item.content_item_id, item.state])
  );
  const expectedResetPhrase = activeResetRun
    ? podsResetApprovalPhrase(activeResetRun.manifest_hash, resetCount)
    : '';
  const candidates = usePodsResetCandidates(filters, view === 'delete');
  const candidateRows = candidates.data?.items ?? [];
  const matchingCount = candidates.isError
    ? undefined
    : candidates.data?.total_count;
  const requestedCount = /^\d+$/.test(itemCountText.trim())
    ? Number(itemCountText)
    : NaN;
  const quantityValid =
    Number.isSafeInteger(requestedCount) && requestedCount >= 1;
  const enoughCandidates =
    quantityValid &&
    (matchingCount !== undefined
      ? requestedCount <= matchingCount
      : requestedCount <= candidateRows.length ||
        candidates.data?.has_more === true);
  const selectedRows =
    enoughCandidates && !candidates.isError
      ? candidateRows.slice(0, requestedCount)
      : [];
  const selectedCount =
    enoughCandidates && !candidates.isError ? requestedCount : 0;
  const selectionValid =
    enoughCandidates && !candidates.isFetching && !candidates.isError;
  const blockedCount = resetTargets.filter(
    (target) => target.blockers?.length
  ).length;
  const overriddenItemCount = resetTargets.filter(
    (target) => target.overridden_blockers?.length
  ).length;
  const overriddenProtectionCount = resetTargets.reduce(
    (count, target) => count + (target.overridden_blockers?.length ?? 0),
    0
  );
  const savedOverrideCodes = JSON.stringify(
    activeResetRun?.manifest.protection_override_codes ?? []
  );
  const savedOverrideReason = String(
    activeResetRun?.manifest.protection_override_reason ?? ''
  );
  const protectionOptions =
    resetPlan.data?.protection_override_options ??
    resetPreview?.protection_override_options ??
    [];
  const protectionCounts = new Map<string, number>();
  for (const target of resetTargets) {
    for (const code of new Set(
      [...(target.blockers ?? []), ...(target.overridden_blockers ?? [])].map(
        (blocker) => blocker.code
      )
    )) {
      protectionCounts.set(code, (protectionCounts.get(code) ?? 0) + 1);
    }
  }
  const availableProtectionOptions = protectionOptions.filter((option) =>
    protectionCounts.has(option.code)
  );
  const resetRequestedIDs = Array.isArray(activeResetRun?.manifest.requested_ids)
    ? activeResetRun.manifest.requested_ids.filter(
        (id): id is string => typeof id === 'string'
      )
    : [];
  const blockerSummary = new Map<string, { message: string; count: number }>();
  for (const target of resetTargets) {
    const counted = new Set<string>();
    for (const blocker of target.blockers ?? []) {
      if (counted.has(blocker.code)) continue;
      counted.add(blocker.code);
      const summary = blockerSummary.get(blocker.code) ?? {
        message: blocker.message,
        count: 0,
      };
      summary.count++;
      blockerSummary.set(blocker.code, summary);
    }
  }
  const resetCanApprove =
    activeResetRun?.state === 'preview' &&
    resetCount > 0 &&
    resetTargets.length === resetCount &&
    blockedCount === 0 &&
    resetPreview?.can_approve !== false;
  const resetApprovalUnavailable = resetPlan.isError
    ? 'The saved plan could not be verified. Reload it before approving.'
    : blockedCount
      ? `${blockedCount} of ${resetCount} contents are blocked. Resolve the issues and create a new preview. A confirmation phrase cannot approve blocked contents.`
      : !resetCanApprove || !expectedResetPhrase
        ? 'A complete, eligible deletion plan is unavailable. Create a new preview before approving.'
        : '';
  const resetPhraseMatches = resetPhraseInput.trim() === expectedResetPhrase;
  const resetObjects =
    resetPreview?.counts.object_count ?? resetPlan.data?.objects?.length;
  const resetBytes =
    resetPreview?.counts.object_bytes ??
    resetPlan.data?.objects?.reduce((sum, object) => sum + object.size_bytes, 0);
  const resetInventoryUnavailable =
    blockerSummary.has('storage_inventory_incomplete') ||
    blockerSummary.has('storage_inventory_invalid');

  useEffect(() => {
    if (view === 'delete' && activeResetRun?.id) {
      previewRef.current?.scrollIntoView?.({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }, [activeResetRun?.id, view]);

  useEffect(() => {
    const codes: unknown = JSON.parse(savedOverrideCodes);
    setResetOverrideCodes(
      Array.isArray(codes)
        ? codes.filter((code): code is string => typeof code === 'string')
        : []
    );
    setResetOverrideReason(savedOverrideReason);
  }, [activeResetRun?.id, savedOverrideCodes, savedOverrideReason]);

  const clearResetPreview = () => {
    setResetPreview(undefined);
    setResetRunID('');
    setResetPhraseInput('');
    setSelectionTitles({});
    setResetOverrideCodes([]);
    setResetOverrideReason('');
  };

  const updateCount = (text: string) => {
    setItemCountText(text);
    clearResetPreview();
  };

  const applyFilters = () => {
    if (resetPreviewPending) return;
    try {
      const iso = (value: string) =>
        value ? new Date(value).toISOString() : undefined;
      const next: PodsResetCandidateQuery = {
        type: candidateType as PodsResetCandidateQuery['type'],
        status: candidateStatus as PodsResetCandidateQuery['status'],
        source_id: candidateSourceID.trim() || undefined,
        created_after: iso(candidateCreatedAfter),
        created_before: iso(candidateCreatedBefore),
        processing_after: iso(candidateProcessingAfter),
        processing_before: iso(candidateProcessingBefore),
        limit: 50,
      };
      for (const [after, before] of [
        [next.created_after, next.created_before],
        [next.processing_after, next.processing_before],
      ]) {
        if (after && before && after >= before)
          throw new Error('Choose an end date after the start date.');
      }
      setFilterError('');
      clearResetPreview();
      if (JSON.stringify(next) === JSON.stringify(filters))
        void candidates.refetch();
      else setFilters(next);
    } catch (error) {
      setFilterError(
        error instanceof Error ? error.message : 'Check the selected dates.'
      );
    }
  };

  const inspectReset = (id: string) => {
    setResetPreview(undefined);
    setResetRunID(id);
    setResetPhraseInput('');
    setView('delete');
  };

  const executionFeedPlan = useFeedRecoveryPlan(
    executionTarget?.kind === 'feed' ? executionTarget.planID : undefined
  );
  const executionPodsPlan = usePodsResetPlan(
    executionTarget?.kind === 'pods' ? executionTarget.id : undefined
  );
  const executionManifest =
    executionTarget?.kind === 'feed'
      ? executionFeedPlan.data?.manifest_hash
      : executionPodsPlan.data?.run.manifest_hash;
  const executionCount =
    executionTarget?.kind === 'feed'
      ? executionFeedPlan.data?.target_count
      : manifestCount(executionPodsPlan.data?.run);
  const executionPlanReady =
    executionTarget?.kind === 'feed'
      ? !executionFeedPlan.isFetching &&
        !executionFeedPlan.isError &&
        ['repair', 'rotate'].includes(executionFeedPlan.data?.level ?? '') &&
        executionCount === 0
      : Boolean(executionManifest) && (executionCount ?? 0) > 0;
  const executionPending = execute.isPending || executeReset.isPending;

  const openExecutionConfirmation = (
    target: NonNullable<typeof executionTarget>
  ) => {
    setExecuteCount('');
    setExecutionTarget(target);
  };

  // Stepper state calculation
  const activeStep: 1 | 2 | 3 = !activeResetRun
    ? 1
    : ['approved', 'executing', 'partial', 'complete'].includes(
          activeResetRun.state
        )
      ? 3
      : 2;
  const completedSteps = [
    ...(activeResetRun ? [1] : []),
    ...(activeResetRun &&
    ['approved', 'executing', 'partial', 'complete'].includes(
      activeResetRun.state
    )
      ? [2]
      : []),
    ...(activeResetRun?.state === 'complete' ? [3] : []),
  ];

  // Quick-select preset counts for Step 1
  const quickPresets =
    matchingCount && matchingCount > 0
      ? [5, 10, 25, matchingCount]
          .filter((n, idx, arr) => n <= matchingCount && arr.indexOf(n) === idx)
          .slice(0, 4)
      : [];

  const activePodsRunsCount =
    resetRuns.data?.filter((r) =>
      ['approved', 'executing', 'partial'].includes(r.state)
    ).length ?? 0;
  const activeFeedRunsCount =
    runs.data?.filter((r) => resumablePhases.includes(r.phase)).length ?? 0;
  const totalHistoryCount =
    (resetRuns.data?.length ?? 0) + (runs.data?.length ?? 0);

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      {/* Executive Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Content recovery
          </h1>
          <p className="text-sm text-muted-foreground">
            Choose how many Pods items to remove, or repair a feed without
            deleting content.
          </p>
        </div>
        {operatorContext && (
          <div className="hidden sm:block">
            <OperatorLaunchLink
              context={operatorContext}
              intent="investigate"
              variant="outline"
            >
              Explain recovery state
            </OperatorLaunchLink>
          </div>
        )}
      </header>

      {/* Compact Operational Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-border/80 bg-card px-4 py-3.5 shadow-sm">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Filtered Pods pool
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {candidates.isPending
                ? '…'
                : matchingCount === undefined
                  ? '—'
                  : `${formatCount(matchingCount)} items`}
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Layers className="h-4 w-4" />
          </span>
        </div>
        <button
          type="button"
          onClick={() => setView('history')}
          className="flex items-center justify-between rounded-xl border border-border/80 bg-card px-4 py-3.5 text-start shadow-sm transition-colors hover:border-border hover:bg-muted/30"
        >
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Pods deletion runs
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-semibold tabular-nums">
                {resetRuns.data?.length ?? 0}
              </span>
              {activePodsRunsCount > 0 && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  {activePodsRunsCount} active
                </span>
              )}
            </div>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <Trash2 className="h-4 w-4" />
          </span>
        </button>
        <button
          type="button"
          onClick={() => setView('history')}
          className="flex items-center justify-between rounded-xl border border-border/80 bg-card px-4 py-3.5 text-start shadow-sm transition-colors hover:border-border hover:bg-muted/30"
        >
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Feed recovery runs
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-semibold tabular-nums">
                {runs.data?.length ?? 0}
              </span>
              {activeFeedRunsCount > 0 && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  {activeFeedRunsCount} resumable
                </span>
              )}
            </div>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
            <Wrench className="h-4 w-4" />
          </span>
        </button>
      </div>

      {/* Main Navigation Tabs */}
      <Tabs value={view} onValueChange={setView}>
        <TabsList
          aria-label="Recovery tools"
          className="mb-5 grid w-full grid-cols-3 sm:inline-flex sm:w-auto"
        >
          <TabsTrigger value="delete" className="gap-1.5 px-3 text-xs sm:text-sm">
            <Trash2 className="hidden h-3.5 w-3.5 sm:inline" />
            Pods cleanup
          </TabsTrigger>
          <TabsTrigger value="repair" className="gap-1.5 px-3 text-xs sm:text-sm">
            <Wrench className="hidden h-3.5 w-3.5 sm:inline" />
            Repair feeds
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5 px-3 text-xs sm:text-sm">
            <History className="hidden h-3.5 w-3.5 sm:inline" />
            Run history
            {totalHistoryCount > 0 && (
              <span className="ms-1 rounded-full bg-muted-foreground/15 px-1.5 text-[10px] font-semibold tabular-nums">
                {totalHistoryCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ==================== TAB 1: PODS CLEANUP ==================== */}
        <TabsContent value="delete" className="space-y-5">
          <RecoveryStepper
            activeStep={activeStep}
            completedSteps={completedSteps}
          />

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* Primary Left Column */}
            <div className="space-y-5">
              <Card className="border-border/80 shadow-sm">
                <CardHeader className="border-b border-border/50 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base font-semibold">
                        1. Choose a quantity
                      </CardTitle>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Filter matching Pods content, choose how many items to
                        remove, and generate an immutable preview.
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5 pt-5">
                  {/* KPI Counts + Impact Bar */}
                  <div className="space-y-3">
                    <dl
                      aria-label="Content counts"
                      className="grid grid-cols-2 gap-3"
                    >
                      <div className="rounded-lg border border-border/70 bg-background/60 p-3.5">
                        <dt className="min-h-8 text-xs font-medium text-muted-foreground sm:min-h-0">
                          Matching contents
                        </dt>
                        <dd className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                          {candidates.isPending
                            ? 'Loading…'
                            : formatCount(matchingCount)}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-border/70 bg-background/60 p-3.5">
                        <dt className="min-h-8 text-xs font-medium text-muted-foreground sm:min-h-0">
                          Affected items
                        </dt>
                        <dd
                          aria-live="polite"
                          className={`mt-1.5 text-2xl font-semibold tabular-nums ${
                            selectedCount > 0
                              ? 'text-destructive'
                              : 'text-foreground'
                          }`}
                        >
                          {selectedCount}
                        </dd>
                      </div>
                    </dl>
                    <DeletionImpactBar
                      matchingCount={matchingCount}
                      selectedCount={selectedCount}
                    />
                  </div>

                  {/* Filters Form */}
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      applyFilters();
                    }}
                    className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Filter className="h-3.5 w-3.5 text-muted-foreground" />
                        Inventory filters
                      </span>
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        disabled={candidates.isFetching || resetPreviewPending}
                      >
                        <RefreshCw
                          className={`me-1.5 h-3.5 w-3.5 ${
                            candidates.isFetching ? 'animate-spin' : ''
                          }`}
                        />
                        {candidates.isFetching
                          ? 'Loading contents…'
                          : 'Apply filters / Refresh'}
                      </Button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1 text-xs font-medium text-muted-foreground">
                        <span>Content type</span>
                        <select
                          className={`${selectClass} text-foreground`}
                          value={candidateType}
                          onChange={(event) =>
                            setCandidateType(event.target.value)
                          }
                        >
                          <option value="ALL">All media</option>
                          <option value="VIDEO">Videos</option>
                          <option value="PODCAST">Podcasts</option>
                        </select>
                      </label>
                      <label className="space-y-1 text-xs font-medium text-muted-foreground">
                        <span>Status</span>
                        <select
                          className={`${selectClass} text-foreground`}
                          value={candidateStatus}
                          onChange={(event) =>
                            setCandidateStatus(event.target.value)
                          }
                        >
                          <option value="ALL">All statuses</option>
                          <option value="READY">Ready</option>
                          <option value="FAILED">Failed</option>
                          <option value="ARCHIVED">Archived</option>
                          <option value="PENDING">Pending</option>
                          <option value="PROCESSING">Processing</option>
                        </select>
                      </label>
                    </div>
                    <details className="group pt-1 text-sm">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
                        <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                        Advanced filters
                      </summary>
                      <div className="mt-3 grid gap-3 sm:grid-cols-3">
                        <label className="space-y-1 text-xs text-muted-foreground">
                          <span>Created from</span>
                          <Input
                            type="datetime-local"
                            value={candidateCreatedAfter}
                            onChange={(event) =>
                              setCandidateCreatedAfter(event.target.value)
                            }
                          />
                        </label>
                        <label className="space-y-1 text-xs text-muted-foreground">
                          <span>Created before</span>
                          <Input
                            type="datetime-local"
                            value={candidateCreatedBefore}
                            onChange={(event) =>
                              setCandidateCreatedBefore(event.target.value)
                            }
                          />
                        </label>
                        <label className="space-y-1 text-xs text-muted-foreground">
                          <span>Source ID</span>
                          <Input
                            placeholder="Exact source UUID"
                            value={candidateSourceID}
                            onChange={(event) =>
                              setCandidateSourceID(event.target.value)
                            }
                          />
                        </label>
                        <label className="space-y-1 text-xs text-muted-foreground">
                          <span>Stage updated from</span>
                          <Input
                            type="datetime-local"
                            value={candidateProcessingAfter}
                            onChange={(event) =>
                              setCandidateProcessingAfter(event.target.value)
                            }
                          />
                        </label>
                        <label className="space-y-1 text-xs text-muted-foreground">
                          <span>Stage updated before</span>
                          <Input
                            type="datetime-local"
                            value={candidateProcessingBefore}
                            onChange={(event) =>
                              setCandidateProcessingBefore(event.target.value)
                            }
                          />
                        </label>
                      </div>
                      <p className="mt-2.5 text-[11px] text-muted-foreground">
                        Dates and stage history help find content; they do not
                        prove which infrastructure rules processed it.
                      </p>
                    </details>
                    {filterError && (
                      <p role="alert" className="text-xs text-destructive">
                        {filterError}
                      </p>
                    )}
                  </form>

                  {candidates.isError && (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
                    >
                      <span>
                        Could not load contents or their count.{' '}
                        {candidates.error.message}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void candidates.refetch()}
                      >
                        Try again
                      </Button>
                    </div>
                  )}
                  {!candidates.isError &&
                    candidates.data &&
                    matchingCount === undefined && (
                      <p className="rounded-lg border border-border/60 bg-muted/30 p-3 text-xs text-muted-foreground">
                        Total count is unavailable from this CMS version. The
                        exact available quantity is checked while preparing the
                        preview.
                      </p>
                    )}

                  {/* Quantity & Reason Section */}
                  <div className="space-y-4 border-t border-border/60 pt-5">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="pods-delete-quantity"
                          className="text-sm font-medium text-foreground"
                        >
                          Number of items to delete
                        </label>
                        {quickPresets.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">
                              Quick pick:
                            </span>
                            {quickPresets.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                disabled={resetPreviewPending}
                                onClick={() => updateCount(String(preset))}
                                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                                  itemCountText === String(preset)
                                    ? 'border-primary bg-primary/15 text-primary'
                                    : 'border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                                }`}
                              >
                                {preset === matchingCount
                                  ? `All ${formatCount(preset)}`
                                  : preset}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <Input
                        id="pods-delete-quantity"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        required
                        placeholder="Enter a positive whole number"
                        value={itemCountText}
                        disabled={resetPreviewPending}
                        aria-describedby="quantity-help quantity-error"
                        aria-invalid={
                          Boolean(itemCountText && !quantityValid) ||
                          (quantityValid &&
                            !candidates.isFetching &&
                            !enoughCandidates)
                        }
                        onChange={(event) => updateCount(event.target.value)}
                      />
                      <p
                        id="quantity-help"
                        className="text-xs leading-relaxed text-muted-foreground"
                      >
                        The system chooses this many matching items in a fixed
                        inventory order. The preview lists exactly what would be
                        affected before approval.
                      </p>
                      <div id="quantity-error" aria-live="polite">
                        {itemCountText && !quantityValid && (
                          <p className="text-xs font-medium text-destructive">
                            Enter a positive whole number.
                          </p>
                        )}
                        {quantityValid &&
                          !candidates.isFetching &&
                          !candidates.isError &&
                          !enoughCandidates && (
                            <p className="text-xs font-medium text-destructive">
                              Only {matchingCount ?? candidateRows.length}{' '}
                              matching items are available. Enter a smaller
                              number or change the filters.
                            </p>
                          )}
                      </div>
                    </div>

                    {!candidates.isPending &&
                      !candidates.isError &&
                      !candidateRows.length && (
                        <p className="rounded-lg border border-dashed border-border/80 bg-muted/20 py-4 text-center text-xs text-muted-foreground">
                          No contents match these filters.
                        </p>
                      )}

                    <label className="block space-y-1.5 text-sm font-medium text-foreground">
                      <span>
                        Reason for deletion{' '}
                        <span
                          aria-hidden="true"
                          className="font-normal text-muted-foreground"
                        >
                          (required)
                        </span>
                      </span>
                      <Input
                        maxLength={500}
                        required
                        placeholder="For example: failed imports that should be removed"
                        value={resetSelectionReason}
                        disabled={resetPreviewPending}
                        onChange={(event) =>
                          setResetSelectionReason(event.target.value)
                        }
                      />
                    </label>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Button
                        disabled={
                          !selectionValid ||
                          !resetSelectionReason.trim() ||
                          resetPreviewPending
                        }
                        onClick={() => {
                          createReset.mutate(
                            {
                              itemCount: requestedCount,
                              filters,
                              selectionReason: resetSelectionReason.trim(),
                            },
                            {
                              onSuccess: (preview) => {
                                setSelectionTitles(preview.selectionTitles);
                                setResetPreview(preview);
                                setResetRunID(preview.run.id);
                                setResetPhraseInput('');
                              },
                            }
                          );
                        }}
                      >
                        {createReset.isPending
                          ? 'Preparing preview…'
                          : 'Preview ' + selectedCount + ' affected items'}
                      </Button>
                      {createReset.isError && (
                        <p role="alert" className="text-xs text-destructive">
                          {createReset.error.message}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Matching Items Expandable Preview */}
                  {selectedCount > 0 && (
                    <details className="group rounded-lg border border-border/70 bg-muted/15 p-3.5 text-sm">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-foreground hover:text-primary">
                        <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                        {selectedRows.length < selectedCount
                          ? 'View first ' +
                            selectedRows.length +
                            ' of ' +
                            formatCount(selectedCount) +
                            ' items'
                          : 'Review ' + selectedRows.length + ' matching items'}
                      </summary>
                      <div className="mt-3 space-y-2.5">
                        {selectedRows.length < selectedCount && (
                          <p className="text-xs text-muted-foreground">
                            Showing the first {selectedRows.length} of{' '}
                            {formatCount(selectedCount)} affected items. The
                            saved preview includes the complete selection.
                          </p>
                        )}
                        <div
                          className="max-h-72 overflow-auto rounded-lg border bg-card"
                          aria-busy={candidates.isFetching}
                        >
                          <table className="w-full text-start text-sm">
                            <thead className="sticky top-0 z-10 border-b bg-muted/90 text-[11px] uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
                              <tr>
                                <th className="p-3 font-medium">Content</th>
                                <th className="hidden p-3 font-medium sm:table-cell">
                                  Status
                                </th>
                                <th className="hidden p-3 font-medium md:table-cell">
                                  Created
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedRows.map((item) => (
                                <tr
                                  key={item.content_item_id}
                                  className="border-t border-border/60 align-top hover:bg-muted/30"
                                >
                                  <td className="p-3">
                                    <p
                                      dir="auto"
                                      className="max-w-xl break-words font-medium text-foreground"
                                    >
                                      {item.title?.trim() ||
                                        (item.type === 'VIDEO'
                                          ? 'Untitled video '
                                          : 'Untitled podcast ') +
                                          item.content_item_id.slice(0, 8)}
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      {item.type === 'VIDEO'
                                        ? 'Video'
                                        : 'Podcast'}{' '}
                                      · {item.source.replaceAll('_', ' ')}
                                      <span className="sm:hidden">
                                        {' '}
                                        · {item.status.toLowerCase()}
                                      </span>
                                    </p>
                                    <details className="group/item mt-2 text-xs text-muted-foreground">
                                      <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
                                        <ChevronDown className="h-3 w-3 transition-transform group-open/item:rotate-180" />
                                        Item details
                                      </summary>
                                      <div className="mt-2 space-y-1 rounded-md bg-muted/40 p-2.5 text-[11px]">
                                        <p className="break-all font-mono text-foreground">
                                          <bdi dir="ltr">
                                            {item.content_item_id}
                                          </bdi>
                                        </p>
                                        <p>
                                          Source ID:{' '}
                                          {item.content_source_id ||
                                            'Not recorded'}{' '}
                                          · generation{' '}
                                          {item.processing_generation}
                                        </p>
                                        <p>
                                          Created {dateLabel(item.created_at)} ·{' '}
                                          {item.retirement_identity_available
                                            ? 'Retirement identity available'
                                            : 'Retirement identity unavailable'}
                                        </p>
                                        <p>
                                          Stages:{' '}
                                          {item.stage_evidence?.length
                                            ? item.stage_evidence
                                                .map(
                                                  (stage) =>
                                                    stage.stage +
                                                    '=' +
                                                    stage.state +
                                                    ' (' +
                                                    stage.policy_version +
                                                    ')'
                                                )
                                                .join(' · ')
                                            : 'no current-generation stage evidence'}
                                        </p>
                                      </div>
                                    </details>
                                  </td>
                                  <td className="hidden p-3 sm:table-cell">
                                    <Badge
                                      variant={
                                        item.status === 'FAILED'
                                          ? 'destructive'
                                          : 'outline'
                                      }
                                    >
                                      {item.status.toLowerCase()}
                                    </Badge>
                                  </td>
                                  <td className="hidden whitespace-nowrap p-3 text-xs text-muted-foreground md:table-cell">
                                    {dateLabel(item.created_at)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </details>
                  )}
                </CardContent>
              </Card>

              {resetPlan.isError && (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive"
                >
                  Could not refresh the deletion plan. {resetPlan.error.message}
                </p>
              )}

              {/* STEP 2: REVIEW DELETION */}
              {activeResetRun && (
                <Card
                  ref={previewRef}
                  className="scroll-mt-24 border-border/80 shadow-sm"
                >
                  <CardHeader className="border-b border-border/50 pb-4">
                    <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base font-semibold">
                      <span className="flex items-center gap-2">
                        2. Review deletion{' '}
                        <Badge variant={stateBadgeVariant(activeResetRun.state)}>
                          {activeResetRun.state}
                        </Badge>
                      </span>
                      <span className="font-mono text-[11px] font-normal text-muted-foreground">
                        <bdi dir="ltr">
                          {activeResetRun.manifest_hash.slice(0, 12)}
                        </bdi>
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-5 pt-5">
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-lg border border-border/70 bg-background/60 p-3.5">
                        <dt className="text-xs text-muted-foreground">
                          Contents in this plan
                        </dt>
                        <dd className="mt-1 text-2xl font-semibold tabular-nums">
                          {resetCount}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-border/70 bg-background/60 p-3.5">
                        <dt className="text-xs text-muted-foreground">
                          Listed files
                        </dt>
                        <dd className="mt-1 text-2xl font-semibold tabular-nums">
                          {resetInventoryUnavailable && resetObjects === 0
                            ? 'Unavailable'
                            : formatCount(resetObjects)}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-border/70 bg-background/60 p-3.5">
                        <dt className="text-xs text-muted-foreground">
                          Listed storage
                        </dt>
                        <dd className="mt-1 text-2xl font-semibold tabular-nums">
                          {resetInventoryUnavailable && resetBytes === 0
                            ? 'Unavailable'
                            : formatBytes(resetBytes)}
                        </dd>
                      </div>
                    </dl>

                    {['approved', 'executing', 'partial', 'complete'].includes(
                      activeResetRun.state
                    ) && (
                      <div
                        role="status"
                        className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-4 text-sm"
                      >
                        <p className="font-semibold text-foreground">
                          {activeResetRun.state === 'complete'
                            ? 'Deletion complete'
                            : resetWorking
                              ? resetPrepared < resetCount
                                ? 'Preparing contents before file deletion'
                                : 'Deleting content and files'
                              : 'Deletion progress'}
                        </p>
                        <ExecutionProgressBar
                          prepared={resetPrepared}
                          deleted={resetCompleted}
                          total={resetCount}
                          complete={activeResetRun.state === 'complete'}
                        />
                        <dl className="grid grid-cols-3 gap-3 pt-1 text-xs tabular-nums">
                          <div className="rounded-md border border-border/60 bg-background/60 p-2.5">
                            <dt className="text-muted-foreground">
                              Contents prepared
                            </dt>
                            <dd className="mt-1 text-sm font-semibold">
                              {resetPrepared} / {resetCount}
                            </dd>
                          </div>
                          <div className="rounded-md border border-border/60 bg-background/60 p-2.5">
                            <dt className="text-muted-foreground">
                              Files verified absent
                            </dt>
                            <dd className="mt-1 text-sm font-semibold">
                              {resetFilesAbsent} / {formatCount(resetObjects)}
                            </dd>
                          </div>
                          <div className="rounded-md border border-border/60 bg-background/60 p-2.5">
                            <dt className="text-muted-foreground">
                              Contents deleted
                            </dt>
                            <dd className="mt-1 text-sm font-semibold">
                              {resetCompleted} / {resetCount}
                            </dd>
                          </div>
                        </dl>
                        {resetPrepared < resetCount && (
                          <p className="text-xs text-muted-foreground">
                            {resetCount - resetPrepared} contents still need
                            preparation before file deletion begins.
                          </p>
                        )}
                        {activeResetRun.state === 'complete' ? (
                          <p className="text-xs text-emerald-700 dark:text-emerald-300">
                            The selected payloads are removed. Only retired
                            identities and required audit history remain.
                          </p>
                        ) : resetWorking ? (
                          <p className="text-xs text-muted-foreground">
                            Keep this page open. Deletion continues
                            automatically until it completes, pauses, or
                            encounters an error.
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Confirm continuation once to process the remaining
                            contents automatically.
                          </p>
                        )}
                        {activeResetRun.error && (
                          <p role="alert" className="text-xs text-destructive">
                            {activeResetRun.error}
                          </p>
                        )}
                      </div>
                    )}

                    <p className="rounded-lg bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
                      <strong className="font-medium text-foreground">
                        Reason:
                      </strong>{' '}
                      {String(
                        activeResetRun.manifest.selection_reason ??
                          'Not recorded'
                      )}
                    </p>

                    {overriddenItemCount > 0 && (
                      <div
                        role="status"
                        className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-xs"
                      >
                        <p className="font-semibold text-foreground">
                          Fresh-start overrides applied
                        </p>
                        <p>
                          {formatCount(overriddenProtectionCount)} blockers
                          overridden across {formatCount(overriddenItemCount)}{' '}
                          contents.
                        </p>
                        <p>Reason: {savedOverrideReason}</p>
                        <p className="text-muted-foreground">
                          {blockedCount > 0
                            ? 'Your choices were saved. Approval is waiting on the remaining checks below.'
                            : 'Review the overridden blockers below. Approval covers these choices.'}
                        </p>
                      </div>
                    )}

                    {activeResetRun.state === 'preview' &&
                    resetApprovalUnavailable ? (
                      <div
                        id="pods-reset-approval-blocker"
                        role="alert"
                        className="space-y-2.5 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
                      >
                        <p className="flex items-center gap-2 font-semibold text-destructive">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          {overriddenItemCount > 0
                            ? 'Remaining checks prevent approval'
                            : 'Approval unavailable'}
                        </p>
                        <p className="text-xs leading-relaxed">
                          {resetApprovalUnavailable}
                        </p>
                        {blockedCount > 0 && (
                          <ul className="space-y-1.5 rounded-lg bg-background/70 p-3 text-xs">
                            {Array.from(blockerSummary.entries())
                              .sort(([, left], [, right]) => right.count - left.count)
                              .map(([code, summary]) => (
                                <li key={code}>
                                  <strong>
                                    {formatCount(summary.count)} items:
                                  </strong>{' '}
                                  {summary.message}
                                </li>
                              ))}
                          </ul>
                        )}
                        {resetInventoryUnavailable && (
                          <p className="text-xs text-muted-foreground">
                            Restore file verification in Aggregation, then
                            create a new preview. Full file deletion must be
                            verified before approval.
                          </p>
                        )}
                        {Array.from(blockerSummary.keys()).some(
                          (code) =>
                            code.startsWith('active_') ||
                            code === 'content_not_terminal'
                        ) && (
                          <p className="text-xs text-muted-foreground">
                            Discard the listed unfinished records with the
                            choices below, or reconcile them through their
                            owning service. Live provider effects and leases
                            must be stopped and reconciled before file deletion.
                          </p>
                        )}
                      </div>
                    ) : activeResetRun.state === 'preview' ? (
                      <p className="text-xs text-muted-foreground">
                        Review the selected contents before approving this plan.
                        Approval does not start deletion.
                      </p>
                    ) : null}

                    {activeResetRun.state === 'preview' &&
                      availableProtectionOptions.length > 0 && (
                        <fieldset
                          className="space-y-3 rounded-xl border border-border/80 bg-muted/15 p-4 text-sm"
                          disabled={resetPreviewPending}
                        >
                          <legend className="px-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Fresh-start overrides
                          </legend>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            Choose which blockers reset should discard for these
                            exact {resetCount} contents. This creates a new
                            preview for review. Complete file verification and
                            stopped provider effects are required. Files
                            referenced by content outside this plan remain
                            protected.
                          </p>
                          <div className="space-y-2">
                            {availableProtectionOptions.map((option) => (
                              <label
                                key={option.code}
                                className="flex cursor-pointer items-start gap-3 rounded-lg border border-border/60 bg-background/60 p-3 transition-colors hover:border-border"
                              >
                                <input
                                  type="checkbox"
                                  className="mt-0.5 size-4 shrink-0 accent-primary"
                                  checked={resetOverrideCodes.includes(
                                    option.code
                                  )}
                                  onChange={(event) =>
                                    setResetOverrideCodes((codes) =>
                                      event.target.checked
                                        ? [...codes, option.code]
                                        : codes.filter(
                                            (code) => code !== option.code
                                          )
                                    )
                                  }
                                />
                                <span className="text-xs">
                                  <span className="block font-medium text-foreground">
                                    {option.label} ·{' '}
                                    {formatCount(
                                      protectionCounts.get(option.code)
                                    )}{' '}
                                    items
                                  </span>
                                  <span className="mt-0.5 block text-muted-foreground">
                                    {option.consequence}
                                  </span>
                                </span>
                              </label>
                            ))}
                          </div>
                          <label className="block space-y-1.5 text-xs font-medium text-foreground">
                            <span>Reason for fresh-start overrides</span>
                            <Input
                              aria-label="Reason for fresh-start overrides"
                              value={resetOverrideReason}
                              onChange={(event) =>
                                setResetOverrideReason(event.target.value)
                              }
                              maxLength={500}
                            />
                          </label>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={
                              resetPreviewPending ||
                              resetRequestedIDs.length !== resetCount ||
                              (resetOverrideCodes.length === 0 &&
                                savedOverrideCodes === '[]') ||
                              (resetOverrideCodes.length > 0 &&
                                !resetOverrideReason.trim())
                            }
                            onClick={() =>
                              createProtectionPreview.mutate(
                                {
                                  contentIds: resetRequestedIDs,
                                  selectionReason: String(
                                    activeResetRun.manifest.selection_reason ??
                                      ''
                                  ),
                                  codes: resetOverrideCodes,
                                  reason: resetOverrideReason.trim(),
                                },
                                {
                                  onSuccess: (preview) => {
                                    setResetPreview(preview);
                                    setResetRunID(preview.run.id);
                                    setResetPhraseInput('');
                                  },
                                }
                              )
                            }
                          >
                            {createProtectionPreview.isPending
                              ? 'Preparing new preview…'
                              : 'Preview with override choices'}
                          </Button>
                          {createProtectionPreview.isError && (
                            <p role="alert" className="text-xs text-destructive">
                              {createProtectionPreview.error.message}
                            </p>
                          )}
                          {overriddenItemCount > 0 && blockedCount > 0 && (
                            <p className="text-xs text-muted-foreground">
                              Use this button after choosing blockers to
                              discard, or resolving the remaining checks. It
                              refreshes the same {resetCount} contents with your
                              choices.
                            </p>
                          )}
                        </fieldset>
                      )}

                    {!resetTargets.length && (
                      <p role="alert" className="text-sm text-destructive">
                        The complete target list is unavailable. Create a new
                        preview before approving.
                      </p>
                    )}

                    {/* Target List */}
                    <ul className="max-h-72 divide-y divide-border/60 overflow-auto rounded-lg border bg-background/50">
                      {resetTargets.map((target) => (
                        <li
                          key={target.content_item_id}
                          className="space-y-2 p-3.5 text-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p
                                dir="auto"
                                className="truncate font-medium text-foreground"
                              >
                                {selectionTitles[target.content_item_id] ||
                                  'Content ' + target.content_item_id.slice(0, 8)}
                              </p>
                              <code className="break-all font-mono text-[11px] text-muted-foreground">
                                <bdi dir="ltr">{target.content_item_id}</bdi>
                              </code>
                            </div>
                            <Badge
                              variant={
                                target.blockers?.length
                                  ? 'destructive'
                                  : 'secondary'
                              }
                            >
                              {resetItemStates.has(target.content_item_id) &&
                              activeResetRun.state !== 'preview'
                                ? (resetItemLabels[
                                    resetItemStates.get(target.content_item_id)!
                                  ] ?? 'In progress')
                                : target.blockers?.length
                                  ? 'Blocked'
                                  : target.overridden_blockers?.length
                                    ? 'Eligible with override'
                                    : 'Eligible'}
                            </Badge>
                          </div>
                          {target.blockers?.map((blocker) => (
                            <p
                              key={blocker.code}
                              className="text-xs text-destructive"
                            >
                              {blocker.message}
                            </p>
                          ))}
                          {target.overridden_blockers?.map((blocker) => (
                            <p
                              key={blocker.code}
                              className="text-xs text-amber-700 dark:text-amber-300"
                            >
                              Blocker overridden: {blocker.message}
                            </p>
                          ))}
                          <details className="group/ev text-xs text-muted-foreground">
                            <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
                              <ChevronDown className="h-3 w-3 transition-transform group-open/ev:rotate-180" />
                              Deletion details and storage evidence
                            </summary>
                            <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap rounded-md bg-muted/40 p-2.5 text-[11px]">
                              {JSON.stringify(
                                {
                                  type: target.snapshot?.type,
                                  status: target.snapshot?.status,
                                  metadata_counts: target.metadata_counts,
                                  decisions: target.data_decisions,
                                  storage_tiers: target.storage_tiers,
                                  version_model: target.storage_version_model,
                                  objects: target.objects,
                                },
                                null,
                                2
                              )}
                            </pre>
                          </details>
                        </li>
                      ))}
                    </ul>

                    {/* Approval Phrase Section */}
                    {activeResetRun.state === 'preview' && (
                      <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-4">
                        {!resetApprovalUnavailable && (
                          <label className="block space-y-2 text-sm">
                            <span className="block text-xs font-medium text-muted-foreground">
                              Type this phrase to approve:{' '}
                              <code className="mt-1 block break-all rounded-md border bg-background px-2.5 py-1.5 font-mono text-xs font-semibold text-foreground">
                                {expectedResetPhrase}
                              </code>
                            </span>
                            <Input
                              aria-label="Deletion approval phrase"
                              value={resetPhraseInput}
                              onChange={(event) =>
                                setResetPhraseInput(event.target.value)
                              }
                              placeholder="Type the displayed approval phrase"
                            />
                            {resetPhraseInput && (
                              <span
                                role="status"
                                className={`block text-xs font-medium ${
                                  resetPhraseMatches
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-muted-foreground'
                                }`}
                              >
                                {resetPhraseMatches
                                  ? 'Confirmation phrase matches.'
                                  : 'The confirmation phrase does not match yet.'}
                              </span>
                            )}
                          </label>
                        )}
                        <Button
                          aria-describedby={
                            resetApprovalUnavailable
                              ? 'pods-reset-approval-blocker'
                              : undefined
                          }
                          disabled={
                            Boolean(resetApprovalUnavailable) ||
                            approveReset.isPending ||
                            !resetPhraseMatches
                          }
                          onClick={() =>
                            approveReset.mutate({
                              id: activeResetRun.id,
                              phrase: resetPhraseInput.trim(),
                            })
                          }
                        >
                          {resetApprovalUnavailable
                            ? 'Approval unavailable'
                            : `Approve plan for ${resetCount} contents`}
                        </Button>
                      </div>
                    )}

                    {/* Action Controls */}
                    <div className="flex flex-wrap gap-2">
                      {(['preview', 'approved'].includes(
                        activeResetRun.state
                      ) ||
                        resetPlan.data?.can_cancel) && (
                        <Button
                          variant="outline"
                          disabled={cancelReset.isPending}
                          onClick={() => setCancelConfirmID(activeResetRun.id)}
                        >
                          Cancel plan
                        </Button>
                      )}
                      {['approved', 'executing', 'partial'].includes(
                        activeResetRun.state
                      ) && (
                        <>
                          {activeResetRun.pause_requested ? (
                            <Button
                              variant="outline"
                              disabled={
                                resumeReset.isPending ||
                                activeResetRun.state === 'executing'
                              }
                              onClick={() =>
                                resumeReset.mutate(activeResetRun.id)
                              }
                            >
                              <Play className="me-1.5 h-3.5 w-3.5" />
                              Resume paused run
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              disabled={pauseReset.isPending}
                              onClick={() =>
                                pauseReset.mutate(activeResetRun.id)
                              }
                            >
                              <Pause className="me-1.5 h-3.5 w-3.5" />
                              Pause after current item
                            </Button>
                          )}
                          <Button
                            variant="destructive"
                            disabled={
                              executeReset.isPending ||
                              activeResetRun.pause_requested
                            }
                            onClick={() =>
                              openExecutionConfirmation({
                                kind: 'pods',
                                id: activeResetRun.id,
                              })
                            }
                          >
                            {resetWorking
                              ? 'Deletion continues automatically…'
                              : (activeResetRun.state === 'partial'
                                  ? 'Continue deleting '
                                  : 'Confirm deletion of ') +
                                resetCount +
                                ' contents'}
                          </Button>
                        </>
                      )}
                    </div>

                    <details className="group/tech text-xs text-muted-foreground">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
                        <ChevronDown className="h-3.5 w-3.5 transition-transform group-open/tech:rotate-180" />
                        Technical evidence and limitations
                      </summary>
                      <div className="mt-3 space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3.5">
                        <p className="break-all font-mono text-[11px]">
                          Manifest {activeResetRun.manifest_hash} · schema{' '}
                          {activeResetRun.schema_fingerprint} · policy{' '}
                          {activeResetRun.policy_version}
                          {activeResetRun.state === 'preview' && (
                            <>
                              {' '}
                              · preview expires{' '}
                              {new Date(
                                activeResetRun.expires_at
                              ).toLocaleString()}
                            </>
                          )}
                        </p>
                        <p className="leading-relaxed">
                          Deletion retains a minimal retired identity and
                          required audit history. Removed source identities
                          cannot be automatically rebuilt. Cached or downloaded
                          copies are outside this storage check. Each
                          preparation and deletion batch processes up to 3
                          items; one count confirmation continues the requests
                          automatically for the same approved manifest. Closing
                          this page stops continuation after the current
                          request.
                        </p>
                        {resetProgressItems.map((item) => (
                          <div
                            key={item.content_item_id}
                            className="rounded-md border bg-background/60 p-2.5 text-[11px]"
                          >
                            <p className="font-mono">
                              <bdi dir="ltr">{item.content_item_id}</bdi> ·{' '}
                              {item.state} · origin absence checks{' '}
                              {item.verification_probe_count ?? 0}/2
                            </p>
                            {item.verification_not_before && (
                              <p>
                                Next check after{' '}
                                {new Date(
                                  item.verification_not_before
                                ).toLocaleString()}
                              </p>
                            )}
                            {item.last_error && (
                              <p className="text-destructive">
                                {item.last_error}
                              </p>
                            )}
                            {item.blocked_reasons?.map((blocker) => (
                              <p key={blocker.code}>{blocker.message}</p>
                            ))}
                          </div>
                        ))}
                        {resetPlan.data?.actions?.map((action) => (
                          <details
                            key={action.id}
                            className="rounded-md border bg-background/60 p-2.5 text-[11px]"
                          >
                            <summary className="cursor-pointer font-mono">
                              {action.content_item_id} · committed deletion
                              evidence
                            </summary>
                            <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap">
                              {JSON.stringify(action.result, null, 2)}
                            </pre>
                          </details>
                        ))}
                      </div>
                    </details>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Right Sidebar: Live Inventory Mix + Safety Guardrails */}
            <aside className="space-y-4 xl:sticky xl:top-6">
              <CandidateCompositionCard
                items={candidateRows}
                totalCount={matchingCount}
                isPending={candidates.isPending}
              />
              <RecoveryGuardrailsCard />
            </aside>
          </div>
        </TabsContent>

        {/* ==================== TAB 2: REPAIR FEEDS ==================== */}
        <TabsContent value="repair" className="space-y-5">
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-5">
              <Card className="border-border/80 shadow-sm">
                <CardHeader className="border-b border-border/50 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base font-semibold">
                      Repair feeds
                    </CardTitle>
                    <Badge variant="success">0 contents deleted</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Repair refreshes derived feed data. Rotate prepares a
                    replacement feed generation. Both preserve content and
                    sources: <strong>0 contents deleted</strong>.
                  </p>
                </CardHeader>
                <CardContent className="space-y-5 pt-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
                      <span>Feed</span>
                      <select
                        className={`${selectClass} text-foreground`}
                        value={lane}
                        onChange={(event) =>
                          setLane(event.target.value as FeedRecoveryLane)
                        }
                      >
                        <option value="news">News</option>
                        <option value="media">Pods</option>
                        <option value="both" disabled={level === 'rotate'}>
                          Both feeds
                        </option>
                      </select>
                    </label>
                    <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
                      <span>Action</span>
                      <select
                        className={`${selectClass} text-foreground`}
                        value={level}
                        onChange={(event) => {
                          const value = event.target.value as FeedRecoveryLevel;
                          setLevel(value);
                          if (value === 'rotate' && lane === 'both')
                            setLane('news');
                        }}
                      >
                        <option value="repair">Repair</option>
                        <option value="rotate">Rotate</option>
                      </select>
                    </label>
                  </div>

                  {/* Mode Comparison Hint Cards */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div
                      className={`rounded-lg border p-3.5 text-xs transition-colors ${
                        level === 'repair'
                          ? 'border-primary/50 bg-primary/5'
                          : 'border-border/60 bg-muted/20'
                      }`}
                    >
                      <p className="font-semibold text-foreground">
                        Repair mode
                      </p>
                      <p className="mt-1 leading-relaxed text-muted-foreground">
                        Refreshes derived feed projections in place across News,
                        Pods, or both feeds without changing generations.
                      </p>
                    </div>
                    <div
                      className={`rounded-lg border p-3.5 text-xs transition-colors ${
                        level === 'rotate'
                          ? 'border-primary/50 bg-primary/5'
                          : 'border-border/60 bg-muted/20'
                      }`}
                    >
                      <p className="font-semibold text-foreground">
                        Rotate mode
                      </p>
                      <p className="mt-1 leading-relaxed text-muted-foreground">
                        Builds a clean replacement feed generation with safe
                        cutover and a time-bounded rollback window (single feed
                        at a time).
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      disabled={create.isPending}
                      onClick={() =>
                        create.mutate(
                          { lane, level, capacity_mode: 'safe_cutover' },
                          {
                            onSuccess: (value) => {
                              setPlanID(value.id);
                              setPhrase('');
                            },
                          }
                        )
                      }
                    >
                      {create.isPending
                        ? 'Preparing plan…'
                        : 'Prepare recovery plan'}
                    </Button>
                    <Button variant="outline" onClick={() => setView('history')}>
                      View recovery runs
                    </Button>
                  </div>
                  {create.isError && (
                    <p role="alert" className="text-xs text-destructive">
                      {create.error.message}
                    </p>
                  )}
                </CardContent>
              </Card>

              {current && (
                <Card className="border-border/80 shadow-sm">
                  <CardHeader className="border-b border-border/50 pb-4">
                    <CardTitle className="flex items-center gap-2 text-base font-semibold">
                      Review recovery plan{' '}
                      <Badge variant={stateBadgeVariant(current.state)}>
                        {current.state}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-5 text-sm">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border bg-background/60 p-3">
                        <p className="text-xs text-muted-foreground">
                          Covered sources
                        </p>
                        <p className="mt-1 text-xl font-semibold tabular-nums">
                          {current.source_count}
                        </p>
                      </div>
                      <div className="rounded-lg border bg-background/60 p-3">
                        <p className="text-xs text-muted-foreground">
                          Contents to delete
                        </p>
                        <p className="mt-1 text-xl font-semibold tabular-nums">
                          {current.target_count}
                        </p>
                      </div>
                    </div>
                    <p className="sr-only">
                      {current.source_count} sources · {current.target_count}{' '}
                      contents to delete
                    </p>
                    <label className="block space-y-2">
                      <span className="block text-xs font-medium text-muted-foreground">
                        Type this phrase to approve:{' '}
                        <code className="mt-1 block break-all rounded-md border bg-background px-2.5 py-1.5 font-mono text-xs font-semibold text-foreground">
                          {expectedRecoveryPhrase}
                        </code>
                      </span>
                      <Input
                        aria-label="Recovery approval phrase"
                        value={phrase}
                        onChange={(event) => setPhrase(event.target.value)}
                        placeholder="Type the displayed approval phrase"
                      />
                    </label>
                    <Button
                      disabled={
                        approve.isPending ||
                        phrase !== expectedRecoveryPhrase ||
                        current.state !== 'awaiting_approval'
                      }
                      onClick={() =>
                        approve.mutate(
                          { plan: current, phrase },
                          { onSuccess: () => setView('history') }
                        )
                      }
                    >
                      Approve recovery plan
                    </Button>
                    <details className="group/pe text-xs text-muted-foreground">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
                        <ChevronDown className="h-3.5 w-3.5 transition-transform group-open/pe:rotate-180" />
                        Plan evidence
                      </summary>
                      <p className="mt-2 break-all font-mono text-[11px]">
                        Manifest {current.manifest_hash} · source proof{' '}
                        {current.source_checksum}
                      </p>
                    </details>
                  </CardContent>
                </Card>
              )}
              {plan.isError && (
                <p role="alert" className="text-sm text-destructive">
                  Could not load the recovery plan. {plan.error.message}
                </p>
              )}
            </div>

            <aside className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-5">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <h3 className="text-xs font-semibold uppercase tracking-wider">
                  Non-destructive recovery
                </h3>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                Feed recovery rebuilds derived serving indexes and generations
                only. Canonical articles, audio/video files, and source
                subscriptions are never deleted.
              </p>
              <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                After approval, a 60-second persisted cancellation window opens
                before cutover executes.
              </p>
            </aside>
          </div>
        </TabsContent>

        {/* ==================== TAB 3: RUN HISTORY ==================== */}
        <TabsContent value="history" className="space-y-5">
          <Card className="border-border/80 shadow-sm">
            <CardHeader className="border-b border-border/50 pb-4">
              <CardTitle className="text-base font-semibold">
                Pods deletion runs
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {resetRuns.isError ? (
                <p role="alert" className="text-sm text-destructive">
                  Could not load deletion history.
                </p>
              ) : resetRuns.isPending ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-14 rounded-lg" />
                  <Skeleton className="h-14 rounded-lg" />
                </div>
              ) : resetRuns.data?.length ? (
                <ul className="divide-y divide-border/60">
                  {resetRuns.data.map((run) => (
                    <li
                      key={run.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm first:pt-0 last:pb-0"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 font-medium">
                          <span>{formatCount(manifestCount(run))} contents</span>
                          <Badge variant={stateBadgeVariant(run.state)}>
                            {run.state}
                          </Badge>
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          <bdi dir="ltr">{dateLabel(run.created_at)}</bdi> ·{' '}
                          {run.created_by}
                        </p>
                        {run.error && (
                          <p className="mt-1 text-xs text-destructive">
                            {run.error}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => inspectReset(run.id)}
                        >
                          Inspect deletion plan
                        </Button>
                        {['approved', 'executing', 'partial'].includes(
                          run.state
                        ) && (
                          <Button
                            size="sm"
                            disabled={
                              executeReset.isPending || run.pause_requested
                            }
                            onClick={() =>
                              openExecutionConfirmation({
                                kind: 'pods',
                                id: run.id,
                              })
                            }
                          >
                            Resume same manifest
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg border border-dashed bg-muted/20 py-6 text-center text-xs text-muted-foreground">
                  No Pods deletion runs yet. Select contents to prepare your
                  first preview.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-border/80 shadow-sm">
            <CardHeader className="border-b border-border/50 pb-4">
              <CardTitle className="text-base font-semibold">
                Feed recovery runs
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {runs.isError ? (
                <p role="alert" className="text-sm text-destructive">
                  Could not load feed recovery history.
                </p>
              ) : runs.isPending ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-14 rounded-lg" />
                  <Skeleton className="h-14 rounded-lg" />
                </div>
              ) : runs.data?.length ? (
                <ul className="divide-y divide-border/60">
                  {runs.data.map((run) => (
                    <li
                      key={run.id}
                      className="space-y-2 py-3.5 text-sm first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 font-medium capitalize">
                            <span>
                              {run.lane === 'media' ? 'Pods' : run.lane}
                            </span>
                            <Badge variant="outline">
                              {run.phase.replaceAll('_', ' ')}
                            </Badge>
                          </div>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            <bdi dir="ltr">{dateLabel(run.created_at)}</bdi>
                          </p>
                          {run.error && (
                            <p className="mt-1 text-xs text-destructive">
                              {run.error}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedRunID(run.id)}
                          >
                            Inspect evidence
                          </Button>
                          {contextFor(
                            'feed_recovery_run',
                            run.id,
                            'Recovery run'
                          ) && (
                            <OperatorLaunchLink
                              context={
                                contextFor(
                                  'feed_recovery_run',
                                  run.id,
                                  'Recovery run'
                                )!
                              }
                              intent="explain"
                              size="sm"
                              variant="outline"
                            >
                              Explain run
                            </OperatorLaunchLink>
                          )}
                          {resumablePhases.includes(run.phase) && (
                            <Button
                              size="sm"
                              disabled={execute.isPending || !run.plan_id}
                              onClick={() => {
                                if (run.plan_id)
                                  openExecutionConfirmation({
                                    kind: 'feed',
                                    id: run.id,
                                    planID: run.plan_id,
                                  });
                              }}
                            >
                              Continue
                            </Button>
                          )}
                          {run.phase === 'cancel_window' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={cancel.isPending}
                              onClick={() => cancel.mutate(run.id)}
                            >
                              Cancel run
                            </Button>
                          )}
                          {run.outcome === 'succeeded' &&
                            run.rollback_deadline &&
                            new Date(run.rollback_deadline) > new Date() && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={rollback.isPending}
                                onClick={() => rollback.mutate(run.id)}
                              >
                                <RotateCcw className="me-1.5 h-3.5 w-3.5" />
                                Rollback
                              </Button>
                            )}
                        </div>
                      </div>
                      <details className="group/run text-xs text-muted-foreground">
                        <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
                          <ChevronDown className="h-3 w-3 transition-transform group-open/run:rotate-180" />
                          Timing and run evidence
                        </summary>
                        <div className="mt-2 space-y-1 rounded-md bg-muted/40 p-2.5 text-[11px]">
                          <p className="break-all font-mono">
                            Correlation {run.correlation_id} · lease{' '}
                            {run.lane_lease || 'Not acquired'}
                          </p>
                          {run.verification_due_at && (
                            <p>
                              Verification after{' '}
                              {new Date(
                                run.verification_due_at
                              ).toLocaleString()}
                            </p>
                          )}
                          {run.rollback_deadline && (
                            <p>
                              Rollback deadline{' '}
                              {new Date(run.rollback_deadline).toLocaleString()}
                            </p>
                          )}
                          {run.expected_empty && <p>Expected empty</p>}
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg border border-dashed bg-muted/20 py-6 text-center text-xs text-muted-foreground">
                  No feed recovery runs yet. Prepare a plan under Repair feeds.
                </p>
              )}
            </CardContent>
          </Card>

          {selectedRunID && (
            <Card className="border-border/80 shadow-sm">
              <CardHeader className="border-b border-border/50 pb-4">
                <CardTitle className="text-base font-semibold">
                  Recovery evidence
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 pt-4">
                {actions.isError ? (
                  <p role="alert" className="text-sm text-destructive">
                    Could not load run evidence.
                  </p>
                ) : actions.data?.length ? (
                  actions.data.map((action) => (
                    <details
                      key={action.id}
                      className="group/act rounded-lg border border-border/70 bg-background/60 p-3 text-sm"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium">
                        <span>
                          {action.action_type} · {action.state}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition-transform group-open/act:rotate-180" />
                      </summary>
                      {action.error && (
                        <p className="mt-2 text-xs text-destructive">
                          {action.error}
                        </p>
                      )}
                      <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap rounded-md bg-muted/40 p-2.5 text-[11px]">
                        {JSON.stringify(action.evidence ?? {}, null, 2)}
                      </pre>
                    </details>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {actions.isPending
                      ? 'Loading evidence…'
                      : 'No action evidence recorded.'}
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Cancel Plan Confirmation Dialog (replaces window.confirm) */}
      <Dialog
        open={Boolean(cancelConfirmID)}
        onOpenChange={(open) => {
          if (!open) setCancelConfirmID(null);
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              Cancel deletion plan
            </DialogTitle>
            <DialogDescription>
              Cancel this plan before deletion begins? A cancelled plan cannot
              be resumed and you will need to create a new preview.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2">
            <Button variant="outline" onClick={() => setCancelConfirmID(null)}>
              Keep plan
            </Button>
            <Button
              variant="destructive"
              disabled={cancelReset.isPending}
              onClick={() => {
                if (cancelConfirmID) cancelReset.mutate(cancelConfirmID);
                setCancelConfirmID(null);
              }}
            >
              Cancel plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Final Execution Confirmation Dialog */}
      <Dialog
        open={Boolean(executionTarget)}
        onOpenChange={(open) => {
          if (!open) setExecutionTarget(undefined);
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Final execution confirmation</DialogTitle>
            <DialogDescription>
              {executionCount === undefined
                ? 'Loading the approved manifest…'
                : executionTarget?.kind === 'feed'
                  ? 'Items to delete: ' +
                    executionCount +
                    '. Repair and Rotate preserve canonical content.'
                  : 'Delete the payload for ' +
                    executionCount +
                    ' contents in this approved plan. Deletion cannot be undone.'}
            </DialogDescription>
          </DialogHeader>
          {executionCount !== undefined && (
            <div className="rounded-lg border border-border/70 bg-muted/30 px-4 py-3">
              <p className="text-3xl font-semibold tabular-nums">
                {executionCount}
                <span className="ms-2 text-sm font-normal text-muted-foreground">
                  contents to delete
                </span>
              </p>
            </div>
          )}
          {(executionFeedPlan.isError ||
            (executionPodsPlan.isError && !executionManifest)) && (
            <p role="alert" className="text-xs text-destructive">
              The approved manifest could not be loaded. Close this confirmation
              and try again.
            </p>
          )}
          <label
            className="space-y-1.5 text-sm font-medium"
            htmlFor="execution-item-count"
          >
            <span>Type the number of items to delete</span>
            <Input
              id="execution-item-count"
              inputMode="numeric"
              autoComplete="off"
              placeholder={
                executionCount === undefined
                  ? ''
                  : 'Type ' + executionCount + ' to confirm'
              }
              value={executeCount}
              disabled={!executionPlanReady || executionPending}
              onChange={(event) => setExecuteCount(event.target.value)}
            />
          </label>
          {executionManifest && (
            <details className="group/man text-xs text-muted-foreground">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
                <ChevronDown className="h-3 w-3 transition-transform group-open/man:rotate-180" />
                Plan reference
              </summary>
              <p className="mt-2 break-all font-mono text-[11px]">
                Manifest {executionManifest}
              </p>
            </details>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setExecutionTarget(undefined)}
            >
              Cancel
            </Button>
            <Button
              variant={
                executionTarget?.kind === 'pods' ? 'destructive' : 'default'
              }
              disabled={
                !executionPlanReady ||
                !executionManifest ||
                executeCount !== String(executionCount) ||
                executionPending
              }
              onClick={() => {
                if (
                  !executionTarget ||
                  !executionManifest ||
                  executionCount === undefined ||
                  executeCount !== String(executionCount)
                )
                  return;
                const input = {
                  id: executionTarget.id,
                  manifestHash: executionManifest,
                  confirmedItemCount: executionCount,
                };
                if (executionTarget.kind === 'pods') {
                  executeReset.mutate(input);
                  inspectReset(executionTarget.id);
                  setExecutionTarget(undefined);
                  setExecuteCount('');
                } else {
                  execute.mutate(input, {
                    onSuccess: () => {
                      setExecutionTarget(undefined);
                      setExecuteCount('');
                    },
                  });
                }
              }}
            >
              {executionPending
                ? 'Executing…'
                : executionTarget?.kind === 'pods'
                  ? 'Confirm deletion'
                  : 'Confirm execution'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
