import { cmsClient } from '@/lib/api/client';
import type {
    PullingEnvironmentResponse,
    ReconcileBudgetResponse,
} from '@/types/platform/source';

/**
 * Inspect the live pulling environment: resolved origin routes per source type,
 * Monid Mesh readiness, and rolling source-run budget reservations.
 * GET /admin/sources/pulling-environment
 */
export async function getSourcesPullingEnvironment(): Promise<PullingEnvironmentResponse> {
    return cmsClient.get<PullingEnvironmentResponse>('/admin/sources/pulling-environment');
}

/**
 * Settle stale reserved source-run budgets without disturbing active in-flight runs.
 * POST /admin/sources/pulling-budget/reconcile
 */
export async function reconcileStalePullingBudget(): Promise<ReconcileBudgetResponse> {
    return cmsClient.post<ReconcileBudgetResponse>('/admin/sources/pulling-budget/reconcile');
}
