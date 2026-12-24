'use client';

import { useState } from 'react';
import { Layers, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    useSeriesBuffers,
    useShortFormPolicy,
    useUpdateShortFormPolicy,
} from '@/hooks/use-short-form-policy';
import type { SeriesBufferState } from '@/lib/api/cms/short-form';

const STATE_OPTIONS: Array<{ value: SeriesBufferState | ''; label: string }> = [
    { value: '', label: 'All' },
    { value: 'collecting', label: 'Collecting' },
    { value: 'ready_to_stitch', label: 'Ready' },
    { value: 'stitching', label: 'Stitching' },
    { value: 'published', label: 'Published' },
    { value: 'expired_insufficient', label: 'Expired' },
    { value: 'failed', label: 'Failed' },
];

function formatDuration(sec: number): string {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

function stateBadgeVariant(
    state: SeriesBufferState,
): 'success' | 'secondary' | 'destructive' | 'outline' {
    switch (state) {
        case 'published':
            return 'success';
        case 'failed':
            return 'destructive';
        case 'ready_to_stitch':
        case 'stitching':
            return 'outline';
        default:
            return 'secondary';
    }
}

export function SeriesStitchingCard({ buffersOnly = false }: { buffersOnly?: boolean } = {}) {
    const { data: policy, isLoading } = useShortFormPolicy();
    const update = useUpdateShortFormPolicy();
    const [stateFilter, setStateFilter] = useState<SeriesBufferState | ''>('');

    const buffersQuery = useSeriesBuffers({
        state: stateFilter,
        limit: 10,
    });

    if (!buffersOnly && (isLoading || !policy)) {
        return null;
    }

    const buffers = buffersQuery.data?.data ?? [];

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-muted-foreground" />
                        <CardTitle className="text-base">
                            Series Stitching &amp; Multi-Voice Briefings (V2 Pods)
                        </CardTitle>
                    </div>
                    <div className="flex items-center gap-2">
                        {policy && (
                            <Badge
                                variant={
                                    policy.enable_series_stitching || policy.enable_multi_voice_briefings
                                        ? 'success'
                                        : 'secondary'
                                }
                            >
                                {policy.enable_series_stitching || policy.enable_multi_voice_briefings
                                    ? 'Opt-In Active'
                                    : 'Off (Default)'}
                            </Badge>
                        )}
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => buffersQuery.refetch()}
                            disabled={buffersQuery.isFetching}
                            aria-label="Refresh series buffers"
                        >
                            <RefreshCw
                                className={`h-3.5 w-3.5 ${buffersQuery.isFetching ? 'animate-spin' : ''}`}
                            />
                        </Button>
                    </div>
                </div>
                <CardDescription>
                    {buffersOnly
                        ? 'Live sequential Part 1..N creator buffers and multi-voice briefings awaiting or finishing Pods stitching.'
                        : 'Stitches coherent sequential Part 1..N creator posts (270s–2400s, Qwen3 cohesion ≥ threshold) or multi-voice story takes into audio-first Pods episodes.'}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
                {!buffersOnly && policy && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                        <span className="text-xs font-medium">Same-creator series stitching</span>
                        <Switch
                            checked={policy.enable_series_stitching}
                            disabled={update.isPending}
                            aria-label="Enable same-creator series stitching"
                            onCheckedChange={(enable_series_stitching) =>
                                update.mutate({ enable_series_stitching })
                            }
                        />
                    </label>
                    <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                        <span className="text-xs font-medium">Multi-voice story briefings</span>
                        <Switch
                            checked={policy.enable_multi_voice_briefings}
                            disabled={update.isPending}
                            aria-label="Enable multi-voice story briefings"
                            onCheckedChange={(enable_multi_voice_briefings) =>
                                update.mutate({ enable_multi_voice_briefings })
                            }
                        />
                    </label>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-series-window" className="text-xs">
                            Buffer window (hours, 1–168)
                        </Label>
                        <Input
                            id="sf-series-window"
                            type="number"
                            min={1}
                            max={168}
                            defaultValue={policy.series_buffer_window_hours}
                            onBlur={(e) => {
                                const val = Math.min(
                                    168,
                                    Math.max(1, Math.floor(Number(e.target.value) || 48)),
                                );
                                if (val !== policy.series_buffer_window_hours) {
                                    update.mutate({ series_buffer_window_hours: val });
                                }
                            }}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-series-cohesion" className="text-xs">
                            Min cohesion (0.50–0.95)
                        </Label>
                        <Input
                            id="sf-series-cohesion"
                            type="number"
                            step="0.01"
                            min={0.5}
                            max={0.95}
                            defaultValue={policy.min_series_cohesion}
                            onBlur={(e) => {
                                const raw = Number(e.target.value);
                                const val = Number.isFinite(raw)
                                    ? Math.min(0.95, Math.max(0.5, raw))
                                    : 0.75;
                                if (val !== policy.min_series_cohesion) {
                                    update.mutate({ min_series_cohesion: val });
                                }
                            }}
                        />
                    </div>
                </div>
                )}

                {/* Series buffer status panel */}
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-medium text-muted-foreground">
                            Series Buffers ({buffersQuery.data?.total ?? 0})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                            {STATE_OPTIONS.map((opt) => (
                                <Button
                                    key={opt.value || 'all'}
                                    type="button"
                                    size="sm"
                                    variant={stateFilter === opt.value ? 'default' : 'outline'}
                                    className="h-7 px-2.5 text-xs"
                                    onClick={() => setStateFilter(opt.value)}
                                >
                                    {opt.label}
                                </Button>
                            ))}
                        </div>
                    </div>

                    {buffers.length === 0 ? (
                        <div className="rounded-md border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                            No series buffers found for this filter.
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-md border">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 text-muted-foreground">
                                    <tr>
                                        <th className="px-3 py-2 font-medium">Series / Creator</th>
                                        <th className="px-3 py-2 font-medium">Mode</th>
                                        <th className="px-3 py-2 font-medium">Parts</th>
                                        <th className="px-3 py-2 font-medium">Duration</th>
                                        <th className="px-3 py-2 font-medium">Cohesion</th>
                                        <th className="px-3 py-2 font-medium">State</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {buffers.map((buf) => (
                                        <tr key={buf.id}>
                                            <td className="px-3 py-2">
                                                <div className="font-medium">{buf.series_key}</div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {buf.creator_handle
                                                        ? `@${buf.creator_handle}`
                                                        : buf.platform}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2">
                                                {buf.mode === 'multi_voice_briefing'
                                                    ? 'Multi-Voice'
                                                    : buf.mode === 'creator_digest'
                                                      ? 'Creator Digest'
                                                      : 'Stitched Series'}
                                            </td>
                                            <td className="px-3 py-2">
                                                {buf.parts?.length ?? 0}
                                                {buf.declared_total_parts
                                                    ? ` / ${buf.declared_total_parts}`
                                                    : ''}
                                            </td>
                                            <td className="px-3 py-2">
                                                {formatDuration(buf.total_duration_sec)}
                                            </td>
                                            <td className="px-3 py-2">
                                                {typeof buf.min_pairwise_cohesion === 'number'
                                                    ? buf.min_pairwise_cohesion.toFixed(2)
                                                    : '—'}
                                            </td>
                                            <td className="px-3 py-2">
                                                <Badge variant={stateBadgeVariant(buf.state)}>
                                                    {buf.state}
                                                </Badge>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
