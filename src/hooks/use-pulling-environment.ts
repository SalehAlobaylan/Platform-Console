import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    getSourcesPullingEnvironment,
    reconcileStalePullingBudget,
} from '@/lib/api/cms/pulling-environment';
import { toast } from '@/components/ui/toast';
import { sourceKeys } from '@/hooks/use-sources';

export const pullingEnvKeys = {
    all: ['pulling-environment'] as const,
};

export function usePullingEnvironment() {
    return useQuery({
        queryKey: pullingEnvKeys.all,
        queryFn: getSourcesPullingEnvironment,
        staleTime: 15_000,
        refetchInterval: 30_000,
    });
}

export function useReconcilePullingBudget() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: reconcileStalePullingBudget,
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: pullingEnvKeys.all });
            queryClient.invalidateQueries({ queryKey: sourceKeys.all });
            if (res.settled_count > 0) {
                toast({
                    title: 'Stale pulling budget released',
                    description: `Settled ${res.settled_count} stale reservation${res.settled_count === 1 ? '' : 's'} (+${res.released_provider_calls} provider calls freed).`,
                    variant: 'success',
                });
            } else {
                toast({
                    title: 'No stale reservations found',
                    description: 'All currently reserved provider calls belong to active runs.',
                });
            }
        },
        onError: (err) => {
            toast({
                title: 'Failed to release stale budget',
                description: err instanceof Error ? err.message : 'Unknown error',
                variant: 'destructive',
            });
        },
    });
}
