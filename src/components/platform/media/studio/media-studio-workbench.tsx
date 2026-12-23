'use client';

import { useBlocker } from '@tanstack/react-router';
import { leavesStudioDraft } from '@/lib/studio/history-guard';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from '@/lib/console-link';
import {
    AlertTriangle,
    AudioLines,
    Clock3,
    Columns2,
    FileText,
    GitCompare,
    HardDrive,
    Keyboard,
    Loader2,
    Plus,
    RefreshCw,
    Save,
    Scissors,
    ShieldCheck,
    Sparkles,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { StudioPlayer } from '@/components/platform/media/studio/player';
import { Timeline } from '@/components/platform/media/studio/timeline';
import { ChapterList } from '@/components/platform/media/studio/chapter-list';
import { TranscriptPanel } from '@/components/platform/media/studio/transcript-panel';
import { GenerateDialog } from '@/components/platform/media/studio/generate-dialog';
import { SourceLegend } from '@/components/platform/media/studio/source-legend';
import { ChapterDraftControls } from './chapter-draft-controls';
import {
    studioKeys,
    useStudio,
    useGenerateChapters,
    useSaveChapters,
    useSaveTranscript,
    useApproveTranscript,
    useUnapproveTranscript,
    useTranscriptCompare,
    useOverridePrescreen,
} from '@/hooks/use-studio';
import { useTriggerStt } from '@/hooks/use-transcription';
import {
    addChapterAt,
    deleteChapterAt,
    deriveEnds,
    formatMs,
    moveBoundary,
    normalize,
    updateChapter,
} from '@/lib/studio/chapters';
import { peakStartsMs } from '@/lib/studio/heatmap';
import { cn } from '@/lib/utils';
import type {
    GenerateChaptersRequest,
    StudioChapter,
    StudioSegment,
    TranscriptCompareCandidate,
} from '@/types/platform/studio';
import type {
    TranscriptQualityStatus,
    TranscriptionJobStatus,
} from '@/types/platform/content';

interface MediaStudioWorkbenchProps {
    id: string;
    selectedChapterId?: string | null;
    compact?: boolean;
}

type StudioPaneMode = 'split' | 'chapters' | 'transcript';

const JOB_STATUS_LABELS: Record<TranscriptionJobStatus, string> = {
    queued: 'Queued',
    running: 'Running',
    skipped: 'Skipped',
    succeeded: 'Succeeded',
    failed: 'Failed',
    writeback_failed: 'Writeback failed',
    canceled: 'Canceled',
};
const JOB_STATUS_VARIANTS: Record<
    TranscriptionJobStatus,
    'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline' | 'info'
> = {
    queued: 'secondary',
    running: 'info',
    skipped: 'outline',
    succeeded: 'success',
    failed: 'destructive',
    writeback_failed: 'destructive',
    canceled: 'outline',
};
const QUALITY_STATUS_LABELS: Record<TranscriptQualityStatus, string> = {
    ok: 'OK',
    needs_review: 'Needs review',
    auto_repair: 'Auto repair',
};
const QUALITY_STATUS_VARIANTS: Record<
    TranscriptQualityStatus,
    'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline' | 'info'
> = {
    ok: 'success',
    needs_review: 'warning',
    auto_repair: 'destructive',
};
const MB = 1024 * 1024;
const LARGE_MEDIA_WARNING_BYTES = 500 * MB;

function formatBytes(bytes?: number, emptyLabel = 'Untracked'): string {
    if (!bytes || bytes <= 0) return emptyLabel;
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit += 1;
    }
    const precision = value >= 10 || unit === 0 ? 0 : 1;
    return `${value.toFixed(precision)} ${units[unit]}`;
}

function formatDateShort(value?: string): string {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function candidateLabel(candidate: TranscriptCompareCandidate): string {
    if (candidate.kind === 'active') return 'Active transcript';
    if (candidate.kind === 'youtube_caption') return 'YouTube caption';
    if (candidate.kind === 'stt') return 'STT transcript';
    if (candidate.kind === 'version') return 'Version snapshot';
    return 'Transcript';
}

function CandidatePane({ candidate, query }: { candidate: TranscriptCompareCandidate; query: string }) {
    const q = query.trim().toLowerCase();
    const segments = q
        ? candidate.segments.filter((seg) => seg.text.toLowerCase().includes(q))
        : candidate.segments.slice(0, 80);
    return (
        <div className="min-w-0 rounded-lg border border-border/80 bg-muted/15 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge variant={candidate.kind === 'active' ? 'default' : 'secondary'}>{candidateLabel(candidate)}</Badge>
                {candidate.source && <Badge variant="outline">{candidate.source}</Badge>}
                {candidate.provider && <span className="text-xs text-muted-foreground">{candidate.provider}</span>}
            </div>
            <div className="mb-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                {candidate.word_count} words · {candidate.segment_count} segments · {Math.round(candidate.similarity * 100)}% similar · Δ {candidate.difference_count}
            </div>
            <div className="max-h-80 space-y-1 overflow-y-auto text-sm">
                {segments.length > 0 ? segments.map((seg, index) => (
                    <div key={`${candidate.id}-${index}`} className="rounded bg-background/60 px-2 py-1">
                        <span className="mr-2 font-mono text-xs text-muted-foreground tabular-nums">{Math.round(seg.start)}s</span>
                        <span dir="auto">{seg.text}</span>
                    </div>
                )) : (
                    <p className="py-8 text-center text-sm text-muted-foreground">No matching segments.</p>
                )}
            </div>
        </div>
    );
}

export function MediaStudioWorkbench({ id, selectedChapterId, compact = false }: MediaStudioWorkbenchProps) {
    const { data, isLoading } = useStudio(id);

    const mediaRef = useRef<HTMLVideoElement | null>(null);
    const transcriptSearchRef = useRef<HTMLInputElement | null>(null);
    const initedRef = useRef<string | null>(null);

    const [chapters, setChapters] = useState<StudioChapter[]>([]);
    const [segments, setSegments] = useState<StudioSegment[]>([]);
    const [durationMs, setDurationMs] = useState(0);
    const [currentMs, setCurrentMs] = useState(0);
    const [chaptersDirty, setChaptersDirty] = useState(false);
    const [transcriptDirty, setTranscriptDirty] = useState(false);
    const [paneMode, setPaneMode] = useState<StudioPaneMode>('split');
    const [generateOpen, setGenerateOpen] = useState(false);
    const [compareOpen, setCompareOpen] = useState(false);
    const [compareQuery, setCompareQuery] = useState('');
    const [selectedCompareIndex, setSelectedCompareIndex] = useState(0);
    const [approveOpen, setApproveOpen] = useState(false);
    const [approvalReason, setApprovalReason] = useState('');
    const [sttOpen, setSttOpen] = useState(false);

    const queryClient = useQueryClient();
    const triggerStt = useTriggerStt();
    const generate = useGenerateChapters(id);
    const saveChaptersMut = useSaveChapters(id);
    const saveTranscriptMut = useSaveTranscript(id);
    const approveTranscript = useApproveTranscript(id);
    const unapproveTranscript = useUnapproveTranscript(id);
    const overridePrescreen = useOverridePrescreen(id);
    const compare = useTranscriptCompare(id, compareOpen);

    // Init working state once per item (refetches after save won't clobber edits).
    useEffect(() => {
        if (data && initedRef.current !== id) {
            initedRef.current = id;
            const dur = (data.content.duration_sec ?? 0) * 1000;
            setDurationMs(dur);
            setChapters(data.chapters);
            setSegments(data.transcript?.segments ?? []);
        }
    }, [data, id]);

    const dirty = chaptersDirty || transcriptDirty;
    useBlocker({
        disabled: !dirty,
        enableBeforeUnload: dirty,
        shouldBlockFn: ({ current, next }) =>
            leavesStudioDraft(current, next) &&
            !window.confirm('Leave Media Studio and discard unsaved changes?'),
    });

    const seek = useCallback((ms: number) => {
        if (mediaRef.current) mediaRef.current.currentTime = ms / 1000;
        setCurrentMs(ms);
    }, []);

    useEffect(() => {
        if (!selectedChapterId || chapters.length === 0) return;
        const selected = chapters.find((chapter) =>
            chapter.id === selectedChapterId || chapter.child_content_item_id === selectedChapterId
        );
        if (selected) seek(selected.start_ms);
    }, [chapters, seek, selectedChapterId]);

    const onDurationMs = (ms: number) => {
        if (ms > 0) {
            setDurationMs(ms);
            setChapters((prev) => deriveEnds(prev, ms));
        }
    };

    // Chapter edit handlers (client working set).
    const editChapters = useCallback((next: StudioChapter[]) => {
        setChapters(next);
        setChaptersDirty(true);
    }, []);
    const handleAddAtPlayhead = useCallback(() => {
        editChapters(addChapterAt(chapters, currentMs, durationMs));
    }, [chapters, currentMs, durationMs, editChapters]);
    const handleAddAtPeaks = () => {
        const peaks = peakStartsMs(data?.content.heatmap ?? [], durationMs, 5);
        let next = chapters;
        for (const ms of peaks) next = addChapterAt(next, ms, durationMs, 'Highlight');
        editChapters(next);
    };
    const handleDelete = (i: number) => editChapters(deleteChapterAt(chapters, i, durationMs));
    const handleUpdate = (i: number, patch: Partial<Pick<StudioChapter, 'title' | 'summary'>>) =>
        editChapters(updateChapter(chapters, i, patch));
    const handleMoveBoundary = (i: number, ms: number) =>
        editChapters(moveBoundary(chapters, i, ms, durationMs));

    useEffect(() => {
        const isTyping = (target: EventTarget | null) => {
            const el = target as HTMLElement | null;
            if (!el) return false;
            return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable;
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
            if (generateOpen || compareOpen || approveOpen || sttOpen) return;
            if (isTyping(event.target)) return;
            if (event.key === ' ') {
                event.preventDefault();
                const media = mediaRef.current;
                if (!media) return;
                if (media.paused) void media.play();
                else media.pause();
            } else if (event.key.toLowerCase() === 'j') {
                const prev = [...segments].reverse().find((seg) => seg.start * 1000 < currentMs - 250);
                if (prev) seek(prev.start * 1000);
            } else if (event.key.toLowerCase() === 'k') {
                const next = segments.find((seg) => seg.start * 1000 > currentMs + 250);
                if (next) seek(next.start * 1000);
            } else if (event.key.toLowerCase() === 'c') {
                handleAddAtPlayhead();
            } else if (event.key === '/') {
                event.preventDefault();
                if (paneMode === 'chapters') setPaneMode('split');
                transcriptSearchRef.current?.focus();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [segments, currentMs, handleAddAtPlayhead, seek, generateOpen, compareOpen, approveOpen, sttOpen, paneMode]);

    const handleGenerate = async (req: GenerateChaptersRequest) => {
        try {
            const preview = await generate.mutateAsync(req);
            setChapters(normalize(preview, durationMs));
            setChaptersDirty(true);
            setGenerateOpen(false);
        } catch {
            // Error toast surfaced by the hook's onError.
        }
    };

    const handleSaveChapters = async () => {
        try {
            const saved = await saveChaptersMut.mutateAsync(chapters);
            setChapters(saved);
            setChaptersDirty(false);
        } catch {
            // Error toast surfaced by the hook's onError.
        }
    };

    const handleEditSegment = (index: number, text: string) => {
        setSegments((prev) => prev.map((s, i) => (i === index ? { ...s, text } : s)));
        setTranscriptDirty(true);
    };

    const handleSaveTranscript = async () => {
        try {
            await saveTranscriptMut.mutateAsync(segments);
            setTranscriptDirty(false);
        } catch {
            // Error toast surfaced by the hook's onError.
        }
    };

    const handleApprove = async () => {
        await approveTranscript.mutateAsync(approvalReason).then(() => {
            setApproveOpen(false);
            setApprovalReason('');
        }).catch(() => undefined);
    };

    const handleUnapprove = async () => {
        await unapproveTranscript.mutateAsync().catch(() => undefined);
    };

    const handleReTranscribe = () => {
        setSttOpen(false);
        triggerStt.mutate(id, {
            onSuccess: () => queryClient.invalidateQueries({ queryKey: studioKeys.detail(id) }),
        });
    };

    if (isLoading || !data) {
        return (
            <div className="flex h-64 items-center justify-center rounded-xl border border-border/80 bg-card text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" />
            </div>
        );
    }

    const { content, transcript } = data;
    const isLongForm = (content.duration_sec ?? 0) > 2400;
    const coveredMs = chapters.reduce((sum, ch) => sum + Math.max(0, ch.end_ms - ch.start_ms), 0);
    const coveragePct = durationMs > 0 ? Math.min(100, Math.round((coveredMs / durationMs) * 100)) : 0;

    return (
        <div className="space-y-4">
            {/* 1. Unified Studio Command Header + Hairline Telemetry Footer */}
            <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
                <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="brand-overline text-[#2CBAC6]">Studio Workbench</span>
                            {(chaptersDirty || transcriptDirty) && (
                                <Badge variant="warning" className="h-5 px-2 text-[10px]">
                                    {chaptersDirty && transcriptDirty
                                        ? 'Unsaved chapters & transcript'
                                        : chaptersDirty
                                            ? 'Unsaved chapters'
                                            : 'Unsaved transcript'}
                                </Badge>
                            )}
                            {!compact && (
                                <Link
                                    href="/platform/media"
                                    className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                                >
                                    ← Media Library
                                </Link>
                            )}
                        </div>
                        <h1 className="text-start text-lg font-semibold leading-snug text-foreground sm:text-xl" dir="auto" title={content.title}>
                            {content.title || '(untitled)'}
                        </h1>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary" className="text-[11px]">{content.type}</Badge>
                            <Badge variant="outline" className="text-[11px]">{content.status}</Badge>
                            <Badge variant="outline" className="text-[11px] tabular-nums" title={content.file_size_bytes ? `${content.file_size_bytes.toLocaleString()} bytes` : 'Size not tracked'}>
                                <HardDrive className="mr-1 h-3 w-3 text-muted-foreground" />
                                {formatBytes(content.file_size_bytes)}
                            </Badge>
                            {content.storage_tier && <Badge variant="outline" className="text-[11px]">{content.storage_tier}</Badge>}
                            {transcript?.approved_at && (
                                <Badge variant="success" className="text-[11px]" title={transcript.approval_reason || transcript.approved_by}>
                                    <ShieldCheck className="mr-1 h-3 w-3" />
                                    Transcript approved
                                </Badge>
                            )}
                            {content.upstream_signal?.outlier_multiplier != null && (
                                <Badge variant="secondary" className="text-[11px] tabular-nums">
                                    {content.upstream_signal.outlier_multiplier.toFixed(1)}× median · n={content.upstream_signal.sample_size}
                                </Badge>
                            )}
                            {content.upstream_signal?.prescreen_status && content.upstream_signal.prescreen_status !== 'not_run' && (
                                <Badge
                                    variant={content.upstream_signal.prescreen_status === 'skipped_unsuitable' ? 'destructive' : 'outline'}
                                    className="text-[11px]"
                                    title={content.upstream_signal.prescreen_reason ?? undefined}
                                >
                                    Pre-screen: {content.upstream_signal.prescreen_status.replaceAll('_', ' ')}
                                </Badge>
                            )}
                            {content.upstream_signal?.prescreen_status === 'skipped_unsuitable' && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-6 px-2 text-[11px]"
                                    onClick={() => overridePrescreen.mutate()}
                                    disabled={overridePrescreen.isPending}
                                >
                                    {overridePrescreen.isPending ? 'Overriding…' : 'Override pre-screen'}
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Studio Action Toolbar */}
                    <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSttOpen(true)}
                            disabled={!content.media_url || triggerStt.isPending}
                            title={!content.media_url ? 'No media file available for STT' : undefined}
                        >
                            {triggerStt.isPending ? (
                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            {transcript ? 'Re-transcribe' : 'Transcribe'}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setCompareOpen(true)} disabled={!transcript}>
                            <GitCompare className="mr-1.5 h-3.5 w-3.5" />
                            Compare
                        </Button>
                        {transcript?.approved_at ? (
                            <Button size="sm" variant="outline" onClick={handleUnapprove} disabled={unapproveTranscript.isPending}>
                                <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                                Clear approval
                            </Button>
                        ) : (
                            <Button size="sm" variant="outline" onClick={() => setApproveOpen(true)} disabled={!transcript || approveTranscript.isPending}>
                                <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                                Approve transcript
                            </Button>
                        )}
                        <Button
                            size="sm"
                            variant="outline"
                            className="border-[#2CBAC6]/45 text-[#2CBAC6] hover:bg-[#2CBAC6]/10"
                            onClick={() => setGenerateOpen(true)}
                            disabled={!transcript}
                        >
                            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                            {chapters.length > 0 ? 'Regenerate' : 'Generate chapters'}
                        </Button>
                        {!isLongForm && (
                            <Button size="sm" onClick={handleSaveChapters} disabled={!chaptersDirty || saveChaptersMut.isPending}>
                                {saveChaptersMut.isPending ? (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Save className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                Save chapters
                            </Button>
                        )}
                    </div>
                </div>

                {/* Compact 3-Column Hairline Telemetry Footer (keeps Timeline & Editor above the fold) */}
                {transcript && (
                    <div className="grid grid-cols-1 divide-y divide-border/60 border-t border-border/60 bg-muted/15 text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                        <div className="flex flex-col gap-1 px-4 py-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Transcript quality</span>
                                {data.transcript_quality ? (
                                    <Badge variant={QUALITY_STATUS_VARIANTS[data.transcript_quality.status]} className="h-5 px-1.5 text-[10px] tabular-nums">
                                        {QUALITY_STATUS_LABELS[data.transcript_quality.status]} · {Math.round(data.transcript_quality.score * 100)}%
                                    </Badge>
                                ) : (
                                    <span className="text-[11px] text-muted-foreground">Not scored</span>
                                )}
                            </div>
                            {data.transcript_quality?.issue_codes?.length ? (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                    {data.transcript_quality.issue_codes.map((issue) => (
                                        <span key={issue} className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-500" title={issue}>
                                            <AlertTriangle className="h-2.5 w-2.5" />
                                            {issue.replaceAll('_', ' ')}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <span className="text-[11px] text-muted-foreground">No quality issues recorded</span>
                            )}
                        </div>

                        <div className="flex flex-col gap-1 px-4 py-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Latest STT job</span>
                                {data.latest_transcription_job ? (
                                    <Badge variant={JOB_STATUS_VARIANTS[data.latest_transcription_job.status]} className="h-5 px-1.5 text-[10px]">
                                        {JOB_STATUS_LABELS[data.latest_transcription_job.status]}
                                    </Badge>
                                ) : (
                                    <span className="text-[11px] text-muted-foreground">No jobs</span>
                                )}
                            </div>
                            {data.latest_transcription_job ? (
                                <div className="space-y-0.5 text-[11px] text-muted-foreground">
                                    <p className="truncate">
                                        {data.latest_transcription_job.provider || 'Provider pending'}
                                        {data.latest_transcription_job.model ? ` · ${data.latest_transcription_job.model}` : ''}
                                        {' · '}
                                        <Clock3 className="mx-0.5 inline h-3 w-3" />
                                        {formatDateShort(
                                            data.latest_transcription_job.completed_at ||
                                            data.latest_transcription_job.started_at ||
                                            data.latest_transcription_job.created_at
                                        )}
                                    </p>
                                    {(data.latest_transcription_job.writeback_error || data.latest_transcription_job.error_message || data.latest_transcription_job.skip_reason) && (
                                        <p className="line-clamp-1 text-amber-500">
                                            {data.latest_transcription_job.writeback_error || data.latest_transcription_job.error_message || data.latest_transcription_job.skip_reason}
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <span className="text-[11px] text-muted-foreground">No transcription job recorded</span>
                            )}
                        </div>

                        <div className="flex flex-col gap-1 px-4 py-2.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Studio audit</span>
                            {data.transcript_audit?.last_action ? (
                                <p className="truncate text-[11px] text-muted-foreground">
                                    <span className="font-medium text-foreground">
                                        {data.transcript_audit.last_action.replace('media_studio.', '').replaceAll('_', ' ')}
                                    </span>
                                    {' · '}
                                    {formatDateShort(data.transcript_audit.last_at)}
                                    {data.transcript_audit.user_email ? ` · ${data.transcript_audit.user_email}` : ''}
                                </p>
                            ) : (
                                <span className="text-[11px] text-muted-foreground">No Studio edit audit event yet</span>
                            )}
                        </div>
                    </div>
                )}
            </section>

            {/* Long-form versioned draft controls (>40m episodes) */}
            {isLongForm && (
                <ChapterDraftControls
                    key={id}
                    id={id}
                    chapters={chapters}
                    dirty={chaptersDirty}
                    onSaved={() => setChaptersDirty(false)}
                    onLoad={editChapters}
                />
            )}

            {/* 2. Unified Media & Timeline Deck */}
            <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-4 py-2">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
                            <span className="h-2 w-2 rounded-full bg-[#2CBAC6]" />
                            <span className="font-semibold text-foreground">{formatMs(currentMs)}</span>
                            <span className="text-muted-foreground">/</span>
                            <span className="text-muted-foreground">{durationMs > 0 ? formatMs(durationMs) : '—'}</span>
                        </div>
                        {transcript && (
                            <span className="hidden text-xs text-muted-foreground sm:inline">
                                {chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'}
                                {durationMs > 0 && chapters.length > 0 ? ` · ${coveragePct}% covered` : ''}
                            </span>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {transcript && (
                            <>
                                <span className="hidden items-center gap-1.5 text-[11px] text-muted-foreground xl:inline-flex">
                                    <Keyboard className="h-3.5 w-3.5" />
                                    <kbd className="rounded border border-border/70 bg-background px-1 font-mono text-[10px]">Space</kbd> play
                                    <kbd className="rounded border border-border/70 bg-background px-1 font-mono text-[10px]">J/K</kbd> seg
                                    <kbd className="rounded border border-border/70 bg-background px-1 font-mono text-[10px]">C</kbd> split
                                    <kbd className="rounded border border-border/70 bg-background px-1 font-mono text-[10px]">/</kbd> search
                                </span>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    onClick={handleAddAtPlayhead}
                                    disabled={durationMs <= 0}
                                >
                                    <Plus className="mr-1 h-3.5 w-3.5 text-[#2CBAC6]" />
                                    Split here
                                </Button>
                            </>
                        )}
                    </div>
                </div>

                <div className="space-y-3 p-4">
                    <StudioPlayer
                        src={content.media_url}
                        poster={content.thumbnail_url}
                        mediaRef={mediaRef}
                        onTimeMs={setCurrentMs}
                        onDurationMs={onDurationMs}
                    />

                    {!transcript ? (
                        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border/80 bg-muted/20 px-6 py-8 text-center">
                            <AudioLines className="h-7 w-7 text-[#2CBAC6]" />
                            <div className="space-y-1">
                                <p className="text-sm font-medium text-foreground">No transcript yet</p>
                                <p className="max-w-md text-xs text-muted-foreground">
                                    Run speech-to-text on this episode to unlock the interactive timeline, transcript editor, and AI chapter generation.
                                </p>
                            </div>
                            <Button
                                size="sm"
                                onClick={() => setSttOpen(true)}
                                disabled={!content.media_url || triggerStt.isPending}
                            >
                                {triggerStt.isPending ? (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                {content.media_url ? 'Transcribe with STT' : 'Source media required before STT'}
                            </Button>
                        </div>
                    ) : (
                        <>
                            <Timeline
                                chapters={chapters}
                                durationMs={durationMs}
                                currentMs={currentMs}
                                onSeek={seek}
                                onMoveBoundary={handleMoveBoundary}
                                heatmap={content.heatmap}
                                sponsorSegments={content.sponsor_segments}
                                clipAnchors={content.clip_anchors}
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <SourceLegend />
                                {chaptersDirty && (
                                    <span className="text-xs font-medium text-amber-500">
                                        {isLongForm
                                            ? 'Unsaved chapter edits — click “Save draft” above to persist.'
                                            : 'Unsaved chapter edits — click “Save chapters” to persist.'}
                                    </span>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </section>

            {/* 3. Dual-Pane / Focus Editor Workspace */}
            {transcript && (
                <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-4 py-2">
                        <div className="inline-flex items-center rounded-lg border border-border/70 bg-background/60 p-0.5 text-xs">
                            <button
                                type="button"
                                onClick={() => setPaneMode('split')}
                                className={cn(
                                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                                    paneMode === 'split'
                                        ? 'bg-primary text-primary-foreground'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                <Columns2 className="h-3.5 w-3.5" />
                                Split
                            </button>
                            <button
                                type="button"
                                onClick={() => setPaneMode('chapters')}
                                className={cn(
                                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                                    paneMode === 'chapters'
                                        ? 'bg-primary text-primary-foreground'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                <Scissors className="h-3.5 w-3.5" />
                                Chapters ({chapters.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setPaneMode('transcript')}
                                className={cn(
                                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                                    paneMode === 'transcript'
                                        ? 'bg-primary text-primary-foreground'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                <FileText className="h-3.5 w-3.5" />
                                Transcript ({segments.length})
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                title={transcriptDirty ? 'Save transcript before regenerating chapters' : 'Regenerate chapters from the current transcript'}
                                onClick={() => setGenerateOpen(true)}
                                disabled={transcriptDirty || !transcript}
                            >
                                <Sparkles className="mr-1.5 h-3.5 w-3.5 text-[#2CBAC6]" />
                                Regenerate from transcript
                            </Button>
                            <Button
                                size="sm"
                                variant={transcriptDirty ? 'default' : 'outline'}
                                className="h-7 text-xs"
                                onClick={handleSaveTranscript}
                                disabled={!transcriptDirty || saveTranscriptMut.isPending}
                            >
                                {saveTranscriptMut.isPending ? (
                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Save className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                Save transcript
                            </Button>
                        </div>
                    </div>

                    <div
                        className={cn(
                            'grid grid-cols-1 gap-5 p-4',
                            paneMode === 'split' && 'lg:grid-cols-2'
                        )}
                    >
                        {paneMode !== 'transcript' && (
                            <ChapterList
                                chapters={chapters}
                                currentMs={currentMs}
                                onSeek={seek}
                                onAddAtPlayhead={handleAddAtPlayhead}
                                onUpdate={handleUpdate}
                                onDelete={handleDelete}
                                onAddAtPeaks={content.heatmap?.length ? handleAddAtPeaks : undefined}
                            />
                        )}
                        {paneMode !== 'chapters' && (
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-sm font-semibold text-foreground">Transcript</h3>
                                        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                                            {segments.length}
                                        </span>
                                    </div>
                                    {transcriptDirty && (
                                        <span className="text-[11px] font-medium text-amber-500">Unsaved edits</span>
                                    )}
                                </div>
                                <TranscriptPanel
                                    segments={segments}
                                    currentMs={currentMs}
                                    onSeek={seek}
                                    onEditSegment={handleEditSegment}
                                    searchInputRef={transcriptSearchRef}
                                />
                            </div>
                        )}
                    </div>
                </section>
            )}

            <GenerateDialog
                open={generateOpen}
                onOpenChange={setGenerateOpen}
                onGenerate={handleGenerate}
                isPending={generate.isPending}
                hasChapters={chapters.length > 0}
            />
            <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
                <DialogContent className="max-w-5xl">
                    <DialogHeader>
                        <DialogTitle>Compare transcripts</DialogTitle>
                        <DialogDescription>
                            Review transcript sources side by side.
                        </DialogDescription>
                    </DialogHeader>
                    {compare.isLoading ? (
                        <div className="flex h-48 items-center justify-center text-muted-foreground">
                            <Loader2 className="h-5 w-5 animate-spin" />
                        </div>
                    ) : compare.data ? (
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    value={compareQuery}
                                    onChange={(event) => setCompareQuery(event.target.value)}
                                    placeholder="Search comparison"
                                    className="h-9 min-w-[220px] flex-1 rounded-md border bg-background px-3 text-sm"
                                />
                                {compare.data.candidates.length > 0 && (
                                    <select
                                        value={selectedCompareIndex}
                                        onChange={(event) => setSelectedCompareIndex(Number(event.target.value))}
                                        className="h-9 rounded-md border bg-background px-3 text-sm"
                                    >
                                        {compare.data.candidates.map((candidate, index) => (
                                            <option key={candidate.id} value={index}>
                                                {candidateLabel(candidate)} · {Math.round(candidate.similarity * 100)}%
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </div>
                            {compare.data.candidates.length === 0 ? (
                                <div className="rounded-md border bg-muted/40 p-8 text-center text-sm text-muted-foreground">
                                    No previous transcript or caption candidate is available for comparison.
                                </div>
                            ) : (
                                <div className="grid gap-3 lg:grid-cols-2">
                                    <CandidatePane candidate={compare.data.active} query={compareQuery} />
                                    <CandidatePane
                                        candidate={compare.data.candidates[Math.min(selectedCompareIndex, compare.data.candidates.length - 1)]}
                                        query={compareQuery}
                                    />
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="rounded-md border bg-muted/40 p-8 text-center text-sm text-muted-foreground">
                            Comparison is unavailable.
                        </div>
                    )}
                </DialogContent>
            </Dialog>
            <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Approve transcript</DialogTitle>
                        <DialogDescription>
                            Mark this transcript as reviewed.
                        </DialogDescription>
                    </DialogHeader>
                    <Textarea
                        value={approvalReason}
                        onChange={(event) => setApprovalReason(event.target.value)}
                        placeholder="Reason"
                        rows={3}
                    />
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setApproveOpen(false)}>Cancel</Button>
                        <Button onClick={handleApprove} disabled={approveTranscript.isPending}>
                            {approveTranscript.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            Approve
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <Dialog open={sttOpen} onOpenChange={setSttOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{transcript ? 'Re-transcribe with STT?' : 'Transcribe with STT?'}</DialogTitle>
                        <DialogDescription>
                            Runs the configured STT engine on “{content.title || 'this item'}”, replacing any
                            existing transcript and re-running embeddings. The monthly budget cap still applies.
                            <span className="mt-2 block">
                                Media size: {formatBytes(content.file_size_bytes)}
                                {content.storage_tier ? ` · ${content.storage_tier}` : ''}.
                            </span>
                            {(content.file_size_bytes ?? 0) >= LARGE_MEDIA_WARNING_BYTES && (
                                <span className="mt-2 block font-medium text-amber-600 dark:text-amber-500">
                                    Large media can slow provider upload/download and is more likely to expose pipeline timeouts.
                                </span>
                            )}
                            {transcript?.approved_at && (
                                <span className="mt-2 block font-medium text-amber-600 dark:text-amber-500">
                                    This transcript is approved. Approval is advisory; this action is still allowed.
                                </span>
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setSttOpen(false)}>Cancel</Button>
                        <Button onClick={handleReTranscribe} disabled={triggerStt.isPending}>
                            {triggerStt.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            {transcript ? 'Re-transcribe' : 'Transcribe'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
