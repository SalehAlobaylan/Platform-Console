'use client';

import { useMemo } from 'react';
import { Activity, Boxes, SlidersHorizontal } from 'lucide-react';
import { useRouter, useSearchParams } from '@/lib/navigation';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type {
    MediaCirculationCockpit,
    MediaCirculationCockpitRecommendation,
    MediaCirculationOverride,
    MediaCirculationOverrideRequest,
    MediaCirculationPolicy,
    MediaSupplyEpisodeListResponse,
    MediaSupplyStatusResponse,
    MediaSourceDiversity,
} from '@/types/platform/media-circulation';
import { AutopilotStrip } from './autopilot-strip';
import { CockpitHero, LibraryShelfCard } from './cockpit-hero';
import { DeliveryProof } from './delivery-proof';
import { DecisionQueue, recommendationMatchesTab, QUEUE_TABS, type QueueTab } from './decision-queue';
import { Inspector } from './inspector';
import { OverrideManager } from './override-manager';
import { SettingsForm } from './settings-form';
import { SourceRunTraceSheet } from './source-run-trace-sheet';
import { SourceScheduleProof } from './source-schedule-proof';
import { StudioBacklogOverlay } from './studio-backlog-overlay';
import { SupplyContinuityPanel } from './supply-continuity-panel';
import { SourceDiversityPanel } from './source-diversity-panel';

type CockpitView = 'controls' | 'decisions' | 'diagnostics';

interface MediaCirculationCockpitProps {
    cockpit?: MediaCirculationCockpit;
    overrides: MediaCirculationOverride[];
    loading: boolean;
    fetching: boolean;
    generating: boolean;
    acting: boolean;
    actingID?: string | null;
    batchActing?: boolean;
    savingPolicy: boolean;
    onGenerate: () => void;
    onApply: (id: string) => void;
    onDismiss: (id: string) => void;
    onBatchApply?: (ids: string[]) => void;
    onBatchDismiss?: (ids: string[]) => void;
    onRevert: (id: string) => void;
    onSavePolicy: (data: Partial<MediaCirculationPolicy>) => void;
    onCreateOverride: (data: MediaCirculationOverrideRequest) => void;
    onDeleteOverride: (id: string) => void;
    supply?: MediaSupplyStatusResponse;
    supplyEpisodes?: MediaSupplyEpisodeListResponse;
    supplyLoading: boolean;
    supplyError?: Error | null;
    supplyEpisodesError?: Error | null;
    diversity?: MediaSourceDiversity;
    diversityLoading: boolean;
    diversityError: boolean;
}

function metricString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value : undefined;
}

function metricArray(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : [];
}

function matchesBucket(rec: MediaCirculationCockpitRecommendation, bucket: string): boolean {
    if (bucket === 'all') return true;
    return metricArray(rec.metrics?.matched_thin_buckets).includes(bucket) || metricString(rec.metrics?.duration_bucket) === bucket;
}

function matchesQuery(rec: MediaCirculationCockpitRecommendation, q: string): boolean {
    if (!q) return true;
    return [rec.display_title, rec.display_subtitle, rec.verdict, rec.status, rec.priority_label, ...(rec.proof_points ?? [])]
        .join(' ')
        .toLowerCase()
        .includes(q);
}

function resolveView(rawView: string | null, hasLegacyPolicyParam: boolean): CockpitView {
    if (hasLegacyPolicyParam) return 'controls';
    if (rawView === 'decisions' || rawView === 'triage') return 'decisions';
    if (rawView === 'diagnostics' || rawView === 'supply' || rawView === 'sources') return 'diagnostics';
    return 'controls';
}

export function MediaCirculationCockpitView({
    cockpit,
    overrides,
    loading,
    fetching,
    generating,
    acting,
    actingID,
    batchActing,
    savingPolicy,
    onGenerate,
    onApply,
    onDismiss,
    onBatchApply,
    onBatchDismiss,
    onRevert,
    onSavePolicy,
    onCreateOverride,
    onDeleteOverride,
    supply,
    supplyEpisodes,
    supplyLoading,
    supplyError,
    supplyEpisodesError,
    diversity,
    diversityLoading,
    diversityError,
}: MediaCirculationCockpitProps) {
    const router = useRouter();
    const searchParams = useSearchParams();

    const view = resolveView(searchParams.get('view'), searchParams.get('policy') === '1');
    const tab = (searchParams.get('tab') || 'attention') as QueueTab;
    const query = searchParams.get('q') || '';
    const bucket = searchParams.get('bucket') || 'all';
    const historyStatus = searchParams.get('hs') || 'all';
    const selectedID = searchParams.get('selected') || '';
    const detailsOpen = searchParams.get('details') === '1';
    const traceRequestID = searchParams.get('trace');

    const setParams = (changes: Record<string, string | undefined>) => {
        const next = new URLSearchParams(Array.from(searchParams.entries()));
        // Always strip legacy right-drawer query param
        next.delete('policy');
        Object.entries(changes).forEach(([key, value]) => {
            const isDefault =
                !value ||
                (key === 'view' && value === 'controls') ||
                (key === 'tab' && value === 'attention') ||
                ((key === 'bucket' || key === 'hs') && value === 'all');
            if (isDefault) next.delete(key);
            else next.set(key, value);
        });
        const qs = next.toString();
        router.replace(qs ? `/platform/media/circulation?${qs}` : '/platform/media/circulation', {
            scroll: false,
        });
    };

    const tabCounts = useMemo(() => {
        const counts = Object.fromEntries(QUEUE_TABS.map(({ value }) => [value, 0])) as Record<QueueTab, number>;
        (cockpit?.recommendations ?? []).forEach((rec) => {
            QUEUE_TABS.forEach(({ value }) => {
                if (recommendationMatchesTab(rec, value)) counts[value] += 1;
            });
        });
        return counts;
    }, [cockpit]);

    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();
        const filtered = (cockpit?.recommendations ?? []).filter((rec) => {
            if (!recommendationMatchesTab(rec, tab)) return false;
            if (tab === 'history' && historyStatus !== 'all' && rec.status !== historyStatus) return false;
            if (!matchesBucket(rec, bucket)) return false;
            return matchesQuery(rec, q);
        });
        if (tab !== 'history') {
            return [...filtered].sort((a, b) => b.score - a.score);
        }
        return filtered;
    }, [bucket, cockpit, historyStatus, query, tab]);

    const selected = useMemo(() => {
        if (!cockpit?.recommendations.length) return undefined;
        return cockpit.recommendations.find((r) => r.id === selectedID) ?? rows[0];
    }, [cockpit, rows, selectedID]);

    if (loading) return <CockpitSkeleton />;

    if (!cockpit) {
        return (
            <div className="space-y-4">
                <SupplyContinuityPanel
                    status={supply}
                    episodes={supplyEpisodes}
                    loading={supplyLoading}
                    statusError={supplyError}
                    episodesError={supplyEpisodesError}
                    onInspectRequest={(requestID) => setParams({ trace: requestID })}
                />
                <div className="rounded-xl border border-dashed border-border p-12 text-center">
                    <h2 className="text-lg font-semibold">Media circulation is unavailable</h2>
                    <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                        The circulation control plane could not load. Supply evidence above remains independently CMS-owned.
                    </p>
                </div>
            </div>
        );
    }

    const toggleEngine = (enabled: boolean) => onSavePolicy({ ...cockpit.policy, enabled });
    const selectPreset = (preset: MediaCirculationPolicy['preset']) =>
        onSavePolicy({ ...cockpit.policy, preset });

    const supplyOpenEpisodes = supply?.operational.backlogs.episodes_open ?? 0;
    const supplyState = supply?.operational.state;
    const supplyNeedsAttention =
        Boolean(supplyError) ||
        supplyState === 'degraded' ||
        supplyState === 'attention' ||
        supplyOpenEpisodes > 0 ||
        (supply?.supply_evaluation.verdict &&
            supply.supply_evaluation.verdict !== 'no_current_break_observed' &&
            supply.supply_evaluation.verdict !== 'healthy_no_upstream_change');

    return (
        <div className="space-y-4">
            <CockpitHero
                cockpit={cockpit}
                fetching={fetching}
                generating={generating}
                savingPolicy={savingPolicy}
                showModeInHeader={view !== 'controls'}
                supplyAlertLabel={
                    supplyNeedsAttention && supply
                        ? supply.supply_evaluation.verdict.replace(/_/g, ' ')
                        : undefined
                }
                supplyOpenEpisodes={supplyOpenEpisodes}
                onGenerate={onGenerate}
                onToggleEngine={toggleEngine}
                onSelectPreset={selectPreset}
                onJumpToAttention={() => setParams({ view: 'decisions', tab: 'attention' })}
                onJumpToAtomize={() => setParams({ view: 'decisions', tab: 'atomize' })}
                onJumpToDiagnostics={() => setParams({ view: 'diagnostics' })}
            />

            {/* Clean underline tab navigation: Controls (default) | Decisions | Diagnostics */}
            <nav
                aria-label="Media Circulation views"
                className="flex items-center gap-6 border-b border-border px-1"
            >
                <ViewTabButton
                    active={view === 'controls'}
                    icon={SlidersHorizontal}
                    label="Controls"
                    count={overrides.length > 0 ? overrides.length : undefined}
                    tone="neutral"
                    onClick={() => setParams({ view: 'controls' })}
                />
                <ViewTabButton
                    active={view === 'decisions'}
                    icon={Boxes}
                    label="Decisions"
                    count={cockpit.summary.needs_attention}
                    tone={cockpit.summary.needs_attention > 0 ? 'alert' : 'neutral'}
                    onClick={() => setParams({ view: 'decisions' })}
                />
                <ViewTabButton
                    active={view === 'diagnostics'}
                    icon={Activity}
                    label="Diagnostics"
                    count={supplyOpenEpisodes}
                    tone={supplyNeedsAttention ? 'warn' : 'neutral'}
                    onClick={() => setParams({ view: 'diagnostics' })}
                />
            </nav>

            {view === 'controls' ? (
                <div className="divide-y divide-border/80 overflow-hidden rounded-xl border border-border bg-card">
                    <SettingsForm policy={cockpit.policy} saving={savingPolicy} embedded onSave={onSavePolicy} />
                    <OverrideManager
                        overrides={overrides}
                        acting={acting}
                        embedded
                        onCreate={onCreateOverride}
                        onDelete={onDeleteOverride}
                    />
                    {cockpit.autopilot ? (
                        <AutopilotStrip
                            autopilot={cockpit.autopilot}
                            policy={cockpit.policy}
                            savingPolicy={savingPolicy}
                            embedded
                            onSavePolicy={onSavePolicy}
                        />
                    ) : null}
                </div>
            ) : null}

            {view === 'decisions' ? (
                <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
                    <DecisionQueue
                        rows={rows}
                        tabCounts={tabCounts}
                        tab={tab}
                        query={query}
                        historyStatus={historyStatus}
                        activeBucket={bucket}
                        selectedID={selected?.id}
                        engineEnabled={cockpit.health.enabled}
                        acting={acting}
                        actingID={actingID}
                        batchActing={batchActing}
                        onTab={(value) => setParams({ tab: value, selected: undefined })}
                        onQuery={(value) => setParams({ q: value })}
                        onHistoryStatus={(value) => setParams({ hs: value })}
                        onClearBucket={() => setParams({ bucket: 'all' })}
                        onSelect={(id, openDetails) =>
                            setParams({
                                selected: id,
                                details: openDetails ? '1' : undefined,
                            })
                        }
                        onApply={onApply}
                        onDismiss={onDismiss}
                        onBatchApply={onBatchApply}
                        onBatchDismiss={onBatchDismiss}
                        onRevert={onRevert}
                        onGenerate={onGenerate}
                        onToggleEngine={() => toggleEngine(true)}
                    />

                    <aside className="hidden xl:sticky xl:top-6 xl:block">
                        <Inspector
                            rec={selected}
                            engineEnabled={cockpit.health.enabled}
                            acting={acting}
                            actingID={actingID}
                            onApply={onApply}
                            onDismiss={onDismiss}
                            onRevert={onRevert}
                        />
                    </aside>
                </div>
            ) : null}

            {view === 'diagnostics' ? (
                <div className="space-y-4">
                    <LibraryShelfCard
                        cockpit={cockpit}
                        activeBucket={bucket}
                        onBucket={(value) => setParams({ view: 'decisions', bucket: value })}
                    />

                    <SupplyContinuityPanel
                        status={supply}
                        episodes={supplyEpisodes}
                        loading={supplyLoading}
                        statusError={supplyError}
                        episodesError={supplyEpisodesError}
                        onInspectRequest={(requestID) => setParams({ trace: requestID })}
                    />

                    <div className="grid items-start gap-4 xl:grid-cols-2">
                        <DeliveryProof proof={cockpit.delivery} onInspect={(requestID) => setParams({ trace: requestID })} />
                        <SourceScheduleProof proof={cockpit.schedules} onInspect={(requestID) => setParams({ trace: requestID })} />
                    </div>

                    <StudioBacklogOverlay backlog={cockpit.studio_backlog} />
                    <SourceDiversityPanel data={diversity} isLoading={diversityLoading} isError={diversityError} />
                </div>
            ) : null}

            {/* Mobile / narrow: proof opens as a bottom sheet */}
            <Sheet open={detailsOpen && Boolean(selected)} onOpenChange={(open) => setParams({ details: open ? '1' : undefined })}>
                <SheetContent side="bottom" className="max-h-[86vh] overflow-y-auto p-4 xl:hidden">
                    <SheetHeader className="mb-3 text-left">
                        <SheetTitle>Recommendation proof</SheetTitle>
                    </SheetHeader>
                    <Inspector
                        rec={selected}
                        engineEnabled={cockpit.health.enabled}
                        acting={acting}
                        actingID={actingID}
                        onApply={onApply}
                        onDismiss={onDismiss}
                        onRevert={onRevert}
                    />
                </SheetContent>
            </Sheet>

            <SourceRunTraceSheet
                requestID={traceRequestID}
                onOpenChange={(open) =>
                    setParams({
                        trace: open ? (traceRequestID ?? undefined) : undefined,
                    })
                }
            />
        </div>
    );
}

function ViewTabButton({
    active,
    icon: Icon,
    label,
    count,
    tone,
    onClick,
}: {
    active: boolean;
    icon: typeof Boxes;
    label: string;
    count?: number;
    tone: 'neutral' | 'warn' | 'alert';
    onClick: () => void;
}) {
    const badgeClass =
        tone === 'alert'
            ? 'bg-news/15 text-news'
            : tone === 'warn'
              ? 'bg-amber-500/15 text-amber-300'
              : 'bg-muted text-muted-foreground';

    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={cn(
                'relative -mb-px inline-flex items-center gap-2 border-b-2 px-1 pb-2.5 pt-1 text-sm font-medium transition-colors',
                active
                    ? 'border-news text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
        >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
            {typeof count === 'number' && count > 0 ? (
                <span className={cn('rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none', badgeClass)}>
                    {count}
                </span>
            ) : null}
        </button>
    );
}

function CockpitSkeleton() {
    return (
        <div className="space-y-4">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-9 w-72 rounded-md" />
            <Skeleton className="h-80 w-full rounded-xl" />
        </div>
    );
}
