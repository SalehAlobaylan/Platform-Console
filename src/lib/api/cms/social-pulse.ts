import { cmsClient } from '@/lib/api/client';

export interface SocialPulsePolicy {
  tenant_id: string;
  enabled: boolean;
  sweep_interval_minutes: number;
  min_mention_threshold: number;
  min_platform_count: number;
  weight_internal: number;
  weight_news: number;
  weight_pulse: number;
  updated_by?: string | null;
  updated_at?: string;
}

export interface SearchTrendingItem {
  id: string;
  query: string;
  label_ar: string;
  label_en: string;
  origin_badge: 'story' | 'topic' | 'social_pulse' | 'pinned';
  topic_slug?: string | null;
  story_id?: string | null;
  momentum_score: number;
}

export interface SocialDemandSignal {
  id: string;
  window_bucket: string;
  intent_kind: string;
  label_ar: string;
  label_en: string;
  mention_count: number;
  source_platform_count: number;
  source_platforms: string[];
  momentum_score: number;
  mapped_topic_id?: string | null;
  sanitized_examples: string[];
}

export interface SearchTrendingOverride {
  id: string;
  action: 'pin' | 'suppress';
  query_key: string;
  label_ar?: string | null;
  label_en?: string | null;
  reason: string;
  expires_at: string;
  actor_id: string;
}

export interface SocialPulseStatusResponse {
  policy: SocialPulsePolicy;
  active_signals: number;
  pending_demand_proposals: number;
  preview_ar: SearchTrendingItem[];
  preview_en: SearchTrendingItem[];
}

export const getSocialPulseStatus = () =>
  cmsClient.get<SocialPulseStatusResponse>('/admin/social-pulse/status');

export const updateSocialPulsePolicy = (patch: Partial<SocialPulsePolicy>) =>
  cmsClient.put<{ policy: SocialPulsePolicy }>('/admin/social-pulse/policy', patch);

export const listSocialPulseSignals = () =>
  cmsClient.get<{ signals: SocialDemandSignal[] }>('/admin/social-pulse/signals');

export const listTrendingOverrides = () =>
  cmsClient.get<{ overrides: SearchTrendingOverride[] }>('/admin/social-pulse/trending-overrides');

export const createTrendingOverride = (body: {
  action: 'pin' | 'suppress';
  query_key: string;
  label_ar?: string;
  label_en?: string;
  reason: string;
  ttl_hours: number;
}) =>
  cmsClient.post<{ override: SearchTrendingOverride }>('/admin/social-pulse/trending-overrides', body);

export const deleteTrendingOverride = (id: string) =>
  cmsClient.delete<{ deleted: string }>(`/admin/social-pulse/trending-overrides/${encodeURIComponent(id)}`);
