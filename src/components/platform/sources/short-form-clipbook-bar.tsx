'use client';

import { useRef, useState } from 'react';
import {
    Bookmark,
    Check,
    Download,
    EyeOff,
    Layers,
    Network,
    Pencil,
    Star,
    Tag,
    Trash2,
    Upload,
    X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    SUGGESTED_TOPICS,
    type ClipbookClip,
} from '@/lib/sources/short-form-clipbook';
import { cn } from '@/lib/utils';

export type ClipbookViewMode = 'single' | 'merged' | 'shortlist';

interface ShortFormClipbookBarProps {
    clips: ClipbookClip[];
    activeClipId: string | null;
    mergedClipIds: Set<string>;
    viewMode: ClipbookViewMode;
    topicFilter: string;
    starredCount: number;
    dismissedCount: number;
    onSelectClip: (clip: ClipbookClip) => void;
    onToggleMergeClip: (clipId: string) => void;
    onChangeViewMode: (mode: ClipbookViewMode) => void;
    onChangeTopicFilter: (topic: string) => void;
    onUpdateClip: (clipId: string, patch: { title?: string; topic?: string }) => void;
    onDeleteClip: (clipId: string) => void;
    onClearClips: () => void;
    onExportBackup: () => void;
    onImportBackupFile: (file: File) => void;
}

function formatRelativeTime(iso: string): string {
    const ms = Date.now() - Date.parse(iso);
    if (!Number.isFinite(ms) || ms < 60_000) return 'now';
    const mins = Math.floor(ms / 60_000);
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ShortFormClipbookBar({
    clips,
    activeClipId,
    mergedClipIds,
    viewMode,
    topicFilter,
    starredCount,
    dismissedCount,
    onSelectClip,
    onToggleMergeClip,
    onChangeViewMode,
    onChangeTopicFilter,
    onUpdateClip,
    onDeleteClip,
    onClearClips,
    onExportBackup,
    onImportBackupFile,
}: ShortFormClipbookBarProps) {
    const backupInputRef = useRef<HTMLInputElement>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editTitle, setEditTitle] = useState('');
    const [taggingId, setTaggingId] = useState<string | null>(null);
    const [customTopic, setCustomTopic] = useState('');
    const [confirmClear, setConfirmClear] = useState(false);

    // Stay completely out of the way when there is nothing saved yet
    if (clips.length === 0 && starredCount === 0 && dismissedCount === 0) {
        return null;
    }

    const topicsInUse = Array.from(
        new Set(clips.map((c) => c.topic.trim()).filter(Boolean)),
    ).sort();

    const visibleClips = topicFilter
        ? clips.filter((c) => c.topic.trim().toLowerCase() === topicFilter.toLowerCase())
        : clips;

    const mergeCount =
        mergedClipIds.size > 0 ? mergedClipIds.size : visibleClips.length;

    const taggingClip = taggingId ? clips.find((c) => c.id === taggingId) ?? null : null;

    const commitRename = (clipId: string) => {
        const trimmed = editTitle.trim();
        if (trimmed) onUpdateClip(clipId, { title: trimmed });
        setEditingId(null);
    };

    const applyTopic = (clipId: string, topic: string) => {
        onUpdateClip(clipId, { topic: topic.trim() });
        setTaggingId(null);
        setCustomTopic('');
    };

    return (
        <div className="space-y-2 border-t border-border/60 pt-3">
            {/* Compact Mode & Topic Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5 text-xs">
                        <button
                            type="button"
                            onClick={() => onChangeViewMode('single')}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                                viewMode === 'single'
                                    ? 'bg-background text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <Bookmark className="h-3 w-3" />
                            Clips
                            <span className="text-[10px] opacity-70">{clips.length}</span>
                        </button>
                        <button
                            type="button"
                            disabled={visibleClips.length < 1}
                            onClick={() => onChangeViewMode('merged')}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors disabled:opacity-40',
                                viewMode === 'merged'
                                    ? 'bg-background text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <Layers className="h-3 w-3" />
                            Merge
                            {mergeCount > 0 && (
                                <span className="text-[10px] opacity-70">{mergeCount}</span>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => onChangeViewMode('shortlist')}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                                viewMode === 'shortlist'
                                    ? 'bg-amber-500/15 text-amber-600 shadow-sm dark:text-amber-400'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <Star
                                className={cn(
                                    'h-3 w-3',
                                    starredCount > 0 && 'fill-amber-500 text-amber-500',
                                )}
                            />
                            Shortlist
                            <span className="text-[10px] opacity-70">{starredCount}</span>
                        </button>
                    </div>

                    {/* Topic Filter Pills (only when topics exist) */}
                    {topicsInUse.length > 0 && viewMode !== 'shortlist' && (
                        <div className="flex flex-wrap items-center gap-1">
                            <button
                                type="button"
                                onClick={() => onChangeTopicFilter('')}
                                className={cn(
                                    'rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                                    !topicFilter
                                        ? 'bg-primary/15 text-primary'
                                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                                )}
                            >
                                All
                            </button>
                            {topicsInUse.map((t) => (
                                <button
                                    key={t}
                                    type="button"
                                    onClick={() =>
                                        onChangeTopicFilter(topicFilter === t ? '' : t)
                                    }
                                    className={cn(
                                        'rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                                        topicFilter === t
                                            ? 'bg-primary/15 text-primary'
                                            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                                    )}
                                >
                                    {t}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Subtle Right Utilities */}
                <div className="flex items-center gap-1 text-muted-foreground">
                    {dismissedCount > 0 && (
                        <span
                            title={`${dismissedCount} accounts auto-hidden across pastes`}
                            className="mr-1 inline-flex items-center gap-1 text-[11px]"
                        >
                            <EyeOff className="h-3 w-3" />
                            {dismissedCount}
                        </span>
                    )}
                    <input
                        ref={backupInputRef}
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) onImportBackupFile(f);
                            e.target.value = '';
                        }}
                    />
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px] text-muted-foreground"
                        title="Restore Clipbook backup (.json)"
                        onClick={() => backupInputRef.current?.click()}
                    >
                        <Upload className="mr-1 h-3 w-3" />
                        Restore
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px] text-muted-foreground"
                        title="Download Clipbook backup (.json)"
                        onClick={onExportBackup}
                    >
                        <Download className="mr-1 h-3 w-3" />
                        Backup
                    </Button>
                    {clips.length > 0 && (
                        confirmClear ? (
                            <div className="flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 text-[11px]">
                                <span className="text-destructive">Clear {clips.length}?</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setConfirmClear(false);
                                        onClearClips();
                                    }}
                                    className="rounded bg-destructive px-1.5 py-0.5 font-medium text-destructive-foreground hover:opacity-90"
                                >
                                    Yes
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setConfirmClear(false)}
                                    className="rounded px-1 py-0.5 text-muted-foreground hover:text-foreground"
                                >
                                    No
                                </button>
                            </div>
                        ) : (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                                title="Clear saved clips (keeps Shortlist & Hidden)"
                                onClick={() => setConfirmClear(true)}
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                        )
                    )}
                </div>
            </div>

            {/* Horizontal Scrollable Clip Rail */}
            {viewMode !== 'shortlist' && visibleClips.length > 0 && (
                <div className="space-y-1.5">
                    {viewMode === 'merged' && (
                        <p className="text-[11px] text-muted-foreground">
                            {mergedClipIds.size > 0
                                ? `Merging ${mergedClipIds.size} selected clip${mergedClipIds.size === 1 ? '' : 's'} — click any chip to include or exclude.`
                                : `Merging all ${visibleClips.length} clips — click chips to pick a subset, or sort by "Seen in Most Clips" to spot recurring creators.`}
                        </p>
                    )}

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                        {visibleClips.map((clip) => {
                            const isActive =
                                viewMode === 'single' && activeClipId === clip.id;
                            const isInMerge =
                                viewMode === 'merged' &&
                                (mergedClipIds.size === 0 || mergedClipIds.has(clip.id));

                            if (editingId === clip.id) {
                                return (
                                    <div
                                        key={clip.id}
                                        className="flex shrink-0 items-center gap-1 rounded-md border border-primary bg-background px-2 py-1"
                                    >
                                        <Input
                                            value={editTitle}
                                            onChange={(e) => setEditTitle(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') commitRename(clip.id);
                                                if (e.key === 'Escape') setEditingId(null);
                                            }}
                                            className="h-6 w-44 border-0 px-1 text-xs focus-visible:ring-0"
                                            autoFocus
                                        />
                                        <button
                                            type="button"
                                            onClick={() => commitRename(clip.id)}
                                            className="rounded p-0.5 text-emerald-500 hover:bg-muted"
                                        >
                                            <Check className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEditingId(null)}
                                            className="rounded p-0.5 text-muted-foreground hover:bg-muted"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                );
                            }

                            return (
                                <div
                                    key={clip.id}
                                    className={cn(
                                        'group flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors',
                                        isActive
                                            ? 'border-primary bg-primary/10 text-foreground'
                                            : isInMerge
                                              ? 'border-sky-500/60 bg-sky-500/10 text-foreground'
                                              : 'border-border/70 bg-background/60 text-muted-foreground hover:border-border hover:text-foreground',
                                    )}
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            viewMode === 'merged'
                                                ? onToggleMergeClip(clip.id)
                                                : onSelectClip(clip)
                                        }
                                        className="flex max-w-[220px] items-center gap-1.5 text-left"
                                    >
                                        {viewMode === 'merged' && (
                                            <span
                                                className={cn(
                                                    'flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border',
                                                    isInMerge
                                                        ? 'border-sky-500 bg-sky-500 text-white'
                                                        : 'border-muted-foreground/40',
                                                )}
                                            >
                                                {isInMerge && <Check className="h-2.5 w-2.5" />}
                                            </span>
                                        )}
                                        <span className="truncate font-medium" dir="auto">
                                            {clip.title}
                                        </span>
                                        <span className="shrink-0 rounded bg-muted px-1 py-0.2 text-[10px] font-medium text-muted-foreground">
                                            {clip.creatorCount}
                                        </span>
                                        {clip.suggestedEdgeCount > 0 && (
                                            <span
                                                title={`${clip.suggestedEdgeCount} suggested account links`}
                                                className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-sky-500"
                                            >
                                                <Network className="h-2.5 w-2.5" />
                                                {clip.suggestedEdgeCount}
                                            </span>
                                        )}
                                        {clip.topic && (
                                            <span className="shrink-0 text-[10px] text-primary/80">
                                                #{clip.topic}
                                            </span>
                                        )}
                                        <span className="shrink-0 text-[10px] opacity-60">
                                            {formatRelativeTime(clip.createdAt)}
                                        </span>
                                    </button>

                                    <div
                                        className={cn(
                                            'flex shrink-0 items-center gap-0.5 border-l border-border/50 pl-1.5 transition-opacity',
                                            isActive
                                                ? 'opacity-65 group-hover:opacity-100'
                                                : 'opacity-40 group-hover:opacity-100',
                                        )}
                                    >
                                        <button
                                            type="button"
                                            title="Tag topic"
                                            onClick={() =>
                                                setTaggingId(
                                                    taggingId === clip.id ? null : clip.id,
                                                )
                                            }
                                            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                        >
                                            <Tag className="h-3 w-3" />
                                        </button>
                                        <button
                                            type="button"
                                            title="Rename clip"
                                            onClick={() => {
                                                setEditingId(clip.id);
                                                setEditTitle(clip.title);
                                            }}
                                            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                        >
                                            <Pencil className="h-3 w-3" />
                                        </button>
                                        <button
                                            type="button"
                                            title="Delete clip"
                                            onClick={() => onDeleteClip(clip.id)}
                                            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Inline Topic Picker for Selected Clip */}
                    {taggingClip && (
                        <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-border/70 bg-muted/30 px-2.5 py-1.5 text-[11px]">
                            <span className="text-muted-foreground">
                                Tag <span className="font-medium text-foreground">{taggingClip.title}</span>:
                            </span>
                            {SUGGESTED_TOPICS.map((t) => (
                                <button
                                    key={t}
                                    type="button"
                                    onClick={() =>
                                        applyTopic(
                                            taggingClip.id,
                                            taggingClip.topic === t ? '' : t,
                                        )
                                    }
                                    className={cn(
                                        'rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
                                        taggingClip.topic === t
                                            ? 'border-primary bg-primary/15 text-primary'
                                            : 'border-border bg-background text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    {t}
                                </button>
                            ))}
                            <Input
                                value={customTopic}
                                onChange={(e) => setCustomTopic(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && customTopic.trim()) {
                                        applyTopic(taggingClip.id, customTopic);
                                    }
                                    if (e.key === 'Escape') setTaggingId(null);
                                }}
                                placeholder="Custom tag..."
                                className="h-6 w-24 bg-background px-2 text-[11px]"
                            />
                            <button
                                type="button"
                                onClick={() => setTaggingId(null)}
                                className="ml-auto rounded p-0.5 text-muted-foreground hover:text-foreground"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
