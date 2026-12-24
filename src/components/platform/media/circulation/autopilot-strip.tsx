'use client';

import { useState } from 'react';
import { Lock, History } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type {
    MediaAutopilotStatus,
    MediaCirculationPolicy,
} from '@/types/platform/media-circulation';
import { AutopilotRunsSheet } from './autopilot-runs-sheet';

interface AutopilotStripProps {
    autopilot: MediaAutopilotStatus;
    policy: MediaCirculationPolicy;
    savingPolicy: boolean;
    embedded?: boolean;
    onSavePolicy: (data: Partial<MediaCirculationPolicy>) => void;
}

/**
 * Autopilot is temporarily gated while scoped agent/workload token auth
 * (ISSUE-002) is being designed. Controls stay visibly locked/muted while
 * read-only run history remains inspectable.
 */
export function AutopilotStrip({ autopilot, embedded = false }: AutopilotStripProps) {
    const [runsOpen, setRunsOpen] = useState(false);
    const earned = autopilot.trust.filter((t) => t.earned);

    return (
        <div
            className={
                embedded
                    ? 'relative px-5 py-4'
                    : 'relative overflow-hidden rounded-xl border border-border/80 bg-card/60 p-3.5'
            }
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-400">
                        <Lock className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-foreground/90">Autopilot</span>
                            <Badge
                                variant="outline"
                                className="border-amber-500/30 bg-amber-500/10 px-2 py-0 text-[10px] font-semibold uppercase tracking-wide text-amber-300"
                            >
                                Temporarily disabled · Agent token system
                            </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Paused pending scoped workload/agent token authentication (ISSUE-002). Manual triage remains active.
                        </p>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <div
                        className="pointer-events-none hidden select-none items-center gap-1.5 opacity-40 blur-[1.5px] sm:flex"
                        aria-hidden="true"
                    >
                        <span className="rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground">
                            Trust {earned.length}/{autopilot.trust.length || 0}
                        </span>
                        <span className="rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground">
                            Enable (Observe)
                        </span>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setRunsOpen(true)}>
                        <History className="mr-1.5 h-3.5 w-3.5" />
                        Runs &amp; ledger
                    </Button>
                </div>
            </div>

            <AutopilotRunsSheet open={runsOpen} onOpenChange={setRunsOpen} />
        </div>
    );
}
