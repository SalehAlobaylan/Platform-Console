import { cmsClient } from '@/lib/api/client';
import type { ContentSource, NormalizationMode } from '@/types/platform/source';

export interface ShortFormRadarRunRequest {
    topics: string[];
    languages?: string[];
    platforms?: Array<'TIKTOK' | 'INSTAGRAM'>;
    max_creators?: number;
    max_audits?: number;
}

export interface ShortFormSampleItem {
    title: string;
    url?: string;
    published_at?: string | null;
    thumbnail_url?: string | null;
    views?: number | null;
    likes?: number | null;
    duration_sec?: number | null;
    post_kind?: 'video' | 'reel' | 'carousel' | 'image';
}

export interface AuditedCreatorResult {
    platform: 'TIKTOK' | 'INSTAGRAM';
    handle: string;
    displayName: string;
    canonicalKey: string;
    feedUrl: string;
    siteUrl: string;
    language: 'ar' | 'en';
    worthinessScore: number;
    survivalYield: number;
    topicFitScore: number;
    dominantFormat: string;
    recommendedMode: NormalizationMode;
    auditedPosts: number;
    survivingPosts: number;
    outlierHitRate: number | null;
    breakoutRatio?: number | null;
    medianViews: number | null;
    medianDurationSec: number | null;
    authorFollowers?: number | null;
    hasSeriesPattern: boolean;
    auditMode: 'profile_audit' | 'search_sample';
    sampleItems: ShortFormSampleItem[];
    avatarUrl?: string | null;
}

export interface WorthyOneOffPost {
    id: string;
    platform: 'TIKTOK' | 'INSTAGRAM';
    url: string;
    authorHandle: string;
    authorName: string;
    creatorFeedUrl: string;
    caption: string;
    routeClass: string;
    formatLabel: string;
    durationSec: number | null;
    views: number | null;
    likes: number | null;
    publishedAt: string | null;
    coverImageUrl?: string | null;
    score: number;
}

export interface ShortFormRadarRunResponse {
    success: boolean;
    creators: AuditedCreatorResult[];
    worthy_posts: WorthyOneOffPost[];
    stats: {
        queries_run: number;
        handles_discovered: number;
        handles_filtered_existing: number;
        handles_audited: number;
        creators_qualified: number;
        creators_upserted: number;
        worthy_posts_found: number;
        estimated_cost_usd: number;
        warnings: string[];
    };
}

export interface ShortFormSuggestionHealth {
    items_count?: number;
    last_item_at?: string | null;
    worthiness_score?: number;
    survival_yield?: number;
    dominant_format?: string;
    recommended_mode?: NormalizationMode;
    topic_fit_score?: number;
    audited_posts?: number;
    surviving_posts?: number;
    breakout_ratio?: number | null;
    median_duration_sec?: number | null;
    channel_median_views?: number | null;
    author_followers?: number | null;
    has_series_pattern?: boolean;
    audit_mode?: 'profile_audit' | 'search_sample';
    graph_provenance?: {
        via: 'sf-suggested' | 'sf-mention' | 'sf-niche-peer';
        seeded_by: string[];
        cocitation: number;
        authority_score: number;
        shared_hashtags?: string[];
    };
}

export interface ShortFormSuggestionItem {
    id: string;
    name: string;
    type: 'TIKTOK' | 'INSTAGRAM';
    feed_url: string;
    site_url?: string | null;
    image_url?: string | null;
    language?: string | null;
    confidence: number;
    health?: ShortFormSuggestionHealth | null;
    sample_items?: ShortFormSampleItem[] | null;
    discovered_via?: string;
    status: string;
    created_at: string;
    updated_at: string;
}

export interface ShortFormSuggestionsResponse {
    data: ShortFormSuggestionItem[];
    total: number;
    page: number;
    limit: number;
}

export interface ImportedShortFormPostSample {
    id: string;
    platform: 'TIKTOK' | 'INSTAGRAM';
    url: string;
    authorHandle: string;
    authorName?: string | null;
    authorAvatarUrl?: string | null;
    caption: string;
    postKind?: 'video' | 'reel' | 'carousel' | 'image';
    durationSec?: number | null;
    slideCount?: number;
    views?: number;
    likes?: number;
    comments?: number;
    shares?: number;
    publishedAt?: string | null;
    coverImageUrl?: string | null;
}

export interface ImportedShortFormCreatorInput {
    platform: 'TIKTOK' | 'INSTAGRAM';
    handle: string;
    displayName?: string | null;
    avatarUrl?: string | null;
    followers?: number | null;
    samplePosts?: ImportedShortFormPostSample[];
}

export interface ShortFormImportRequest {
    inputs?: string[];
    creators?: ImportedShortFormCreatorInput[];
}

export interface ShortFormImportCreatorResult {
    platform: 'TIKTOK' | 'INSTAGRAM';
    handle: string;
    displayName: string;
    status: 'queued' | 'skipped_existing' | 'invalid';
    worthinessScore?: number;
    auditMode?: 'profile_audit' | 'search_sample' | 'manual_import';
    reason?: string;
}

export interface ShortFormImportResponse {
    success: boolean;
    imported: number;
    upserted: number;
    skipped: number;
    truncated: number;
    creators: AuditedCreatorResult[];
    results: ShortFormImportCreatorResult[];
    estimated_cost_usd: number;
    warnings: string[];
}

export async function runShortFormRadar(
    req: ShortFormRadarRunRequest,
): Promise<ShortFormRadarRunResponse> {
    return cmsClient.post<ShortFormRadarRunResponse>('/admin/discovery/short-form/run', req);
}

export interface ShortFormGraphSeedInput {
    platform: 'TIKTOK' | 'INSTAGRAM';
    handle: string;
    displayName?: string | null;
    sampleCaptions?: string[];
}

export interface ShortFormRelatedCreator {
    platform: 'TIKTOK' | 'INSTAGRAM';
    handle: string;
    displayName: string;
    canonicalKey: string;
    profileUrl: string;
    avatarUrl: string | null;
    via: 'sf-suggested' | 'sf-mention' | 'sf-niche-peer';
    seededBy: string[];
    cocitation: number;
    authorityScore: number;
    worthinessScore: number;
    dominantFormat: string;
    recommendedMode: string;
    sharedHashtags: string[];
}

export interface ShortFormGraphEdge {
    from: string;
    to: string;
    weight: number;
    via: 'sf-suggested' | 'sf-mention' | 'sf-niche-peer';
}

export interface ShortFormGraphResponse {
    success: boolean;
    seeds_processed: number;
    edges_created: number;
    related_creators: ShortFormRelatedCreator[];
    edges: ShortFormGraphEdge[];
    upserted: number;
    estimated_cost_usd: number;
    warnings: string[];
}

export async function importShortFormCreators(
    req: ShortFormImportRequest,
): Promise<ShortFormImportResponse> {
    return cmsClient.post<ShortFormImportResponse>('/admin/discovery/short-form/import', req);
}

export interface ShortFormSuggestedEdgeInput {
    fromPlatform: 'TIKTOK' | 'INSTAGRAM';
    fromHandle: string;
    toPlatform: 'TIKTOK' | 'INSTAGRAM';
    toHandle: string;
    displayName?: string | null;
    avatarUrl?: string | null;
    followers?: number | null;
}

export async function expandShortFormGraph(req: {
    seeds?: ShortFormGraphSeedInput[];
    suggestedEdges?: ShortFormSuggestedEdgeInput[];
    maxCandidates?: number;
    maxAudits?: number;
}): Promise<ShortFormGraphResponse> {
    return cmsClient.post<ShortFormGraphResponse>('/admin/discovery/short-form/expand-graph', req);
}

export async function listShortFormSuggestions(
    status = 'PENDING',
    sort: 'newest' | 'score' = 'newest',
): Promise<ShortFormSuggestionsResponse> {
    const qs = new URLSearchParams({
        type: 'TIKTOK,INSTAGRAM',
        status,
        limit: '50',
        sort,
    });
    return cmsClient.get<ShortFormSuggestionsResponse>(
        `/admin/discovery/suggestions?${qs.toString()}`,
    );
}

export async function approveShortFormSuggestion(
    id: string,
    normalization_mode: NormalizationMode,
): Promise<ContentSource> {
    return cmsClient.post<ContentSource>(
        `/admin/discovery/suggestions/${encodeURIComponent(id)}/approve`,
        { normalization_mode },
    );
}

export async function rejectShortFormSuggestion(
    id: string,
    reason?: string,
): Promise<{ success: boolean }> {
    return cmsClient.post<{ success: boolean }>(
        `/admin/discovery/suggestions/${encodeURIComponent(id)}/reject`,
        reason ? { reason } : {},
    );
}
