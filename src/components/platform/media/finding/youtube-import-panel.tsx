'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Youtube, Upload, Loader2, Link2, FileJson, Compass, Copy, Check,
    Sparkles, Podcast, Search, ArrowRight, CheckCircle2, AlertCircle,
    ChevronDown, ChevronUp, X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import {
    useImportYouTubeFeed,
    useImportYouTubeLinks,
    useBrowseYouTube,
} from '@/hooks/use-discovery';
import type { ImportYouTubeResult } from '@/lib/api/cms/discovery';
import type { DiscoveryProfile, NewsSource } from '@/types/platform/discovery';
import {
    parseYouTubeSeedText,
    YOUTUBE_EXTRACTOR_SNIPPET,
    type ParsedYouTubeChannel,
} from './youtube-feed-parser';

type ImportMode = 'links' | 'feed' | 'browse';

const REGIONS = [
    { label: 'Saudi Arabia · العربية', hl: 'ar', gl: 'SA' },
    { label: 'UAE · العربية', hl: 'ar', gl: 'AE' },
    { label: 'Egypt · العربية', hl: 'ar', gl: 'EG' },
    { label: 'Kuwait · العربية', hl: 'ar', gl: 'KW' },
    { label: 'United States · English', hl: 'en', gl: 'US' },
    { label: 'United Kingdom · English', hl: 'en', gl: 'GB' },
] as const;

const PLAYLIST_RE = /(?:[?&]list=|^(?:PL|OLAK5uy_|UU)[0-9A-Za-z_-]{10,}$)/i;
const UC_RE = /UC[0-9A-Za-z_-]{22}/;

function normalizeName(v: string): string {
    return v.toLowerCase().replace(/^@/, '').replace(/[\s\-_.:/]+/g, '').trim();
}

export interface YouTubeImportPanelProps {
    profiles: DiscoveryProfile[];
    defaultProfileId: string;
    existingSources?: NewsSource[];
    onDone: () => void;
}

export function YouTubeImportPanel({
    profiles,
    defaultProfileId,
    existingSources = [],
    onDone,
}: YouTubeImportPanelProps) {
    const [mode, setMode] = useState<ImportMode>('links');
    const [profileId, setProfileId] = useState(defaultProfileId);

    // Mode 1: Links & Playlists
    const [links, setLinks] = useState('');

    // Mode 2: Feed / File Drop
    const [rawText, setRawText] = useState('');
    const [dragOver, setDragOver] = useState(false);
    const [sourceLabel, setSourceLabel] = useState<string | null>(null);
    const [parseError, setParseError] = useState<string | null>(null);
    const [showSnippet, setShowSnippet] = useState(false);
    const [copiedSnippet, setCopiedSnippet] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    // Mode 3: Live YouTube Pull
    const [surface, setSurface] = useState<'podcasts' | 'trending'>('podcasts');
    const [regionIdx, setRegionIdx] = useState(0);

    // Shared Preview & Selection state (used by Feed/File Drop & Live Pull)
    const [previewChannels, setPreviewChannels] = useState<ParsedYouTubeChannel[]>([]);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [previewSearch, setPreviewSearch] = useState('');

    // Inline import result summary (no blind redirect)
    const [lastResult, setLastResult] = useState<ImportYouTubeResult | null>(null);
    const [showOutcomeDetails, setShowOutcomeDetails] = useState(false);

    const importLinks = useImportYouTubeLinks();
    const importFeed = useImportYouTubeFeed();
    const browseYt = useBrowseYouTube();
    const pending = importLinks.isPending || importFeed.isPending;

    useEffect(() => {
        if (!profileId && defaultProfileId) setProfileId(defaultProfileId);
    }, [defaultProfileId, profileId]);

    // Fast lookup of already-live YouTube channels by UC... ID or normalized name.
    const liveLookup = useMemo(() => {
        const ids = new Set<string>();
        const names = new Set<string>();
        for (const s of existingSources) {
            const m = (s.feed_url ?? '').match(UC_RE);
            if (m) ids.add(m[0]);
            if (s.name) names.add(normalizeName(s.name));
        }
        return { ids, names };
    }, [existingSources]);

    const isAlreadyLive = (c: ParsedYouTubeChannel) =>
        liveLookup.ids.has(c.channel_id) || (c.title ? liveLookup.names.has(normalizeName(c.title)) : false);

    // Deduplicated links analysis
    const parsedLinks = useMemo(() => {
        const seen = new Set<string>();
        const unique: string[] = [];
        let playlists = 0;
        for (const line of links.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed || seen.has(trimmed)) continue;
            seen.add(trimmed);
            unique.push(trimmed);
            if (PLAYLIST_RE.test(trimmed)) playlists++;
        }
        return { unique, playlists };
    }, [links]);

    const loadPreviewChannels = (channels: ParsedYouTubeChannel[], label: string) => {
        setPreviewChannels(channels);
        setSourceLabel(label);
        setParseError(null);
        setPreviewSearch('');
        // Pre-select all channels that aren't already live (capped at 60).
        const nextSelected = new Set<string>();
        for (const c of channels) {
            if (!isAlreadyLive(c) && nextSelected.size < 60) {
                nextSelected.add(c.channel_id);
            }
        }
        setSelectedIds(nextSelected);
    };

    const handleParseText = (text: string, fileName?: string) => {
        setRawText(text);
        setLastResult(null);
        const trimmed = text.trim();
        if (!trimmed) {
            setPreviewChannels([]);
            setSelectedIds(new Set());
            setSourceLabel(null);
            setParseError(null);
            return;
        }
        try {
            const { format, channels } = parseYouTubeSeedText(trimmed, fileName);
            if (channels.length === 0) {
                setPreviewChannels([]);
                setSelectedIds(new Set());
                setParseError('No YouTube channels (UC…) were found in this payload.');
                return;
            }
            const label = fileName
                ? `${fileName} (${format.toUpperCase()})`
                : `Pasted ${format.toUpperCase()} payload`;
            loadPreviewChannels(channels, label);
        } catch {
            setPreviewChannels([]);
            setSelectedIds(new Set());
            setParseError('Could not parse input. Drop a youtubei/v1 .json, Google Takeout .csv, or .opml file.');
        }
    };

    const handleFile = (file: File) => {
        const reader = new FileReader();
        reader.onload = () => {
            const text = typeof reader.result === 'string' ? reader.result : '';
            handleParseText(text, file.name);
        };
        reader.readAsText(file);
    };

    const handleCopySnippet = async () => {
        try {
            await navigator.clipboard.writeText(YOUTUBE_EXTRACTOR_SNIPPET);
            setCopiedSnippet(true);
            toast({ title: 'Extractor snippet copied', description: 'Run it in the browser console on any YouTube page, then paste here.', variant: 'success' });
            setTimeout(() => setCopiedSnippet(false), 2500);
        } catch {
            toast({ title: 'Copy failed', description: 'Select and copy the snippet manually.', variant: 'destructive' });
        }
    };

    const handlePullLive = () => {
        const region = REGIONS[regionIdx] ?? REGIONS[0];
        setLastResult(null);
        browseYt.mutate(
            { surface, hl: region.hl, gl: region.gl, limit: 35 },
            {
                onSuccess: (res) => {
                    const list = res.channels ?? [];
                    if (list.length === 0) {
                        setParseError('YouTube returned no channels for this surface/region right now.');
                        setPreviewChannels([]);
                        return;
                    }
                    loadPreviewChannels(
                        list,
                        `YouTube ${surface === 'podcasts' ? 'Podcasts' : 'Trending'} · ${region.label}`,
                    );
                },
            },
        );
    };

    const submitLinks = () => {
        if (parsedLinks.unique.length === 0) return;
        setLastResult(null);
        importLinks.mutate(
            { inputs: parsedLinks.unique, profileId: profileId || undefined },
            {
                onSuccess: (res) => {
                    setLinks('');
                    setLastResult(res);
                },
            },
        );
    };

    const submitSelectedPreview = () => {
        const chosen = previewChannels.filter((c) => selectedIds.has(c.channel_id));
        if (chosen.length === 0) return;
        setLastResult(null);
        // Send compact pre-extracted channel array instead of a multi-MB raw blob.
        importFeed.mutate(
            { raw: { channels: chosen }, profileId: profileId || undefined },
            {
                onSuccess: (res) => {
                    setLastResult(res);
                },
            },
        );
    };

    const filteredPreview = useMemo(() => {
        const q = previewSearch.trim().toLowerCase();
        if (!q) return previewChannels;
        return previewChannels.filter((c) =>
            (c.title ?? '').toLowerCase().includes(q)
            || (c.handle ?? '').toLowerCase().includes(q)
            || c.channel_id.toLowerCase().includes(q),
        );
    }, [previewChannels, previewSearch]);

    const previewStats = useMemo(() => {
        let podcasts = 0;
        let alreadyLive = 0;
        for (const c of previewChannels) {
            if (c.is_podcast) podcasts++;
            if (isAlreadyLive(c)) alreadyLive++;
        }
        return { total: previewChannels.length, podcasts, alreadyLive };
    }, [previewChannels, liveLookup]);

    const toggleId = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const selectAllNew = () => {
        const next = new Set<string>();
        for (const c of previewChannels) {
            if (!isAlreadyLive(c) && next.size < 60) next.add(c.channel_id);
        }
        setSelectedIds(next);
    };

    const selectPodcastsOnly = () => {
        const next = new Set<string>();
        for (const c of previewChannels) {
            if (c.is_podcast && !isAlreadyLive(c) && next.size < 60) next.add(c.channel_id);
        }
        setSelectedIds(next);
    };

    const modes: { key: ImportMode; label: string; hint: string; icon: typeof Link2 }[] = [
        { key: 'links', label: 'Links & Playlists', hint: '@handles, URLs, playlists', icon: Link2 },
        { key: 'feed', label: 'Feed & File Drop', hint: '.json, Takeout .csv, .opml', icon: FileJson },
        { key: 'browse', label: 'Live YouTube Pull', hint: 'Podcasts & Trending', icon: Compass },
    ];

    return (
        <div className="space-y-4">
            <Card>
                <CardContent className="space-y-4 py-4">
                    {/* Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                                <Youtube className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold">Import channels from YouTube</p>
                                <p className="text-xs text-muted-foreground">
                                    Seed discovery with specific channels, playlists, your personalized feed, or live YouTube charts — zero credentials stored.
                                </p>
                            </div>
                        </div>

                        {/* Interest selector */}
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span>Attach to interest</span>
                            <select
                                value={profileId}
                                onChange={(e) => setProfileId(e.target.value)}
                                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                            >
                                <option value="">— none —</option>
                                {profiles.map((p) => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                            </select>
                        </label>
                    </div>

                    {/* 3-Mode Switcher */}
                    <div className="grid gap-2 sm:grid-cols-3">
                        {modes.map((m) => {
                            const Icon = m.icon;
                            const active = mode === m.key;
                            return (
                                <button
                                    key={m.key}
                                    type="button"
                                    onClick={() => {
                                        setMode(m.key);
                                        setParseError(null);
                                    }}
                                    className={cn(
                                        'flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors',
                                        active
                                            ? 'border-cyan-500/50 bg-cyan-500/10 text-foreground'
                                            : 'border-border bg-muted/20 text-muted-foreground hover:bg-muted/40 hover:text-foreground',
                                    )}
                                >
                                    <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-cyan-400' : 'text-muted-foreground')} />
                                    <div className="min-w-0">
                                        <p className="truncate text-xs font-medium">{m.label}</p>
                                        <p className="truncate text-[11px] text-muted-foreground">{m.hint}</p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* MODE 1: Links & Playlists */}
                    {mode === 'links' && (
                        <div className="space-y-3">
                            <textarea
                                value={links}
                                onChange={(e) => setLinks(e.target.value)}
                                placeholder={
                                    '@thmanyahPodcasts\nhttps://www.youtube.com/@MicsPodc\nhttps://youtu.be/YowLeR_piTw\nhttps://www.youtube.com/playlist?list=PL...'
                                }
                                spellCheck={false}
                                dir="ltr"
                                className="h-36 w-full resize-y rounded-md border bg-muted/30 p-2.5 font-mono text-xs outline-none focus-visible:ring-1 focus-visible:ring-cyan-500/60"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                    <span>Supports @handles, channel URLs, video/share links, and playlist URLs.</span>
                                    {parsedLinks.unique.length > 0 && (
                                        <Badge variant="secondary" className="font-mono text-[11px] tabular-nums">
                                            {parsedLinks.unique.length} {parsedLinks.unique.length === 1 ? 'link' : 'links'}
                                            {parsedLinks.playlists > 0 ? ` · ${parsedLinks.playlists} playlist` : ''}
                                        </Badge>
                                    )}
                                </div>
                                <Button size="sm" disabled={parsedLinks.unique.length === 0 || pending} onClick={submitLinks}>
                                    {importLinks.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
                                    Resolve &amp; queue
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* MODE 2: Feed & File Drop */}
                    {mode === 'feed' && (
                        <div className="space-y-3">
                            {/* 1-Click Extractor Helper */}
                            <div className="rounded-lg border border-cyan-500/25 bg-cyan-500/5 px-3 py-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-xs">
                                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                                        <span className="font-medium text-foreground">Faster than DevTools Network:</span>
                                        <span className="text-muted-foreground">
                                            Run our 1-click snippet on YouTube Home, Subscriptions, or Trending to copy all channels (~3 KB).
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <Button size="sm" variant="outline" className="h-7 gap-1.5 px-2.5 text-xs" onClick={handleCopySnippet}>
                                            {copiedSnippet ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                                            {copiedSnippet ? 'Copied' : 'Copy snippet'}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2 text-xs text-muted-foreground"
                                            onClick={() => setShowSnippet((s) => !s)}
                                        >
                                            {showSnippet ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                        </Button>
                                    </div>
                                </div>
                                {showSnippet && (
                                    <div className="mt-2.5 space-y-1.5 border-t border-cyan-500/20 pt-2.5 text-[11px] text-muted-foreground">
                                        <p>
                                            1. Open <span className="font-mono text-foreground">youtube.com</span> (Home, Subscriptions, or Trending) and scroll to load channels you like.
                                        </p>
                                        <p>
                                            2. Open Browser Console (<span className="font-mono text-foreground">⌘⌥J</span>), paste the snippet, press Enter — channels copy automatically.
                                        </p>
                                        <p>3. Paste below (or drop a raw <span className="font-mono text-foreground">youtubei/v1</span> <span className="font-mono">.json</span>, Google Takeout <span className="font-mono">subscriptions.csv</span>, or <span className="font-mono">.opml</span> file).</p>
                                    </div>
                                )}
                            </div>

                            {/* Drag-and-Drop File Zone */}
                            <div
                                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                                onDragLeave={() => setDragOver(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragOver(false);
                                    const file = e.dataTransfer.files?.[0];
                                    if (file) handleFile(file);
                                }}
                                onClick={() => fileInputRef.current?.click()}
                                className={cn(
                                    'flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-5 text-center transition-colors',
                                    dragOver
                                        ? 'border-cyan-400 bg-cyan-500/10'
                                        : 'border-border bg-muted/20 hover:border-cyan-500/40 hover:bg-muted/30',
                                )}
                            >
                                <Upload className="h-5 w-5 text-cyan-400" />
                                <p className="text-xs font-medium">
                                    Drop a <span className="font-mono">.json</span>, Google Takeout <span className="font-mono">.csv</span>, or <span className="font-mono">.opml</span> file — or click to browse
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                    Parsed locally in your browser. Nothing is uploaded until you confirm the channels below.
                                </p>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".json,.csv,.opml,.xml,.txt"
                                    className="hidden"
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handleFile(f);
                                        e.target.value = '';
                                    }}
                                />
                            </div>

                            {/* Direct JSON / CSV / OPML paste */}
                            <textarea
                                value={rawText}
                                onChange={(e) => handleParseText(e.target.value)}
                                placeholder="Or paste snippet output, raw youtubei/v1 JSON, Takeout CSV, or OPML here…"
                                spellCheck={false}
                                dir="ltr"
                                className="h-24 w-full resize-y rounded-md border bg-muted/30 p-2.5 font-mono text-xs outline-none focus-visible:ring-1 focus-visible:ring-cyan-500/60"
                            />
                        </div>
                    )}

                    {/* MODE 3: Live YouTube Pull */}
                    {mode === 'browse' && (
                        <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5">
                            <div className="flex flex-wrap items-end gap-3">
                                <div className="space-y-1">
                                    <span className="text-[11px] font-medium text-muted-foreground">YouTube Surface</span>
                                    <div className="flex items-center gap-1.5">
                                        <Button
                                            size="sm"
                                            type="button"
                                            variant={surface === 'podcasts' ? 'default' : 'outline'}
                                            className="h-8 gap-1.5 text-xs"
                                            onClick={() => setSurface('podcasts')}
                                        >
                                            <Podcast className="h-3.5 w-3.5" /> Podcasts
                                        </Button>
                                        <Button
                                            size="sm"
                                            type="button"
                                            variant={surface === 'trending' ? 'default' : 'outline'}
                                            className="h-8 gap-1.5 text-xs"
                                            onClick={() => setSurface('trending')}
                                        >
                                            <Compass className="h-3.5 w-3.5" /> Trending
                                        </Button>
                                    </div>
                                </div>

                                <label className="space-y-1">
                                    <span className="block text-[11px] font-medium text-muted-foreground">Region &amp; language</span>
                                    <select
                                        value={regionIdx}
                                        onChange={(e) => setRegionIdx(Number(e.target.value))}
                                        className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                                    >
                                        {REGIONS.map((r, idx) => (
                                            <option key={r.gl + r.hl} value={idx}>{r.label}</option>
                                        ))}
                                    </select>
                                </label>

                                <Button
                                    size="sm"
                                    onClick={handlePullLive}
                                    disabled={browseYt.isPending}
                                    className="h-8 gap-1.5"
                                >
                                    {browseYt.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Compass className="h-3.5 w-3.5" />}
                                    Pull channels
                                </Button>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                Pulls live channels directly from YouTube via guest InnerTube (no API key, no quota) into the preview list below so you can cherry-pick before importing.
                            </p>
                        </div>
                    )}

                    {/* Parse error */}
                    {parseError && (
                        <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>{parseError}</span>
                        </div>
                    )}

                    {/* Interactive Channel Preview & Selection (Modes 2 & 3) */}
                    {mode !== 'links' && previewChannels.length > 0 && (
                        <div className="space-y-3 rounded-lg border bg-card/60 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-xs font-semibold">
                                        Preview · {previewStats.total} channel{previewStats.total === 1 ? '' : 's'}
                                    </p>
                                    {sourceLabel && (
                                        <span className="text-[11px] text-muted-foreground">{sourceLabel}</span>
                                    )}
                                    {previewStats.podcasts > 0 && (
                                        <Badge variant="secondary" className="gap-1 text-[10px]">
                                            <Podcast className="h-3 w-3" /> {previewStats.podcasts} podcast
                                        </Badge>
                                    )}
                                    {previewStats.alreadyLive > 0 && (
                                        <Badge variant="outline" className="border-emerald-500/40 text-[10px] text-emerald-400">
                                            {previewStats.alreadyLive} already live
                                        </Badge>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={selectAllNew}>
                                        Select new
                                    </Button>
                                    {previewStats.podcasts > 0 && (
                                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={selectPodcastsOnly}>
                                            Podcasts only
                                        </Button>
                                    )}
                                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => setSelectedIds(new Set())}>
                                        Clear
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 w-7 p-0 text-muted-foreground"
                                        title="Dismiss preview"
                                        onClick={() => {
                                            setPreviewChannels([]);
                                            setSelectedIds(new Set());
                                            setSourceLabel(null);
                                        }}
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>

                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={previewSearch}
                                    onChange={(e) => setPreviewSearch(e.target.value)}
                                    placeholder="Filter previewed channels…"
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>

                            <div className="max-h-64 divide-y overflow-y-auto rounded-md border bg-background/60">
                                {filteredPreview.map((c) => {
                                    const checked = selectedIds.has(c.channel_id);
                                    const live = isAlreadyLive(c);
                                    return (
                                        <label
                                            key={c.channel_id}
                                            className={cn(
                                                'flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs transition-colors hover:bg-muted/40',
                                                checked && 'bg-cyan-500/5',
                                            )}
                                        >
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleId(c.channel_id)}
                                                    className="h-3.5 w-3.5 rounded border-input accent-cyan-500"
                                                />
                                                <div className="min-w-0">
                                                    <p className="truncate font-medium" dir="auto">
                                                        <bdi dir="auto">{c.title || c.handle || c.channel_id}</bdi>
                                                    </p>
                                                    <p className="truncate font-mono text-[10px] text-muted-foreground" dir="ltr">
                                                        {c.handle ? `${c.handle} · ` : ''}{c.channel_id}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1.5">
                                                {c.is_podcast && (
                                                    <Badge variant="secondary" className="text-[10px]">Podcast</Badge>
                                                )}
                                                {c.mention_count > 1 && (
                                                    <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                                                        {c.mention_count}×
                                                    </Badge>
                                                )}
                                                {live && (
                                                    <Badge variant="success" className="text-[10px]">Live</Badge>
                                                )}
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <span className="text-xs text-muted-foreground">
                                    {selectedIds.size} selected
                                    {selectedIds.size > 60 ? ' (first 60 will be enriched per batch)' : ''}
                                </span>
                                <Button
                                    size="sm"
                                    disabled={selectedIds.size === 0 || pending}
                                    onClick={submitSelectedPreview}
                                >
                                    {importFeed.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />}
                                    Queue {selectedIds.size} channel{selectedIds.size === 1 ? '' : 's'}
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Inline Import Result Summary */}
            {lastResult && (
                <Card className="border-cyan-500/35 bg-cyan-500/5">
                    <CardContent className="space-y-3 py-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                                <div className="text-xs">
                                    <p className="font-semibold text-foreground">
                                        Import complete · {lastResult.imported ?? 0} queued for review
                                    </p>
                                    <p className="text-muted-foreground">
                                        {lastResult.channels ?? 0} resolved
                                        {(lastResult.upserted ?? 0) > 0 ? ` · ${lastResult.upserted} saved` : ''}
                                        {(lastResult.skipped ?? 0) > 0 ? ` · ${lastResult.skipped} already live or queued` : ''}
                                        {(lastResult.truncated ?? 0) > 0 ? ` · ${lastResult.truncated} over batch cap (60)` : ''}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {lastResult.results && lastResult.results.length > 0 && (
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-8 text-xs"
                                        onClick={() => setShowOutcomeDetails((s) => !s)}
                                    >
                                        {showOutcomeDetails ? 'Hide details' : `Details (${lastResult.results.length})`}
                                    </Button>
                                )}
                                <Button size="sm" className="h-8 gap-1.5" onClick={onDone}>
                                    Review in Finding
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                            </div>
                        </div>

                        {showOutcomeDetails && lastResult.results && lastResult.results.length > 0 && (
                            <div className="max-h-48 divide-y overflow-y-auto rounded-md border bg-background/70 text-xs">
                                {lastResult.results.map((item) => (
                                    <div key={item.channel_id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                                        <span className="truncate font-medium" dir="auto">
                                            <bdi dir="auto">{item.title}</bdi>
                                        </span>
                                        <div className="flex shrink-0 items-center gap-1.5">
                                            {item.status === 'imported' ? (
                                                <Badge variant="success" className="text-[10px]">Queued</Badge>
                                            ) : (
                                                <Badge variant="destructive" className="text-[10px]" title={item.reason}>
                                                    Failed
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
