import { cmsClient } from '@/lib/api/client';

export type DecisionMode = 'disabled' | 'shadow' | 'active';
export type DecisionBackendPreference = 'monid_jev' | 'structured_llm';

export interface DecisionTaskPolicy {
  id: number;
  tenant_id: string;
  task_key: string;
  mode: DecisionMode;
  backend_preference: DecisionBackendPreference;
  s2_cascade_low_p: number;
  s2_cascade_high_p: number;
  daily_cap_usd?: number | null;
  version: number;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DecisionCalibrationMetrics {
  human_samples: number;
  excluded_self_graded: number;
  brier_score: number | null;
  ece: number | null;
  shadow_agreement: number | null;
  precision_at_threshold: number | null;
  recall_at_threshold: number | null;
  calibration_degraded: boolean;
}

export interface DecisionTaskSpendSummary {
  calls_30d: number;
  cached_calls_30d: number;
  cost_usd_30d: number;
  avoided_cost_usd_30d: number;
  s2_escalation_rate: number;
}

export interface DecisionTaskPolicyView {
  policy: DecisionTaskPolicy;
  calibration: DecisionCalibrationMetrics;
  spend: DecisionTaskSpendSummary;
  can_activate: boolean;
  gate_reason?: string;
}

export interface DecisionPoliciesResponse {
  tenant_id: string;
  degraded_count: number;
  min_samples: number;
  max_brier: number;
  tasks: DecisionTaskPolicyView[];
}

export interface UpdateDecisionPolicyRequest {
  mode?: DecisionMode;
  backend_preference?: DecisionBackendPreference;
  s2_cascade_low_p?: number;
  s2_cascade_high_p?: number;
  daily_cap_usd?: number | null;
  version: number;
}

export const listDecisionPolicies = () =>
  cmsClient.get<DecisionPoliciesResponse>('/admin/enrichment/decision/policies');

export const updateDecisionPolicy = (
  taskKey: string,
  payload: UpdateDecisionPolicyRequest,
) =>
  cmsClient.put<{ policy: DecisionTaskPolicy }>(
    `/admin/enrichment/decision/policies/${encodeURIComponent(taskKey)}`,
    payload,
  );
