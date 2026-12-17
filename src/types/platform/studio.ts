// Media Studio types — per-item transcript + chapter editor.

import type { TranscriptQualitySummary, TranscriptionJobSummary } from '@/types/platform/content';

export type ChapterSource = 'youtube' | 'derived' | 'manual';

export interface StudioSegment {
    start: number; // seconds
    end: number;
    text: string;
}

export type ChapterHookType =
    | 'result_first'
    | 'question'
    | 'story'
    | 'contrarian'
    | 'insight'
    | 'transition_weak';

export interface StudioCommentAnchor {
    timestamp_ms: number;
    like_weight: number;
    cluster_count: number;
    excerpt_clean: string;
}

export interface StudioClipAnchor {
    id: string;
    clip_platform: 'TIKTOK' | 'INSTAGRAM' | string;
    clip_external_id: string;
    clip_url: string;
    clip_creator_handle?: string | null;
    clip_views: number;
    clip_likes: number;
    matched_start_ms: number;
    matched_end_ms: number;
    match_confidence: number;
    created_at?: string;
}

export interface StudioUpstreamSignal {
    comparable_format: string;
    sample_size: number;
    channel_median_views?: number | null;
    item_views?: number | null;
    channel_subscribers?: number | null;
    outlier_multiplier?: number | null;
    breakout_ratio?: number | null;
    prescreen_status: string;
    prescreen_reason?: string | null;
}

export interface StudioChapter {
    id?: string; // server id (absent for unsaved working-set chapters)
    title: string;
    summary?: string | null;
    start_ms: number;
    end_ms: number;
    source: ChapterSource;
    status?: 'draft' | 'needs_review' | 'published' | 'rejected' | string;
    confidence?: number;
    context_label?: string | null;
    boundary_reason?: string | null;
    standalone_score?: number;
    contains_sponsor_intro?: boolean;
    needs_review_reason?: string | null;
    duration_bucket?: string | null;
    child_content_item_id?: string | null;
    // Plan 03 first-30s audio hook audit & crowd comment anchors
    hook_score?: number | null;
    hook_type?: ChapterHookType | string | null;
    hook_payoff_sec?: number | null;
    comment_anchor_count?: number;
    comment_anchors?: StudioCommentAnchor[] | null;
    hook_audit_version?: string | null;
}

export interface HeatmapPoint {
    start: number; // seconds
    end: number;
    value: number; // 0..1 (relative replay intensity)
}

export interface SponsorSegment {
    start: number; // seconds
    end: number;
    category: string;
}

export interface StudioContent {
    id: string;
    type: string;
    title: string;
    status: string;
    media_url?: string;
    thumbnail_url?: string;
    duration_sec?: number;
    file_size_bytes?: number;
    storage_tier?: string;
    caption_state?: string;
    // Download-time engagement signals (YouTube "most replayed" + SponsorBlock).
    heatmap?: HeatmapPoint[];
    sponsor_segments?: SponsorSegment[];
    // Plan 03 upstream outlier telemetry & pre-screen status.
    upstream_signal?: StudioUpstreamSignal | null;
    // Plan 05 viral short-form clip anchors aligned to this episode.
    clip_anchors?: StudioClipAnchor[];
}

export interface StudioTranscript {
    transcript_id: string;
    full_text: string;
    language?: string;
    source?: string;
    provider?: string;
    approved_at?: string;
    approved_by?: string;
    approval_reason?: string;
    segments: StudioSegment[];
}

export interface StudioData {
    content: StudioContent;
    transcript: StudioTranscript | null;
    chapters: StudioChapter[];
    latest_transcription_job?: TranscriptionJobSummary;
    transcript_quality?: TranscriptQualitySummary;
    transcript_audit?: {
        last_action?: string;
        last_status?: string;
        last_at?: string;
        user_email?: string;
    } | null;
}

export interface TranscriptCompareCandidate {
    id: string;
    kind: 'active' | 'youtube_caption' | 'stt' | 'version' | 'transcript';
    source?: string;
    provider?: string;
    language?: string;
    created_at: string;
    full_text: string;
    segments: StudioSegment[];
    word_count: number;
    segment_count: number;
    similarity: number;
    difference_count: number;
    quality?: TranscriptQualitySummary;
    approved_at?: string;
    approved_by?: string;
    approval_reason?: string;
}

export interface TranscriptCompareResponse {
    active: TranscriptCompareCandidate;
    candidates: TranscriptCompareCandidate[];
}

export type GenerateMode = 'auto' | 'count' | 'duration';

export interface GenerateChaptersRequest {
    mode: GenerateMode;
    target_count?: number;
    target_duration_sec?: number;
    min_sec?: number;
    max_sec?: number;
    with_summary?: boolean;
}

export const CHAPTER_SOURCE_LABELS: Record<ChapterSource, string> = {
    youtube: 'YouTube',
    derived: 'AI',
    manual: 'Manual',
};

// One-line explanations shown as legend hints + badge tooltips so operators
// understand where each chapter came from.
export const CHAPTER_SOURCE_HINTS: Record<ChapterSource, string> = {
    youtube: "From the video's own YouTube chapters (creator-provided, title only).",
    derived: 'AI-generated from the transcript — review before saving.',
    manual: 'Created or edited by hand in the studio.',
};

// Swatch classes matching the timeline block colors, for the legend.
export const CHAPTER_SOURCE_SWATCH: Record<ChapterSource, string> = {
    youtube: 'bg-red-500/40',
    derived: 'bg-primary/40',
    manual: 'bg-emerald-500/40',
};
