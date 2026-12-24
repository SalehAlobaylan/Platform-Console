'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    AlertTriangle,
    ArrowUpDown,
    BadgeCheck,
    Camera,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Copy,
    ExternalLink,
    Eye,
    EyeOff,
    Film,
    HelpCircle,
    Loader2,
    Maximize2,
    Minimize2,
    Network,
    Play,
    Plus,
    Radar,
    RotateCcw,
    Search,
    Sparkles,
    Star,
    Terminal,
    Upload,
    X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { getApiErrorMessage } from '@/lib/api/client';
import {
    expandShortFormGraph,
    importShortFormCreators,
    type ShortFormGraphResponse,
    type ShortFormGraphSeedInput,
    type ShortFormImportResponse,
    type ShortFormSuggestedEdgeInput,
} from '@/lib/api/cms/short-form-radar';
import {
    canonicalCreatorKey,
    parseShortFormPayload,
    SHORT_FORM_EXTRACTOR_SNIPPET,
    type ParsedShortFormCreator,
} from '@/components/platform/sources/short-form-feed-parser';
import {
    ShortFormClipbookBar,
    type ClipbookViewMode,
} from '@/components/platform/sources/short-form-clipbook-bar';
import {
    clearClipsInDb,
    createClipFromRaw,
    DEFAULT_TRIAGE_STATE,
    deleteClipFromDb,
    exportClipbookJson,
    loadClipbook,
    mergeParsedClips,
    parseClipbookBackupJson,
    replaceClipbookInDb,
    saveClipToDb,
    saveTriageToDb,
    type ClipbookClip,
    type ClipbookTriageState,
    type MergedCreator,
} from '@/lib/sources/short-form-clipbook';
import { cn } from '@/lib/utils';
import type { ContentSource } from '@/types/platform/source';

const RADAR_SUGGESTIONS_KEY = ['short-form-radar', 'suggestions'] as const;

type SortMode = 'frequency' | 'followers' | 'preview' | 'samples' | 'alpha';

interface ShortFormImportPanelProps {
    existingSources: ContentSource[];
    onReviewInRadar: () => void;
}

function formatCompact(n: number | null | undefined): string {
    if (n == null || !Number.isFinite(n)) return '—';
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return String(Math.round(n));
}

function formatDuration(sec: number | null | undefined): string | null {
    if (sec == null || !Number.isFinite(sec) || sec <= 0) return null;
    const total = Math.round(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

function buildExistingKeySet(sources: ContentSource[]): Set<string> {
    const set = new Set<string>();
    for (const s of sources) {
        const url = (s.feed_url ?? '').toLowerCase();
        const tt = url.match(/tiktok\.com\/@([a-z0-9._]+)/i);
        if (tt?.[1]) set.add(canonicalCreatorKey('TIKTOK', tt[1]));
        const ig = url.match(/instagram\.com\/([a-z0-9._]+)/i);
        if (ig?.[1]) set.add(canonicalCreatorKey('INSTAGRAM', ig[1]));
        const nameHandle = s.name.trim().replace(/^@+/, '').toLowerCase();
        if (nameHandle) {
            if (s.type === 'TIKTOK') set.add(canonicalCreatorKey('TIKTOK', nameHandle));
            if (s.type === 'INSTAGRAM') set.add(canonicalCreatorKey('INSTAGRAM', nameHandle));
        }
    }
    return set;
}

function hasPreviewContext(c: ParsedShortFormCreator): boolean {
    return Boolean(c.bio?.trim() || (c.samplePosts && c.samplePosts.length > 0));
}

export function ShortFormImportPanel({
    existingSources,
    onReviewInRadar,
}: ShortFormImportPanelProps) {
    const qc = useQueryClient();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [rawFeedText, setRawFeedText] = useState('');
    const [copiedSnippet, setCopiedSnippet] = useState(false);
    const [showGuide, setShowGuide] = useState(false);
    const [showRawEditor, setShowRawEditor] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [searchFilter, setSearchFilter] = useState('');
    const [platformFilter, setPlatformFilter] = useState<'ALL' | 'TIKTOK' | 'INSTAGRAM'>('ALL');
    const [quickFilter, setQuickFilter] = useState<'all' | 'selected' | 'preview'>('all');
    const [sortMode, setSortMode] = useState<SortMode>('followers');
    const [expandedGrid, setExpandedGrid] = useState(false);
    const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
    const [lastResult, setLastResult] = useState<ShortFormImportResponse | null>(null);
    const [graphResult, setGraphResult] = useState<ShortFormGraphResponse | null>(null);
    const [showDetails, setShowDetails] = useState(false);

    // Persistent IndexedDB Clipbook state
    const [clips, setClips] = useState<ClipbookClip[]>([]);
    const [triage, setTriage] = useState<ClipbookTriageState>(DEFAULT_TRIAGE_STATE);
    const [activeClipId, setActiveClipId] = useState<string | null>(null);
    const [mergedClipIds, setMergedClipIds] = useState<Set<string>>(new Set());
    const [viewMode, setViewMode] = useState<ClipbookViewMode>('single');
    const [topicFilter, setTopicFilter] = useState('');
    const [showDismissed, setShowDismissed] = useState(false);

    const existingKeys = useMemo(() => buildExistingKeySet(existingSources), [existingSources]);

    const pickDefaultSelection = (
        creators: ParsedShortFormCreator[],
        dismissedMap: ClipbookTriageState['dismissed'],
    ) => {
        const autoSelect = new Set<string>();
        const sorted = [...creators].sort(
            (a, b) =>
                Number(hasPreviewContext(b)) - Number(hasPreviewContext(a)) ||
                (b.followers ?? 0) - (a.followers ?? 0),
        );
        for (const c of sorted) {
            if (!existingKeys.has(c.key) && !dismissedMap[c.key] && autoSelect.size < 10) {
                autoSelect.add(c.key);
            }
        }
        return autoSelect;
    };

    // Hydrate Clipbook from IndexedDB on mount and restore latest clip
    useEffect(() => {
        let cancelled = false;
        void loadClipbook().then(({ clips: loadedClips, triage: loadedTriage }) => {
            if (cancelled) return;
            setClips(loadedClips);
            setTriage(loadedTriage);
            if (loadedClips.length > 0) {
                const latest = loadedClips[0]!;
                setActiveClipId(latest.id);
                setRawFeedText(latest.rawText);
                const parsed = parseShortFormPayload(latest.rawText);
                setSelectedKeys(pickDefaultSelection(parsed.creators, loadedTriage.dismissed));
            }
        });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const parsedFeed = useMemo(() => parseShortFormPayload(rawFeedText), [rawFeedText]);

    const activePool = useMemo((): {
        creators: MergedCreator[];
        suggestedEdges: ShortFormSuggestedEdgeInput[];
        formatLabel: string;
        sourceClipCount: number;
    } => {
        if (viewMode === 'shortlist') {
            const starredList: MergedCreator[] = Object.values(triage.starred)
                .sort((a, b) => b.starredAt.localeCompare(a.starredAt))
                .map((c) => ({ ...c, seenInClips: 1, seenInClipIds: [] }));
            return {
                creators: starredList,
                suggestedEdges: [],
                formatLabel: 'Shortlist',
                sourceClipCount: 0,
            };
        }
        if (viewMode === 'merged') {
            const topicScoped = topicFilter
                ? clips.filter((c) => c.topic.trim().toLowerCase() === topicFilter.toLowerCase())
                : clips;
            const targets =
                mergedClipIds.size > 0
                    ? clips.filter((c) => mergedClipIds.has(c.id))
                    : topicScoped;
            const merged = mergeParsedClips(targets);
            return {
                creators: merged.creators,
                suggestedEdges: merged.suggestedEdges,
                formatLabel: `Merged ${merged.sourceClipCount} clip${merged.sourceClipCount === 1 ? '' : 's'}`,
                sourceClipCount: merged.sourceClipCount,
            };
        }
        return {
            creators: parsedFeed.creators.map((c) => ({
                ...c,
                seenInClips: 1,
                seenInClipIds: activeClipId ? [activeClipId] : [],
            })),
            suggestedEdges: parsedFeed.suggestedEdges,
            formatLabel: parsedFeed.detectedFormat,
            sourceClipCount: activeClipId ? 1 : 0,
        };
    }, [activeClipId, clips, mergedClipIds, parsedFeed, topicFilter, triage.starred, viewMode]);

    const applyParsedFeed = (text: string, opts?: { skipSave?: boolean; keepViewMode?: boolean }) => {
        setRawFeedText(text);
        setGraphResult(null);
        const { creators } = parseShortFormPayload(text);
        setSelectedKeys(pickDefaultSelection(creators, triage.dismissed));
        if (creators.length > 0) {
            setShowRawEditor(false);
        }

        if (!opts?.skipSave && text.trim()) {
            const created = createClipFromRaw(text, topicFilter);
            if (created) {
                setClips((prev) => {
                    const dup = prev.find((c) => c.contentHash === created.clip.contentHash);
                    if (dup) {
                        setActiveClipId(dup.id);
                        return prev;
                    }
                    void saveClipToDb(created.clip);
                    setActiveClipId(created.clip.id);
                    return [created.clip, ...prev];
                });
                if (!opts?.keepViewMode && viewMode !== 'merged') {
                    setViewMode('single');
                }
            }
        } else if (!text.trim()) {
            setActiveClipId(null);
        }
    };

    const hiddenInPoolCount = useMemo(
        () => activePool.creators.filter((c) => Boolean(triage.dismissed[c.key])).length,
        [activePool.creators, triage.dismissed],
    );

    const previewCount = useMemo(
        () =>
            activePool.creators.filter(
                (c) => (showDismissed || !triage.dismissed[c.key]) && hasPreviewContext(c),
            ).length,
        [activePool.creators, showDismissed, triage.dismissed],
    );

    const filteredCreators = useMemo(() => {
        const q = searchFilter.trim().toLowerCase();
        const list = activePool.creators.filter((c) => {
            if (!showDismissed && triage.dismissed[c.key]) return false;
            if (platformFilter !== 'ALL' && c.platform !== platformFilter) return false;
            if (quickFilter === 'selected' && !selectedKeys.has(c.key)) return false;
            if (quickFilter === 'preview' && !hasPreviewContext(c)) return false;
            if (!q) return true;
            const captions = (c.samplePosts ?? []).map((p) => p.caption).join(' ').toLowerCase();
            return (
                c.handle.toLowerCase().includes(q) ||
                (c.displayName ?? '').toLowerCase().includes(q) ||
                (c.bio ?? '').toLowerCase().includes(q) ||
                captions.includes(q)
            );
        });

        list.sort((a, b) => {
            if (sortMode === 'frequency') {
                return (
                    b.seenInClips - a.seenInClips ||
                    (b.followers ?? -1) - (a.followers ?? -1) ||
                    a.handle.localeCompare(b.handle)
                );
            }
            if (sortMode === 'followers') {
                return (
                    (b.followers ?? -1) - (a.followers ?? -1) ||
                    (b.samplePosts?.length ?? 0) - (a.samplePosts?.length ?? 0) ||
                    a.handle.localeCompare(b.handle)
                );
            }
            if (sortMode === 'preview') {
                return (
                    Number(hasPreviewContext(b)) - Number(hasPreviewContext(a)) ||
                    (b.samplePosts?.length ?? 0) - (a.samplePosts?.length ?? 0) ||
                    (b.followers ?? -1) - (a.followers ?? -1)
                );
            }
            if (sortMode === 'samples') {
                return (
                    (b.samplePosts?.length ?? 0) - (a.samplePosts?.length ?? 0) ||
                    (b.followers ?? -1) - (a.followers ?? -1)
                );
            }
            return a.handle.localeCompare(b.handle);
        });

        return list;
    }, [
        activePool.creators,
        platformFilter,
        quickFilter,
        searchFilter,
        selectedKeys,
        showDismissed,
        sortMode,
        triage.dismissed,
    ]);

    const importMutation = useMutation({
        mutationFn: (payload: { inputs?: string[]; creators?: ParsedShortFormCreator[] }) =>
            importShortFormCreators(payload),
        onSuccess: (res) => {
            setLastResult(res);
            qc.invalidateQueries({ queryKey: RADAR_SUGGESTIONS_KEY });
            toast({
                title: `Queued ${res.imported} creator${res.imported === 1 ? '' : 's'}`,
                description:
                    res.skipped > 0
                        ? `${res.skipped} already followed or previously reviewed.`
                        : 'Ready for review in Creator Radar.',
                variant: 'success',
            });
        },
        onError: (err) => {
            toast({
                title: 'Short-Form import failed',
                description: getApiErrorMessage(err, 'Could not import creators'),
                variant: 'destructive',
            });
        },
    });

    const graphMutation = useMutation({
        mutationFn: (payload: {
            seeds?: ShortFormGraphSeedInput[];
            suggestedEdges?: ShortFormSuggestedEdgeInput[];
        }) =>
            expandShortFormGraph({
                seeds: payload.seeds,
                suggestedEdges: payload.suggestedEdges,
                maxCandidates: 12,
                maxAudits: 6,
            }),
        onSuccess: (res) => {
            setGraphResult(res);
            qc.invalidateQueries({ queryKey: RADAR_SUGGESTIONS_KEY });
            toast({
                title: `Graph expanded: ${res.related_creators.length} related creator${res.related_creators.length === 1 ? '' : 's'}`,
                description: `${res.edges_created} directed relation edges saved to Wahb Source Graph.`,
                variant: 'success',
            });
        },
        onError: (err) => {
            toast({
                title: 'Relation graph expansion failed',
                description: getApiErrorMessage(err, 'Could not expand creator relation graph'),
                variant: 'destructive',
            });
        },
    });

    const handleCopySnippet = async () => {
        try {
            await navigator.clipboard.writeText(SHORT_FORM_EXTRACTOR_SNIPPET);
            setCopiedSnippet(true);
            toast({
                title: 'Capture snippet copied',
                description: 'On TikTok or IG, press ⌥⌘J, paste & hit Enter, then click Copy JSON.',
                variant: 'success',
            });
            setTimeout(() => setCopiedSnippet(false), 2500);
        } catch {
            toast({
                title: 'Could not copy to clipboard',
                variant: 'destructive',
            });
        }
    };

    const handleImportBackupFile = async (file: File) => {
        try {
            const text = await file.text();
            const backup = parseClipbookBackupJson(text);
            if (!backup) {
                toast({
                    title: 'Invalid Clipbook backup file',
                    variant: 'destructive',
                });
                return;
            }
            setClips(backup.clips);
            setTriage(backup.triage);
            void replaceClipbookInDb(backup.clips, backup.triage);
            if (backup.clips[0]) {
                setActiveClipId(backup.clips[0].id);
                setRawFeedText(backup.clips[0].rawText);
                setViewMode('single');
                setShowRawEditor(false);
            }
            toast({
                title: `Restored ${backup.clips.length} clip${backup.clips.length === 1 ? '' : 's'}`,
                description: `${Object.keys(backup.triage.starred).length} starred · ${Object.keys(backup.triage.dismissed).length} hidden.`,
                variant: 'success',
            });
        } catch {
            toast({
                title: 'Could not read backup file',
                variant: 'destructive',
            });
        }
    };

    const handleExportBackup = () => {
        const json = exportClipbookJson(clips, triage);
        const blob = new Blob([json], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `wahb-clipbook-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        toast({
            title: 'Clipbook backup downloaded',
            variant: 'success',
        });
    };

    const handleFileLoad = async (file: File) => {
        try {
            const text = await file.text();
            const backup = parseClipbookBackupJson(text);
            if (backup && backup.clips.length > 0) {
                setClips(backup.clips);
                setTriage(backup.triage);
                void replaceClipbookInDb(backup.clips, backup.triage);
                if (backup.clips[0]) {
                    setActiveClipId(backup.clips[0].id);
                    setRawFeedText(backup.clips[0].rawText);
                    setViewMode('single');
                    setShowRawEditor(false);
                }
                toast({
                    title: `Restored Clipbook backup (${backup.clips.length} clips)`,
                    variant: 'success',
                });
                return;
            }
            applyParsedFeed(text);
            toast({
                title: `Saved ${file.name} to Clipbook`,
                variant: 'default',
            });
        } catch {
            toast({
                title: 'Could not read file',
                variant: 'destructive',
            });
        }
    };

    const handleSelectClip = (clip: ClipbookClip) => {
        setActiveClipId(clip.id);
        setViewMode('single');
        setShowRawEditor(false);
        applyParsedFeed(clip.rawText, { skipSave: true, keepViewMode: true });
    };

    const handleToggleMergeClip = (clipId: string) => {
        setMergedClipIds((prev) => {
            const next = new Set(prev);
            if (next.has(clipId)) next.delete(clipId);
            else next.add(clipId);
            return next;
        });
    };

    const handleChangeViewMode = (nextMode: ClipbookViewMode) => {
        setViewMode(nextMode);
        if (nextMode === 'merged') {
            setSortMode('frequency');
        }
    };

    const handleUpdateClip = (clipId: string, patch: { title?: string; topic?: string }) => {
        setClips((prev) =>
            prev.map((c) => {
                if (c.id !== clipId) return c;
                const updated = { ...c, ...patch };
                void saveClipToDb(updated);
                return updated;
            }),
        );
    };

    const handleDeleteClip = (clipId: string) => {
        setClips((prev) => {
            const next = prev.filter((c) => c.id !== clipId);
            if (activeClipId === clipId) {
                if (next[0]) {
                    setActiveClipId(next[0].id);
                    setRawFeedText(next[0].rawText);
                } else {
                    setActiveClipId(null);
                    setRawFeedText('');
                }
            }
            return next;
        });
        setMergedClipIds((prev) => {
            if (!prev.has(clipId)) return prev;
            const next = new Set(prev);
            next.delete(clipId);
            return next;
        });
        void deleteClipFromDb(clipId);
    };

    const handleClearClips = () => {
        setClips([]);
        setActiveClipId(null);
        setMergedClipIds(new Set());
        setRawFeedText('');
        setSelectedKeys(new Set());
        if (viewMode === 'merged') setViewMode('single');
        void clearClipsInDb();
        toast({
            title: 'Cleared saved clips',
            description: 'Your Shortlist and Hidden accounts were kept.',
        });
    };

    const toggleStarCreator = (c: ParsedShortFormCreator) => {
        setTriage((prev) => {
            const nextStarred = { ...prev.starred };
            if (nextStarred[c.key]) {
                delete nextStarred[c.key];
            } else {
                nextStarred[c.key] = {
                    ...c,
                    starredAt: new Date().toISOString(),
                    topic: topicFilter || undefined,
                };
            }
            const next: ClipbookTriageState = { ...prev, starred: nextStarred };
            void saveTriageToDb(next);
            return next;
        });
    };

    const toggleDismissCreator = (c: ParsedShortFormCreator) => {
        setTriage((prev) => {
            const nextDismissed = { ...prev.dismissed };
            if (nextDismissed[c.key]) {
                delete nextDismissed[c.key];
            } else {
                nextDismissed[c.key] = {
                    key: c.key,
                    handle: c.handle,
                    platform: c.platform,
                    dismissedAt: new Date().toISOString(),
                };
                setSelectedKeys((sel) => {
                    if (!sel.has(c.key)) return sel;
                    const copy = new Set(sel);
                    copy.delete(c.key);
                    return copy;
                });
            }
            const next: ClipbookTriageState = { ...prev, dismissed: nextDismissed };
            void saveTriageToDb(next);
            return next;
        });
    };

    const toggleCreator = (key: string) => {
        setSelectedKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const selectVisibleCreators = () => {
        const next = new Set<string>();
        for (const c of filteredCreators) {
            if (!existingKeys.has(c.key) && !triage.dismissed[c.key] && next.size < 30) {
                next.add(c.key);
            }
        }
        setSelectedKeys(next);
    };

    const handleSubmitSelectedCreators = () => {
        const chosen = activePool.creators.filter((c) => selectedKeys.has(c.key));
        if (chosen.length === 0) return;
        importMutation.mutate({ creators: chosen });
    };

    const handleExpandGraphFromSelected = () => {
        const chosen = activePool.creators.filter((c) => selectedKeys.has(c.key));
        if (chosen.length === 0 && activePool.suggestedEdges.length === 0) return;
        const seeds: ShortFormGraphSeedInput[] = chosen.slice(0, 10).map((c) => ({
            platform: c.platform,
            handle: c.handle,
            displayName: c.displayName,
            sampleCaptions: (c.samplePosts ?? []).map((p) => p.caption).filter(Boolean),
        }));
        graphMutation.mutate({
            seeds,
            suggestedEdges: activePool.suggestedEdges.length > 0 ? activePool.suggestedEdges : undefined,
        });
    };

    const handleExpandGraphFromSuggestedOnly = () => {
        if (activePool.suggestedEdges.length === 0) return;
        graphMutation.mutate({
            suggestedEdges: activePool.suggestedEdges,
        });
    };

    const handleExpandGraphFromLastImport = () => {
        if (!lastResult || lastResult.creators.length === 0) return;
        const seeds: ShortFormGraphSeedInput[] = lastResult.creators.slice(0, 10).map((c) => ({
            platform: c.platform,
            handle: c.handle,
            displayName: c.displayName,
            sampleCaptions: (c.sampleItems ?? []).map((s) => s.title).filter(Boolean),
        }));
        graphMutation.mutate({
            seeds,
            suggestedEdges: activePool.suggestedEdges.length > 0 ? activePool.suggestedEdges : undefined,
        });
    };

    const selectedInPoolCount = useMemo(
        () => activePool.creators.filter((c) => selectedKeys.has(c.key)).length,
        [activePool.creators, selectedKeys],
    );
    const hasLoadedPool = activePool.creators.length > 0;
    const compactPasteMode = (hasLoadedPool || clips.length > 0 || viewMode === 'shortlist') && !showRawEditor;

    return (
        <Card className="overflow-visible">
            <CardContent className="space-y-4 p-4 sm:p-5">
                {/* 1. Single Clean Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                        <h3 className="text-sm font-semibold text-foreground">
                            Import Creators
                        </h3>
                        <p className="text-xs text-muted-foreground">
                            Paste a TikTok/IG capture, API JSON, or list of @handles — auto-saved locally in your Clipbook.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className={cn(
                                'h-8 px-2.5 text-xs text-muted-foreground',
                                showGuide && 'bg-muted text-foreground',
                            )}
                            onClick={() => setShowGuide((prev) => !prev)}
                        >
                            <HelpCircle className="mr-1.5 h-3.5 w-3.5" />
                            How to capture
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={handleCopySnippet}
                        >
                            {copiedSnippet ? (
                                <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                                <Copy className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            {copiedSnippet ? 'Snippet Copied!' : 'Copy Capture Snippet'}
                        </Button>
                    </div>
                </div>

                {/* Optional On-Demand 3-Step Capture Guide */}
                {showGuide && (
                    <div className="space-y-2.5 rounded-lg border border-border/70 bg-muted/25 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                                <Terminal className="h-3.5 w-3.5 text-primary" />
                                3-Step Capture (Zero credentials stored)
                            </span>
                            <button
                                type="button"
                                onClick={() => setShowGuide(false)}
                                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </div>
                        <ol className="grid grid-cols-1 gap-2 text-[11px] text-muted-foreground sm:grid-cols-3">
                            <li className="rounded-md bg-background/70 px-2.5 py-2">
                                <span className="font-semibold text-foreground">1. Open TikTok or IG</span> — open Search, For You, Following, or any creator&apos;s profile and scroll once.
                            </li>
                            <li className="rounded-md bg-background/70 px-2.5 py-2">
                                <span className="font-semibold text-foreground">2. Run Snippet</span> — press <kbd className="rounded border bg-muted px-1 text-[10px]">⌥⌘J</kbd>, paste snippet &amp; Enter <span className="opacity-75">(first time: type <code className="rounded bg-muted px-1 text-[10px]">allow pasting</code>)</span>.
                            </li>
                            <li className="rounded-md bg-background/70 px-2.5 py-2">
                                <span className="font-semibold text-foreground">3. Paste Below</span> — click <span className="font-medium text-foreground">Copy JSON</span> in the bottom-right bar and paste here.
                            </li>
                        </ol>
                        <p className="text-[11px] text-muted-foreground">
                            <span className="font-medium text-sky-500">Graph tip:</span> Open a creator&apos;s <span className="font-medium text-foreground">Suggested / Similar accounts</span> and run the snippet — Wahb links them automatically.
                        </p>
                    </div>
                )}

                {/* 2. Unified Paste / Drop Zone (Full when empty, slim 1-line bar when evaluating) */}
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.txt,.csv"
                    className="hidden"
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileLoad(f);
                        e.target.value = '';
                    }}
                />
                <div
                    onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) void handleFileLoad(file);
                    }}
                    className={cn(
                        'rounded-lg border transition-colors',
                        isDragging
                            ? 'border-primary bg-primary/5'
                            : compactPasteMode
                              ? 'border-border/70 bg-muted/20'
                              : 'border-dashed border-border bg-muted/15',
                    )}
                >
                    {compactPasteMode ? (
                        <div className="flex flex-wrap items-center gap-2 px-2.5 py-1.5">
                            <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <input
                                type="text"
                                value=""
                                onChange={(e) => {
                                    if (e.target.value.trim()) applyParsedFeed(e.target.value);
                                }}
                                onPaste={(e) => {
                                    const pasted = e.clipboardData.getData('text');
                                    if (pasted.trim()) {
                                        e.preventDefault();
                                        applyParsedFeed(pasted);
                                    }
                                }}
                                placeholder="Paste a new snippet, API JSON, or @handles — or drop a .json file here..."
                                className="h-7 min-w-[200px] flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                            />
                            <div className="flex items-center gap-1">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 text-xs text-muted-foreground"
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    <Upload className="mr-1 h-3 w-3" />
                                    File
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 text-xs text-muted-foreground"
                                    onClick={() => setShowRawEditor(true)}
                                >
                                    Paste box
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-2 p-3">
                            <Textarea
                                value={rawFeedText}
                                onChange={(e) => applyParsedFeed(e.target.value)}
                                rows={4}
                                dir="ltr"
                                placeholder={`Paste snippet JSON, TikTok/IG API JSON, export file, or profile links / @handles (one per line):\nhttps://www.tiktok.com/@elma3refa_online · @sultan_alrefaei · ig:@arabdefense`}
                                className="border-0 bg-transparent p-0 font-mono text-xs shadow-none focus-visible:ring-0"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2">
                                <span className="text-[11px] text-muted-foreground">
                                    Drop a <code className="rounded bg-muted px-1 text-[10px]">.json</code> / <code className="rounded bg-muted px-1 text-[10px]">.csv</code> export or Clipbook backup anywhere in this box
                                </span>
                                <div className="flex items-center gap-1.5">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2.5 text-xs"
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        <Upload className="mr-1 h-3 w-3" />
                                        Choose file
                                    </Button>
                                    {hasLoadedPool && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2 text-xs text-muted-foreground"
                                            onClick={() => setShowRawEditor(false)}
                                        >
                                            Done
                                        </Button>
                                    )}
                                    {rawFeedText && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2 text-xs text-muted-foreground"
                                            onClick={() => applyParsedFeed('')}
                                        >
                                            Clear
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* 3. Slim Clipbook Ribbon (auto-hidden when empty) */}
                <ShortFormClipbookBar
                    clips={clips}
                    activeClipId={activeClipId}
                    mergedClipIds={mergedClipIds}
                    viewMode={viewMode}
                    topicFilter={topicFilter}
                    starredCount={Object.keys(triage.starred).length}
                    dismissedCount={Object.keys(triage.dismissed).length}
                    onSelectClip={handleSelectClip}
                    onToggleMergeClip={handleToggleMergeClip}
                    onChangeViewMode={handleChangeViewMode}
                    onChangeTopicFilter={setTopicFilter}
                    onUpdateClip={handleUpdateClip}
                    onDeleteClip={handleDeleteClip}
                    onClearClips={handleClearClips}
                    onExportBackup={handleExportBackup}
                    onImportBackupFile={(f) => void handleImportBackupFile(f)}
                />

                {/* 4. Flat Creator Evaluation Workspace */}
                {viewMode === 'shortlist' && !hasLoadedPool && (
                    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                            <Star className="h-3.5 w-3.5 text-amber-500" />
                            No starred creators yet — click ★ on any creator card to build your persistent Shortlist.
                        </span>
                        {clips.length > 0 && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => setViewMode('single')}
                            >
                                Back to Clips
                            </Button>
                        )}
                    </div>
                )}

                {hasLoadedPool && (
                    <div className="space-y-3 border-t border-border/60 pt-3">
                        {/* Suggested Accounts Banner (only when present) */}
                        {activePool.suggestedEdges.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/[0.06] px-3 py-2 text-xs">
                                <div className="flex items-center gap-2">
                                    <Network className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                                    <span className="font-medium text-foreground">
                                        {activePool.suggestedEdges.length} Suggested Account link
                                        {activePool.suggestedEdges.length === 1 ? '' : 's'} captured
                                    </span>
                                    <span className="text-muted-foreground">
                                        {viewMode === 'merged'
                                            ? `across ${activePool.sourceClipCount} clips`
                                            : `from @${activePool.suggestedEdges[0]?.fromHandle}`}
                                    </span>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 border-sky-500/40 px-2.5 text-xs"
                                    disabled={graphMutation.isPending || importMutation.isPending}
                                    onClick={handleExpandGraphFromSuggestedOnly}
                                >
                                    {graphMutation.isPending ? (
                                        <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                                    ) : (
                                        <Network className="mr-1.5 h-3 w-3 text-sky-500" />
                                    )}
                                    Save &amp; Expand ({activePool.suggestedEdges.length})
                                </Button>
                            </div>
                        )}

                        {/* Streamlined 1-Row Filter & Sort Toolbar */}
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative min-w-[180px] flex-1">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={searchFilter}
                                    onChange={(e) => setSearchFilter(e.target.value)}
                                    placeholder={`Search ${activePool.creators.length} creators by @handle, bio, caption...`}
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>

                            <div className="flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs">
                                <ArrowUpDown className="h-3 w-3 text-muted-foreground" />
                                <select
                                    aria-label="Sort imported creators"
                                    value={sortMode}
                                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                                    className="bg-transparent text-xs font-medium text-foreground focus:outline-none"
                                >
                                    <option value="frequency">Seen in Most Clips</option>
                                    <option value="followers">Followers (High → Low)</option>
                                    <option value="preview">Has Preview First</option>
                                    <option value="samples">Most Samples</option>
                                    <option value="alpha">Handle (A → Z)</option>
                                </select>
                            </div>

                            <div className="flex items-center gap-0.5 rounded-md border bg-background p-0.5 text-[11px]">
                                {(['ALL', 'TIKTOK', 'INSTAGRAM'] as const).map((p) => (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => setPlatformFilter(p)}
                                        className={cn(
                                            'rounded px-2 py-0.5 font-medium transition-colors',
                                            platformFilter === p
                                                ? 'bg-primary text-primary-foreground'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        {p === 'ALL' ? 'All' : p === 'TIKTOK' ? 'TikTok' : 'IG'}
                                    </button>
                                ))}
                            </div>

                            <div className="flex items-center gap-1">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={quickFilter === 'selected' ? 'secondary' : 'ghost'}
                                    className="h-8 px-2 text-xs"
                                    onClick={() =>
                                        setQuickFilter((prev) =>
                                            prev === 'selected' ? 'all' : 'selected',
                                        )
                                    }
                                >
                                    Selected ({selectedInPoolCount})
                                </Button>
                                {previewCount > 0 && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={quickFilter === 'preview' ? 'secondary' : 'ghost'}
                                        className="h-8 px-2 text-xs"
                                        onClick={() =>
                                            setQuickFilter((prev) =>
                                                prev === 'preview' ? 'all' : 'preview',
                                            )
                                        }
                                    >
                                        Preview ({previewCount})
                                    </Button>
                                )}
                                {hiddenInPoolCount > 0 && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={showDismissed ? 'secondary' : 'ghost'}
                                        className="h-8 px-2 text-xs text-muted-foreground"
                                        onClick={() => setShowDismissed((prev) => !prev)}
                                    >
                                        {showDismissed ? (
                                            <Eye className="mr-1 h-3 w-3" />
                                        ) : (
                                            <EyeOff className="mr-1 h-3 w-3" />
                                        )}
                                        {hiddenInPoolCount}
                                    </Button>
                                )}
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 px-2 text-xs text-muted-foreground"
                                    onClick={selectVisibleCreators}
                                >
                                    Select all
                                </Button>
                                {selectedInPoolCount > 0 && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-8 px-2 text-xs text-muted-foreground"
                                        onClick={() => setSelectedKeys(new Set())}
                                    >
                                        Clear
                                    </Button>
                                )}
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 w-8 p-0 text-muted-foreground"
                                    title={expandedGrid ? 'Compact scroll view' : 'Expand full list'}
                                    onClick={() => setExpandedGrid((prev) => !prev)}
                                >
                                    {expandedGrid ? (
                                        <Minimize2 className="h-3.5 w-3.5" />
                                    ) : (
                                        <Maximize2 className="h-3.5 w-3.5" />
                                    )}
                                </Button>
                            </div>
                        </div>

                        {/* Spacious 2-3 Column Visual Evaluation Card Grid */}
                        <div
                            className={cn(
                                'grid grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2 xl:grid-cols-3',
                                expandedGrid ? 'max-h-none' : 'max-h-[560px]',
                            )}
                        >
                            {filteredCreators.map((c) => {
                                const isLive = existingKeys.has(c.key);
                                const isChecked = selectedKeys.has(c.key);
                                const isStarred = Boolean(triage.starred[c.key]);
                                const isDismissed = Boolean(triage.dismissed[c.key]);
                                const firstPost = c.samplePosts?.[0];
                                const postCount = c.samplePosts?.length ?? 0;
                                const hasCustomName =
                                    c.displayName &&
                                    c.displayName.toLowerCase() !== `@${c.handle.toLowerCase()}`;
                                const durLabel = formatDuration(firstPost?.durationSec);

                                return (
                                    <div
                                        key={c.key}
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => {
                                            if (!isLive && !isDismissed) toggleCreator(c.key);
                                        }}
                                        onKeyDown={(e) => {
                                            if ((e.key === 'Enter' || e.key === ' ') && !isLive && !isDismissed) {
                                                e.preventDefault();
                                                toggleCreator(c.key);
                                            }
                                        }}
                                        className={cn(
                                            'group flex flex-col justify-between gap-2.5 rounded-lg border bg-background p-3 text-left transition-all',
                                            isLive || isDismissed
                                                ? 'cursor-not-allowed opacity-55'
                                                : 'cursor-pointer hover:border-primary/50 hover:bg-muted/20',
                                            isChecked && 'border-primary bg-primary/[0.05] ring-1 ring-primary/30',
                                        )}
                                    >
                                        {/* Header: Checkbox + Avatar + Name + Triage & Open */}
                                        <div className="flex items-start gap-2.5">
                                            <input
                                                type="checkbox"
                                                checked={isChecked}
                                                disabled={isLive || isDismissed}
                                                onClick={(e) => e.stopPropagation()}
                                                onChange={() => toggleCreator(c.key)}
                                                className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-primary"
                                            />
                                            {c.avatarUrl ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img
                                                    src={c.avatarUrl}
                                                    alt={c.handle}
                                                    referrerPolicy="no-referrer"
                                                    className="h-11 w-11 shrink-0 rounded-full border border-border/60 object-cover"
                                                />
                                            ) : (
                                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted text-muted-foreground">
                                                    {c.platform === 'TIKTOK' ? (
                                                        <Film className="h-5 w-5" />
                                                    ) : (
                                                        <Camera className="h-5 w-5" />
                                                    )}
                                                </div>
                                            )}
                                            <div className="min-w-0 flex-1 space-y-0.5">
                                                <div className="flex items-center justify-between gap-1">
                                                    <div className="flex min-w-0 items-center gap-1">
                                                        <span
                                                            className="truncate text-xs font-semibold text-foreground"
                                                            dir="auto"
                                                        >
                                                            <bdi dir="auto">
                                                                {hasCustomName ? c.displayName : `@${c.handle}`}
                                                            </bdi>
                                                        </span>
                                                        {c.verified && (
                                                            <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                                                        )}
                                                    </div>
                                                    <div className="flex shrink-0 items-center gap-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                toggleStarCreator(c);
                                                            }}
                                                            title={isStarred ? 'Remove from Shortlist' : 'Save to Shortlist'}
                                                            className={cn(
                                                                'rounded p-1 transition-colors hover:bg-muted',
                                                                isStarred
                                                                    ? 'text-amber-500'
                                                                    : 'text-muted-foreground opacity-60 hover:opacity-100',
                                                            )}
                                                        >
                                                            <Star className={cn('h-3 w-3', isStarred && 'fill-current')} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                toggleDismissCreator(c);
                                                            }}
                                                            title={isDismissed ? 'Restore account' : 'Hide across future pastes'}
                                                            className="rounded p-1 text-muted-foreground opacity-60 transition-colors hover:bg-muted hover:text-destructive hover:opacity-100"
                                                        >
                                                            {isDismissed ? (
                                                                <RotateCcw className="h-3 w-3 text-emerald-500" />
                                                            ) : (
                                                                <X className="h-3 w-3" />
                                                            )}
                                                        </button>
                                                        <a
                                                            href={c.profileUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            onClick={(e) => e.stopPropagation()}
                                                            title={`Open @${c.handle}`}
                                                            className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                                                        >
                                                            <ExternalLink className="h-3 w-3" />
                                                        </a>
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                                    <span className="truncate font-mono" dir="ltr">
                                                        @{c.handle}
                                                    </span>
                                                    <span className="text-[10px] opacity-60">
                                                        {c.platform === 'TIKTOK' ? 'TikTok' : 'IG'}
                                                    </span>
                                                    {c.followers != null && (
                                                        <span className="font-medium text-foreground/80">
                                                            {formatCompact(c.followers)}
                                                        </span>
                                                    )}
                                                    {isLive && (
                                                        <Badge variant="success" className="h-4 px-1.5 text-[9px]">
                                                            Live
                                                        </Badge>
                                                    )}
                                                    {c.seenInClips >= 2 && (
                                                        <Badge variant="secondary" className="h-4 border border-emerald-500/35 bg-emerald-500/10 px-1.5 text-[9px] text-emerald-600 dark:text-emerald-400">
                                                            {c.seenInClips}× clips
                                                        </Badge>
                                                    )}
                                                    {c.suggestedBy && (
                                                        <Badge variant="secondary" className="h-4 px-1.5 text-[9px] text-sky-600 dark:text-sky-400">
                                                            via @{c.suggestedBy}
                                                        </Badge>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Bio snippet */}
                                        {c.bio && (
                                            <p
                                                className="line-clamp-2 text-[11px] leading-snug text-muted-foreground"
                                                dir="auto"
                                            >
                                                {c.bio}
                                            </p>
                                        )}

                                        {/* Sample Post Preview Strip */}
                                        {firstPost && (
                                            <div className="flex items-start gap-2 rounded-md border border-border/50 bg-muted/25 p-1.5">
                                                {firstPost.coverImageUrl ? (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img
                                                        src={firstPost.coverImageUrl}
                                                        alt={firstPost.caption || c.handle}
                                                        referrerPolicy="no-referrer"
                                                        className="h-12 w-9 shrink-0 rounded object-cover"
                                                    />
                                                ) : (
                                                    <div className="flex h-12 w-9 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
                                                        <Play className="h-3.5 w-3.5" />
                                                    </div>
                                                )}
                                                <div className="min-w-0 flex-1 space-y-1">
                                                    <p
                                                        className="line-clamp-2 text-[11px] leading-tight text-foreground/90"
                                                        dir="auto"
                                                    >
                                                        {firstPost.caption || 'Video sample'}
                                                    </p>
                                                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                                                        {firstPost.views != null && (
                                                            <span>{formatCompact(firstPost.views)} views</span>
                                                        )}
                                                        {durLabel && <span>{durLabel}</span>}
                                                        {postCount > 1 && (
                                                            <span className="text-primary">
                                                                +{postCount - 1} more
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            {filteredCreators.length === 0 && (
                                <div className="col-span-full flex items-center justify-between gap-2 rounded-lg border border-dashed border-border/70 px-3.5 py-5 text-xs text-muted-foreground">
                                    <span>No creators match your current search or filters.</span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2.5 text-xs"
                                        onClick={() => {
                                            setSearchFilter('');
                                            setPlatformFilter('ALL');
                                            setQuickFilter('all');
                                        }}
                                    >
                                        Reset filters
                                    </Button>
                                </div>
                            )}
                        </div>

                        {/* Clean Static Action Bar (never overlaps cards) */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                            <span className="text-xs text-muted-foreground">
                                <span className="font-semibold text-foreground">{selectedInPoolCount}</span> selected
                                {filteredCreators.length !== activePool.creators.length
                                    ? ` · showing ${filteredCreators.length} of ${activePool.creators.length}`
                                    : ` of ${activePool.creators.length}`}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={
                                        selectedInPoolCount === 0 ||
                                        graphMutation.isPending ||
                                        importMutation.isPending
                                    }
                                    onClick={handleExpandGraphFromSelected}
                                >
                                    {graphMutation.isPending ? (
                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Network className="mr-1.5 h-3.5 w-3.5 text-sky-500" />
                                    )}
                                    {graphMutation.isPending
                                        ? 'Expanding...'
                                        : `Find Related (${Math.min(selectedInPoolCount, 10)})`}
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={
                                        selectedInPoolCount === 0 ||
                                        importMutation.isPending ||
                                        graphMutation.isPending
                                    }
                                    onClick={handleSubmitSelectedCreators}
                                >
                                    {importMutation.isPending ? (
                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                                    )}
                                    {importMutation.isPending
                                        ? 'Queuing...'
                                        : `Audit & Queue ${selectedInPoolCount}`}
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Inline Import Summary Card */}
                {lastResult && (
                    <div className="space-y-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/[0.05] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                <span className="text-xs font-semibold text-foreground">
                                    Import complete: {lastResult.imported} queued
                                    {lastResult.skipped > 0 ? ` · ${lastResult.skipped} skipped` : ''}
                                    {lastResult.truncated > 0 ? ` · ${lastResult.truncated} deferred` : ''}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                    (${lastResult.estimated_cost_usd.toFixed(5)})
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 text-xs"
                                    onClick={() => setShowDetails((prev) => !prev)}
                                >
                                    Details
                                    {showDetails ? (
                                        <ChevronUp className="ml-1 h-3 w-3" />
                                    ) : (
                                        <ChevronDown className="ml-1 h-3 w-3" />
                                    )}
                                </Button>
                                {lastResult.creators.length > 0 && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2.5 text-xs"
                                        disabled={graphMutation.isPending}
                                        onClick={handleExpandGraphFromLastImport}
                                    >
                                        {graphMutation.isPending ? (
                                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <Network className="mr-1.5 h-3.5 w-3.5 text-sky-500" />
                                        )}
                                        Expand Related Graph
                                    </Button>
                                )}
                                <Button
                                    type="button"
                                    size="sm"
                                    className="h-7 px-2.5 text-xs"
                                    onClick={onReviewInRadar}
                                >
                                    <Radar className="mr-1.5 h-3.5 w-3.5" />
                                    Review in Radar
                                </Button>
                            </div>
                        </div>

                        {lastResult.warnings.length > 0 && (
                            <div className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/[0.06] px-2.5 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                                {lastResult.warnings.map((w, i) => (
                                    <div key={i} className="flex items-start gap-1.5">
                                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                                        <span>{w}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        {showDetails && lastResult.results.length > 0 && (
                            <div className="max-h-48 divide-y overflow-y-auto rounded-md border bg-background/80 text-[11px]">
                                {lastResult.results.map((r, i) => (
                                    <div
                                        key={`${r.platform}-${r.handle}-${i}`}
                                        className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                                    >
                                        <div className="flex min-w-0 items-center gap-1.5">
                                            <span className="truncate font-medium">@{r.handle}</span>
                                            <Badge variant="outline" className="h-4 px-1 text-[9px]">
                                                {r.platform}
                                            </Badge>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-2 text-muted-foreground">
                                            {r.worthinessScore != null && (
                                                <span>Score {r.worthinessScore}</span>
                                            )}
                                            <Badge
                                                variant={
                                                    r.status === 'queued'
                                                        ? 'success'
                                                        : r.status === 'skipped_existing'
                                                          ? 'secondary'
                                                          : 'destructive'
                                                }
                                                className="h-4 px-1.5 text-[9px]"
                                            >
                                                {r.status === 'queued'
                                                    ? 'Queued'
                                                    : r.status === 'skipped_existing'
                                                      ? 'Skipped'
                                                      : 'Invalid'}
                                            </Badge>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Inline Related Creators Graph Results */}
                {graphResult && (
                    <div className="space-y-3 rounded-lg border border-sky-500/35 bg-sky-500/[0.05] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <Network className="h-4 w-4 text-sky-500" />
                                <span className="text-xs font-semibold text-foreground">
                                    Relation Graph: {graphResult.related_creators.length} related account
                                    {graphResult.related_creators.length === 1 ? '' : 's'}
                                </span>
                                <Badge variant="secondary" className="text-[10px]">
                                    {graphResult.edges_created} edges saved
                                </Badge>
                                <span className="text-[11px] text-muted-foreground">
                                    from {graphResult.seeds_processed} seed{graphResult.seeds_processed === 1 ? '' : 's'} · ${graphResult.estimated_cost_usd.toFixed(5)}
                                </span>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                onClick={onReviewInRadar}
                            >
                                <Radar className="mr-1.5 h-3.5 w-3.5" />
                                Review in Radar
                            </Button>
                        </div>

                        {graphResult.warnings.length > 0 && (
                            <div className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/[0.06] px-2.5 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                                {graphResult.warnings.map((w, i) => (
                                    <div key={i} className="flex items-start gap-1.5">
                                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                                        <span>{w}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        {graphResult.related_creators.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                                No new related creators found from mentions or niche hashtags on these seeds yet. Try selecting creators with richer captions/hashtags or capturing their Suggested Accounts.
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                                {graphResult.related_creators.map((rc) => (
                                    <div
                                        key={rc.canonicalKey}
                                        className="flex flex-col justify-between gap-2 rounded-md border bg-background p-2.5 text-xs"
                                    >
                                        <div className="flex items-start gap-2">
                                            {rc.avatarUrl ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img
                                                    src={rc.avatarUrl}
                                                    alt={rc.handle}
                                                    referrerPolicy="no-referrer"
                                                    className="h-9 w-9 shrink-0 rounded-full object-cover"
                                                />
                                            ) : (
                                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                                                    <Film className="h-4 w-4" />
                                                </div>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center justify-between gap-1">
                                                    <span className="truncate font-semibold" dir="auto">
                                                        {rc.displayName}
                                                    </span>
                                                    <a
                                                        href={rc.profileUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                                                    >
                                                        <ExternalLink className="h-3 w-3" />
                                                    </a>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                                                    <span className="font-mono">@{rc.handle}</span>
                                                    <Badge variant="outline" className="h-4 px-1 text-[9px]">
                                                        Score {rc.worthinessScore}
                                                    </Badge>
                                                    <span>PR {(rc.authorityScore * 100).toFixed(0)}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1 text-[10px]">
                                            <Badge variant="secondary" className="h-4 px-1.5 text-[9px]">
                                                {rc.via === 'sf-mention'
                                                    ? 'Mentioned / Collab'
                                                    : rc.via === 'sf-suggested'
                                                      ? 'Platform Suggested'
                                                      : 'Shared Niche Peer'}
                                            </Badge>
                                            <span className="truncate text-muted-foreground">
                                                via {rc.seededBy.slice(0, 2).map((s) => `@${s}`).join(', ')}
                                                {rc.seededBy.length > 2 ? ` +${rc.seededBy.length - 2}` : ''}
                                            </span>
                                            {rc.sharedHashtags.length > 0 && (
                                                <span className="text-sky-600 dark:text-sky-400">
                                                    #{rc.sharedHashtags[0]}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
