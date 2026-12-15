'use client';

import Link from '@/lib/console-link';
import { formatDistanceToNow } from 'date-fns';
import {
  Archive,
  Copy,
  ExternalLink,
  Eye,
  FolderInput,
  Heart,
  Newspaper,
  PanelRight,
  Send,
  Share2,
  Sparkles,
  Undo2,
} from 'lucide-react';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { useSetNewsStatus } from '@/hooks/use-news';
import { triggerEnrichment } from '@/lib/api/cms/enrichment';
import {
  CONTENT_TYPE_LABELS,
  type ContentItem,
  type ContentStatus,
} from '@/types/platform/content';

const NEWS_STATUS_LABELS: Record<ContentStatus, string> = {
  PENDING: 'Queue',
  PROCESSING: 'Processing',
  READY: 'Live',
  FAILED: 'Failed',
  ARCHIVED: 'Archived',
};

const NEWS_STATUS_VARIANTS: Record<
  ContentStatus,
  'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline'
> = {
  READY: 'success',
  PENDING: 'secondary',
  PROCESSING: 'warning',
  FAILED: 'destructive',
  ARCHIVED: 'outline',
};

function formatTimestamp(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${formatDistanceToNow(d, { addSuffix: true })} (${d.toLocaleString(
    undefined,
    { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
  )})`;
}

export function NewsQuickInspectSheet({
  item,
  onClose,
  onMove,
}: {
  item: ContentItem | null;
  onClose: () => void;
  onMove?: (item: ContentItem) => void;
}) {
  const setStatus = useSetNewsStatus();

  if (!item) return null;

  const isEditorial = item.type === 'NEWS' || item.type === 'ARTICLE';
  const nextAction =
    item.status === 'PENDING' || item.status === 'FAILED'
      ? { label: 'Publish to Live', to: 'READY' as ContentStatus, icon: Send }
      : item.status === 'READY'
        ? { label: 'Archive', to: 'ARCHIVED' as ContentStatus, icon: Archive }
        : item.status === 'ARCHIVED'
          ? { label: 'Restore to Live', to: 'READY' as ContentStatus, icon: Undo2 }
          : null;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(item.id);
      toast({ title: 'ID copied', description: item.id, variant: 'success' });
    } catch {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  const reEnrich = async () => {
    try {
      await triggerEnrichment(item.id, ['transcript', 'embedding', 'news']);
      toast({
        title: 'Enrichment triggered',
        description: item.title,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Enrichment failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'destructive',
      });
    }
  };

  return (
    <Sheet open={!!item} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="end"
        className="flex w-full flex-col overflow-y-auto p-0 sm:max-w-lg"
      >
        {/* Header */}
        <div className="border-b border-border/60 px-6 py-4">
          <SheetHeader>
            <div className="flex flex-wrap items-center gap-1.5 pe-6">
              <Badge variant="outline">{CONTENT_TYPE_LABELS[item.type]}</Badge>
              <Badge variant={NEWS_STATUS_VARIANTS[item.status]}>
                {NEWS_STATUS_LABELS[item.status]}
              </Badge>
            </div>
            <SheetTitle
              dir="auto"
              className="font-editorial pt-1 text-lg leading-snug"
            >
              {item.title || '(untitled)'}
            </SheetTitle>
            <SheetDescription>
              {item.source_name || 'Manual'}
              {item.author ? ` · ${item.author}` : ''} ·{' '}
              <bdi dir="ltr">
                {formatTimestamp(item.published_at || item.created_at)}
              </bdi>
            </SheetDescription>
          </SheetHeader>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 px-6 py-5">
          {/* Thumbnail */}
          {item.thumbnail_url ? (
            <div className="overflow-hidden rounded-xl border border-border/80 bg-muted">
              <img
                src={item.thumbnail_url}
                alt=""
                className="aspect-video w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-border/70 bg-muted/20 text-muted-foreground">
              <Newspaper className="h-6 w-6 opacity-50" />
            </div>
          )}

          {/* Engagement Strip */}
          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border/60 bg-muted/20 px-3.5 py-2.5 text-xs tabular-nums text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              {(item.view_count ?? 0).toLocaleString('en-US')} views
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5" />
              {(item.like_count ?? 0).toLocaleString('en-US')} likes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Share2 className="h-3.5 w-3.5" />
              {(item.share_count ?? 0).toLocaleString('en-US')} shares
            </span>
          </div>

          {/* Excerpt / Body Preview */}
          {(item.excerpt || item.body_text) && (
            <div className="space-y-2 rounded-xl border border-border/80 bg-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Editorial preview
              </p>
              {item.excerpt && (
                <p
                  dir="auto"
                  className="text-sm font-medium leading-relaxed text-foreground"
                >
                  {item.excerpt}
                </p>
              )}
              {item.body_text && item.body_text !== item.excerpt && (
                <p
                  dir="auto"
                  className="line-clamp-[12] whitespace-pre-line text-xs leading-relaxed text-muted-foreground"
                >
                  {item.body_text}
                </p>
              )}
            </div>
          )}

          {/* Topic Tags */}
          {item.topic_tags && item.topic_tags.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Topic tags
              </p>
              <div className="flex flex-wrap gap-1.5">
                {item.topic_tags.map((tag) => (
                  <Badge
                    key={tag}
                    variant="outline"
                    dir="auto"
                    className="text-[11px]"
                  >
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Item ID */}
          <div className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-[11px]">
            <code className="truncate font-mono text-muted-foreground">
              <bdi dir="ltr">{item.id}</bdi>
            </code>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={copyId}
            >
              <Copy className="me-1 h-3 w-3" /> Copy ID
            </Button>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 bg-card px-6 py-3.5">
          {nextAction && (
            <Button
              size="sm"
              disabled={setStatus.isPending}
              onClick={() =>
                setStatus.mutate(
                  { ids: [item.id], toStatus: nextAction.to },
                  { onSuccess: onClose }
                )
              }
            >
              <nextAction.icon className="me-1.5 h-3.5 w-3.5" />
              {nextAction.label}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            render={
              <Link href={`/platform/content/${item.id}`}>
                <PanelRight className="me-1.5 h-3.5 w-3.5" />
                Full detail
              </Link>
            }
          />
          {isEditorial && onMove && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onClose();
                onMove(item);
              }}
            >
              <FolderInput className="me-1.5 h-3.5 w-3.5" />
              Move story
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={reEnrich}>
            <Sparkles className="me-1.5 h-3.5 w-3.5" />
            Re-enrich
          </Button>
          {item.original_url && (
            <Button
              size="sm"
              variant="ghost"
              render={
                <a href={item.original_url} target="_blank" rel="noreferrer">
                  <ExternalLink className="me-1.5 h-3.5 w-3.5" />
                  Original
                </a>
              }
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
