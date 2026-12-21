import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    getStudioAutopilotAction,
    getStudioAutopilotInsights,
    getStudioAutopilotRun,
    listStudioAutopilotProposals,
    resolveStudioAutopilotProposal,
    getStudioAutopilotStatus,
    listStudioAutopilotRuns,
    lockStudioTrustCode,
    pauseStudioAutopilot,
    resumeStudioAutopilot,
    runStudioAutopilotNow,
    unlockStudioTrustCode,
    updateStudioAutopilotPolicy,
} from '@/lib/api/cms/media-studio-autopilot';
import type { MediaStudioAutopilotPolicyPatch } from '@/types/platform/media-studio-autopilot';
import { toast } from '@/components/ui/toast';

export const studioAutopilotKeys = {
    all: ['media-studio-autopilot'] as const,
    status: () => [...studioAutopilotKeys.all, 'status'] as const,
    insights: () => [...studioAutopilotKeys.all, 'insights'] as const,
    runs: () => [...studioAutopilotKeys.all, 'runs'] as const,
    run: (id: string) => [...studioAutopilotKeys.all, 'run', id] as const,
    action: (id: string) => [...studioAutopilotKeys.all, 'action', id] as const,
    proposals: () => [...studioAutopilotKeys.all, 'proposals'] as const,
};

export function useStudioAutopilotStatus() {
    return useQuery({
        queryKey: studioAutopilotKeys.status(),
        queryFn: getStudioAutopilotStatus,
        refetchInterval: 30_000,
    });
}

export function useStudioAutopilotInsights() {
    return useQuery({
        queryKey: studioAutopilotKeys.insights(),
        queryFn: getStudioAutopilotInsights,
        refetchInterval: 30_000,
    });
}

export function useStudioAutopilotRuns(limit = 20) {
    return useQuery({
        queryKey: studioAutopilotKeys.runs(),
        queryFn: () => listStudioAutopilotRuns(limit),
    });
}

export function useStudioAutopilotRun(id: string | null) {
    return useQuery({
        queryKey: studioAutopilotKeys.run(id ?? ''),
        queryFn: () => getStudioAutopilotRun(id as string),
        enabled: !!id,
    });
}

export function useStudioAutopilotAction(id: string | null) {
    return useQuery({
        queryKey: studioAutopilotKeys.action(id ?? ''),
        queryFn: () => getStudioAutopilotAction(id as string),
        enabled: !!id,
    });
}

export function useStudioAutopilotProposals() {
    return useQuery({
        queryKey: studioAutopilotKeys.proposals(),
        queryFn: listStudioAutopilotProposals,
        refetchInterval: 30_000,
    });
}

export function useResolveStudioAutopilotProposal() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: resolveStudioAutopilotProposal,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: studioAutopilotKeys.all });
            qc.invalidateQueries({ queryKey: ['media-atomization'] });
            toast({ title: 'Proposal decision recorded' });
        },
        onError: (err: unknown) => {
            const message = (err as { message?: string })?.message ?? 'Proposal decision failed';
            toast({ title: 'Proposal decision failed', description: message, variant: 'destructive' });
        },
    });
}

export function useUpdateStudioAutopilotPolicy() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (data: MediaStudioAutopilotPolicyPatch) =>
            updateStudioAutopilotPolicy(data),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: studioAutopilotKeys.status() });
            toast({ title: 'Studio autopilot policy updated' });
        },
        onError: (err: unknown) => {
            const message = (err as { message?: string })?.message ?? 'Failed to update policy';
            toast({ title: 'Failed to update policy', description: message, variant: 'destructive' });
        },
    });
}

export function useRunStudioAutopilotNow() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: runStudioAutopilotNow,
        onSuccess: (detail) => {
            qc.invalidateQueries({ queryKey: studioAutopilotKeys.all });
            toast({ title: `Run ${detail.run.status}`, description: detail.run.summary ?? '' });
        },
        onError: (err: unknown) => {
            const message = (err as { message?: string })?.message ?? 'Run failed';
            toast({ title: 'Run failed', description: message, variant: 'destructive' });
        },
    });
}

export function usePauseStudioAutopilot() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (minutes: number) => pauseStudioAutopilot(minutes),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: studioAutopilotKeys.status() });
            toast({ title: 'Studio autopilot paused' });
        },
        onError: () => toast({ title: 'Failed to pause', variant: 'destructive' }),
    });
}

export function useResumeStudioAutopilot() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: resumeStudioAutopilot,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: studioAutopilotKeys.status() });
            toast({ title: 'Studio autopilot resumed' });
        },
        onError: () => toast({ title: 'Failed to resume', variant: 'destructive' }),
    });
}

export function useLockStudioTrustCode() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ code, reason }: { code: string; reason?: string }) =>
            lockStudioTrustCode(code, reason),
        onSuccess: (_, vars) => {
            qc.invalidateQueries({ queryKey: studioAutopilotKeys.status() });
            toast({ title: `Locked ${vars.code} off auto-publish` });
        },
        onError: (err: unknown) => {
            const message = (err as { message?: string })?.message ?? 'Failed to lock review code';
            toast({ title: 'Failed to lock review code', description: message, variant: 'destructive' });
        },
    });
}

export function useUnlockStudioTrustCode() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (code: string) => unlockStudioTrustCode(code),
        onSuccess: (_, code) => {
            qc.invalidateQueries({ queryKey: studioAutopilotKeys.status() });
            toast({ title: `Unlocked ${code}` });
        },
        onError: (err: unknown) => {
            const message = (err as { message?: string })?.message ?? 'Failed to unlock review code';
            toast({ title: 'Failed to unlock review code', description: message, variant: 'destructive' });
        },
    });
}
