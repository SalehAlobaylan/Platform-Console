import { cmsClient } from '@/lib/api/client';

const BASE = '/admin/economics/external-providers';

export interface ExternalProviderPolicy {
  tenant_id: string;
  capability: string;
  tier0_enabled: boolean;
  tier1_free_enabled: boolean;
  tier2_paid_enabled: boolean;
  tier3_official_enabled: boolean;
  pinned_adapters: string[];
  max_cost_per_call_usd: string;
  daily_free_soft_cap: number;
  raw_cache_ttl_sec: number;
  breaker_fail_threshold: number;
  breaker_cooldown_sec: number;
  version: number;
  updated_by?: string;
  updated_at?: string;
}

export interface ExternalProviderPoliciesResponse {
  tenant_id: string;
  schema_ready: boolean;
  capabilities: string[];
  policies: ExternalProviderPolicy[];
  allowance: {
    allowed: boolean;
    reason?: string;
    cap_usd?: number | null;
    spend_usd?: number;
    remaining_usd?: number | null;
  };
  observed_at: string;
}

export interface UpdateExternalProviderPolicyPayload {
  expected_version: number;
  tier0_enabled: boolean;
  tier1_free_enabled: boolean;
  tier2_paid_enabled: boolean;
  tier3_official_enabled: boolean;
  pinned_adapters: string[];
  max_cost_per_call_usd: string;
  daily_free_soft_cap: number;
  raw_cache_ttl_sec: number;
  breaker_fail_threshold: number;
  breaker_cooldown_sec: number;
}

export interface ExternalAdapterHealthRollup {
  id: number;
  tenant_id: string;
  window_start: string;
  capability: string;
  adapter_id: string;
  tier: number;
  calls_total: number;
  calls_ok: number;
  calls_empty: number;
  calls_rate_limited: number;
  calls_schema_drift: number;
  calls_provider_err: number;
  calls_budget_blocked: number;
  calls_cached: number;
  p50_latency_ms?: number | null;
  p95_latency_ms?: number | null;
  settled_cost_usd: string;
  ready_items_yielded: number;
  zero_yield_rate: number;
  error_rate: number;
  drift_rate: number;
  usd_per_ready_item?: number | null;
  updated_at: string;
}

export interface ExternalAdapterHealthResponse {
  tenant_id: string;
  schema_ready: boolean;
  hours: number;
  rollups: ExternalAdapterHealthRollup[];
  observed_at: string;
}

export async function listExternalProviderPolicies(): Promise<ExternalProviderPoliciesResponse> {
  return cmsClient.get<ExternalProviderPoliciesResponse>(`${BASE}/policies`);
}

export async function updateExternalProviderPolicy(
  capability: string,
  payload: UpdateExternalProviderPolicyPayload,
): Promise<ExternalProviderPolicy> {
  return cmsClient.put<ExternalProviderPolicy>(
    `${BASE}/policies/${encodeURIComponent(capability)}`,
    payload,
  );
}

export async function listExternalAdapterHealth(
  hours = 24,
  capability?: string,
): Promise<ExternalAdapterHealthResponse> {
  const params = new URLSearchParams({ hours: String(hours) });
  if (capability) params.set('capability', capability);
  return cmsClient.get<ExternalAdapterHealthResponse>(`${BASE}/health?${params.toString()}`);
}
