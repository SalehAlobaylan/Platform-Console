'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  useRepairTranscriptionSweep,
  useTranscriptionConfig,
  useUpdateTranscriptionConfig,
} from '@/hooks/use-transcription';
import { MediaActivityDrawer } from './media-drawers';

/**
 * Compact, collapsible Speech-to-Text & monthly budget control bar backed by
 * CMS transcription_config. Keeps the Media Library browsing surface clean by
 * default while keeping live spend, engine, and toggles 1 click away.
 */
export function SttSettingsCard() {
  const { data: config, isLoading } = useTranscriptionConfig();
  const update = useUpdateTranscriptionConfig();
  const repairSweep = useRepairTranscriptionSweep();

  const [expanded, setExpanded] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [autoStt, setAutoStt] = useState(false);
  const [autoRepair, setAutoRepair] = useState(false);
  const [budgetCap, setBudgetCap] = useState('0');
  const [reviewThreshold, setReviewThreshold] = useState('0.75');
  const [repairThreshold, setRepairThreshold] = useState('0.45');

  useEffect(() => {
    if (config) {
      setAutoStt(config.auto_stt_enabled);
      setAutoRepair(config.auto_repair_enabled);
      setBudgetCap(String(config.monthly_budget_cap_usd ?? 0));
      setReviewThreshold(String(config.quality_review_threshold ?? 0.75));
      setRepairThreshold(String(config.quality_auto_repair_threshold ?? 0.45));
    }
  }, [config]);

  const dirty =
    !!config &&
    (autoStt !== config.auto_stt_enabled ||
      autoRepair !== config.auto_repair_enabled ||
      Number(budgetCap) !== config.monthly_budget_cap_usd ||
      Number(reviewThreshold) !== config.quality_review_threshold ||
      Number(repairThreshold) !== config.quality_auto_repair_threshold);

  const resetDraft = () => {
    if (!config) return;
    setAutoStt(config.auto_stt_enabled);
    setAutoRepair(config.auto_repair_enabled);
    setBudgetCap(String(config.monthly_budget_cap_usd ?? 0));
    setReviewThreshold(String(config.quality_review_threshold ?? 0.75));
    setRepairThreshold(String(config.quality_auto_repair_threshold ?? 0.45));
  };

  const save = () => {
    update.mutate({
      auto_stt_enabled: autoStt,
      auto_repair_enabled: autoRepair,
      monthly_budget_cap_usd: Number(budgetCap) || 0,
      quality_review_threshold: Number(reviewThreshold) || 0,
      quality_auto_repair_threshold: Number(repairThreshold) || 0,
    });
  };

  const spendUsd = config?.monthly_spend_usd ?? 0;
  const reservedUsd = config?.monthly_reserved_usd ?? 0;
  const capUsd = config?.monthly_budget_cap_usd ?? 0;
  const usedPct =
    capUsd > 0 ? Math.min(100, Math.round(((spendUsd + reservedUsd) / capUsd) * 100)) : 0;

  return (
    <div className="rounded-xl border border-border/80 bg-card shadow-sm">
      {/* Compact Always-Visible Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                Speech-to-Text
              </span>
              {config && (
                <>
                  <Badge variant="outline" className="text-[11px]">
                    {config.provider}
                  </Badge>
                  <Badge
                    variant={config.auto_stt_enabled ? 'success' : 'secondary'}
                    className="text-[11px]"
                  >
                    Auto-STT {config.auto_stt_enabled ? 'ON' : 'OFF'}
                  </Badge>
                  {config.auto_repair_enabled && (
                    <Badge variant="outline" className="text-[11px]">
                      Auto-repair ON
                    </Badge>
                  )}
                </>
              )}
            </div>
            {isLoading || !config ? (
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> Loading STT policy…
              </p>
            ) : (
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  Spent:{' '}
                  <strong className="font-medium text-foreground">
                    ${spendUsd.toFixed(2)}
                  </strong>
                  {capUsd > 0 ? ` / $${capUsd.toFixed(2)}` : ' (no cap)'}
                </span>
                {reservedUsd > 0 && (
                  <span className="tabular-nums">
                    Reserved: ${reservedUsd.toFixed(2)}
                  </span>
                )}
                {capUsd > 0 && (
                  <span className="hidden items-center gap-1.5 sm:inline-flex">
                    <span className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                      <span
                        className={`block h-full rounded-full ${
                          usedPct >= 90
                            ? 'bg-destructive'
                            : usedPct >= 70
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${usedPct}%` }}
                      />
                    </span>
                    <span className="tabular-nums text-[11px]">{usedPct}%</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={repairSweep.isPending}
            onClick={() => repairSweep.mutate(100)}
            title="Queue repair jobs for weak transcripts"
          >
            {repairSweep.isPending ? (
              <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wrench className="me-1.5 h-3.5 w-3.5" />
            )}
            Repair sweep
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setActivityOpen(true)}
          >
            <Activity className="me-1.5 h-3.5 w-3.5" />
            STT activity
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isLoading || !config}
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
          >
            <SlidersHorizontal className="me-1.5 h-3.5 w-3.5" />
            {expanded ? 'Hide settings' : 'STT settings'}
            <ChevronDown
              className={`ms-1.5 h-3.5 w-3.5 transition-transform ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </Button>
        </div>
      </div>

      <MediaActivityDrawer
        open={activityOpen}
        onOpenChange={setActivityOpen}
      />

      {/* Expandable Settings Body */}
      {expanded && config && (
        <div className="space-y-4 border-t border-border/60 bg-muted/15 px-4 py-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            When Auto-STT is enabled, auto-generated captions and caption-less
            media are upgraded automatically within your monthly budget cap. Turn
            off for manual batch-only STT.
          </p>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 p-3 text-sm">
              <span>
                <span className="block font-medium text-foreground">
                  Auto-run STT
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Upgrade auto-captions &amp; caption-less media automatically.
                </span>
              </span>
              <Switch
                aria-label="Auto-run STT on auto-captions and caption-less media"
                checked={autoStt}
                onCheckedChange={setAutoStt}
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 p-3 text-sm">
              <span>
                <span className="block font-medium text-foreground">
                  Auto-repair weak transcripts
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Queue repair when quality scoring marks transcripts repairable.
                </span>
              </span>
              <Switch
                aria-label="Auto-repair weak transcripts"
                checked={autoRepair}
                onCheckedChange={setAutoRepair}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="budget-cap" className="text-xs">
                Monthly budget cap (USD)
              </Label>
              <Input
                id="budget-cap"
                type="number"
                min="0"
                step="1"
                value={budgetCap}
                onChange={(e) => setBudgetCap(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">0 = no cap</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="review-threshold" className="text-xs">
                Review threshold (0–1)
              </Label>
              <Input
                id="review-threshold"
                type="number"
                min="0"
                max="1"
                step="0.05"
                value={reviewThreshold}
                onChange={(e) => setReviewThreshold(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="repair-threshold" className="text-xs">
                Auto-repair threshold (0–1)
              </Label>
              <Input
                id="repair-threshold"
                type="number"
                min="0"
                max="1"
                step="0.05"
                value={repairThreshold}
                onChange={(e) => setRepairThreshold(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/50 pt-3">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!dirty || update.isPending}
              onClick={resetDraft}
            >
              Discard
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={save}
              disabled={!dirty || update.isPending}
            >
              {update.isPending && (
                <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
              )}
              Save STT settings
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
