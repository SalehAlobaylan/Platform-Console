'use client';

import { Lock, Unlock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    useLockStudioTrustCode,
    useUnlockStudioTrustCode,
} from '@/hooks/use-media-studio-autopilot';
import type {
    MediaStudioAutopilotPolicy,
    StudioReasonCodeTrust,
} from '@/types/platform/media-studio-autopilot';

interface Props {
    trust: StudioReasonCodeTrust[];
    policy: MediaStudioAutopilotPolicy;
}

/**
 * How close each reason code is to earning auto-publish. A code auto-publishes
 * only when all three thresholds are met AND the operator has not locked it off.
 */
export function StudioTrustProgress({ trust, policy }: Props) {
    const lockCode = useLockStudioTrustCode();
    const unlockCode = useUnlockStudioTrustCode();
    const pending = lockCode.isPending || unlockCode.isPending;

    return (
        <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold">
                <span className="font-editorial">Trust to auto-publish</span>
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
                A code auto-publishes only after enough human decisions prove the call is safe.
                Lock any code to force human review even if thresholds are met.
            </p>

            <div className="mt-3 space-y-4">
                {trust.map((t) => {
                    const decisionsPct = clamp((t.decisions / policy.trust_min_decisions) * 100);
                    const approveOk = t.decisions > 0 && t.approve_pct >= policy.trust_min_approve_pct;
                    const reversalOk = t.reversal_pct < policy.trust_max_reversal_pct;
                    const decisionsOk = t.decisions >= policy.trust_min_decisions;
                    return (
                        <div key={t.code}>
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs">{t.code}</span>
                                    {t.locked_off ? (
                                        <Badge className="bg-rose-500/15 text-rose-300">
                                            locked off
                                        </Badge>
                                    ) : (
                                        <Badge
                                            className={
                                                t.earned
                                                    ? 'bg-emerald-500/15 text-emerald-300'
                                                    : 'bg-muted text-muted-foreground'
                                            }
                                        >
                                            {t.earned ? 'earned' : 'earning'}
                                        </Badge>
                                    )}
                                </div>
                                {t.locked_off ? (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 text-xs"
                                        disabled={pending}
                                        onClick={() => unlockCode.mutate(t.code)}
                                    >
                                        <Unlock className="mr-1 h-3 w-3" />
                                        Unlock
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 text-xs"
                                        disabled={pending}
                                        onClick={() =>
                                            lockCode.mutate({
                                                code: t.code,
                                                reason: 'Operator locked off auto-publish',
                                            })
                                        }
                                    >
                                        <Lock className="mr-1 h-3 w-3" />
                                        Lock off
                                    </Button>
                                )}
                            </div>
                            <Bar
                                label={`Human decisions ${t.decisions}/${policy.trust_min_decisions}`}
                                pct={decisionsPct}
                                ok={decisionsOk}
                            />
                            <Bar
                                label={`Approve rate ${t.approve_pct.toFixed(0)}% (need ≥${policy.trust_min_approve_pct}%)`}
                                pct={clamp(t.approve_pct)}
                                ok={approveOk}
                                threshold={policy.trust_min_approve_pct}
                            />
                            <Bar
                                label={`Reversal ${t.reversal_pct.toFixed(0)}% (need <${policy.trust_max_reversal_pct}%)`}
                                pct={clamp(t.reversal_pct)}
                                ok={reversalOk}
                                invert
                                threshold={policy.trust_max_reversal_pct}
                            />
                        </div>
                    );
                })}
                {trust.length === 0 && (
                    <p className="text-xs text-muted-foreground">No auto-publish candidate codes.</p>
                )}
            </div>
        </section>
    );
}

function Bar({ label, pct, ok, threshold, invert }: { label: string; pct: number; ok: boolean; threshold?: number; invert?: boolean }) {
    const fill = ok ? '#34d399' : invert && pct > 0 ? '#fb7185' : '#e0a92e';
    return (
        <div className="mb-1.5">
            <div className="mb-0.5 flex justify-between text-[11px] text-muted-foreground">
                <span>{label}</span>
            </div>
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: fill }} />
                {threshold != null && (
                    <div className="absolute top-0 h-full w-px bg-foreground/40" style={{ left: `${clamp(threshold)}%` }} />
                )}
            </div>
        </div>
    );
}

function clamp(n: number): number {
    return Math.max(0, Math.min(100, n));
}
