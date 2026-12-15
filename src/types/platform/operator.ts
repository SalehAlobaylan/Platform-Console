export const OPERATOR_CONTRACT_VERSION = 'wahb-operator/v1' as const;

export type OperatorIntent =
  | 'explain'
  | 'investigate'
  | 'recommend'
  | 'resolve'
  | 'compare';

export interface OperatorSubjectRef {
  type: string;
  id: string;
  label?: string;
}

export interface OperatorSelection {
  mode: 'explicit' | 'filtered';
  ids?: string[];
  count: number;
  truncated?: boolean;
}

export interface OperatorVisibleContext {
  schema_version: typeof OPERATOR_CONTRACT_VERSION;
  domain: string;
  view: string;
  filters: Record<string, string | number | boolean | string[]>;
  subjects: OperatorSubjectRef[];
  selection?: OperatorSelection;
  draft?: { kind: string; safe_normalized_fields: Record<string, unknown> };
  available_intents: OperatorIntent[];
}

export type OperatorEvidenceAvailability =
  | 'available'
  | 'partial'
  | 'stale'
  | 'unavailable'
  | 'conflicting';

export interface OperatorEvidenceRef {
  evidence_id: string;
  authority: 'live' | 'derived' | 'temporal' | 'retrieved' | 'memory';
  domain: string;
  adapter_key: string;
  adapter_version: string;
  tenant_id: string;
  required_permission: string;
  record_refs: OperatorSubjectRef[];
  deep_link: string;
  observed_at: string;
  fetched_at: string;
  max_age_seconds: number;
  expires_at: string;
  content_hash: string;
  source_version: string;
  availability: OperatorEvidenceAvailability;
}

export interface OperatorFact {
  key: string;
  value: unknown;
  evidence_ids: string[];
}

export interface OperatorDecisionPacket {
  schema_version: typeof OPERATOR_CONTRACT_VERSION;
  packet_id: string;
  fingerprint: string;
  tenant_id: string;
  actor_id: string;
  visible_context: OperatorVisibleContext;
  collection_started_at: string;
  collection_ended_at: string;
  completeness: 'complete' | 'partial';
  facts: OperatorFact[];
  evidence: OperatorEvidenceRef[];
  warnings?: string[];
  unknowns?: string[];
  conflicts?: string[];
}

export type OperatorRiskTier = 'read' | 'routine' | 'high_impact';

export interface OperatorToolDescriptor {
  key: string;
  version: string;
  owner_domain: string;
  target_type: string;
  argument_schema: string;
  required_permission: string;
  risk_tier: OperatorRiskTier;
  batchable: boolean;
  target_cap: number;
  executor: string;
  monitor: string;
  verifier: string;
  idempotency: string;
  cancellation: string;
  rollback: string;
  affected_domains: string[];
  localized_action_key: string;
}

export type OperatorEstimationBasis = 'exact' | 'bounded_upper' | 'unavailable';

export interface OperatorCostEstimate {
  estimation_basis: OperatorEstimationBasis;
  unavailable_reason: string | null;
  estimated_items_affected: number;
  estimated_external_calls: number;
  estimated_external_usd: string | null;
  estimated_llm_usd: string | null;
  estimated_stt_minutes: number;
  estimated_stt_usd: string | null;
  estimated_total_usd: string | null;
  budget_utilization_after_pct: number | null;
  price_book_as_of: string;
  estimate_digest: string;
}

export type OperatorAdapterProvenanceCode =
  | 'upstream_confirmed_empty'
  | 'tier0_degraded_fallback_disabled'
  | 'tier1_quota_exhausted_tier2_capped'
  | 'adapter_schema_drift'
  | 'unknown_missing_receipt'
  | 'not_enabled';

export interface OperatorAdapterProvenanceEntry {
  capability: string;
  adapter_id: string;
  tier: number;
  provenance_code: OperatorAdapterProvenanceCode;
  calls_total: number;
  calls_empty: number;
  calls_rate_limited: number;
  calls_schema_drift: number;
  calls_budget_blocked: number;
  settled_cost_usd: string;
  ready_items_yielded: number;
  deep_link: string;
}

export interface OperatorAdapterProvenanceReport {
  collector_key: string;
  status: 'ok' | 'not_enabled' | 'unavailable';
  window_hours: number;
  entries: OperatorAdapterProvenanceEntry[];
  deep_links: string[];
}
