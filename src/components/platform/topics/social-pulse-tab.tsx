'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flame, Pin, RefreshCw, ShieldBan, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  createTrendingOverride,
  deleteTrendingOverride,
  getSocialPulseStatus,
  listSocialPulseSignals,
  listTrendingOverrides,
  updateSocialPulsePolicy,
} from '@/lib/api/cms/social-pulse';

interface SocialPulseTabProps {
  onGoToProposals?: () => void;
}

export function SocialPulseTab({ onGoToProposals }: SocialPulseTabProps) {
  const qc = useQueryClient();
  const [action, setAction] = useState<'pin' | 'suppress'>('pin');
  const [queryKey, setQueryKey] = useState('');
  const [reason, setReason] = useState('');
  const [ttlHours, setTtlHours] = useState(24);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const statusQ = useQuery({ queryKey: ['social-pulse-status'], queryFn: getSocialPulseStatus });
  const signalsQ = useQuery({ queryKey: ['social-pulse-signals'], queryFn: listSocialPulseSignals });
  const overridesQ = useQuery({ queryKey: ['social-pulse-overrides'], queryFn: listTrendingOverrides });

  const toggleMut = useMutation({
    mutationFn: (enabled: boolean) => updateSocialPulsePolicy({ enabled }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['social-pulse-status'] });
    },
  });

  const createOvMut = useMutation({
    mutationFn: () =>
      createTrendingOverride({
        action,
        query_key: queryKey.trim(),
        reason: reason.trim(),
        ttl_hours: ttlHours,
      }),
    onSuccess: () => {
      setQueryKey('');
      setReason('');
      setErrorMsg(null);
      void qc.invalidateQueries({ queryKey: ['social-pulse-overrides'] });
      void qc.invalidateQueries({ queryKey: ['social-pulse-status'] });
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create override');
    },
  });

  const deleteOvMut = useMutation({
    mutationFn: (id: string) => deleteTrendingOverride(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['social-pulse-overrides'] });
      void qc.invalidateQueries({ queryKey: ['social-pulse-status'] });
    },
  });

  const status = statusQ.data;
  const signals = signalsQ.data?.signals ?? [];
  const overrides = overridesQ.data?.overrides ?? [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Flame className="h-4 w-4 text-amber-500" />
              Social Pulse &amp; Dynamic Search Trending
            </CardTitle>
            <CardDescription>
              PII-free Arabic comment demand clusters blending with News stories and active Topics for Wahb Mobile &amp; Web Search.
            </CardDescription>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="social-pulse-enabled" className="text-xs">
                Sweep enabled
              </Label>
              <Switch
                id="social-pulse-enabled"
                checked={Boolean(status?.policy.enabled)}
                disabled={toggleMut.isPending || statusQ.isLoading}
                onCheckedChange={(checked) => toggleMut.mutate(checked)}
              />
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void statusQ.refetch();
                void signalsQ.refetch();
                void overridesQ.refetch();
              }}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-md border p-3">
            <div className="text-xs font-semibold">Live Trending Preview (AR)</div>
            <div className="flex flex-wrap gap-1.5" dir="rtl">
              {(status?.preview_ar ?? []).map((it) => (
                <Badge key={it.id} variant={it.origin_badge === 'pinned' ? 'default' : 'secondary'}>
                  {it.label_ar || it.query}
                </Badge>
              ))}
              {!(status?.preview_ar?.length) && (
                <span className="text-xs text-muted-foreground">No items yet.</span>
              )}
            </div>
          </div>
          <div className="space-y-2 rounded-md border p-3">
            <div className="text-xs font-semibold">Live Trending Preview (EN)</div>
            <div className="flex flex-wrap gap-1.5">
              {(status?.preview_en ?? []).map((it) => (
                <Badge key={it.id} variant={it.origin_badge === 'pinned' ? 'default' : 'secondary'}>
                  {it.label_en || it.query}
                </Badge>
              ))}
              {!(status?.preview_en?.length) && (
                <span className="text-xs text-muted-foreground">No items yet.</span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Pin / Suppress Trending Overrides</CardTitle>
          <CardDescription>
            Overrides require an explicit editorial reason and expire automatically after their TTL.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}
          <div className="grid gap-2 sm:grid-cols-5">
            <select
              className="rounded-md border border-input bg-background px-2.5 py-2 text-xs"
              value={action}
              onChange={(e) => setAction(e.target.value as 'pin' | 'suppress')}
            >
              <option value="pin">Pin to top</option>
              <option value="suppress">Suppress</option>
            </select>
            <Input
              placeholder="Query / topic label"
              value={queryKey}
              onChange={(e) => setQueryKey(e.target.value)}
            />
            <Input
              placeholder="Reason (required)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="sm:col-span-2"
            />
            <div className="flex gap-1.5">
              <Input
                type="number"
                min={1}
                max={720}
                value={ttlHours}
                onChange={(e) => setTtlHours(Number(e.target.value) || 24)}
                className="w-20"
                title="TTL hours"
              />
              <Button
                size="sm"
                disabled={!queryKey.trim() || !reason.trim() || createOvMut.isPending}
                onClick={() => createOvMut.mutate()}
              >
                Add
              </Button>
            </div>
          </div>

          {overrides.length > 0 && (
            <div className="divide-y rounded-md border">
              {overrides.map((ov) => (
                <div key={ov.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    {ov.action === 'pin' ? (
                      <Pin className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <ShieldBan className="h-3.5 w-3.5 text-destructive" />
                    )}
                    <span className="font-medium">{ov.query_key}</span>
                    <span className="text-muted-foreground">— {ov.reason}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0"
                    onClick={() => deleteOvMut.mutate(ov.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm">Demand-vs-Supply Signals ({signals.length})</CardTitle>
            <CardDescription>
              High-momentum unmapped &quot;asked_for&quot; clusters automatically queue pending Topic Proposals ({status?.pending_demand_proposals ?? 0} pending).
            </CardDescription>
          </div>
          {onGoToProposals && (
            <Button size="sm" variant="outline" onClick={onGoToProposals}>
              View Topic Proposals
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {signals.length === 0 ? (
            <p className="text-xs text-muted-foreground">No active Social Pulse demand signals yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-[11px] text-muted-foreground">
                    <th className="py-2 pr-3">Cluster</th>
                    <th className="py-2 px-2">Intent</th>
                    <th className="py-2 px-2 text-right">Mentions</th>
                    <th className="py-2 px-2 text-right">Platforms</th>
                    <th className="py-2 pl-2 text-right">Momentum</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {signals.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 pr-3 font-medium">{s.label_ar || s.label_en}</td>
                      <td className="py-2 px-2">
                        <Badge variant="outline">{s.intent_kind}</Badge>
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums">{s.mention_count}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{s.source_platform_count}</td>
                      <td className="py-2 pl-2 text-right tabular-nums">{(s.momentum_score * 100).toFixed(0)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
