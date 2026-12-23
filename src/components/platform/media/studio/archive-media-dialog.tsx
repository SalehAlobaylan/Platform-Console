'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  HardDrive,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import {
  archiveAndPurgeContent,
  previewArchiveContent,
  type ArchiveAndPurgeResponse,
  type ArchiveMode,
} from '@/lib/api/cms/content-archive';
import { journeyKeys } from '@/lib/api/cms/media-journey';
import { cn } from '@/lib/utils';

export interface ArchiveDialogTarget {
  ids: string[];
  title: string;
  subtitle?: string;
}

interface ArchiveMediaDialogProps {
  target: ArchiveDialogTarget | null;
  onOpenChange: (open: boolean) => void;
  onCompleted?: (result: ArchiveAndPurgeResponse) => void;
  ar?: boolean;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

export function ArchiveMediaDialog({
  target,
  onOpenChange,
  onCompleted,
  ar = false,
}: ArchiveMediaDialogProps) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<ArchiveMode>('archive_all');
  const [purgeMedia, setPurgeMedia] = useState(true);
  const [preserveThumbnails, setPreserveThumbnails] = useState(true);

  const open = Boolean(target && target.ids.length > 0);
  const idsKey = target?.ids.join(',') ?? '';

  // Reset state whenever a new target opens.
  useEffect(() => {
    if (open) {
      setMode('archive_all');
      setPurgeMedia(true);
      setPreserveThumbnails(true);
    }
  }, [open, idsKey]);

  const previewQuery = useQuery({
    queryKey: ['content-archive-preview', idsKey],
    queryFn: () =>
      previewArchiveContent({
        ids: target!.ids,
        cascade_children: true,
      }),
    enabled: open,
    staleTime: 10_000,
    retry: false,
  });

  const preview = previewQuery.data;

  const availableChildCount = preview?.available_child_count ?? preview?.child_count ?? 0;
  const availableChildBytes = preview?.available_child_bytes ?? preview?.child_bytes ?? 0;
  const parentBytes = preview?.parent_bytes ?? 0;
  const parentMediaCount = preview?.parent_media_count ?? 0;
  const parentHasMedia = parentMediaCount > 0 || parentBytes > 0;
  const hasChildren = availableChildCount > 0;
  const hasActiveStages = (preview?.active_stage_count ?? 0) > 0;

  // If the parent copy was already reclaimed, never leave mode stuck on reclaim_parent_media_only.
  useEffect(() => {
    if (preview && mode === 'reclaim_parent_media_only' && !parentHasMedia) {
      setMode('archive_all');
    }
  }, [preview, mode, parentHasMedia]);

  const isReclaimParentOnly = mode === 'reclaim_parent_media_only';
  const totalBytesAll = preview?.total_bytes ?? 0;
  const hasAnyMedia = (preview?.media_item_count ?? 0) > 0 || totalBytesAll > 0;
  const effectivePurgeMedia = isReclaimParentOnly
    ? true
    : purgeMedia && (previewQuery.isError || hasAnyMedia);
  const bytesToFree = isReclaimParentOnly
    ? parentBytes
    : effectivePurgeMedia
      ? totalBytesAll
      : 0;

  const archiveMutation = useMutation({
    mutationFn: () =>
      archiveAndPurgeContent({
        ids: target!.ids,
        mode,
        cascade_children: !isReclaimParentOnly,
        purge_media: effectivePurgeMedia,
        preserve_thumbnails: isReclaimParentOnly ? true : preserveThumbnails,
      }),
    onSuccess: (res) => {
      toast({
        title: ar
          ? isReclaimParentOnly
            ? `تم تحرير نسخة الحلقة الكاملة (${formatBytes(res.freed_bytes)}) مع إبقاء الفصول منشورة`
            : res.freed_bytes > 0
              ? `تمت أرشفة ${res.archived_count} وتحرير ${formatBytes(res.freed_bytes)}`
              : `تمت أرشفة ${res.archived_count} عنصر`
          : res.message,
        variant: 'success',
      });
      void queryClient.invalidateQueries({ queryKey: ['media-atomization'] });
      void queryClient.invalidateQueries({ queryKey: journeyKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['content'] });
      void queryClient.invalidateQueries({ queryKey: ['storage'] });
      onCompleted?.(res);
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })
          ?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Action failed');
      toast({
        title: ar
          ? isReclaimParentOnly
            ? 'تعذّر تحرير نسخة الحلقة'
            : 'تعذّرت الأرشفة'
          : isReclaimParentOnly
            ? 'Failed to free full episode copy'
            : 'Archive failed',
        description: msg,
        variant: 'destructive',
      });
    },
  });

  const ctaLabel = (() => {
    if (archiveMutation.isPending) {
      return isReclaimParentOnly
        ? ar
          ? 'جارٍ تحرير المساحة…'
          : 'Freeing space…'
        : ar
          ? 'جارٍ الأرشفة…'
          : 'Archiving…';
    }
    if (isReclaimParentOnly) {
      return bytesToFree > 0
        ? ar
          ? `تحرير النسخة الكاملة (${formatBytes(bytesToFree)})`
          : `Free full copy (${formatBytes(bytesToFree)})`
        : ar
          ? 'تحرير النسخة الكاملة'
          : 'Free full episode copy';
    }
    if (effectivePurgeMedia && bytesToFree > 0) {
      return ar
        ? `أرشفة وتحرير ${formatBytes(bytesToFree)}`
        : `Archive & free ${formatBytes(bytesToFree)}`;
    }
    if (effectivePurgeMedia) {
      return ar ? 'أرشفة وحذف الوسائط' : 'Archive & free R2 media';
    }
    return ar ? 'أرشفة' : 'Archive';
  })();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !archiveMutation.isPending && onOpenChange(next)}
    >
      <DialogContent
        dir={ar ? 'rtl' : 'ltr'}
        className="w-[calc(100vw-2rem)] max-w-lg overflow-hidden border-border/80 bg-card p-5"
      >
        <DialogHeader className="min-w-0 space-y-1.5 pe-8 text-start">
          <DialogTitle className="flex min-w-0 items-start gap-2 text-base font-semibold leading-snug">
            <Archive className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 line-clamp-2 break-words">
              <bdi dir="auto">
                {target?.title ?? (ar ? 'أرشفة المحتوى' : 'Archive content')}
              </bdi>
            </span>
          </DialogTitle>
          <DialogDescription className="min-w-0 break-words text-xs leading-relaxed text-muted-foreground">
            {target?.subtitle ??
              (ar
                ? 'تبقى السجلات ومفتاح منع التكرار في قاعدة البيانات حتى لا يُعاد الاستيراد من RSS أو YouTube.'
                : 'Database rows and idempotency keys stay intact so RSS/YouTube will not re-ingest.')}
          </DialogDescription>
        </DialogHeader>

        {previewQuery.isPending ? (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-border/60 bg-muted/20 py-6 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {ar ? 'جارٍ فحص المساحة والفصول…' : 'Calculating storage & chapters…'}
          </div>
        ) : (
          <div className="min-w-0 space-y-3">
            {previewQuery.isError ? (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                {ar
                  ? 'تعذّرت معاينة المساحة حالياً. يمكنك المتابعة بالأرشفة مباشرة مع خيارات التخزين أدناه.'
                  : 'Could not preview storage footprint right now. You can still archive using the options below.'}
              </div>
            ) : preview ? (
              <>
                {hasChildren ? (
                  /* Separate Parent vs. Chapters footprint so operators see both copies clearly */
                  <div className="grid grid-cols-2 divide-x divide-border/60 rtl:divide-x-reverse rounded-lg border border-border/70 bg-muted/20">
                    <div className="min-w-0 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {ar ? 'نسخة الحلقة الكاملة' : 'Full episode copy'}
                        </span>
                        {!parentHasMedia && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            {ar ? 'محررة' : 'Freed'}
                          </span>
                        )}
                      </div>
                      <div
                        className={cn(
                          'mt-1 font-mono text-sm font-semibold tabular-nums',
                          parentBytes > 0
                            ? 'text-emerald-400'
                            : 'text-muted-foreground',
                        )}
                      >
                        <bdi dir="ltr">{formatBytes(parentBytes)}</bdi>
                      </div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        {ar
                          ? `${preview.selected_count} حلقة أصلية`
                          : `${preview.selected_count} parent source`}
                      </div>
                    </div>

                    <div className="min-w-0 px-3 py-2.5">
                      <div className="text-[11px] font-medium text-muted-foreground">
                        {ar ? 'الفصول المقطّعة' : 'Cut chapters'}
                      </div>
                      <div
                        className={cn(
                          'mt-1 font-mono text-sm font-semibold tabular-nums',
                          availableChildBytes > 0
                            ? 'text-emerald-400'
                            : 'text-muted-foreground',
                        )}
                      >
                        <bdi dir="ltr">{formatBytes(availableChildBytes)}</bdi>
                      </div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        {ar
                          ? `${availableChildCount} فصل منشور`
                          : `${availableChildCount} chapter(s)`}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Non-atomized episode or single item strip */
                  <div className="grid grid-cols-2 divide-x divide-border/60 rtl:divide-x-reverse rounded-lg border border-border/70 bg-muted/20 text-center">
                    <div className="px-3 py-2">
                      <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
                        {preview.selected_count}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {ar ? 'العناصر المحددة' : 'Selected items'}
                      </div>
                    </div>
                    <div className="px-3 py-2">
                      <div
                        className={cn(
                          'font-mono text-sm font-semibold tabular-nums',
                          totalBytesAll > 0
                            ? 'text-emerald-400'
                            : 'text-muted-foreground',
                        )}
                      >
                        <bdi dir="ltr">{formatBytes(totalBytesAll)}</bdi>
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {ar ? 'مساحة R2' : 'R2 storage'}
                      </div>
                    </div>
                  </div>
                )}

                {hasActiveStages && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div className="min-w-0">
                      <p className="font-medium">
                        {ar
                          ? `يوجد ${preview.active_stage_item_ids.length} عنصر قيد المعالجة الآن`
                          : `${preview.active_stage_item_ids.length} item(s) have active pipeline work right now`}
                      </p>
                      <p className="mt-0.5 text-[11px] text-amber-200/80">
                        {ar
                          ? 'انتظر انتهاء التحميل أو التقطيع قبل تعديل التخزين لتجنب تعارض الملفات.'
                          : 'Wait for active downloads or cutting to finish before modifying storage.'}
                      </p>
                    </div>
                  </div>
                )}
              </>
            ) : null}

            {/* Mode selector when the episode has atomized chapters */}
            {hasChildren && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setMode('archive_all')}
                  className={cn(
                    'flex w-full items-start gap-2.5 rounded-lg border p-3 text-start transition-colors',
                    mode === 'archive_all'
                      ? 'border-destructive/60 bg-destructive/10'
                      : 'border-border/70 bg-muted/10 hover:bg-muted/20',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                      mode === 'archive_all'
                        ? 'border-destructive bg-destructive'
                        : 'border-muted-foreground/50',
                    )}
                  >
                    {mode === 'archive_all' && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <Layers className="h-3.5 w-3.5 shrink-0 text-destructive" />
                      <span>
                        {ar
                          ? `أرشفة الحلقة الكاملة + ${availableChildCount} فصول`
                          : `Archive full episode + ${availableChildCount} chapter(s)`}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      {ar
                        ? 'يُخفي الحلقة والفصول من الاستوديو وخلاصة Pods ويحرر كل المساحة المرتبطة.'
                        : 'Hides both parent and chapters from Media Studio & Pods feed, and frees all associated R2 media.'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!parentHasMedia}
                  onClick={() => setMode('reclaim_parent_media_only')}
                  className={cn(
                    'flex w-full items-start gap-2.5 rounded-lg border p-3 text-start transition-colors',
                    !parentHasMedia && 'cursor-not-allowed opacity-55',
                    mode === 'reclaim_parent_media_only'
                      ? 'border-emerald-500/60 bg-emerald-500/10'
                      : 'border-border/70 bg-muted/10 hover:bg-muted/20',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                      mode === 'reclaim_parent_media_only'
                        ? 'border-emerald-500 bg-emerald-500'
                        : 'border-muted-foreground/50',
                    )}
                  >
                    {mode === 'reclaim_parent_media_only' && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>
                        {ar
                          ? `تحرير نسخة الحلقة الكاملة فقط — إبقاء ${availableChildCount} فصول منشورة`
                          : `Free full episode copy only — keep ${availableChildCount} chapter(s) live`}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      {parentHasMedia
                        ? ar
                          ? `يحذف ملف الفيديو/الصوت للحلقة الأصلية (${formatBytes(parentBytes)}) مع إبقاء الفصول والنص والصورة المصغّرة.`
                          : `Deletes only the full parent R2 media (${formatBytes(parentBytes)}); keeps chapters, transcript, and thumbnail intact.`
                        : ar
                          ? 'تم تحرير ملف الحلقة الكاملة مسبقاً؛ المساحة المتبقية تعود للفصول فقط.'
                          : 'Full episode copy is already freed; remaining storage belongs to the published chapters.'}
                    </p>
                  </div>
                </button>
              </div>
            )}

            {/* Storage options (shown for Archive mode) */}
            {!isReclaimParentOnly && (
              <div className="space-y-2">
                {previewQuery.isError || hasAnyMedia ? (
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border/70 bg-muted/15 p-3 transition-colors hover:bg-muted/25">
                    <input
                      type="checkbox"
                      checked={purgeMedia}
                      onChange={(e) => setPurgeMedia(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <HardDrive className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>
                          {ar
                            ? 'حذف ملفات الوسائط من R2 وتحرير المساحة الآن'
                            : 'Free R2 media storage now'}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-muted-foreground">
                        {preview
                          ? ar
                            ? `سيحذف ملفات الفيديو/الصوت وHLS لـ ${preview.media_item_count} عنصر عبر سجل التخزين الموثوق.`
                            : `Deletes video/audio & HLS objects for ${preview.media_item_count} item(s) via the durable storage saga.`
                          : ar
                            ? 'سيحذف أي ملفات فيديو/صوت وHLS مرتبطة في R2 عبر سجل التخزين الموثوق.'
                            : 'Deletes any associated video/audio & HLS objects in R2 via the durable storage saga.'}
                      </p>
                    </div>
                  </label>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/10 px-3 py-2 text-xs text-muted-foreground">
                    <HardDrive className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {ar
                        ? 'لا توجد ملفات وسائط مخزنة في R2 لهذه العناصر (أرشفة سجل فقط).'
                        : 'No R2 media objects stored for these items (metadata archive only).'}
                    </span>
                  </div>
                )}

                {effectivePurgeMedia && (
                  <label className="flex cursor-pointer items-center gap-2 px-1 text-[11px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={preserveThumbnails}
                      onChange={(e) => setPreserveThumbnails(e.target.checked)}
                      className="h-3.5 w-3.5 shrink-0 rounded border-border accent-primary"
                    />
                    <span>
                      {ar
                        ? 'الاحتفاظ بالصور المصغّرة لسجل الأرشيف'
                        : 'Keep thumbnails for archive history'}
                    </span>
                  </label>
                )}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="mt-2 gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={archiveMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            {ar ? 'إلغاء' : 'Cancel'}
          </Button>
          <Button
            type="button"
            variant={isReclaimParentOnly ? 'default' : 'destructive'}
            size="sm"
            className="gap-1.5"
            disabled={
              archiveMutation.isPending ||
              previewQuery.isPending ||
              hasActiveStages ||
              (isReclaimParentOnly && !parentHasMedia)
            }
            onClick={() => archiveMutation.mutate()}
          >
            {archiveMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isReclaimParentOnly ? (
              <HardDrive className="h-3.5 w-3.5" />
            ) : effectivePurgeMedia ? (
              <Trash2 className="h-3.5 w-3.5" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            {ctaLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
