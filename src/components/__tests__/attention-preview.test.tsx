import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { AttentionPreview } from '@/components/platform/overview/attention-preview';
import type { OpsAttentionItem, OpsAttentionPage } from '@/lib/api/cms/operations';

const item = (overrides: Partial<OpsAttentionItem>): OpsAttentionItem =>
    ({
        key: 'k1',
        fingerprint: 'k1',
        system: 'feed-integrity',
        kind: 'episode',
        severity: 'major',
        title: 'Pods serving duplicate items',
        detail: 'edge_pods_dup confirmed twice',
        count: 1,
        first_seen: new Date(Date.now() - 30 * 60_000).toISOString(),
        href: '/platform/feed-integrity',
        snoozed: false,
        ...overrides,
    }) as OpsAttentionItem;

const snapshot = (items: OpsAttentionItem[], total = items.length): OpsAttentionPage => ({
    items,
    total,
    as_of: new Date().toISOString(),
    complete: true,
    adapter_errors: [],
    offset: 0,
    limit: 6,
    has_more: total > items.length,
});

describe('AttentionPreview', () => {
    it('filters out snoozed items, shows owner total, and previews top unsnoozed issues with details', () => {
        const issues = [
            item({ key: 'k1', snoozed: true, title: 'Snoozed issue' }),
            item({ key: 'k2', severity: 'critical', title: 'Pods serving duplicate items', detail: 'edge_pods_dup confirmed twice', count: 3 }),
            item({ key: 'k3', severity: 'major', title: 'News snapshot lagging', detail: 'Snapshot age exceeded SLA', system: 'news-circulation', href: '/platform/news/circulation' }),
        ];
        render(<AttentionPreview snapshot={snapshot(issues, 26)} isLoading={false} isError={false} onRetry={jest.fn()} />);

        expect(screen.getByText('26 open')).toBeInTheDocument();
        expect(screen.getByText('1 critical')).toBeInTheDocument();
        expect(screen.getByText('1 major')).toBeInTheDocument();
        expect(screen.queryByText('Snoozed issue')).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Pods serving duplicate items' })).toHaveAttribute('href', '/platform/feed-integrity');
        expect(screen.getByRole('link', { name: 'News snapshot lagging' })).toHaveAttribute('href', '/platform/news/circulation');
        expect(screen.getByText('edge_pods_dup confirmed twice')).toBeInTheDocument();
        expect(screen.getByText('×3')).toBeInTheDocument();
        expect(screen.getByText('Showing top 2 of 26 open items')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Open inbox' })).toHaveAttribute('href', '/platform/operations#ops-attention');
    });

    it('supports inline severity filtering when multiple severities are present', async () => {
        const issues = [
            item({ key: 'k1', severity: 'critical', title: 'Critical failure' }),
            item({ key: 'k2', severity: 'major', title: 'Major warning' }),
        ];
        render(<AttentionPreview snapshot={snapshot(issues, 2)} isLoading={false} isError={false} onRetry={jest.fn()} />);

        await userEvent.click(screen.getByRole('button', { name: 'critical' }));
        expect(screen.getByText('Critical failure')).toBeInTheDocument();
        expect(screen.queryByText('Major warning')).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'all' }));
        expect(screen.getByText('Major warning')).toBeInTheDocument();
    });

    it('shows the calm all-clear state when zero open issues', () => {
        render(<AttentionPreview snapshot={snapshot([])} isLoading={false} isError={false} onRetry={jest.fn()} />);
        expect(screen.getByText('Nothing needs attention right now.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Open inbox' })).toBeInTheDocument();
    });

    it('shows the error state with a working retry', async () => {
        const onRetry = jest.fn();
        render(<AttentionPreview isLoading={false} isError onRetry={onRetry} />);
        expect(screen.getByText('Attention inbox unavailable')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
        expect(onRetry).toHaveBeenCalled();
    });

    it('keeps stale results and withholds all-clear for partial empty evidence', () => {
        const props = { isLoading: false, isError: false, onRetry: jest.fn() };
        const { rerender } = render(<AttentionPreview {...props} snapshot={snapshot([item({})], 26)} isError />);
        expect(screen.getByRole('link', { name: 'Pods serving duplicate items' })).toBeInTheDocument();
        expect(screen.getByText(/Stale attention snapshot/)).toBeInTheDocument();
        expect(screen.queryByText('26 open')).not.toBeInTheDocument();

        rerender(<AttentionPreview {...props} snapshot={{ ...snapshot([]), complete: false }} />);
        expect(screen.getByText('Some systems did not report')).toBeInTheDocument();
        expect(screen.queryByText('Nothing needs attention right now.')).not.toBeInTheDocument();
    });

    it('shows a compact loading state', () => {
        render(<AttentionPreview isLoading isError={false} onRetry={jest.fn()} />);
        expect(screen.getByText('Checking attention…')).toBeInTheDocument();
        expect(screen.queryByText('Nothing needs attention right now.')).not.toBeInTheDocument();
    });
});
