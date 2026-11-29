'use client';

import { useCallback, useMemo, useState } from 'react';
import {
    Bot,
    CircleDollarSign,
    Gauge,
    HeartPulse,
    ScanSearch,
} from 'lucide-react';
import { useOpsAttention, useOpsStatus } from '@/hooks/use-operations-command-center';
import { useSystemHealth } from '@/hooks/use-system-health';
import { useFeedIntegrityRuns, useFeedIntegrityStatus } from '@/hooks/use-feed-integrity';
import { useExperienceRuns, useExperienceStatus } from '@/hooks/use-real-experience';
import { useAISpendStatus } from '@/hooks/use-ai-spend';
import { useStatusCounts } from '@/hooks/use-pipeline';
import { useStorageHealth } from '@/hooks/use-storage';
import { useSources } from '@/hooks/use-sources';
import { useContentStats } from '@/hooks/use-content';
import { useAggregationSummary } from '@/hooks/use-aggregation-monitoring';
import { useOperatorPageContext } from '@/components/operator/operator-context-provider';
import { opsSnapshotFresh } from '@/components/platform/operations/presentation';
import { OverviewHeader } from '@/components/platform/overview/overview-header';
import { AttentionPreview } from '@/components/platform/overview/attention-preview';
import { ContentInventorySection } from '@/components/platform/overview/content-inventory-section';
import { VerdictTile } from '@/components/platform/overview/verdict-tile';
import { VelocityPipelinePanel } from '@/components/platform/overview/velocity-pipeline-panel';
import { ContentFlowPanel } from '@/components/platform/overview/content-flow-panel';
import { OverviewInfrastructurePanel } from '@/components/platform/overview/infrastructure-panel';
import { isAggregationConfigured } from '@/lib/api/aggregation';
import { cn } from '@/lib/utils';
import {
    deriveFleetState,
    derivePrimaryBudget,
    deriveServiceRollup,
    deriveServicesDetail,
    deriveSpendState,
    deriveWorstRux,
    feedScoreSeries,
    label,
    ruxHealthSeries,
} from '@/components/platform/overview/overview-logic';

export default function DashboardPage() {
    const [rangeDays, setRangeDays] = useState<number>(30);
    const { context: operatorContext } = useOperatorPageContext();
    const showQueues = isAggregationConfigured();

    const ops = useOpsStatus();
    const attention = useOpsAttention({ limit: 6 });
    const systemHealth = useSystemHealth();
    const feedIntegrity = useFeedIntegrityStatus();
    const experience = useExperienceStatus();
    const spend = useAISpendStatus();
    const statusCounts = useStatusCounts();
    const storage = useStorageHealth();
    const sources = useSources({ page: 1, limit: 1 });
    const integrityRuns = useFeedIntegrityRuns();
    const experienceRuns = useExperienceRuns();
    const contentStats = useContentStats({ range_days: rangeDays });
    const aggregation = useAggregationSummary();

    const isRefreshing =
        ops.isFetching ||
        attention.isFetching ||
        systemHealth.isFetching ||
        feedIntegrity.isFetching ||
        experience.isFetching ||
        spend.isFetching ||
        statusCounts.isFetching ||
        storage.isFetching ||
        contentStats.isFetching ||
        (showQueues && aggregation.isFetching);

    const handleRefreshAll = useCallback(() => {
        const requests: Array<Promise<unknown>> = [
            ops.refetch(),
            attention.refetch(),
            systemHealth.refetch(),
            feedIntegrity.refetch(),
            experience.refetch(),
            spend.refetch(),
            statusCounts.refetch(),
            storage.refetch(),
            sources.refetch(),
            integrityRuns.refetch(),
            experienceRuns.refetch(),
            contentStats.refetch(),
        ];
        if (showQueues) {
            requests.push(aggregation.refetch());
        }
        void Promise.allSettled(requests);
    }, [
        ops,
        attention,
        systemHealth,
        feedIntegrity,
        experience,
        spend,
        statusCounts,
        storage,
        sources,
        integrityRuns,
        experienceRuns,
        contentStats,
        showQueues,
        aggregation,
    ]);

    const integrityTrend = useMemo(() => feedScoreSeries(integrityRuns.data?.items), [integrityRuns.data]);
    const ruxTrend = useMemo(() => ruxHealthSeries(experienceRuns.data), [experienceRuns.data]);
    const spendTrend = useMemo(
        () => (spend.data?.breakdown?.day ?? []).map((d) => ({ day: d.key.slice(0, 10), count: d.cost_usd, failed: 0 })),
        [spend.data],
    );

    const servicesDetail = deriveServicesDetail(systemHealth.data?.services);
    const serviceRollup = useMemo(
        () => deriveServiceRollup(systemHealth.data?.services),
        [systemHealth.data?.services],
    );

    const feedResults = useMemo(
        () =>
            Object.entries(feedIntegrity.data?.latest_run?.feed_results ?? {})
                .filter(([key]) => !key.includes(':'))
                .map(([, result]) => result)
                .sort((a, b) => (a.feed === 'pods' ? -1 : b.feed === 'pods' ? 1 : a.feed.localeCompare(b.feed))),
        [feedIntegrity.data?.latest_run?.feed_results],
    );

    const podsFeedScore = useMemo(() => {
        const score = feedResults.find((r) => r.feed === 'pods')?.consumer_score;
        return typeof score === 'number' ? score : null;
    }, [feedResults]);

    const newsFeedScore = useMemo(() => {
        const score = feedResults.find((r) => r.feed === 'news')?.consumer_score;
        return typeof score === 'number' ? score : null;
    }, [feedResults]);

    const worstFeedScore = useMemo(() => {
        const scores = feedResults
            .map((r) => r.consumer_score)
            .filter((score): score is number => typeof score === 'number');
        return scores.length > 0 ? Math.round(Math.min(...scores)) : null;
    }, [feedResults]);

    const openEpisodes = feedIntegrity.data?.open_episodes?.length ?? 0;
    const worstRux = deriveWorstRux(experience.data ? experience.data.surface_verdicts : undefined);
    const ruxSurfaces = useMemo(
        () => Object.entries(experience.data?.surface_verdicts ?? {}),
        [experience.data?.surface_verdicts],
    );
    const ruxHealthyCount = ruxSurfaces.filter(([, s]) => s.verdict === 'healthy').length;

    const spendTotal = spend.data?.totals?.cost_usd ?? 0;
    const avoidedTotal = spend.data?.totals?.avoided_cost_usd ?? 0;
    const spendState = spend.data?.headline ?? deriveSpendState(spend.data?.budgets);
    const primaryBudget = useMemo(() => derivePrimaryBudget(spend.data?.budgets), [spend.data?.budgets]);

    const fleetSummary = useMemo(() => deriveFleetState(ops.data?.fleet), [ops.data?.fleet]);
    const fleetFresh = !ops.isError && opsSnapshotFresh(ops.data?.as_of);
    const podsPipelinePaused = Boolean(
        fleetFresh &&
            ops.data?.fleet?.some((row) => row.member_key === 'pods_pipeline' && row.state === 'paused'),
    );

    return (
        <div className="space-y-5 sm:space-y-6">
            {/* Band 1: Streamlined Executive Header */}
            <OverviewHeader
                status={ops.data}
                isLoading={ops.isLoading}
                isError={ops.isError}
                isRefreshing={isRefreshing}
                onRefresh={handleRefreshAll}
                operatorContext={operatorContext}
            />

            {/* Band 2: Actionable Attention Triage */}
            <AttentionPreview
                snapshot={attention.data}
                isLoading={attention.isLoading}
                isError={attention.isError}
                isFetching={attention.isFetching}
                onRetry={() => attention.refetch()}
                severityCounts={ops.data?.attention_counts}
                maxItems={4}
            />

            {/* Band 3: Prominent Content Counting & Library Composition */}
            <ContentInventorySection
                total={contentStats.data?.total}
                byType={contentStats.data?.by_type}
                byTypeStatus={contentStats.data?.by_type_status}
                counts={statusCounts.data}
                daily={contentStats.data?.daily}
                sourcesTotal={sources.data?.total}
                topSource={contentStats.data?.top_sources?.[0]}
                loading={contentStats.isLoading}
                sourcesLoading={sources.isLoading}
                newsFeedScore={newsFeedScore}
                podsFeedScore={podsFeedScore}
                podsPipelinePaused={podsPipelinePaused}
            />

            {/* Band 4: Five System Health Pillars */}
            <section aria-labelledby="overview-system-heading" className="space-y-2.5">
                <h2 id="overview-system-heading" className="text-sm font-semibold tracking-tight">
                    System status
                </h2>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                    {/* 1. Microservices */}
                    <VerdictTile
                        href="/platform/system-health"
                        title="Services"
                        icon={HeartPulse}
                        iconClassName="text-emerald-600 dark:text-emerald-400"
                        loading={systemHealth.isLoading}
                        isError={systemHealth.isError}
                        verdict={systemHealth.data?.overall}
                        metric={serviceRollup ? `${serviceRollup.healthy}/${serviceRollup.total}` : undefined}
                        metricSub={
                            serviceRollup?.avgLatencyMs != null ? `${serviceRollup.avgLatencyMs}ms avg` : 'healthy'
                        }
                        visual={
                            serviceRollup && serviceRollup.total > 0 ? (
                                <div
                                    className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted"
                                    role="img"
                                    aria-label="Service health proportion"
                                >
                                    {serviceRollup.healthy > 0 ? (
                                        <div
                                            className="h-full bg-success"
                                            style={{ width: `${(serviceRollup.healthy / serviceRollup.total) * 100}%` }}
                                        />
                                    ) : null}
                                    {serviceRollup.degraded > 0 ? (
                                        <div
                                            className="h-full bg-warning"
                                            style={{ width: `${(serviceRollup.degraded / serviceRollup.total) * 100}%` }}
                                        />
                                    ) : null}
                                    {serviceRollup.unhealthy > 0 ? (
                                        <div
                                            className="h-full bg-destructive"
                                            style={{ width: `${(serviceRollup.unhealthy / serviceRollup.total) * 100}%` }}
                                        />
                                    ) : null}
                                </div>
                            ) : undefined
                        }
                        detail={servicesDetail}
                    />

                    {/* 2. Feed Integrity */}
                    <VerdictTile
                        href="/platform/feed-integrity"
                        title="Feed Integrity"
                        icon={ScanSearch}
                        iconClassName="text-gold"
                        loading={feedIntegrity.isLoading}
                        isError={feedIntegrity.isError}
                        verdict={feedIntegrity.data?.latest_run?.headline}
                        metric={worstFeedScore != null ? `${worstFeedScore}` : undefined}
                        metricSub={worstFeedScore != null ? '/100 min' : undefined}
                        trend={integrityTrend}
                        trendColor="hsl(var(--gold))"
                        detail={
                            feedIntegrity.data ? (
                                feedResults.length > 0 ? (
                                    <span className="inline-flex flex-wrap items-center gap-x-2">
                                        {feedResults.map((f) => (
                                            <span key={`${f.feed}:${f.variant}`} className="inline-flex items-center gap-1">
                                                <span
                                                    className={cn(
                                                        'font-medium capitalize',
                                                        f.feed === 'pods'
                                                            ? 'text-gold'
                                                            : f.feed === 'news'
                                                                ? 'text-news'
                                                                : 'text-foreground',
                                                    )}
                                                >
                                                    {f.feed}
                                                </span>
                                                <span className="tabular-nums">
                                                    {typeof f.consumer_score === 'number'
                                                        ? Math.round(f.consumer_score)
                                                        : label(f.consumer_verdict)}
                                                </span>
                                            </span>
                                        ))}
                                        {openEpisodes > 0 ? <span>· {openEpisodes} open</span> : null}
                                    </span>
                                ) : (
                                    'No runs yet'
                                )
                            ) : undefined
                        }
                    />

                    {/* 3. Real Experience */}
                    <VerdictTile
                        href="/platform/real-experience"
                        title="Real Experience"
                        icon={Gauge}
                        iconClassName="text-info"
                        loading={experience.isLoading}
                        isError={experience.isError}
                        verdict={worstRux}
                        metric={
                            experience.data
                                ? ruxSurfaces.length > 0
                                    ? `${ruxHealthyCount}/${ruxSurfaces.length}`
                                    : `${experience.data.open_incidents}`
                                : undefined
                        }
                        metricSub={
                            experience.data
                                ? ruxSurfaces.length > 0
                                    ? 'surfaces ok'
                                    : 'incidents'
                                : undefined
                        }
                        trend={ruxTrend}
                        trendColor="hsl(var(--info))"
                        detail={
                            experience.data
                                ? `${experience.data.open_incidents} open ${experience.data.open_incidents === 1 ? 'incident' : 'incidents'} · ${experience.data.telemetry_fresh ? 'fresh' : 'telemetry stale'}`
                                : undefined
                        }
                    />

                    {/* 4. AI Economics */}
                    <VerdictTile
                        href="/platform/economics"
                        title="AI Spend"
                        icon={CircleDollarSign}
                        iconClassName="text-amber-600 dark:text-amber-400"
                        loading={spend.isLoading}
                        isError={spend.isError}
                        verdict={spendState}
                        metric={spend.data ? `$${spendTotal.toFixed(2)}` : undefined}
                        metricSub="30d"
                        trend={spendTrend}
                        trendColor="hsl(var(--warning))"
                        visual={
                            primaryBudget ? (
                                <div className="h-1.5 overflow-hidden rounded-full bg-muted" title={`${primaryBudget.pct.toFixed(0)}% of $${primaryBudget.capUsd.toFixed(0)} ${primaryBudget.scope} cap`}>
                                    <div
                                        className={cn(
                                            'h-full rounded-full transition-all',
                                            primaryBudget.pct >= primaryBudget.hardPct
                                                ? 'bg-destructive'
                                                : primaryBudget.pct >= primaryBudget.warnPct
                                                    ? 'bg-warning'
                                                    : 'bg-success',
                                        )}
                                        style={{ width: `${Math.max(2, primaryBudget.pct)}%` }}
                                    />
                                </div>
                            ) : undefined
                        }
                        detail={
                            spend.data
                                ? primaryBudget
                                    ? `${primaryBudget.pct.toFixed(0)}% of $${primaryBudget.capUsd.toFixed(0)} cap`
                                    : avoidedTotal > 0
                                        ? `$${avoidedTotal.toFixed(2)} saved via cache`
                                        : `${(spend.data.totals?.events ?? 0).toLocaleString()} metered events`
                                : undefined
                        }
                    />

                    {/* 5. Autopilot Fleet */}
                    <VerdictTile
                        href="/platform/operations"
                        title="Autopilot Fleet"
                        icon={Bot}
                        iconClassName="text-primary"
                        loading={ops.isLoading}
                        isError={ops.isError}
                        verdict={fleetSummary.state}
                        metric={ops.data ? `${fleetSummary.active}/${fleetSummary.lanes}` : undefined}
                        metricSub={ops.data ? 'active' : undefined}
                        visual={
                            ops.data && fleetSummary.lanes > 0 ? (
                                <div
                                    className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted"
                                    role="img"
                                    aria-label="Autopilot fleet lane state distribution"
                                >
                                    {fleetSummary.active > 0 ? (
                                        <div
                                            className="h-full bg-success"
                                            style={{ width: `${(fleetSummary.active / fleetSummary.lanes) * 100}%` }}
                                            title={`Active: ${fleetSummary.active}`}
                                        />
                                    ) : null}
                                    {fleetSummary.paused > 0 ? (
                                        <div
                                            className="h-full bg-warning"
                                            style={{ width: `${(fleetSummary.paused / fleetSummary.lanes) * 100}%` }}
                                            title={`Paused: ${fleetSummary.paused}`}
                                        />
                                    ) : null}
                                    {fleetSummary.attention > 0 ? (
                                        <div
                                            className="h-full bg-amber-500"
                                            style={{ width: `${(fleetSummary.attention / fleetSummary.lanes) * 100}%` }}
                                            title={`Attention: ${fleetSummary.attention}`}
                                        />
                                    ) : null}
                                    {fleetSummary.stalled > 0 ? (
                                        <div
                                            className="h-full bg-destructive"
                                            style={{ width: `${(fleetSummary.stalled / fleetSummary.lanes) * 100}%` }}
                                            title={`Stalled/errored: ${fleetSummary.stalled}`}
                                        />
                                    ) : null}
                                </div>
                            ) : undefined
                        }
                        detail={
                            ops.data
                                ? `${fleetSummary.stalled} stalled · ${fleetSummary.paused} paused`
                                : undefined
                        }
                    />
                </div>
            </section>

            {/* Band 5: Velocity & Pipeline (2fr) + Storage, Top Sources & Engagement (1fr) */}
            <section
                aria-label="Content velocity, pipeline, and capacity"
                className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
            >
                <VelocityPipelinePanel
                    daily={contentStats.data?.daily}
                    rangeDays={rangeDays}
                    onRangeChange={setRangeDays}
                    dailyLoading={contentStats.isLoading}
                    counts={statusCounts.data}
                    countsLoading={statusCounts.isLoading}
                    freshness={contentStats.data?.freshness}
                    failureReasons={contentStats.data?.failure_reasons}
                />

                <ContentFlowPanel
                    counts={statusCounts.data}
                    countsLoading={statusCounts.isLoading}
                    sourcesTotal={sources.data?.total}
                    sourcesLoading={sources.isLoading}
                    storage={storage.data}
                    storageLoading={storage.isLoading}
                    daily={contentStats.data?.daily}
                    engagement={contentStats.data?.engagement}
                    topSources={contentStats.data?.top_sources}
                    contentStatsLoading={contentStats.isLoading}
                />
            </section>

            {/* Band 6: Unified Live Runtime Deck (Services, Autopilots, Queues) */}
            <OverviewInfrastructurePanel
                systemHealth={systemHealth.data}
                systemHealthLoading={systemHealth.isLoading}
                systemHealthError={systemHealth.isError}
                fleet={ops.data?.fleet}
                fleetLoading={ops.isLoading}
                fleetFresh={fleetFresh}
                showQueues={showQueues}
                aggregation={aggregation.data}
                aggregationLoading={aggregation.isLoading}
                aggregationError={aggregation.isError}
            />
        </div>
    );
}
