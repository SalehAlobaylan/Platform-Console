import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    getShortFormPolicy,
    getStoryPerspectivesPolicy,
    listSeriesBuffers,
    listShortFormDecisions,
    updateShortFormPolicy,
    updateStoryPerspectivesPolicy,
    type ListSeriesBuffersParams,
    type ListShortFormDecisionsParams,
    type UpdateShortFormPolicyRequest,
    type UpdateStoryPerspectivesPolicyRequest,
} from '@/lib/api/cms/short-form';
import { CACHE_CONFIG } from '@/app/providers';
import { toast } from '@/components/ui/toast';
import { getApiErrorMessage } from '@/lib/api/client';

export const shortFormKeys = {
    all: ['short-form'] as const,
    policy: () => [...shortFormKeys.all, 'policy'] as const,
    perspectivesPolicy: () => [...shortFormKeys.all, 'perspectives-policy'] as const,
    seriesBuffers: (params?: ListSeriesBuffersParams) =>
        [...shortFormKeys.all, 'series-buffers', params ?? {}] as const,
    decisions: (params?: ListShortFormDecisionsParams) =>
        [...shortFormKeys.all, 'decisions', params ?? {}] as const,
};

export function useShortFormDecisions(params?: ListShortFormDecisionsParams) {
    return useQuery({
        queryKey: shortFormKeys.decisions(params),
        queryFn: () => listShortFormDecisions(params),
        staleTime: CACHE_CONFIG.details.staleTime,
        gcTime: CACHE_CONFIG.details.gcTime,
    });
}

export function useSeriesBuffers(params?: ListSeriesBuffersParams) {
    return useQuery({
        queryKey: shortFormKeys.seriesBuffers(params),
        queryFn: () => listSeriesBuffers(params),
        staleTime: CACHE_CONFIG.details.staleTime,
        gcTime: CACHE_CONFIG.details.gcTime,
    });
}

export function useShortFormPolicy() {
    return useQuery({
        queryKey: shortFormKeys.policy(),
        queryFn: getShortFormPolicy,
        staleTime: CACHE_CONFIG.details.staleTime,
        gcTime: CACHE_CONFIG.details.gcTime,
    });
}

export function useUpdateShortFormPolicy() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (data: UpdateShortFormPolicyRequest) => updateShortFormPolicy(data),
        onSuccess: (updated) => {
            qc.setQueryData(shortFormKeys.policy(), updated);
            toast({ title: 'Short-form policy updated', variant: 'success' });
        },
        onError: (e) => {
            toast({
                title: 'Failed to update short-form policy',
                description: getApiErrorMessage(e, 'Failed to update short-form policy'),
                variant: 'destructive',
            });
        },
    });
}

export function useStoryPerspectivesPolicy() {
    return useQuery({
        queryKey: shortFormKeys.perspectivesPolicy(),
        queryFn: getStoryPerspectivesPolicy,
        staleTime: CACHE_CONFIG.details.staleTime,
        gcTime: CACHE_CONFIG.details.gcTime,
    });
}

export function useUpdateStoryPerspectivesPolicy() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (data: UpdateStoryPerspectivesPolicyRequest) => updateStoryPerspectivesPolicy(data),
        onSuccess: (updated) => {
            qc.setQueryData(shortFormKeys.perspectivesPolicy(), updated);
            toast({ title: 'Story perspectives policy updated', variant: 'success' });
        },
        onError: (e) => {
            toast({
                title: 'Failed to update story perspectives policy',
                description: getApiErrorMessage(e, 'Failed to update story perspectives policy'),
                variant: 'destructive',
            });
        },
    });
}
