'use client';

import { Loader2, Play, AlertTriangle, Clock, DollarSign, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PullOriginBadge } from '@/components/platform/sources/pulling/pull-origin-badge';
import { usePreviewSource } from '@/hooks/use-source-preview';
import { PreviewTable } from './preview-table';
import { buildApiConfig } from './types';
import type { WizardState } from './types';
import type { PreviewSourceResponse, SourceType } from '@/types/platform/source';

interface StepPreviewProps {
    state: WizardState;
    onResult: (result: PreviewSourceResponse | null) => void;
}

export function StepPreview({ state, onResult }: StepPreviewProps) {
    const preview = usePreviewSource();
    const result = state.previewResult;

    const canPreview = state.type !== null && state.type !== 'MANUAL' && state.feedUrl.trim() !== '';

    const runPreview = () => {
        if (!canPreview) return;
        preview.mutate(
            {
                sourceType: state.type as SourceType,
                url: state.feedUrl.trim(),
                settings: buildApiConfig(state),
                limit: 10,
            },
            {
                onSuccess: (data) => onResult(data),
            }
        );
    };

    if (state.type === 'MANUAL') {
        return (
            <div className="rounded-md border bg-muted/30 p-4 text-sm text-muted-foreground">
                Manual sources don&apos;t fetch — preview is skipped.
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <p className="text-sm">
                        Fetch a small sample from <code>{state.feedUrl || '—'}</code> without saving.
                    </p>
                    <p className="text-xs text-muted-foreground">
                        Confirms the URL works and shows what will actually be ingested.
                    </p>
                </div>
                <Button
                    type="button"
                    onClick={runPreview}
                    disabled={!canPreview || preview.isPending}
                >
                    {preview.isPending ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Fetching…
                        </>
                    ) : (
                        <>
                            <Play className="mr-2 h-4 w-4" />
                            {result ? 'Re-run preview' : 'Preview sample items'}
                        </>
                    )}
                </Button>
            </div>

            {result && (
                <div className="space-y-3">
                    {result.pull_trace && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-2.5 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                                <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span className="font-medium text-foreground">Pulled via</span>
                                <PullOriginBadge
                                    sourceType={state.type ?? 'RSS'}
                                    originCode={result.pull_trace.origin}
                                    originLabel={result.pull_trace.origin_label}
                                />
                                <code className="rounded bg-background/80 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                                    {result.pull_trace.adapter_id || 'direct'}
                                </code>
                            </div>
                            <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
                                <span className="inline-flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {result.pull_trace.latency_ms}ms
                                </span>
                                <span className="inline-flex items-center gap-0.5">
                                    <DollarSign className="h-3 w-3" />
                                    {Number(result.pull_trace.settled_cost_usd || 0).toFixed(6)}
                                </span>
                                <span>{result.pull_trace.cached ? 'cached' : 'live'}</span>
                            </div>
                        </div>
                    )}
                    {result.errors > 0 && result.fetched === 0 && result.message && (
                        <div
                            role="alert"
                            className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                        >
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{result.message}</span>
                        </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                        <Badge variant="success">Fetched: {result.fetched}</Badge>
                        <Badge variant="secondary">Normalized: {result.normalized}</Badge>
                        <Badge variant="secondary">Skipped: {result.skipped}</Badge>
                        {result.errors > 0 && (
                            <Badge variant="destructive">Errors: {result.errors}</Badge>
                        )}
                        {result.message && !(result.errors > 0 && result.fetched === 0) && (
                            <span className="text-xs text-muted-foreground">
                                {result.message}
                            </span>
                        )}
                    </div>
                    <PreviewTable items={result.items} />
                </div>
            )}

            {!result && !preview.isPending && (
                <div className="flex items-start gap-2 rounded-md border border-yellow-500/30 bg-yellow-500/5 p-3 text-sm">
                    <AlertTriangle className="mt-0.5 h-4 w-4 text-yellow-600" />
                    <div>
                        <p className="font-medium">Recommended: confirm what will be ingested.</p>
                        <p className="text-xs text-muted-foreground">
                            You can skip this step, but previewing catches bad URLs and overly
                            strict filters before the source is created.
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}
