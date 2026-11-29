import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { OverviewHeader } from '@/components/platform/overview/overview-header';
import { ContentInventorySection } from '@/components/platform/overview/content-inventory-section';
import { VelocityPipelinePanel } from '@/components/platform/overview/velocity-pipeline-panel';
import { OverviewInfrastructurePanel } from '@/components/platform/overview/infrastructure-panel';
import {
    deriveContentInventory,
    deriveDomainSplit,
    derivePipelineSummary,
    derivePrimaryBudget,
    deriveServiceRollup,
    deriveVelocitySummary,
} from '@/components/platform/overview/overview-logic';
import type { OpsFleetStatus, OpsStatus } from '@/lib/api/cms/operations';
import type { AggregationSummary } from '@/types/platform/aggregation';
import type { SystemHealthSnapshot } from '@/types/platform/system-health';

jest.mock('@/components/operator/operator-launch-link', () => ({
    OperatorLaunchLink: ({ children }: { children?: React.ReactNode }) => (
        <a href="/platform/operator">{children ?? 'Ask Operator'}</a>
    ),
}));

jest.mock('recharts', () => ({
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="chart-container">{children}</div>,
    AreaChart: ({ children }: { children: React.ReactNode }) => <svg data-testid="area-chart">{children}</svg>,
    Area: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    XAxis: () => null,
    YAxis: () => null,
}));

describe('Overview redesign logic helpers', () => {
    it('computes domain split across News and Pods types', () => {
        const split = deriveDomainSplit(
            { NEWS: 100, ARTICLE: 20, VIDEO: 45, PODCAST: 15 },
            { NEWS: { READY: 90, FAILED: 5 }, VIDEO: { READY: 40, FAILED: 2 }, PODCAST: { READY: 15, FAILED: 0 } },
        );
        expect(split).toEqual({
            newsTotal: 120,
            newsReady: 90,
            newsFailed: 5,
            podsTotal: 60,
            podsReady: 55,
            podsFailed: 2,
            videoTotal: 45,
            podcastTotal: 15,
            combinedTotal: 180,
        });
    });

    it('derives per-format content inventory shares and average items per source', () => {
        const inv = deriveContentInventory(
            4000,
            { NEWS: 2600, ARTICLE: 200, VIDEO: 800, PODCAST: 400 },
            {
                NEWS: { READY: 2500, PENDING: 20, FAILED: 5 },
                VIDEO: { READY: 760, PROCESSING: 10, FAILED: 2 },
                PODCAST: { READY: 390, FAILED: 1 },
            },
            40,
        );
        expect(inv?.total).toBe(4000);
        expect(inv?.avgPerSource).toBe(100);
        expect(inv?.podsTotal).toBe(1200);
        expect(inv?.news).toMatchObject({ total: 2800, ready: 2500, inFlight: 20, failed: 5, sharePct: 70 });
        expect(inv?.video).toMatchObject({ total: 800, ready: 760, inFlight: 10, failed: 2, sharePct: 20 });
        expect(inv?.podcast).toMatchObject({ total: 400, ready: 390, failed: 1, sharePct: 10 });
    });

    it('computes pipeline summary and ready rate', () => {
        const summary = derivePipelineSummary({ PENDING: 10, PROCESSING: 5, READY: 80, FAILED: 5, ARCHIVED: 20 });
        expect(summary).toMatchObject({ total: 120, ready: 80, inFlight: 15, failed: 5, archived: 20 });
        expect(summary?.readyPct).toBeCloseTo(80);
    });

    it('computes velocity summary and 7-day momentum', () => {
        const daily = Array.from({ length: 14 }, (_, i) => ({
            day: `2026-11-${String(i + 1).padStart(2, '0')}`,
            count: i >= 7 ? 20 : 10,
            failed: i === 13 ? 7 : 0,
        }));
        const velocity = deriveVelocitySummary(daily);
        expect(velocity.total).toBe(210);
        expect(velocity.failed).toBe(7);
        expect(velocity.last7).toBe(140);
        expect(velocity.prior7).toBe(70);
        expect(velocity.dailyAvg).toBe(15);
    });

    it('rolls up service health and average latency', () => {
        const rollup = deriveServiceRollup([
            { name: 'cms', displayName: 'CMS', endpointUrl: '', status: 'healthy', latencyMs: 20, httpStatus: 200, deps: [] },
            { name: 'iam', displayName: 'IAM', endpointUrl: '', status: 'degraded', latencyMs: 60, httpStatus: 200, deps: [] },
        ]);
        expect(rollup).toEqual({ total: 2, healthy: 1, degraded: 1, unhealthy: 0, unknown: 0, avgLatencyMs: 40 });
    });

    it('selects platform budget first when deriving budget utilization', () => {
        const utilization = derivePrimaryBudget([
            { id: 1, scope: 'stt', cap_usd: 50, warn_pct: 80, hard_pct: 100, spend_usd: 45, reserved_usd: 0 },
            { id: 2, scope: 'platform', cap_usd: 200, warn_pct: 80, hard_pct: 100, spend_usd: 50, reserved_usd: 0 },
        ]);
        expect(utilization).toMatchObject({ scope: 'platform', pct: 25, capUsd: 200 });
    });
});

describe('ContentInventorySection', () => {
    it('renders prominent Total, News, Video, Podcast, and Sources counts with library split and pause warning', () => {
        render(
            <ContentInventorySection
                total={4200}
                byType={{ NEWS: 3000, VIDEO: 800, PODCAST: 400 }}
                byTypeStatus={{
                    NEWS: { READY: 2900, PENDING: 10, FAILED: 2 },
                    VIDEO: { READY: 780, PROCESSING: 5, FAILED: 1 },
                    PODCAST: { READY: 395, FAILED: 0 },
                }}
                counts={{ READY: 4075, PROCESSING: 5, PENDING: 10, FAILED: 3, ARCHIVED: 107 }}
                daily={[
                    { day: '2026-11-18', count: 40, failed: 0 },
                    { day: '2026-11-19', count: 60, failed: 1 },
                ]}
                sourcesTotal={42}
                topSource={{ source_name: 'Al Jazeera', count: 650, ready: 645, failed: 1 }}
                loading={false}
                sourcesLoading={false}
                newsFeedScore={96}
                podsFeedScore={91}
                podsPipelinePaused
            />,
        );

        expect(screen.getByTestId('content-count-Total Content')).toHaveTextContent('4,200');
        expect(screen.getByTestId('content-count-News')).toHaveTextContent('3,000');
        expect(screen.getByTestId('content-count-Video')).toHaveTextContent('800');
        expect(screen.getByTestId('content-count-Podcast')).toHaveTextContent('400');
        expect(screen.getByTestId('content-count-Sources')).toHaveTextContent('42');
        expect(screen.getByText('~100/src')).toBeInTheDocument();
        expect(screen.getByText(/Al Jazeera/)).toBeInTheDocument();
        expect(screen.getByTestId('inventory-bar-news')).toBeInTheDocument();
        expect(screen.getByTestId('inventory-bar-video')).toBeInTheDocument();
        expect(screen.getByTestId('inventory-bar-podcast')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Pods pipeline paused/i })).toHaveAttribute(
            'href',
            '/platform/media/sources#pods-pipeline',
        );
    });
});

describe('OverviewHeader', () => {
    const freshStatus: OpsStatus = {
        as_of: new Date().toISOString(),
        headline: 'all_clear',
        summary: 'All systems nominal.',
        fleet: [],
        attention_counts: {},
        adapter_errors: [],
    };

    it('renders concise executive status and triggers refresh callback', async () => {
        const onRefresh = jest.fn();

        render(
            <OverviewHeader
                status={freshStatus}
                isLoading={false}
                onRefresh={onRefresh}
            />,
        );

        expect(screen.getByText('Platform Overview')).toBeInTheDocument();
        expect(screen.getByText('Live')).toBeInTheDocument();
        expect(screen.getByText('all clear')).toBeInTheDocument();
        expect(screen.getByText('All systems nominal.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Operations/i })).toHaveAttribute('href', '/platform/operations');

        await userEvent.click(screen.getByRole('button', { name: 'Refresh overview status' }));
        expect(onRefresh).toHaveBeenCalled();
    });
});

describe('VelocityPipelinePanel', () => {
    it('renders velocity stats, ready rate, range controls, chart, stages, and top failure reasons', async () => {
        const onRangeChange = jest.fn();
        render(
            <VelocityPipelinePanel
                daily={[
                    { day: '2026-11-20', count: 50, failed: 2 },
                    { day: '2026-11-21', count: 70, failed: 3 },
                ]}
                rangeDays={30}
                onRangeChange={onRangeChange}
                dailyLoading={false}
                counts={{ READY: 4200, PROCESSING: 4, PENDING: 12, FAILED: 7, ARCHIVED: 90 }}
                countsLoading={false}
                freshness={{ oldest_unprocessed: new Date().toISOString(), stuck_count: 2, stuck_threshold_hours: 24 }}
                failureReasons={[
                    { reason: 'timeout_fetch', count: 5 },
                    { reason: 'media_decode_error', count: 2 },
                ]}
            />,
        );

        expect(screen.getByTestId('area-chart')).toBeInTheDocument();
        expect(screen.getByText('4,200')).toBeInTheDocument();
        expect(screen.getByText('99.5%')).toBeInTheDocument();
        expect(screen.getByText('timeout_fetch')).toBeInTheDocument();
        expect(screen.getByText('media_decode_error')).toBeInTheDocument();
        expect(screen.getByText(/stuck > 24h/)).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: '7d' }));
        expect(onRangeChange).toHaveBeenCalledWith(7);
    });
});

describe('OverviewInfrastructurePanel', () => {
    const health: SystemHealthSnapshot = {
        timestamp: new Date().toISOString(),
        durationMs: 145,
        overall: 'degraded',
        services: [
            { name: 'cms', displayName: 'CMS', endpointUrl: '', status: 'healthy', latencyMs: 18, httpStatus: 200, deps: [] },
            { name: 'media', displayName: 'Media', endpointUrl: '', status: 'degraded', latencyMs: 92, httpStatus: 200, deps: [{ name: 'worker', status: 'degraded' }] },
        ],
        envAudit: [],
        issues: [{ severity: 'warning', service: 'media', message: 'Media worker queue backlog elevated' }],
    };

    const fleet: OpsFleetStatus[] = [
        {
            member_key: 'feed_integrity',
            member_label: 'Feed Integrity',
            family: 'platform',
            kind: 'autopilot',
            lane_key: 'default',
            lane_label: 'Checks',
            state: 'stalled',
            enabled: true,
            pausable: true,
            liveness: 'stale',
            cockpit_path: '/platform/feed-integrity',
            open_attention_count: 2,
        },
        {
            member_key: 'news_circulation',
            member_label: 'News Circulation',
            family: 'news',
            kind: 'autopilot',
            lane_key: 'default',
            lane_label: 'Circulation',
            state: 'idle',
            enabled: true,
            pausable: true,
            liveness: 'ok',
            cockpit_path: '/platform/news/circulation',
        },
    ];

    const aggregation: AggregationSummary = {
        health: { status: 'healthy', timestamp: new Date().toISOString() },
        totalProcessed: 1240,
        waitingJobs: 4,
        activeWorkers: 2,
        totalFailed: 1,
        queues: [
            { queue: 'media-jobs', waiting: 4, active: 2, completed: 1240, failed: 1, delayed: 0 },
        ],
    };

    it('switches across Services, Autopilots, and Queues tabs cleanly', async () => {
        render(
            <OverviewInfrastructurePanel
                systemHealth={health}
                systemHealthLoading={false}
                fleet={fleet}
                fleetLoading={false}
                fleetFresh
                showQueues
                aggregation={aggregation}
            />,
        );

        expect(screen.getByText('CMS')).toBeInTheDocument();
        expect(screen.getByText('Media worker queue backlog elevated')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('tab', { name: /Autopilots/i }));
        expect(screen.getByText(/Feed Integrity/)).toBeInTheDocument();
        expect(screen.getByText(/News Circulation/)).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /Attention \/ paused/i }));
        expect(screen.getByText(/Feed Integrity/)).toBeInTheDocument();
        expect(screen.queryByText(/News Circulation/)).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('tab', { name: /Queues/i }));
        expect(screen.getByText('1,240')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Workers & manual triggers/i })).toHaveAttribute(
            'href',
            '/platform/system-health?tab=processing',
        );
    });
});
