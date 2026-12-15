import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PullingEnvironmentBar } from '@/components/platform/sources/pulling/pulling-environment-bar';
import { PullOriginBadge } from '@/components/platform/sources/pulling/pull-origin-badge';
import { deriveRedditSubreddit } from '@/components/platform/sources/wizard/types';
import {
    getSourcesPullingEnvironment,
    reconcileStalePullingBudget,
} from '@/lib/api/cms/pulling-environment';
import type { PullingEnvironmentResponse } from '@/types/platform/source';

jest.mock('@/lib/api/cms/pulling-environment', () => ({
    getSourcesPullingEnvironment: jest.fn(),
    reconcileStalePullingBudget: jest.fn(),
}));
jest.mock('@/components/ui/toast', () => ({ toast: jest.fn() }));

const sampleEnv: PullingEnvironmentResponse = {
    environment: 'local',
    tenant_id: 'default',
    monid_configured: true,
    scheduler_ready: true,
    checked_at: '2026-12-14T14:00:00Z',
    budget: {
        reserved_provider_calls: 60,
        max_provider_calls: 160,
        reserved_items: 150,
        max_items: 1000,
        reserved_bytes: 0,
        max_bytes: 500_000_000,
        reserved_workload: 3,
        max_workload: 32,
        active_count: 1,
        stale_count: 2,
        utilization_pct: 37.5,
        reservations: [
            {
                request_id: 'req-1',
                source_id: 'src-1',
                source_name: 'r/podcasts (Monid Live)',
                source_type: 'REDDIT',
                state: 'requested',
                reserved_provider_calls: 20,
                reserved_items: 50,
                requested_at: '2026-12-14T13:00:00Z',
                age_sec: 3600,
                stale: true,
                stale_reason: 'unstarted_over_15m',
            },
        ],
    },
    routes: [
        {
            source_type: 'RSS',
            label: 'RSS Feed',
            category: 'news',
            ready: true,
            primary_origin_code: 'native',
            primary_origin_label: 'Native RSS',
            fallback_chain: ['Native RSS'],
            tier1_free_enabled: false,
            tier2_paid_enabled: false,
            calls_24h: 0,
            ok_24h: 0,
            settled_cost_24h_usd: '0.000000000000',
        },
        {
            source_type: 'REDDIT',
            label: 'Reddit',
            category: 'news',
            ready: true,
            primary_origin_code: 'monid_t1_free',
            primary_origin_label: 'Monid T1 Free',
            fallback_chain: ['Monid T1 Free (sft)', 'Reddit OAuth API'],
            monid_capability: 'reddit.subreddit_posts',
            tier1_free_enabled: true,
            tier2_paid_enabled: false,
            calls_24h: 5,
            ok_24h: 5,
            settled_cost_24h_usd: '0.000000000000',
        },
        {
            source_type: 'YOUTUBE',
            label: 'YouTube',
            category: 'media',
            ready: true,
            primary_origin_code: 'native',
            primary_origin_label: 'Native yt-dlp + RSS',
            fallback_chain: ['Native yt-dlp + RSS', 'Monid T1 Free'],
            monid_capability: 'youtube.channel_videos',
            tier1_free_enabled: true,
            tier2_paid_enabled: false,
            calls_24h: 0,
            ok_24h: 0,
            settled_cost_24h_usd: '0.000000000000',
        },
    ],
};

function renderWithQuery(ui: React.ReactNode) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
    jest.clearAllMocks();
    (getSourcesPullingEnvironment as jest.Mock).mockResolvedValue(sampleEnv);
    (reconcileStalePullingBudget as jest.Mock).mockResolvedValue({
        settled_count: 2,
        released_provider_calls: 40,
        released_items: 100,
        budget: { ...sampleEnv.budget, stale_count: 0, reserved_provider_calls: 20 },
    });
});

describe('PullingEnvironmentBar', () => {
    it('renders Monid Mesh status, category-filtered routes, and triggers stale budget release', async () => {
        renderWithQuery(<PullingEnvironmentBar category="news" />);

        expect(await screen.findByText('Monid Mesh: Connected')).toBeInTheDocument();
        expect(screen.getByText('60 / 160 calls')).toBeInTheDocument();
        expect(screen.getByText('2 stale')).toBeInTheDocument();
        expect(screen.getByText('Reddit')).toBeInTheDocument();
        expect(screen.getByText('Monid T1 Free')).toBeInTheDocument();
        expect(screen.queryByText('YouTube')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Release stale budget/i }));
        await waitFor(() => expect(reconcileStalePullingBudget).toHaveBeenCalledTimes(1));
    });

    it('expands reservation details on Inspect click', async () => {
        renderWithQuery(<PullingEnvironmentBar category="all" />);
        await screen.findByText('Monid Mesh: Connected');
        fireEvent.click(screen.getByRole('button', { name: /Inspect/i }));
        expect(screen.getByText('r/podcasts (Monid Live)')).toBeInTheDocument();
        expect(screen.getByText(/unstarted_over_15m/i)).toBeInTheDocument();
    });
});

describe('PullOriginBadge & Reddit helpers', () => {
    it('renders per-source override label when pull_mode is set', () => {
        render(
            <PullOriginBadge
                sourceType="REDDIT"
                apiConfig={{ pull_mode: 'official' }}
                pullingEnv={sampleEnv}
            />
        );
        expect(screen.getByText('Override: Official API')).toBeInTheDocument();
    });

    it('derives clean subreddit slugs from URLs, r/ prefixes, and bare names', () => {
        expect(deriveRedditSubreddit('r/podcasts')).toBe('podcasts');
        expect(deriveRedditSubreddit('technology')).toBe('technology');
        expect(deriveRedditSubreddit('https://www.reddit.com/r/ArabicPodcasts/hot')).toBe(
            'ArabicPodcasts'
        );
        expect(deriveRedditSubreddit('')).toBeUndefined();
    });
});
