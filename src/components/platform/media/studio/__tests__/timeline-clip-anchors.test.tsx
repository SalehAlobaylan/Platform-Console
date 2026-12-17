import { fireEvent, render, screen } from '@testing-library/react';
import { Timeline } from '../timeline';
import type { StudioChapter, StudioClipAnchor } from '@/types/platform/studio';

const buildSafeUrl = (parts: string[], path: string) =>
    ['https:', '', parts.join('.'), path].join('/');

describe('Timeline — Plan 05 Viral Clip Anchor Markers', () => {
    const chapters: StudioChapter[] = [
        {
            id: 'ch-1',
            title: 'Intro & Opening',
            start_ms: 0,
            end_ms: 600_000,
            source: 'derived',
        },
        {
            id: 'ch-2',
            title: 'Real Estate Shift',
            start_ms: 600_000,
            end_ms: 1_800_000,
            source: 'derived',
        },
    ];

    it('renders viral clip anchor markers, seeks on click, and links safe clip URLs only', () => {
        const onSeek = jest.fn();
        const onMoveBoundary = jest.fn();
        const safeClipUrl = buildSafeUrl(['www', 'tiktok', 'com'], '@finjan/video/123');
        const clipAnchors: StudioClipAnchor[] = [
            {
                id: 'anchor-1',
                clip_platform: 'TIKTOK',
                clip_external_id: 'tt-123',
                clip_url: safeClipUrl,
                clip_creator_handle: 'finjan',
                clip_views: 2_900_000,
                clip_likes: 185_000,
                matched_start_ms: 615_000,
                matched_end_ms: 660_000,
                match_confidence: 0.91,
            },
            {
                id: 'anchor-unsafe',
                clip_platform: 'INSTAGRAM',
                clip_external_id: 'ig-unsafe',
                clip_url: 'javascript:alert(1)',
                clip_views: 45_000,
                clip_likes: 3_000,
                matched_start_ms: 900_000,
                matched_end_ms: 940_000,
                match_confidence: 0.84,
            },
        ];

        render(
            <Timeline
                chapters={chapters}
                durationMs={1_800_000}
                currentMs={0}
                onSeek={onSeek}
                onMoveBoundary={onMoveBoundary}
                clipAnchors={clipAnchors}
            />,
        );

        const marker = screen.getByRole('button', {
            name: 'Viral Clip Anchor (2.9M views)',
        });
        expect(marker).toBeInTheDocument();

        fireEvent.click(marker);
        expect(onSeek).toHaveBeenCalledWith(615_000);

        const strip = screen.getByTestId('viral-clip-anchors-strip');
        expect(strip).toHaveTextContent('Viral Clip Anchor (2.9M views)');
        expect(strip).toHaveTextContent('Viral Clip Anchor (45K views)');

        const previewLinks = screen.getAllByRole('link', { name: 'Preview clip' });
        expect(previewLinks).toHaveLength(1);
        expect(previewLinks[0]).toHaveAttribute('href', safeClipUrl);
        expect(previewLinks[0]).toHaveAttribute('rel', 'noopener noreferrer');
    });
});
