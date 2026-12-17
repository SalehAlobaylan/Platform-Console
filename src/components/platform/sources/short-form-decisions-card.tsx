'use client';

import { useState } from 'react';
import { Filter, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useShortFormDecisions } from '@/hooks/use-short-form-policy';
import type { ShortFormRouteClass } from '@/lib/api/cms/short-form';

const ROUTE_OPTIONS: Array<{ value: ShortFormRouteClass | ''; label: string }> = [
    { value: '', label: 'All' },
    { value: 'spoken_news_dispatch', label: 'Dispatch' },
    { value: 'carousel_explainer', label: 'Carousel' },
    { value: 'long_spoken_pod', label: 'Direct Pod' },
    { value: 'podcast_clip_pointer', label: 'Clip Hook' },
    { value: 'multi_part_series', label: 'Series' },
    { value: 'visual_noise_drop', label: 'Dropped' },
];

const PLATFORM_OPTIONS: Array<{ value: 'TIKTOK' | 'INSTAGRAM' | ''; label: string }> = [
    { value: '', label: 'All Platforms' },
    { value: 'TIKTOK', label: 'TikTok' },
    { value: 'INSTAGRAM', label: 'Instagram' },
];

function routeBadgeVariant(
    route: ShortFormRouteClass,
): 'success' | 'secondary' | 'destructive' | 'outline' {
    switch (route) {
        case 'spoken_news_dispatch':
        case 'carousel_explainer':
        case 'long_spoken_pod':
            return 'success';
        case 'visual_noise_drop':
            return 'destructive';
        case 'multi_part_series':
        case 'podcast_clip_pointer':
            return 'outline';
        default:
            return 'secondary';
    }
}

function formatRouteLabel(route: ShortFormRouteClass): string {
    switch (route) {
        case 'spoken_news_dispatch':
            return 'Dispatch';
        case 'carousel_explainer':
            return 'Carousel';
        case 'long_spoken_pod':
            return 'Direct Pod';
        case 'podcast_clip_pointer':
            return 'Clip Hook';
        case 'multi_part_series':
            return 'Series Buffer';
        case 'visual_noise_drop':
            return 'Dropped (Noise)';
        default:
            return route;
    }
}

export function ShortFormDecisionsCard() {
    const [routeFilter, setRouteFilter] = useState<ShortFormRouteClass | ''>('');
    const [platformFilter, setPlatformFilter] = useState<'TIKTOK' | 'INSTAGRAM' | ''>('');

    const decisionsQuery = useShortFormDecisions({
        route_class: routeFilter,
        platform: platformFilter,
        limit: 15,
    });

    const decisions = decisionsQuery.data?.data ?? [];
    const total = decisionsQuery.data?.total ?? 0;

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <Filter className="h-4 w-4 text-muted-foreground" />
                        <CardTitle className="text-base">
                            Short-Form Intake Decisions Audit
                        </CardTitle>
                    </div>
                    <div className="flex items-center gap-2">
                        <Badge variant="secondary">{total} logged</Badge>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => decisionsQuery.refetch()}
                            disabled={decisionsQuery.isFetching}
                            aria-label="Refresh short-form intake decisions"
                        >
                            <RefreshCw
                                className={`h-3.5 w-3.5 ${decisionsQuery.isFetching ? 'animate-spin' : ''}`}
                            />
                        </Button>
                    </div>
                </div>
                <CardDescription>
                    Inspect why TikTok and Instagram posts were routed to News/Pods or dropped
                    zero-byte by System-One and OCR gates.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                        {ROUTE_OPTIONS.map((opt) => (
                            <Button
                                key={opt.value || 'all'}
                                type="button"
                                size="sm"
                                variant={routeFilter === opt.value ? 'default' : 'outline'}
                                className="h-7 px-2.5 text-xs"
                                onClick={() => setRouteFilter(opt.value)}
                            >
                                {opt.label}
                            </Button>
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {PLATFORM_OPTIONS.map((opt) => (
                            <Button
                                key={opt.value || 'all-platforms'}
                                type="button"
                                size="sm"
                                variant={platformFilter === opt.value ? 'default' : 'outline'}
                                className="h-7 px-2.5 text-xs"
                                onClick={() => setPlatformFilter(opt.value)}
                            >
                                {opt.label}
                            </Button>
                        ))}
                    </div>
                </div>

                {decisions.length === 0 ? (
                    <div className="rounded-md border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                        {decisionsQuery.isLoading
                            ? 'Loading intake decisions...'
                            : 'No intake decisions logged for this filter.'}
                    </div>
                ) : (
                    <div className="overflow-x-auto rounded-md border">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b bg-muted/40 text-muted-foreground">
                                <tr>
                                    <th className="px-3 py-2 font-medium">Post / Platform</th>
                                    <th className="px-3 py-2 font-medium">Route Decision</th>
                                    <th className="px-3 py-2 font-medium">Gate</th>
                                    <th className="px-3 py-2 font-medium">Confidence</th>
                                    <th className="px-3 py-2 font-medium">Media</th>
                                    <th className="px-3 py-2 font-medium">Logged At</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {decisions.map((row) => (
                                    <tr key={row.id}>
                                        <td className="px-3 py-2">
                                            <div className="font-mono text-[11px] font-medium">
                                                {row.external_id}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground">
                                                {row.platform}
                                            </div>
                                        </td>
                                        <td className="px-3 py-2">
                                            <Badge variant={routeBadgeVariant(row.route_class)}>
                                                {formatRouteLabel(row.route_class)}
                                            </Badge>
                                        </td>
                                        <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                                            {row.decided_by}
                                        </td>
                                        <td className="px-3 py-2">
                                            {typeof row.confidence === 'number'
                                                ? row.confidence.toFixed(2)
                                                : '—'}
                                        </td>
                                        <td className="px-3 py-2">
                                            <Badge variant={row.downloaded_media ? 'outline' : 'secondary'}>
                                                {row.downloaded_media ? 'S3 Stored' : 'Zero-Byte'}
                                            </Badge>
                                        </td>
                                        <td className="px-3 py-2 text-[11px] text-muted-foreground">
                                            {new Date(row.created_at).toLocaleString()}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
