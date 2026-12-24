'use client';

import { useState } from 'react';
import {
    useApplyRecommendation,
    useBatchRecommendationAction,
    useCreateMediaCirculationOverride,
    useDeleteMediaCirculationOverride,
    useDismissRecommendation,
    useGenerateMediaCirculationRecommendations,
    useMediaCirculationCockpit,
    useMediaCirculationOverrides,
    useMediaSupplyEpisodes,
    useMediaSupplyStatus,
    useMediaSourceDiversity,
    useRevertRecommendation,
    useUpdateMediaCirculationPolicy,
} from '@/hooks/use-media-circulation';
import { MediaCirculationCockpitView } from '@/components/platform/media/circulation/media-circulation-cockpit';

export default function MediaCirculationPage() {
    const [actingID, setActingID] = useState<string | null>(null);
    const cockpit = useMediaCirculationCockpit();
    const generate = useGenerateMediaCirculationRecommendations();
    const overrides = useMediaCirculationOverrides();
    const updatePolicy = useUpdateMediaCirculationPolicy();
    const apply = useApplyRecommendation();
    const dismiss = useDismissRecommendation();
    const batchAction = useBatchRecommendationAction();
    const revert = useRevertRecommendation();
    const createOverride = useCreateMediaCirculationOverride();
    const deleteOverride = useDeleteMediaCirculationOverride();
    const supply = useMediaSupplyStatus();
    const supplyEpisodes = useMediaSupplyEpisodes();
    const diversity = useMediaSourceDiversity();

    const runRowAction = (id: string, mutate: (targetID: string, opts: { onSettled: () => void }) => void) => {
        setActingID(id);
        mutate(id, { onSettled: () => setActingID((current) => (current === id ? null : current)) });
    };

    return (
        <MediaCirculationCockpitView
            cockpit={cockpit.data}
            overrides={overrides.data?.data ?? []}
            loading={cockpit.isLoading}
            fetching={cockpit.isFetching}
            generating={generate.isPending}
            acting={
                apply.isPending ||
                dismiss.isPending ||
                batchAction.isPending ||
                revert.isPending ||
                createOverride.isPending ||
                deleteOverride.isPending
            }
            actingID={actingID}
            batchActing={batchAction.isPending}
            savingPolicy={updatePolicy.isPending}
            onGenerate={() => generate.mutate()}
            onApply={(id) => runRowAction(id, apply.mutate)}
            onDismiss={(id) => runRowAction(id, dismiss.mutate)}
            onBatchApply={(ids) => batchAction.mutate({ ids, action: 'apply' })}
            onBatchDismiss={(ids) => batchAction.mutate({ ids, action: 'dismiss' })}
            onRevert={(id) => runRowAction(id, revert.mutate)}
            onSavePolicy={(data) => updatePolicy.mutate(data)}
            onCreateOverride={(data) => createOverride.mutate(data)}
            onDeleteOverride={(id) => deleteOverride.mutate(id)}
            supply={supply.data}
            supplyEpisodes={supplyEpisodes.data}
            supplyLoading={supply.isLoading}
            supplyError={supply.error instanceof Error ? supply.error : null}
            supplyEpisodesError={supplyEpisodes.error instanceof Error ? supplyEpisodes.error : null}
            diversity={diversity.data}
            diversityLoading={diversity.isLoading}
            diversityError={diversity.isError}
        />
    );
}
