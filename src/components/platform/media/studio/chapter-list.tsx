'use client';

import { Plus, Trash2, Play, Flame, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { StudioChapter } from '@/types/platform/studio';
import { CHAPTER_SOURCE_LABELS, CHAPTER_SOURCE_HINTS, CHAPTER_SOURCE_SWATCH } from '@/types/platform/studio';
import { formatMs } from '@/lib/studio/chapters';
import { cn } from '@/lib/utils';

const HOOK_TYPE_LABELS: Record<string, string> = {
    result_first: 'Result first · نتيجة مباشرة',
    question: 'Question · سؤال',
    story: 'Story · قصة',
    contrarian: 'Contrarian · طرح مخالف',
    insight: 'Insight · خلاصة',
    transition_weak: 'Weak opening · بداية ضعيفة',
};

interface ChapterListProps {
    chapters: StudioChapter[]; // sorted, ends derived
    currentMs?: number;
    onSeek: (ms: number) => void;
    onAddAtPlayhead: () => void;
    onUpdate: (index: number, patch: Partial<Pick<StudioChapter, 'title' | 'summary'>>) => void;
    onDelete: (index: number) => void;
    // Present only when the video has a "most replayed" heatmap.
    onAddAtPeaks?: () => void;
}

/**
 * Editable chapter list. "Add at playhead" inserts a boundary (also serves as
 * split); deleting a chapter merges its region into the previous one.
 */
export function ChapterList({
    chapters,
    currentMs,
    onSeek,
    onAddAtPlayhead,
    onUpdate,
    onDelete,
    onAddAtPeaks,
}: ChapterListProps) {
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground">Chapters</h3>
                    <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                        {chapters.length}
                    </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    {onAddAtPeaks && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={onAddAtPeaks}
                            title="Add chapters at the most-replayed moments"
                        >
                            <Flame className="mr-1.5 h-3.5 w-3.5 text-[#D7A83E]" /> At peaks
                        </Button>
                    )}
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onAddAtPlayhead}>
                        <Plus className="mr-1.5 h-3.5 w-3.5 text-[#2CBAC6]" /> Split at playhead
                    </Button>
                </div>
            </div>

            {chapters.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/80 bg-muted/15 px-4 py-8 text-center text-sm text-muted-foreground">
                    No chapters yet. Generate chapters from the transcript or press <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">C</kbd> to split at the playhead.
                </div>
            ) : (
                <div className="max-h-[64vh] space-y-2 overflow-y-auto pr-1">
                    {chapters.map((ch, i) => {
                        const isActive = typeof currentMs === 'number' && currentMs >= ch.start_ms && currentMs < ch.end_ms;
                        const durationMs = Math.max(0, ch.end_ms - ch.start_ms);
                        const tooShort = durationMs > 0 && durationMs < 270_000;
                        const tooLong = durationMs > 2_400_000;
                        return (
                            <div
                                key={ch.id ?? `c${i}`}
                                className={cn(
                                    'space-y-2 rounded-lg border p-3 transition-colors',
                                    isActive
                                        ? 'border-[#2CBAC6]/60 bg-[#2CBAC6]/[0.06]'
                                        : 'border-border/70 bg-muted/15 hover:border-border'
                                )}
                            >
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                        #{i + 1}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => onSeek(ch.start_ms)}
                                        className={cn(
                                            'inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors',
                                            isActive
                                                ? 'border-[#2CBAC6]/50 bg-[#2CBAC6]/15 text-[#2CBAC6]'
                                                : 'border-border/70 bg-background/60 text-muted-foreground hover:text-foreground'
                                        )}
                                        title="Jump to start"
                                    >
                                        <Play className="h-2.5 w-2.5" />
                                        {formatMs(ch.start_ms)}–{formatMs(ch.end_ms)}
                                    </button>
                                    <span
                                        className={cn(
                                            'inline-flex items-center gap-1 font-mono text-[11px] tabular-nums',
                                            tooShort || tooLong ? 'text-amber-500' : 'text-muted-foreground'
                                        )}
                                        title={tooShort ? 'Under 4:30 feed floor' : tooLong ? 'Over 40:00 hard max' : 'Chapter duration'}
                                    >
                                        <Clock className="h-2.5 w-2.5" />
                                        {formatMs(durationMs)}
                                    </span>
                                    <span
                                        className="inline-flex shrink-0 cursor-help items-center gap-1 rounded-full border border-border/70 bg-background/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                                        title={CHAPTER_SOURCE_HINTS[ch.source]}
                                    >
                                        <span className={cn('h-1.5 w-1.5 rounded-full', CHAPTER_SOURCE_SWATCH[ch.source])} />
                                        {CHAPTER_SOURCE_LABELS[ch.source]}
                                    </span>
                                    {typeof ch.confidence === 'number' && (
                                        <Badge variant={ch.confidence >= 0.82 ? 'success' : 'warning'} className="h-5 px-1.5 text-[10px] tabular-nums">
                                            {Math.round(ch.confidence * 100)}%
                                        </Badge>
                                    )}
                                    {ch.status && ch.status !== 'draft' && (
                                        <Badge variant={ch.status === 'needs_review' ? 'destructive' : 'outline'} className="h-5 px-1.5 text-[10px]">
                                            {ch.status.replaceAll('_', ' ')}
                                        </Badge>
                                    )}
                                    {typeof ch.hook_score === 'number' && (
                                        <Badge
                                            variant={ch.hook_score >= 0.75 ? 'default' : 'outline'}
                                            className="h-5 px-1.5 text-[10px] tabular-nums"
                                            title="First-30s standalone audio hook score"
                                        >
                                            Hook {Math.round(ch.hook_score * 100)}%
                                        </Badge>
                                    )}
                                    {ch.hook_type && (
                                        <Badge
                                            variant={ch.hook_type === 'transition_weak' ? 'destructive' : 'secondary'}
                                            className="h-5 px-1.5 text-[10px]"
                                        >
                                            {HOOK_TYPE_LABELS[ch.hook_type] ?? ch.hook_type}
                                        </Badge>
                                    )}
                                    {typeof ch.hook_payoff_sec === 'number' && (
                                        <Badge variant="outline" className="h-5 px-1.5 text-[10px] tabular-nums">
                                            Payoff {ch.hook_payoff_sec}s
                                        </Badge>
                                    )}
                                    {(ch.comment_anchor_count ?? 0) > 0 && (
                                        <Badge
                                            variant="outline"
                                            className="h-5 px-1.5 text-[10px] tabular-nums"
                                            title="Crowd-validated comment timestamp anchors in this chapter"
                                        >
                                            {ch.comment_anchor_count} anchor{ch.comment_anchor_count === 1 ? '' : 's'}
                                        </Badge>
                                    )}
                                    <div className="flex-1" />
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                                        onClick={() => onDelete(i)}
                                        title="Delete (merges into previous)"
                                        disabled={i === 0}
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                                <Input
                                    value={ch.title}
                                    onChange={(e) => onUpdate(i, { title: e.target.value })}
                                    placeholder="Chapter title"
                                    dir="auto"
                                    className="h-8 bg-background/70 text-sm font-medium"
                                />
                                <Input
                                    value={ch.summary ?? ''}
                                    onChange={(e) => onUpdate(i, { summary: e.target.value })}
                                    placeholder="Short summary (optional)"
                                    dir="auto"
                                    className="h-8 bg-background/40 text-xs text-muted-foreground"
                                />
                                {(ch.context_label || ch.boundary_reason || ch.needs_review_reason) && (
                                    <div className="space-y-1 border-t border-border/50 pt-1.5 text-xs text-muted-foreground">
                                        {ch.context_label && <p>{ch.context_label}</p>}
                                        {ch.boundary_reason && <p>{ch.boundary_reason}</p>}
                                        {ch.needs_review_reason && (
                                            <p className="text-destructive">{ch.needs_review_reason}</p>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
