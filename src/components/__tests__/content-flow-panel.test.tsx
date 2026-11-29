import { render, screen } from '@testing-library/react';
import React from 'react';
import { ContentFlowPanel } from '@/components/platform/overview/content-flow-panel';
import type { StatusCounts } from '@/types/platform/pipeline';
import type { StorageHealth } from '@/types/platform/storage';

const counts: StatusCounts = { PENDING: 12, PROCESSING: 3, READY: 4200, FAILED: 7, ARCHIVED: 90 };

const storage = {
    state: 'watch',
    score: 80,
    summary: '',
    generated_at: '2026-07-13T00:00:00Z',
    proof: {
        utilization_pct: 63.4,
        used_bytes: 5_000_000_000,
        quota_bytes: 10_000_000_000,
        protected_count: 25,
        candidate_count: 14,
        cold_enabled: false,
    },
} as unknown as StorageHealth;

describe('ContentFlowPanel', () => {
    it('renders storage headroom, top sources leaderboard with links, and engagement metrics', () => {
        render(
            <ContentFlowPanel
                counts={counts}
                countsLoading={false}
                sourcesTotal={42}
                sourcesLoading={false}
                storage={storage}
                storageLoading={false}
                engagement={{ views: 12500, likes: 430, shares: 95 }}
                topSources={[
                    { source_name: 'Al Jazeera', count: 650, ready: 640, failed: 1 },
                    { source_name: 'Thmanyah Podcast', count: 210, ready: 205, failed: 0 },
                ]}
            />,
        );

        expect(screen.getByText('watch')).toBeInTheDocument();
        expect(screen.getByText('63%')).toBeInTheDocument();
        expect(screen.getByTestId('storage-utilization-bar')).toHaveStyle({ width: '63.4%' });
        expect(screen.getByText('25 protected')).toBeInTheDocument();
        expect(screen.getByText('14 reclaimable')).toBeInTheDocument();
        expect(screen.getByText('All 42')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Al Jazeera/i })).toHaveAttribute(
            'href',
            '/platform/content?source_name=Al%20Jazeera',
        );
        expect(screen.getByText('1 err')).toBeInTheDocument();
        expect(screen.getByText('98% ok')).toBeInTheDocument();
        expect(screen.getByText('12,500')).toBeInTheDocument();
    });

    it('shows graceful fallback when storage and top sources are missing', () => {
        render(
            <ContentFlowPanel
                counts={undefined}
                countsLoading={false}
                sourcesTotal={undefined}
                sourcesLoading={false}
                storage={undefined}
                storageLoading={false}
            />,
        );
        expect(screen.getByText('Storage telemetry unavailable.')).toBeInTheDocument();
        expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
        expect(screen.queryByTestId('storage-utilization-bar')).not.toBeInTheDocument();
    });
});
