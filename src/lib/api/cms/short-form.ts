import { cmsClient } from '@/lib/api/client';

export interface ShortFormIntakePolicy {
    tenant_id: string;
    enabled: boolean;
    min_transcript_words_news: number;
    min_speech_wpm_pods: number;
    max_daily_posts_per_source: number;
    rehost_cover_images: boolean;
    enable_dispatch_companion_audio: boolean;
    max_companion_audio_sec: number;
    enable_carousel_ocr: boolean;
    min_carousel_ocr_confidence: number;
    min_carousel_word_count: number;
    max_carousel_slides: number;
    enable_series_stitching: boolean;
    enable_multi_voice_briefings: boolean;
    series_buffer_window_hours: number;
    min_series_cohesion: number;
    updated_by?: string;
    updated_at?: string;
}

export type UpdateShortFormPolicyRequest = Partial<
    Pick<
        ShortFormIntakePolicy,
        | 'enabled'
        | 'min_transcript_words_news'
        | 'min_speech_wpm_pods'
        | 'max_daily_posts_per_source'
        | 'rehost_cover_images'
        | 'enable_dispatch_companion_audio'
        | 'max_companion_audio_sec'
        | 'enable_carousel_ocr'
        | 'min_carousel_ocr_confidence'
        | 'min_carousel_word_count'
        | 'max_carousel_slides'
        | 'enable_series_stitching'
        | 'enable_multi_voice_briefings'
        | 'series_buffer_window_hours'
        | 'min_series_cohesion'
    >
>;

export type SeriesSynthesisMode = 'stitched_series' | 'multi_voice_briefing' | 'creator_digest';
export type SeriesBufferState =
    | 'collecting'
    | 'ready_to_stitch'
    | 'stitching'
    | 'published'
    | 'expired_insufficient'
    | 'failed';

export interface ShortFormSeriesPart {
    id: string;
    buffer_id: string;
    part_ordinal: number;
    platform: string;
    external_id: string;
    creator_handle: string;
    creator_display_name?: string | null;
    original_url: string;
    s3_audio_key: string;
    duration_ms: number;
    published_at: string;
}

export interface ShortFormSeriesBuffer {
    id: string;
    tenant_id: string;
    mode: SeriesSynthesisMode;
    platform: string;
    creator_handle?: string | null;
    story_id?: string | null;
    series_key: string;
    declared_total_parts?: number | null;
    state: SeriesBufferState;
    total_duration_sec: number;
    min_pairwise_cohesion?: number | null;
    closes_at: string;
    published_content_id?: string | null;
    created_at: string;
    updated_at: string;
    parts?: ShortFormSeriesPart[];
}

export interface SeriesBuffersListResponse {
    data: ShortFormSeriesBuffer[];
    total: number;
    page: number;
    limit: number;
}

export interface ListSeriesBuffersParams {
    state?: SeriesBufferState | '';
    mode?: SeriesSynthesisMode | '';
    page?: number;
    limit?: number;
}

export async function listSeriesBuffers(
    params?: ListSeriesBuffersParams,
): Promise<SeriesBuffersListResponse> {
    const query = new URLSearchParams();
    if (params?.state) query.set('state', params.state);
    if (params?.mode) query.set('mode', params.mode);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return cmsClient.get<SeriesBuffersListResponse>(
        `/admin/short-form/series${qs ? `?${qs}` : ''}`,
    );
}

export async function getShortFormPolicy(): Promise<ShortFormIntakePolicy> {
    return cmsClient.get<ShortFormIntakePolicy>('/admin/short-form/policy');
}

export async function updateShortFormPolicy(
    data: UpdateShortFormPolicyRequest,
): Promise<ShortFormIntakePolicy> {
    return cmsClient.put<ShortFormIntakePolicy>('/admin/short-form/policy', data);
}

export interface StoryPerspectivesPolicy {
    tenant_id: string;
    enabled: boolean;
    max_reactions_per_story: number;
    max_per_creator_per_story: number;
    min_cosine_attach: number;
    allow_standalone_story: boolean;
    updated_by?: string;
    updated_at?: string;
}

export type UpdateStoryPerspectivesPolicyRequest = Partial<
    Pick<
        StoryPerspectivesPolicy,
        | 'enabled'
        | 'max_reactions_per_story'
        | 'max_per_creator_per_story'
        | 'min_cosine_attach'
        | 'allow_standalone_story'
    >
>;

export async function getStoryPerspectivesPolicy(): Promise<StoryPerspectivesPolicy> {
    return cmsClient.get<StoryPerspectivesPolicy>('/admin/short-form/perspectives-policy');
}

export async function updateStoryPerspectivesPolicy(
    data: UpdateStoryPerspectivesPolicyRequest,
): Promise<StoryPerspectivesPolicy> {
    return cmsClient.put<StoryPerspectivesPolicy>('/admin/short-form/perspectives-policy', data);
}

export type ShortFormRouteClass =
    | 'spoken_news_dispatch'
    | 'carousel_explainer'
    | 'long_spoken_pod'
    | 'multi_part_series'
    | 'podcast_clip_pointer'
    | 'visual_noise_drop';

export type ShortFormDecidedBy = 'deterministic' | 'decision_s1' | 'llm_s2' | 'ocr_gate';

export interface ShortFormIntakeDecision {
    id: string;
    tenant_id: string;
    source_id: string;
    platform: 'TIKTOK' | 'INSTAGRAM' | string;
    external_id: string;
    route_class: ShortFormRouteClass;
    confidence?: number | null;
    decided_by: ShortFormDecidedBy;
    downloaded_media: boolean;
    content_item_id?: string | null;
    created_at: string;
}

export interface ShortFormDecisionsListResponse {
    data: ShortFormIntakeDecision[];
    total: number;
    page: number;
    limit: number;
}

export interface ListShortFormDecisionsParams {
    route_class?: ShortFormRouteClass | '';
    platform?: 'TIKTOK' | 'INSTAGRAM' | '';
    source_id?: string;
    page?: number;
    limit?: number;
}

export async function listShortFormDecisions(
    params?: ListShortFormDecisionsParams,
): Promise<ShortFormDecisionsListResponse> {
    const query = new URLSearchParams();
    if (params?.route_class) query.set('route_class', params.route_class);
    if (params?.platform) query.set('platform', params.platform);
    if (params?.source_id) query.set('source_id', params.source_id);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return cmsClient.get<ShortFormDecisionsListResponse>(
        `/admin/short-form/decisions${qs ? `?${qs}` : ''}`,
    );
}
