'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Save, RotateCcw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Panel, StatusPill } from './economics-ui';
import {
  listExternalAdapterHealth,
  listExternalProviderPolicies,
  updateExternalProviderPolicy,
  type ExternalProviderPolicy,
} from '@/lib/api/cms/external-providers';

import { pullingEnvKeys } from '@/hooks/use-pulling-environment';

const UNIMPLEMENTED_CAPABILITIES = new Set([
  'youtube.video',
  'x.search',
  'reddit.post_comments',
  'reddit.search',
  'web.extract',
]);

export function ExternalProvidersPanel() {
  const queryClient = useQueryClient();
  const [hours, setHours] = useState<number>(24);
  const [drafts, setDrafts] = useState<Record<string, ExternalProviderPolicy>>({});
  const [conflictCap, setConflictCap] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const policiesQuery = useQuery({
    queryKey: ['external-provider-policies'],
    queryFn: listExternalProviderPolicies,
  });

  const healthQuery = useQuery({
    queryKey: ['external-adapter-health', hours],
    queryFn: () => listExternalAdapterHealth(hours),
  });

  const saveMutation = useMutation({
    mutationFn: (policy: ExternalProviderPolicy) =>
      updateExternalProviderPolicy(policy.capability, {
        expected_version: policy.version,
        tier0_enabled: policy.tier0_enabled,
        tier1_free_enabled: policy.tier1_free_enabled,
        tier2_paid_enabled: policy.tier2_paid_enabled,
        tier3_official_enabled: policy.tier3_official_enabled,
        pinned_adapters: Array.isArray(policy.pinned_adapters) ? policy.pinned_adapters : [],
        max_cost_per_call_usd: policy.max_cost_per_call_usd,
        daily_free_soft_cap: policy.daily_free_soft_cap,
        raw_cache_ttl_sec: policy.raw_cache_ttl_sec,
        breaker_fail_threshold: policy.breaker_fail_threshold,
        breaker_cooldown_sec: policy.breaker_cooldown_sec,
      }),
    onSuccess: (_updated, submitted) => {
      setConflictCap(null);
      setErrorMsg(null);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[submitted.capability];
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ['external-provider-policies'] });
      void queryClient.invalidateQueries({ queryKey: pullingEnvKeys.all });
    },
    onError: (err: unknown, submitted) => {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 409) {
        setConflictCap(submitted.capability);
        setErrorMsg(`Policy for ${submitted.capability} changed on the server. Reload before saving.`);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to update external provider policy');
      }
    },
  });

  const getEffective = (p: ExternalProviderPolicy): ExternalProviderPolicy => drafts[p.capability] ?? p;

  const patchDraft = (base: ExternalProviderPolicy, patch: Partial<ExternalProviderPolicy>) => {
    setDrafts((prev) => ({
      ...prev,
      [base.capability]: {
        ...(prev[base.capability] ?? base),
        ...patch,
      },
    }));
  };

  const discardDraft = (capability: string) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[capability];
      return next;
    });
    if (conflictCap === capability) {
      setConflictCap(null);
      setErrorMsg(null);
    }
  };

  return (
    <div className="space-y-6">
      <Panel
        title="External Provider Mesh — Capability Routing & Guardrails"
        description="Tier 0 (free native) and Tier 3 (official API) default on; Tier 1 (Monid free burst) and Tier 2 (Monid paid overflow) default off per capability."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void policiesQuery.refetch();
              void healthQuery.refetch();
            }}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      >
        {policiesQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : policiesQuery.isError ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            External provider policy state is currently unavailable. Retry when CMS is reachable.
          </div>
        ) : (
          <div className="space-y-4">
            {!policiesQuery.data?.schema_ready && (
              <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>
                  Migration <code dir="ltr">20261215010000_external_provider_mesh_and_data_economics.sql</code> has not been applied yet. Showing fail-safe defaults (read-only until migrated).
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <span>{errorMsg}</span>
                {conflictCap && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      discardDraft(conflictCap);
                      void policiesQuery.refetch();
                    }}
                  >
                    Reload latest
                  </Button>
                )}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Capability</th>
                    <th className="py-2 px-2 font-medium">Tier 0 Native</th>
                    <th className="py-2 px-2 font-medium">Tier 1 Free</th>
                    <th className="py-2 px-2 font-medium">Tier 2 Paid</th>
                    <th className="py-2 px-2 font-medium">Tier 3 Official</th>
                    <th className="py-2 px-2 font-medium">Max USD / Call</th>
                    <th className="py-2 px-2 font-medium">Free Cap / Day</th>
                    <th className="py-2 pl-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(policiesQuery.data?.policies ?? []).map((p) => {
                    const eff = getEffective(p);
                    const dirty = Boolean(drafts[p.capability]);
                    const isUnimplemented = UNIMPLEMENTED_CAPABILITIES.has(p.capability);
                    const rowDisabled = !Boolean(policiesQuery.data?.schema_ready) || isUnimplemented;
                    return (
                      <tr key={p.capability} className={isUnimplemented ? 'align-middle opacity-55' : 'align-middle'}>
                        <td className="py-2.5 pr-3 font-mono text-xs" dir="ltr">
                          <span>{p.capability}</span>
                          {isUnimplemented && (
                            <span className="ml-2 rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[10px] text-muted-foreground">
                              No adapter yet
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2">
                          <Switch
                            disabled={rowDisabled}
                            checked={eff.tier0_enabled}
                            onCheckedChange={(v) => patchDraft(p, { tier0_enabled: v })}
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <Switch
                            disabled={rowDisabled}
                            checked={eff.tier1_free_enabled}
                            onCheckedChange={(v) => patchDraft(p, { tier1_free_enabled: v })}
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <Switch
                            disabled={rowDisabled}
                            checked={eff.tier2_paid_enabled}
                            onCheckedChange={(v) => patchDraft(p, { tier2_paid_enabled: v })}
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <Switch
                            disabled={rowDisabled}
                            checked={eff.tier3_official_enabled}
                            onCheckedChange={(v) => patchDraft(p, { tier3_official_enabled: v })}
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <Input
                            dir="ltr"
                            disabled={rowDisabled}
                            className="h-7 w-28 font-mono text-xs"
                            value={eff.max_cost_per_call_usd}
                            onChange={(e) => patchDraft(p, { max_cost_per_call_usd: e.target.value })}
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <Input
                            dir="ltr"
                            type="number"
                            disabled={rowDisabled}
                            className="h-7 w-20 font-mono text-xs"
                            value={eff.daily_free_soft_cap}
                            onChange={(e) =>
                              patchDraft(p, { daily_free_soft_cap: Math.max(0, Number(e.target.value) || 0) })
                            }
                          />
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          {dirty ? (
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                className="h-7 px-2 text-xs"
                                disabled={saveMutation.isPending}
                                onClick={() => saveMutation.mutate(eff)}
                              >
                                <Save className="mr-1 h-3 w-3" />
                                Save
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => discardDraft(p.capability)}
                              >
                                <RotateCcw className="h-3 w-3" />
                              </Button>
                            </div>
                          ) : (
                            <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                              v{p.version}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>

      <Panel
        title="External Adapter Health, Drift & Cost Efficiency"
        description="Hourly per-adapter outcomes, latency, schema-drift rejections, and settled USD per yielded item."
        action={
          <div className="flex items-center gap-1.5">
            {[24, 168].map((h) => (
              <Button
                key={h}
                size="sm"
                variant={hours === h ? 'default' : 'outline'}
                onClick={() => setHours(h)}
              >
                {h === 24 ? '24h' : '7d'}
              </Button>
            ))}
          </div>
        }
      >
        {healthQuery.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : healthQuery.isError ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            Adapter health telemetry is currently unavailable.
          </div>
        ) : (healthQuery.data?.rollups?.length ?? 0) === 0 ? (
          <div className="rounded-md border border-dashed p-6 text-center text-xs text-muted-foreground">
            No external adapter rollups recorded in the last {hours} hours.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Capability</th>
                  <th className="py-2 px-2 font-medium">Adapter</th>
                  <th className="py-2 px-2 font-medium">Tier</th>
                  <th className="py-2 px-2 font-medium">OK / Empty</th>
                  <th className="py-2 px-2 font-medium">429 / Drift / Err</th>
                  <th className="py-2 px-2 font-medium">p50 / p95 ms</th>
                  <th className="py-2 px-2 font-medium">Settled USD</th>
                  <th className="py-2 pl-2 text-right font-medium">USD / Item</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {healthQuery.data!.rollups.map((r) => (
                  <tr key={`${r.window_start}-${r.capability}-${r.adapter_id}`}>
                    <td className="py-2 pr-3 font-mono" dir="ltr">{r.capability}</td>
                    <td className="py-2 px-2 font-mono text-[11px]" dir="ltr">{r.adapter_id}</td>
                    <td className="py-2 px-2">
                      <StatusPill value={r.tier <= 1 ? 'within' : 'unknown'}>{`T${r.tier}`}</StatusPill>
                    </td>
                    <td className="py-2 px-2 font-mono" dir="ltr">
                      {r.calls_ok} / {r.calls_empty}
                    </td>
                    <td className="py-2 px-2 font-mono" dir="ltr">
                      {r.calls_rate_limited} / {r.calls_schema_drift} / {r.calls_provider_err}
                    </td>
                    <td className="py-2 px-2 font-mono" dir="ltr">
                      {r.p50_latency_ms ?? '—'} / {r.p95_latency_ms ?? '—'}
                    </td>
                    <td className="py-2 px-2 font-mono" dir="ltr">
                      ${Number(r.settled_cost_usd).toFixed(5)}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono" dir="ltr">
                      {r.usd_per_ready_item != null ? `$${r.usd_per_ready_item.toFixed(6)}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
