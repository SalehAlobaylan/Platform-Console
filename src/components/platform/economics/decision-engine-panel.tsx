'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Panel, StatusPill, money as usd } from './economics-ui';
import {
  listDecisionPolicies,
  updateDecisionPolicy,
  type DecisionBackendPreference,
  type DecisionMode,
  type DecisionTaskPolicyView,
} from '@/lib/api/cms/decision-governance';

const TASK_LABELS: Record<string, string> = {
  media_suitability_v1: 'Media suitability (Pods pre-screen)',
  account_class_v1: 'Account classification (Finding)',
  studio_chapter_clearance_v1: 'Studio chapter clearance (Autopilot)',
  topic_proposal_quality_v1: 'Topic proposal quality (Preferences)',
  comment_moderation_v1: 'Comment moderation triage (Advisory)',
  redundancy_pair_v1: 'Redundancy pair check',
  comment_intent_v1: 'Comment intent mining (Social Pulse)',
};

const selectClass =
  'rounded-md border border-input bg-background px-2.5 py-1.5 text-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

interface DecisionEnginePanelProps {
  canEdit: boolean;
}

export function DecisionEnginePanel({ canEdit }: DecisionEnginePanelProps) {
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['decision-engine-policies'],
    queryFn: listDecisionPolicies,
  });

  const updateMutation = useMutation({
    mutationFn: (args: {
      taskKey: string;
      version: number;
      mode?: DecisionMode;
      backend_preference?: DecisionBackendPreference;
    }) =>
      updateDecisionPolicy(args.taskKey, {
        version: args.version,
        mode: args.mode,
        backend_preference: args.backend_preference,
      }),
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['decision-engine-policies'] });
    },
    onError: (err: unknown) => {
      const apiErr = err as { response?: { status?: number; data?: { error?: string } }; message?: string };
      const detail = apiErr?.response?.data?.error || apiErr?.message || 'Failed to update decision task policy';
      setErrorMsg(detail);
    },
  });

  const data = query.data;
  const tasks: DecisionTaskPolicyView[] = data?.tasks ?? [];

  return (
    <div className="space-y-4">
      <Panel
        title="System-One Calibrated Decision Engine"
        description="Governed shadow calibration (Brier / ECE) and System-One → System-Two cascade across Wahb's 7 closed decision tasks. Promotion to Active requires >=100 independent human samples and Brier <= 0.18."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${query.isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      >
        {errorMsg && (
          <div className="mb-4 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {data && data.degraded_count > 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {data.degraded_count} decision task{data.degraded_count === 1 ? '' : 's'} exceeded Brier &gt; 0.25 over the rolling calibration window. Consider reverting to Shadow mode.
            </span>
          </div>
        )}

        {query.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Task</th>
                  <th className="py-2 px-2 font-medium">Mode</th>
                  <th className="py-2 px-2 font-medium">Backend</th>
                  <th className="py-2 px-2 text-right font-medium">Calls (30d)</th>
                  <th className="py-2 px-2 text-right font-medium">USD Saved</th>
                  <th className="py-2 px-2 text-right font-medium">Brier / ECE</th>
                  <th className="py-2 px-2 text-right font-medium">Agreement</th>
                  <th className="py-2 pl-2 text-right font-medium">Human (n)</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tasks.map((row) => {
                  const p = row.policy;
                  const cal = row.calibration;
                  const sp = row.spend;
                  const activeDisabled = !canEdit || (!row.can_activate && p.mode !== 'active');
                  return (
                    <tr key={p.task_key} className="align-middle hover:bg-muted/30">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-foreground">
                          {TASK_LABELS[p.task_key] ?? p.task_key}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                          <span>{p.task_key}</span>
                          <span>·</span>
                          <span>
                            S2 band [{p.s2_cascade_low_p.toFixed(2)}, {p.s2_cascade_high_p.toFixed(2)}]
                          </span>
                          {cal.calibration_degraded && (
                            <StatusPill value="error">Degraded (&gt;0.25)</StatusPill>
                          )}
                          {!cal.calibration_degraded && row.can_activate && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                              <ShieldCheck className="h-3 w-3" /> Gate earned
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2">
                        <select
                          aria-label={`Mode for ${p.task_key}`}
                          className={selectClass}
                          value={p.mode}
                          disabled={!canEdit || updateMutation.isPending}
                          title={!row.can_activate ? row.gate_reason : undefined}
                          onChange={(e) => {
                            const nextMode = e.target.value as DecisionMode;
                            updateMutation.mutate({
                              taskKey: p.task_key,
                              version: p.version,
                              mode: nextMode,
                            });
                          }}
                        >
                          <option value="disabled">Disabled</option>
                          <option value="shadow">Shadow</option>
                          <option value="active" disabled={activeDisabled}>
                            Active{!row.can_activate && p.mode !== 'active' ? ' (gate locked)' : ''}
                          </option>
                        </select>
                      </td>
                      <td className="py-3 px-2">
                        <select
                          aria-label={`Backend for ${p.task_key}`}
                          className={selectClass}
                          value={p.backend_preference}
                          disabled={!canEdit || updateMutation.isPending}
                          onChange={(e) => {
                            const nextBackend = e.target.value as DecisionBackendPreference;
                            updateMutation.mutate({
                              taskKey: p.task_key,
                              version: p.version,
                              backend_preference: nextBackend,
                            });
                          }}
                        >
                          <option value="monid_jev">Monid Jev</option>
                          <option value="structured_llm">Structured LLM</option>
                        </select>
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums">
                        <div>{sp.calls_30d.toLocaleString()}</div>
                        {sp.cached_calls_30d > 0 && (
                          <div className="text-[10px] text-muted-foreground">
                            {sp.cached_calls_30d.toLocaleString()} cached
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                        {usd(sp.avoided_cost_usd_30d)}
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums">
                        {cal.brier_score != null ? (
                          <div>
                            <span className={cal.calibration_degraded ? 'font-semibold text-destructive' : ''}>
                              {cal.brier_score.toFixed(3)}
                            </span>
                            <span className="text-muted-foreground">
                              {' '}
                              / {cal.ece != null ? cal.ece.toFixed(3) : '—'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums">
                        {cal.shadow_agreement != null
                          ? `${(cal.shadow_agreement * 100).toFixed(1)}%`
                          : '—'}
                      </td>
                      <td className="py-3 pl-2 text-right tabular-nums">
                        <div>
                          {cal.human_samples} / {data?.min_samples ?? 100}
                        </div>
                        {cal.excluded_self_graded > 0 && (
                          <div className="text-[10px] text-muted-foreground">
                            {cal.excluded_self_graded} self-graded excl.
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
