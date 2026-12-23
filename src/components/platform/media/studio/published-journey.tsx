'use client';

import { useState } from 'react';
import Link from '@/lib/console-link';
import { usePathname, useRouter, useSearchParams } from '@/lib/navigation';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, CheckCircle2, Clock3, ExternalLink, Loader2, Play, Square } from 'lucide-react';
import { toast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cmsClient } from '@/lib/api/client';
import { fetchPublishedJourney, journeyKeys, type PublishedUnit } from '@/lib/api/cms/media-journey';
import { cn } from '@/lib/utils';
import { useJourneyLocale } from './media-journey';
import type { AtomizationFilters } from '@/types/platform/media-atomization';

function formatClockSec(seconds?: number | null): string {
    if (seconds == null || !Number.isFinite(seconds)) return '—';
    const total = Math.max(0, Math.round(seconds));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = String(total % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function matchesDurationBucket(item: PublishedUnit, bucket?: string): boolean {
    if (!bucket || bucket === 'all') return true;
    const itemBucket = (item as PublishedUnit & { duration_bucket?: string }).duration_bucket;
    if (itemBucket) return itemBucket === bucket;
    const sec = item.duration_sec ?? 0;
    switch (bucket) {
        case 'short':
        case 'lt_5m':
        case 'under_5m':
            return sec < 300;
        case 'medium':
        case '5m_15m':
        case '5_15m':
            return sec >= 300 && sec < 900;
        case 'long':
        case '15m_40m':
        case '15_40m':
            return sec >= 900 && sec < 2400;
        case 'extra_long':
        case 'gt_40m':
        case 'over_40m':
            return sec >= 2400;
        default:
            return true;
    }
}

function pathLabel(path?: string | null): string {
    if (path === 'atomized') return 'Chapter';
    if (path === 'direct_transcript') return 'Direct + STT';
    if (path === 'direct_no_transcript') return 'Direct';
    return path ? path.replace(/_/g, ' ') : 'Published';
}

function Playback({ item }: { item: PublishedUnit }) {
    const [fallback, setFallback] = useState(false);
    const src = fallback ? item.fallback_playback_url : item.playback_url;
    if (!src) return <p className="text-xs text-muted-foreground">Playback unavailable</p>;
    const props = { src, controls: true, preload: 'none' as const, onError: () => setFallback(true), className: 'w-full max-h-80 rounded-lg border border-border/60 bg-black/40' };
    return item.has_video === false || item.playback_type === 'audio' ? <audio {...props} /> : <video {...props} playsInline />;
}

const PATH_FILTERS = [
    ['all', 'All', 'الكل'],
    ['atomized', 'Chapters', 'فصول'],
    ['direct_transcript', 'Direct + STT', 'مباشر مع نص'],
    ['direct_no_transcript', 'Direct', 'مباشر دون نص'],
] as const;

export function PublishedJourney({ filters }: { filters: AtomizationFilters }) {
    const locale = useJourneyLocale();
    const ar = locale === 'ar';
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const client = useQueryClient();
    const path = params.get('path') ?? 'all';
    const setPath = (value: string) => {
        const next = new URLSearchParams(params.toString());
        if (value === 'all') next.delete('path');
        else next.set('path', value);
        router.push(`${pathname}?${next}`, { scroll: false });
    };
    const [preview, setPreview] = useState<string>();
    const [archivingId, setArchivingId] = useState<string | null>(null);

    const archiveMutation = useMutation({
        mutationFn: async (unit: PublishedUnit) => {
            setArchivingId(unit.id);
            await cmsClient.post('/admin/content/bulk-status', { ids: [unit.id], to_status: 'ARCHIVED' });
            return unit;
        },
        onSuccess: (unit) => {
            toast({ title: ar ? `تمت أرشفة "${unit.title}".` : `Archived "${unit.title}".`, variant: 'success' });
        },
        onError: (err: Error) => {
            toast({ title: ar ? 'تعذّرت الأرشفة.' : 'Failed to archive unit.', description: err.message, variant: 'destructive' });
        },
        onSettled: () => {
            setArchivingId(null);
            void client.invalidateQueries({ queryKey: journeyKeys.all });
            void client.invalidateQueries({ queryKey: ['media-atomization'] });
            void client.invalidateQueries({ queryKey: ['content'] });
        },
    });

    const query = useInfiniteQuery({
        queryKey: ['media-journey', 'published', filters.source, filters.q, filters.bucket, path],
        queryFn: ({ pageParam }) => fetchPublishedJourney(filters, path, pageParam),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (page) => page.next_cursor || undefined,
        refetchInterval: 60_000,
        refetchIntervalInBackground: false,
    });
    const first = query.data?.pages[0];
    const allItems = [...new Map(query.data?.pages.flatMap((page) => page.items).map((item) => [item.id, item])).values()];
    const items = allItems.filter((item) => matchesDurationBucket(item, filters.bucket));

    return (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card" dir={ar ? 'rtl' : 'ltr'}>
            {/* Unified Published Header + Path Switcher */}
            <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        <h2 className="text-sm font-semibold text-foreground">
                            {ar ? 'كتالوج المقاطع المنشورة' : 'Published Feed Catalog'}
                        </h2>
                        {first && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Clock3 className="h-3 w-3" />
                                {new Date(first.updated_at).toLocaleTimeString()}
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {ar
                            ? 'المقاطع المرئية حالياً في Pods مع إمكانية المعاينة المباشرة والانتقال إلى الاستوديو أو الأرشفة.'
                            : 'Units currently live in the Pods feed with inline playback, Studio jump, and archive controls.'}
                    </p>
                </div>

                <div className="inline-flex w-fit flex-wrap items-center gap-0.5 rounded-lg border border-border/70 bg-muted/30 p-0.5 text-xs">
                    {PATH_FILTERS.map(([key, en, arLabel]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setPath(key)}
                            className={cn(
                                'rounded-md px-2.5 py-1 font-medium transition-colors',
                                path === key
                                    ? 'bg-primary text-primary-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            {ar ? arLabel : en}
                        </button>
                    ))}
                </div>
            </div>

            {/* Hairline 3-Metric Summary Strip */}
            <div className="grid grid-cols-1 divide-y divide-border/60 border-t border-border/60 bg-muted/15 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="flex items-baseline justify-between gap-2 px-4 py-2.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {ar ? 'المقاطع المنشورة' : 'Published units'}
                    </span>
                    <span className="font-mono text-lg font-semibold text-[#2CBAC6] tabular-nums">
                        {first?.total ?? '—'}
                    </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 px-4 py-2.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {ar ? 'الحلقات الممثَّلة' : 'Source episodes'}
                    </span>
                    <span className="font-mono text-lg font-semibold text-foreground tabular-nums">
                        {first?.parent_count ?? '—'}
                    </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 px-4 py-2.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {ar ? 'العرض الحالي' : 'Showing'}
                    </span>
                    <span className="font-mono text-sm font-medium text-foreground tabular-nums">
                        {items.length} · {ar ? PATH_FILTERS.find(([k]) => k === path)?.[2] : PATH_FILTERS.find(([k]) => k === path)?.[1]}
                    </span>
                </div>
            </div>

            {query.isError && (
                <p role="alert" className="border-t border-destructive/35 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
                    {query.error.message} {first && `Last snapshot: ${new Date(first.updated_at).toLocaleString()}`}
                </p>
            )}

            {query.isPending ? (
                <div className="flex items-center justify-center gap-2 border-t border-border/60 py-10 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {ar ? 'جارٍ التحميل…' : 'Loading published units…'}
                </div>
            ) : items.length === 0 ? (
                <div className="border-t border-border/60 px-4 py-10 text-center text-xs text-muted-foreground">
                    {ar ? 'لا توجد مقاطع منشورة لهذا الفلتر.' : 'No published units match this filter.'}
                </div>
            ) : (
                <div className="divide-y divide-border/60 border-t border-border/60">
                    {items.map((item) => {
                        const isPlaying = preview === item.id;
                        const isArchiving = archiveMutation.isPending && archivingId === item.id;
                        return (
                            <article key={item.id} className={cn('px-4 py-3 transition-colors', isPlaying ? 'bg-[#2CBAC6]/[0.04]' : 'hover:bg-muted/15')}>
                                <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                                    <div className="min-w-0 flex-1 space-y-1 text-start">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="min-w-0 truncate text-sm font-medium text-foreground">
                                                <bdi dir="auto">{item.title}</bdi>
                                            </h3>
                                            <Badge variant="outline" className="h-5 shrink-0 px-1.5 text-[10px]">
                                                {pathLabel(item.publication_path)}
                                            </Badge>
                                        </div>
                                        <p className="truncate text-xs text-muted-foreground">
                                            <bdi dir="auto">{item.parent_title ?? item.source_name ?? '—'}</bdi>
                                            {item.publication_at && ` · ${new Date(item.publication_at).toLocaleString()}`}
                                        </p>
                                    </div>

                                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                                        <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
                                            <span className="font-semibold text-foreground">{formatClockSec(item.duration_sec)}</span>
                                            {item.chapter_start_ms != null && (
                                                <span className="text-[11px] text-muted-foreground">
                                                    ({formatClockSec(item.chapter_start_ms / 1000)}–{formatClockSec((item.chapter_end_ms ?? 0) / 1000)})
                                                </span>
                                            )}
                                        </div>
                                        <Button
                                            size="sm"
                                            variant={isPlaying ? 'secondary' : 'outline'}
                                            className="h-7 gap-1 px-2.5 text-xs"
                                            onClick={() => setPreview(isPlaying ? undefined : item.id)}
                                        >
                                            {isPlaying ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                                            {isPlaying ? (ar ? 'إخفاء' : 'Hide') : (ar ? 'تشغيل' : 'Play')}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="h-7 gap-1 px-2.5 text-xs"
                                            render={
                                                <Link href={`/platform/media/atomization?tab=studio&item=${item.parent_id ?? item.id}&chapter=${item.id}`}>
                                                    {ar ? 'الاستوديو' : 'Studio'}
                                                    <ExternalLink className="h-3 w-3" />
                                                </Link>
                                            }
                                        />
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                            disabled={isArchiving}
                                            title={ar ? 'أرشفة' : 'Archive'}
                                            onClick={() => {
                                                const msg = ar ? `أرشفة "${item.title}"؟` : `Archive "${item.title}"?`;
                                                if (window.confirm(msg)) archiveMutation.mutate(item);
                                            }}
                                        >
                                            {isArchiving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
                                        </Button>
                                    </div>
                                </div>
                                {isPlaying && (
                                    <div className="mt-3">
                                        <Playback item={item} />
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}

            {query.hasNextPage && (
                <div className="border-t border-border/60 p-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="w-full text-xs text-muted-foreground"
                        disabled={query.isFetchingNextPage}
                        onClick={() => query.fetchNextPage()}
                    >
                        {query.isFetchingNextPage ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                        {ar ? 'تحميل المزيد' : 'Load more'}
                    </Button>
                </div>
            )}
        </section>
    );
}
