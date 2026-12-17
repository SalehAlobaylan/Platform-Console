'use client';

import { useRef, useState } from 'react';
import type {
    StudioChapter,
    StudioClipAnchor,
    HeatmapPoint,
    SponsorSegment,
} from '@/types/platform/studio';
import { formatMs } from '@/lib/studio/chapters';
import { heatmapMax } from '@/lib/studio/heatmap';
import { cn } from '@/lib/utils';

interface TimelineProps {
    chapters: StudioChapter[]; // sorted, ends derived
    durationMs: number;
    currentMs: number;
    onSeek: (ms: number) => void;
    onMoveBoundary: (index: number, newStartMs: number) => void;
    heatmap?: HeatmapPoint[];
    sponsorSegments?: SponsorSegment[];
    clipAnchors?: StudioClipAnchor[];
}

function formatClipViews(views: number): string {
    if (!Number.isFinite(views) || views <= 0) return '0 views';
    if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views`;
    if (views >= 1_000) return `${(views / 1_000).toFixed(1).replace(/\.0$/, '')}K views`;
    return `${Math.round(views)} views`;
}

function isSafeClipUrl(rawUrl: string | undefined): boolean {
    if (!rawUrl) return false;
    try {
        const parsed = new URL(rawUrl);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
}

const SOURCE_COLORS: Record<string, string> = {
    youtube: 'bg-red-500/25 border-red-500/40',
    derived: 'bg-primary/20 border-primary/40',
    manual: 'bg-emerald-500/20 border-emerald-500/40',
};

/**
 * Duration-scaled chapter track with a playhead, click-to-seek, and draggable
 * boundary handles. Pure pointer events — no DnD library.
 */
export function Timeline({
    chapters,
    durationMs,
    currentMs,
    onSeek,
    onMoveBoundary,
    heatmap,
    sponsorSegments,
    clipAnchors,
}: TimelineProps) {
    const trackRef = useRef<HTMLDivElement>(null);
    const [dragIndex, setDragIndex] = useState<number | null>(null);

    if (durationMs <= 0) {
        return (
            <div className="flex h-12 items-center justify-center rounded-md border bg-muted text-xs text-muted-foreground">
                Waiting for media duration…
            </div>
        );
    }

    const pct = (ms: number) => `${Math.min(100, Math.max(0, (ms / durationMs) * 100))}%`;
    const msFromClientX = (clientX: number): number => {
        const rect = trackRef.current!.getBoundingClientRect();
        const ratio = (clientX - rect.left) / rect.width;
        return Math.min(durationMs, Math.max(0, ratio * durationMs));
    };

    // "Most replayed" curve → an SVG area path (x scaled to duration, y to max value).
    const durationSec = durationMs / 1000;
    const hmMax = heatmap && heatmap.length ? heatmapMax(heatmap) : 0;
    const heatmapPath =
        heatmap && heatmap.length && hmMax > 0 && durationSec > 0
            ? 'M0,100 ' +
              heatmap
                  .map((p) => {
                      const x = Math.min(100, Math.max(0, (p.start / durationSec) * 100));
                      const y = 100 - (p.value / hmMax) * 100;
                      return `L${x.toFixed(2)},${y.toFixed(2)}`;
                  })
                  .join(' ') +
              ' L100,100 Z'
            : null;

    const commentAnchors = chapters.flatMap((ch) => ch.comment_anchors ?? []);

    return (
        <div className="space-y-1">
            {heatmapPath && (
                <div className="relative h-8 w-full overflow-hidden rounded-md border bg-muted/20">
                    <svg
                        className="absolute inset-0 h-full w-full text-primary"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        aria-hidden
                    >
                        <path d={heatmapPath} fill="currentColor" fillOpacity={0.25} />
                    </svg>
                    <span className="absolute left-1.5 top-0.5 text-[9px] font-medium text-muted-foreground">
                        Most replayed
                    </span>
                </div>
            )}
            <div
                ref={trackRef}
                className="relative h-12 w-full cursor-pointer select-none overflow-hidden rounded-md border bg-muted/40"
                onPointerDown={(e) => {
                    if (dragIndex !== null) return; // a handle is being dragged
                    onSeek(msFromClientX(e.clientX));
                }}
            >
                {/* Chapter blocks */}
                {chapters.map((ch, i) => {
                    const left = (ch.start_ms / durationMs) * 100;
                    const width = ((ch.end_ms - ch.start_ms) / durationMs) * 100;
                    return (
                        <div
                            key={ch.id ?? `c${i}`}
                            className={cn(
                                'absolute top-0 flex h-full items-center overflow-hidden border-r px-1.5 text-[11px] font-medium',
                                SOURCE_COLORS[ch.source] ?? SOURCE_COLORS.manual
                            )}
                            style={{ left: `${left}%`, width: `${width}%` }}
                            title={`${ch.title} (${formatMs(ch.start_ms)}–${formatMs(ch.end_ms)})`}
                        >
                            <span className="truncate">{ch.title}</span>
                        </div>
                    );
                })}

                {/* Crowd comment-timestamp anchor pins */}
                {commentAnchors.map((anchor, idx) => (
                    <button
                        key={`ca-${anchor.timestamp_ms}-${idx}`}
                        type="button"
                        onPointerDown={(e) => {
                            e.stopPropagation();
                            onSeek(anchor.timestamp_ms);
                        }}
                        className="absolute bottom-0.5 z-10 h-2.5 w-2.5 -translate-x-1/2 rounded-full border border-background bg-amber-500 shadow-sm hover:scale-125"
                        style={{ left: pct(anchor.timestamp_ms) }}
                        title={`${formatMs(anchor.timestamp_ms)} (×${anchor.cluster_count}): ${anchor.excerpt_clean}`}
                    />
                ))}

                {/* Plan 05 viral short-form clip anchor markers */}
                {(clipAnchors ?? []).map((anchor) => {
                    const label = `Viral Clip Anchor (${formatClipViews(anchor.clip_views)})`;
                    return (
                        <button
                            key={`clip-${anchor.id}`}
                            type="button"
                            aria-label={label}
                            onPointerDown={(e) => {
                                e.stopPropagation();
                                onSeek(anchor.matched_start_ms);
                            }}
                            onClick={(e) => {
                                e.stopPropagation();
                                onSeek(anchor.matched_start_ms);
                            }}
                            className="absolute top-1 z-20 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[2px] border border-amber-300 bg-purple-600 shadow-sm hover:scale-125"
                            style={{ left: pct(anchor.matched_start_ms) }}
                            title={`${label} · ${anchor.clip_platform} · ${formatMs(anchor.matched_start_ms)} (${Math.round(anchor.match_confidence * 100)}% match)`}
                        />
                    );
                })}

                {/* Draggable boundary handles (skip the first — pinned at 0) */}
                {chapters.map((ch, i) =>
                    i === 0 ? null : (
                        <div
                            key={`h${ch.id ?? i}`}
                            role="separator"
                            className="absolute top-0 z-10 h-full w-2 -translate-x-1/2 cursor-ew-resize bg-foreground/50 hover:bg-foreground"
                            style={{ left: pct(ch.start_ms) }}
                            onPointerDown={(e) => {
                                e.stopPropagation();
                                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                                setDragIndex(i);
                            }}
                            onPointerMove={(e) => {
                                if (dragIndex !== i) return;
                                onMoveBoundary(i, msFromClientX(e.clientX));
                            }}
                            onPointerUp={(e) => {
                                (e.target as HTMLElement).releasePointerCapture(e.pointerId);
                                setDragIndex(null);
                            }}
                        />
                    )
                )}

                {/* SponsorBlock zones — thin striped bar along the top edge */}
                {sponsorSegments?.map((s, i) => {
                    const left = (s.start / durationSec) * 100;
                    const width = Math.max(0.4, ((s.end - s.start) / durationSec) * 100);
                    return (
                        <div
                            key={`sb${i}`}
                            className="pointer-events-none absolute top-0 z-20 h-1.5 bg-amber-500/80"
                            style={{ left: `${left}%`, width: `${width}%` }}
                            title={`SponsorBlock: ${s.category}`}
                        />
                    );
                })}

                {/* Playhead */}
                <div
                    className="pointer-events-none absolute top-0 z-20 h-full w-0.5 bg-red-600"
                    style={{ left: pct(currentMs) }}
                />
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
                <span>0:00</span>
                <span>{formatMs(durationMs)}</span>
            </div>
            {clipAnchors && clipAnchors.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1" data-testid="viral-clip-anchors-strip">
                    {clipAnchors.map((anchor) => {
                        const label = `Viral Clip Anchor (${formatClipViews(anchor.clip_views)})`;
                        const safeUrl = isSafeClipUrl(anchor.clip_url);
                        return (
                            <div
                                key={`clip-pill-${anchor.id}`}
                                className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-500/10 px-2 py-0.5 text-[11px] text-purple-900 dark:text-purple-200"
                            >
                                <button
                                    type="button"
                                    onClick={() => onSeek(anchor.matched_start_ms)}
                                    className="font-medium hover:underline"
                                >
                                    {label} · {formatMs(anchor.matched_start_ms)}
                                </button>
                                {safeUrl && (
                                    <a
                                        href={anchor.clip_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[10px] text-amber-700 underline-offset-2 hover:underline dark:text-amber-300"
                                    >
                                        Preview clip
                                    </a>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
