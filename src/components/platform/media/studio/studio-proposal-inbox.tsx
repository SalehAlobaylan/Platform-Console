'use client';

import Link from '@/lib/console-link';
import { AlertTriangle, Check, ExternalLink, RefreshCw, X } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    useResolveStudioAutopilotProposal,
    useStudioAutopilotProposals,
} from '@/hooks/use-media-studio-autopilot';
import type { MediaStudioProposalInboxItem } from '@/types/platform/media-studio-autopilot';

function actionLabel(proposal: MediaStudioProposalInboxItem['proposal']): string {
    return proposal === 'publish' ? 'Publish chapter' : 'Reject chapter';
}

function ageLabel(hours: number): string {
    if (hours < 1) return '<1h';
    if (hours < 48) return `${Math.floor(hours)}h`;
    return `${Math.floor(hours / 24)}d`;
}

function formatDurationSec(sec?: number | null): string | null {
    if (sec == null || !Number.isFinite(sec) || sec <= 0) return null;
    const total = Math.round(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

export function StudioProposalInbox() {
    const proposals = useStudioAutopilotProposals();
    const resolve = useResolveStudioAutopilotProposal();

    const handleDecision = (item: MediaStudioProposalInboxItem, approve: boolean) => {
        if (!approve) {
            const ok = window.confirm(
                `Reject "${item.title || 'this chapter'}"? Rejected chapters will not be published to Pods.`
            );
            if (!ok) return;
        }
        resolve.mutate({ chapterId: item.chapter_id, actionId: item.action_id, approve });
    };

    const items = proposals.data ?? [];

    return (
        <Card className={items.length > 0 ? 'border-[#D7A83E]/40' : undefined}>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-2">
                <div>
                    <div className="flex items-center gap-2">
                        <CardTitle className="text-base">Human decision inbox</CardTitle>
                        {items.length > 0 && (
                            <Badge className="bg-[#D7A83E]/20 text-[#D7A83E]">{items.length} waiting</Badge>
                        )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Machine drafts are advisory. Your decision uses the same chapter review action as the triage queue.
                    </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => proposals.refetch()} disabled={proposals.isFetching} aria-label="Refresh proposal inbox">
                    <RefreshCw className={proposals.isFetching ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
                </Button>
            </CardHeader>
            <CardContent className="space-y-3">
                {proposals.isLoading && <p className="text-sm text-muted-foreground">Loading proposals…</p>}
                {proposals.isError && (
                    <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
                        <span>Could not load proposal drafts.</span>
                        <Button size="sm" variant="outline" onClick={() => proposals.refetch()}>Retry</Button>
                    </div>
                )}
                {!proposals.isLoading && !proposals.isError && items.length === 0 && (
                    <p className="rounded-md border border-dashed p-3.5 text-xs text-muted-foreground">
                        No drafted cases are waiting for a decision.
                    </p>
                )}
                {items.map((item) => {
                    const acceptApprove = item.proposal === 'publish';
                    const overrideApprove = !acceptApprove;
                    const duration = formatDurationSec(item.duration_sec);
                    const studioHref = item.parent_id
                        ? `/platform/media/atomization?tab=studio&item=${encodeURIComponent(item.parent_id)}&chapter=${encodeURIComponent(item.chapter_id)}`
                        : '/platform/media/atomization?tab=studio';

                    const checks = [
                        { label: 'Duration', ok: item.checked?.duration_ok },
                        { label: 'No sponsor overlap', ok: item.checked?.no_sponsor_overlap },
                        { label: 'Clean start', ok: item.checked?.coherent_start },
                        { label: 'Clean end', ok: item.checked?.coherent_end },
                    ];

                    return (
                        <article key={item.action_id} className="rounded-md border border-[#D7A83E]/35 bg-[#D7A83E]/[0.04] p-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="outline">Draft: {actionLabel(item.proposal)}</Badge>
                                {duration && <Badge variant="outline" className="font-mono">{duration}</Badge>}
                                {item.review_code && <Badge variant="secondary" className="font-mono text-[11px]">{item.review_code}</Badge>}
                                <Badge variant={item.aged ? 'destructive' : 'secondary'}>{ageLabel(item.age_hours)} old</Badge>
                                <span className="ml-auto font-mono text-xs text-muted-foreground">{Math.round(item.confidence * 100)}% confidence</span>
                            </div>

                            <p className="mt-2 text-sm font-medium text-foreground" dir="auto">{item.title || 'Untitled chapter'}</p>
                            {item.review_reason && (
                                <p className="mt-1 text-xs text-amber-300/90" dir="auto">{item.review_reason}</p>
                            )}

                            {item.checked && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {checks.map((c) => (
                                        <span
                                            key={c.label}
                                            className={
                                                c.ok
                                                    ? 'inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] text-emerald-300'
                                                    : 'inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-300'
                                            }
                                        >
                                            {c.ok ? <Check className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                                            {c.label}
                                        </span>
                                    ))}
                                </div>
                            )}

                            <blockquote className="mt-3 border-l-2 border-[#D7A83E] pl-3 text-sm leading-relaxed text-muted-foreground" dir="auto">
                                {item.rationale}
                            </blockquote>

                            <div className="mt-3 flex flex-wrap gap-2">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    render={
                                        <Link href={studioHref}>
                                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                                            Open Studio
                                        </Link>
                                    }
                                />
                                <Button
                                    size="sm"
                                    variant={acceptApprove ? 'default' : 'destructive'}
                                    onClick={() => handleDecision(item, acceptApprove)}
                                    disabled={resolve.isPending}
                                >
                                    <Check className="mr-1.5 h-3.5 w-3.5" />
                                    Accept: {actionLabel(item.proposal)}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleDecision(item, overrideApprove)}
                                    disabled={resolve.isPending}
                                >
                                    <X className="mr-1.5 h-3.5 w-3.5" />
                                    Override: {actionLabel(overrideApprove ? 'publish' : 'reject')}
                                </Button>
                            </div>
                        </article>
                    );
                })}
            </CardContent>
        </Card>
    );
}
