'use client';

import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Pencil, Search } from 'lucide-react';
import type { StudioSegment } from '@/types/platform/studio';
import { formatMs } from '@/lib/studio/chapters';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface TranscriptPanelProps {
    segments: StudioSegment[];
    currentMs: number;
    onSeek: (ms: number) => void;
    onEditSegment: (index: number, text: string) => void;
    searchInputRef?: RefObject<HTMLInputElement | null>;
}

/**
 * Scrollable transcript synced to playback. Click a timestamp to seek; click the
 * pencil to edit a segment's text (light editing). One row edits at a time.
 */
export function TranscriptPanel({ segments, currentMs, onSeek, onEditSegment, searchInputRef }: TranscriptPanelProps) {
    const [editing, setEditing] = useState<number | null>(null);
    const [draft, setDraft] = useState('');
    const [query, setQuery] = useState('');
    const activeRef = useRef<HTMLDivElement | null>(null);

    const activeIndex = segments.findIndex(
        (s) => currentMs >= s.start * 1000 && currentMs < s.end * 1000
    );
    const normalizedQuery = query.trim().toLowerCase();
    const visibleSegments = useMemo(
        () => segments
            .map((seg, index) => ({ seg, index }))
            .filter(({ seg }) => !normalizedQuery || seg.text.toLowerCase().includes(normalizedQuery)),
        [segments, normalizedQuery]
    );

    useEffect(() => {
        if (activeRef.current) {
            activeRef.current.scrollIntoView({ block: 'nearest' });
        }
    }, [activeIndex]);

    if (segments.length === 0) {
        return (
            <div className="rounded-lg border border-dashed border-border/80 bg-muted/15 px-4 py-8 text-center text-sm text-muted-foreground">
                No transcript segments.
            </div>
        );
    }

    return (
        <div className="space-y-2">
            <div className="flex items-center gap-2">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        ref={searchInputRef}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search transcript (/)"
                        className="h-8 bg-background/70 pl-8 text-xs"
                    />
                </div>
                {normalizedQuery && (
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                        {visibleSegments.length}/{segments.length}
                    </span>
                )}
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5"
                    onClick={() => {
                        if (activeIndex >= 0) {
                            onSeek(segments[activeIndex].start * 1000);
                            activeRef.current?.scrollIntoView({ block: 'center' });
                        }
                    }}
                    disabled={activeIndex < 0}
                    title="Jump to current segment"
                >
                    <Crosshair className="h-3.5 w-3.5" />
                </Button>
            </div>
            <div className="max-h-[64vh] space-y-0.5 overflow-y-auto rounded-lg border border-border/70 bg-muted/15 p-2">
                {visibleSegments.length === 0 && (
                    <p className="py-6 text-center text-sm text-muted-foreground">No transcript matches.</p>
                )}
                {visibleSegments.map(({ seg, index: i }) => {
                    const isActive = i === activeIndex;
                    const isEditing = editing === i;
                    return (
                        <div
                            key={i}
                            ref={isActive ? activeRef : undefined}
                            className={cn(
                                'group flex gap-2.5 rounded-md border-l-2 px-2.5 py-1.5 text-sm transition-colors',
                                isActive
                                    ? 'border-l-[#2CBAC6] bg-[#2CBAC6]/10'
                                    : 'border-l-transparent hover:bg-muted/40'
                            )}
                        >
                            <button
                                type="button"
                                onClick={() => onSeek(seg.start * 1000)}
                                className={cn(
                                    'shrink-0 pt-0.5 font-mono text-[11px] tabular-nums transition-colors',
                                    isActive ? 'font-semibold text-[#2CBAC6]' : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                {formatMs(seg.start * 1000)}
                            </button>
                            {isEditing ? (
                                <textarea
                                    autoFocus
                                    value={draft}
                                    onChange={(e) => setDraft(e.target.value)}
                                    onBlur={() => {
                                        onEditSegment(i, draft);
                                        setEditing(null);
                                    }}
                                    rows={2}
                                    className="flex-1 resize-none rounded-md border border-[#2CBAC6]/50 bg-background p-1.5 text-sm focus:outline-none"
                                />
                            ) : (
                                <>
                                    <span className="flex-1 leading-relaxed" dir="auto">
                                        {seg.text}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDraft(seg.text);
                                            setEditing(i);
                                        }}
                                        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                                        title="Edit text"
                                    >
                                        <Pencil className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                                    </button>
                                </>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
