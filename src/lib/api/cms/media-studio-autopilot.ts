import { cmsClient } from '@/lib/api/client';
import type {
    MediaStudioActionDetail,
    MediaStudioAutopilotInsights,
    MediaStudioAutopilotPolicy,
    MediaStudioAutopilotPolicyPatch,
    MediaStudioAutopilotStatus,
    MediaStudioRun,
    MediaStudioRunDetail,
    MediaStudioProposalInboxItem,
} from '@/types/platform/media-studio-autopilot';

const BASE = '/admin/media/studio/autopilot';

/** GET /admin/media/studio/autopilot/status — cockpit read-model. */
export async function getStudioAutopilotStatus(): Promise<MediaStudioAutopilotStatus> {
    const res = await cmsClient.get<{ data: MediaStudioAutopilotStatus }>(`${BASE}/status`);
    return res.data;
}

/** GET /admin/media/studio/autopilot/insights — visualization rollups. */
export async function getStudioAutopilotInsights(): Promise<MediaStudioAutopilotInsights> {
    const res = await cmsClient.get<{ data: MediaStudioAutopilotInsights }>(`${BASE}/insights`);
    return res.data;
}

/** GET /admin/media/studio/autopilot/policy */
export async function getStudioAutopilotPolicy(): Promise<MediaStudioAutopilotPolicy> {
    const res = await cmsClient.get<{ data: MediaStudioAutopilotPolicy }>(`${BASE}/policy`);
    return res.data;
}

/** PUT /admin/media/studio/autopilot/policy */
export async function updateStudioAutopilotPolicy(
    data: MediaStudioAutopilotPolicyPatch
): Promise<MediaStudioAutopilotPolicy> {
    const res = await cmsClient.put<{ data: MediaStudioAutopilotPolicy }>(`${BASE}/policy`, data);
    return res.data;
}

/** POST /admin/media/studio/autopilot/run — manual bounded run. */
export async function runStudioAutopilotNow(): Promise<MediaStudioRunDetail> {
    const res = await cmsClient.post<{ data: MediaStudioRunDetail }>(`${BASE}/run`);
    return res.data;
}

/** GET /admin/media/studio/autopilot/runs */
export async function listStudioAutopilotRuns(limit = 20): Promise<MediaStudioRun[]> {
    const res = await cmsClient.get<{ data: { items: MediaStudioRun[] } }>(
        `${BASE}/runs?limit=${limit}`
    );
    return res.data.items;
}

/** GET /admin/media/studio/autopilot/runs/:id */
export async function getStudioAutopilotRun(id: string): Promise<MediaStudioRunDetail> {
    const res = await cmsClient.get<{ data: MediaStudioRunDetail }>(`${BASE}/runs/${id}`);
    return res.data;
}

/** GET /admin/media/studio/autopilot/actions/:id — single action detail for deep links. */
export async function getStudioAutopilotAction(id: string): Promise<MediaStudioActionDetail> {
    const res = await cmsClient.get<{ data: MediaStudioActionDetail }>(
        `${BASE}/actions/${encodeURIComponent(id)}`
    );
    return res.data;
}

/** GET /admin/media/studio/autopilot/proposals — durable human proposal inbox. */
export async function listStudioAutopilotProposals(): Promise<MediaStudioProposalInboxItem[]> {
    const res = await cmsClient.get<{ data: { items: MediaStudioProposalInboxItem[] } }>(`${BASE}/proposals`);
    return res.data.items;
}

export async function resolveStudioAutopilotProposal(input: {
    chapterId: string;
    actionId: string;
    approve: boolean;
}): Promise<void> {
    const verb = input.approve ? 'approve' : 'reject';
    await cmsClient.post(`/admin/media-atomization/chapters/${input.chapterId}/${verb}`, {
        proposal_action_id: input.actionId,
    });
}

/** POST /admin/media/studio/autopilot/pause */
export async function pauseStudioAutopilot(minutes: number): Promise<{ paused_until: string }> {
    const res = await cmsClient.post<{ data: { paused_until: string } }>(`${BASE}/pause`, {
        minutes,
    });
    return res.data;
}

/** POST /admin/media/studio/autopilot/resume */
export async function resumeStudioAutopilot(): Promise<{ paused_until: null }> {
    const res = await cmsClient.post<{ data: { paused_until: null } }>(`${BASE}/resume`);
    return res.data;
}

/** POST /admin/media/studio/autopilot/trust/:code/lock */
export async function lockStudioTrustCode(
    code: string,
    reason?: string
): Promise<{ review_code: string; locked_off: boolean }> {
    const res = await cmsClient.post<{ data: { review_code: string; locked_off: boolean } }>(
        `${BASE}/trust/${encodeURIComponent(code)}/lock`,
        reason ? { reason } : {}
    );
    return res.data;
}

/** DELETE /admin/media/studio/autopilot/trust/:code/lock */
export async function unlockStudioTrustCode(
    code: string
): Promise<{ review_code: string; locked_off: boolean }> {
    const res = await cmsClient.delete<{ data: { review_code: string; locked_off: boolean } }>(
        `${BASE}/trust/${encodeURIComponent(code)}/lock`
    );
    return res.data;
}
