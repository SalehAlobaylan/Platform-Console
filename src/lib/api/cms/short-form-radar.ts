import { cmsClient } from '@/lib/api/client';
import type { ContentSource, NormalizationMode } from '@/types/platform/source';

export interface ShortFormRadarRunRequest {
    topics: string[];
    languages?: string[];
    platforms?: Array<'TIKTOK' | 'INSTAGRAM'>;
    max_creators?: number;
    max_audits?: number;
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
    hasSeriesPattern: boolean;
    auditMode: 'profile_audit' | 'search_sample';
    sampleItems: Array<{ title: string; url: string; published_at: string | null }>;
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
    has_series_pattern?: boolean;
    audit_mode?: 'profile_audit' | 'search_sample';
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
    sample_items?: Array<{ title: string; url?: string; published_at?: string | null }> | null;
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

export async function runShortFormRadar(
    req: ShortFormRadarRunRequest,
): Promise<ShortFormRadarRunResponse> {
    return cmsClient.post<ShortFormRadarRunResponse>('/admin/discovery/short-form/run', req);
}

export async function listShortFormSuggestions(
    status = 'PENDING',
): Promise<ShortFormSuggestionsResponse> {
    const qs = new URLSearchParams({
        type: 'TIKTOK,INSTAGRAM',
        status,
        limit: '50',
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
