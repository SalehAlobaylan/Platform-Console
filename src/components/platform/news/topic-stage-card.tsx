'use client';

import {
  Archive,
  ArrowRight,
  Ban,
  Combine,
  Eye,
  EyeOff,
  ExternalLink,
  Inbox,
  Layers,
  MoreHorizontal,
  Pencil,
  Pin,
  Rss,
  Send,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';

import { toast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { NewsStoryOverride } from '@/types/platform/news';

type Stage = 'PENDING' | 'READY' | 'ARCHIVED';

const STAGE_STYLE: Record<
  Stage,
  {
    label: string;
    dot: string;
    topBorder: string;
    pill: string;
    actionLabel: string;
    icon: typeof Send;
  }
> = {
  PENDING: {
    label: 'Queue',
    dot: 'bg-blue-500',
    topBorder: 'border-t-blue-500/80',
    pill: 'border-blue-500/30 bg-blue-500/10 text-blue-400',
    actionLabel: 'Publish',
    icon: Send,
  },
  READY: {
    label: 'Live',
    dot: 'bg-emerald-500',
    topBorder: 'border-t-emerald-500/80',
    pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
    actionLabel: 'Archive',
    icon: Archive,
  },
  ARCHIVED: {
    label: 'Archived',
    dot: 'bg-slate-400',
    topBorder: 'border-t-slate-400/70',
    pill: 'border-border bg-muted/60 text-muted-foreground',
    actionLabel: 'Restore',
    icon: Undo2,
  },
};

interface TopicStageCardProps {
  id: string;
  label: string;
  count: number;
  avgViews?: number;
  status: Stage;
  override?: NewsStoryOverride;
  isUncategorized?: boolean;
  busy?: boolean;
  compact?: boolean;
  /** Public RSS URL for this story (omitted until the public base is known). */
  rssUrl?: string;
  onManage: () => void;
  onPrimary: () => void;
  onPin?: () => void;
  onSuppress?: () => void;
  onExclude?: () => void;
  onClearOverride?: () => void;
  onRename?: () => void;
  onMerge?: () => void;
  onDeleteAll?: () => void;
}

async function copyFeedUrl(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast({ title: 'RSS URL copied', description: url, variant: 'success' });
  } catch {
    toast({
      title: 'Copy failed',
      description: 'Clipboard access denied.',
      variant: 'destructive',
    });
  }
}

export function TopicStageCard({
  label,
  count,
  avgViews = 0,
  status,
  override,
  isUncategorized = false,
  busy = false,
  compact = false,
  rssUrl,
  onManage,
  onPrimary,
  onPin,
  onSuppress,
  onExclude,
  onClearOverride,
  onRename,
  onMerge,
  onDeleteAll,
}: TopicStageCardProps) {
  const stage = STAGE_STYLE[status];
  const ActionIcon = stage.icon;
  const isSingleton = !isUncategorized && count === 1;

  return (
    <article
      className={cn(
        'group flex flex-col justify-between rounded-xl border border-t-2 border-border/80 bg-card shadow-sm transition-all hover:border-primary/40 hover:shadow-md',
        stage.topBorder,
        override?.pin_to_top && 'ring-1 ring-primary/35',
        override?.exclude_from_feed && 'opacity-70',
        compact ? 'p-3' : 'p-4'
      )}
    >
      {/* Top Meta Bar: Cluster Strength + Override State + Overflow */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              stage.pill
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', stage.dot)} />
            {stage.label}
          </span>

          {override?.pin_to_top && (
            <Badge className="gap-1 bg-primary/20 px-1.5 py-0 text-[10px] text-primary">
              <Pin className="h-2.5 w-2.5" />
              Pinned
            </Badge>
          )}
          {override?.suppress && (
            <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
              Suppressed
            </Badge>
          )}
          {override?.exclude_from_feed && (
            <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
              Excluded
            </Badge>
          )}
          {isSingleton && (
            <span className="rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
              Singleton
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Badge
            variant="secondary"
            className="gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium tabular-nums"
          >
            {isUncategorized ? (
              <Inbox className="h-3 w-3 text-muted-foreground" />
            ) : (
              <Layers className="h-3 w-3 text-muted-foreground" />
            )}
            {count.toLocaleString()}
          </Badge>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  aria-label="Story actions"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={onManage}>
                <ArrowRight className="me-2 h-4 w-4 rtl:rotate-180" />
                Open coverage
              </DropdownMenuItem>
              {!isUncategorized && onPin && (
                <DropdownMenuItem
                  onClick={override?.pin_to_top ? onClearOverride : onPin}
                >
                  <Pin className="me-2 h-4 w-4" />
                  {override?.pin_to_top ? 'Unpin from top' : 'Pin to top'}
                </DropdownMenuItem>
              )}
              {!isUncategorized && onSuppress && (
                <DropdownMenuItem onClick={onSuppress}>
                  <EyeOff className="me-2 h-4 w-4" />
                  Suppress in feed
                </DropdownMenuItem>
              )}
              {!isUncategorized && onExclude && (
                <DropdownMenuItem onClick={onExclude}>
                  <Ban className="me-2 h-4 w-4" />
                  Exclude from feed
                </DropdownMenuItem>
              )}
              {!isUncategorized && override && onClearOverride && (
                <DropdownMenuItem onClick={onClearOverride}>
                  <X className="me-2 h-4 w-4" />
                  Clear override
                </DropdownMenuItem>
              )}
              {rssUrl && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => copyFeedUrl(rssUrl)}>
                    <Rss className="me-2 h-4 w-4" />
                    Copy RSS feed
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    render={
                      <a href={rssUrl} target="_blank" rel="noreferrer">
                        <ExternalLink className="me-2 h-4 w-4" />
                        Open feed
                      </a>
                    }
                    nativeButton={false}
                  />
                </>
              )}
              {!isUncategorized && (onRename || onMerge) && (
                <DropdownMenuSeparator />
              )}
              {!isUncategorized && onRename && (
                <DropdownMenuItem onClick={onRename}>
                  <Pencil className="me-2 h-4 w-4" />
                  Rename story…
                </DropdownMenuItem>
              )}
              {!isUncategorized && onMerge && (
                <DropdownMenuItem onClick={onMerge}>
                  <Combine className="me-2 h-4 w-4" />
                  Merge into another…
                </DropdownMenuItem>
              )}
              {!isUncategorized && onDeleteAll && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={onDeleteAll}
                  >
                    <Trash2 className="me-2 h-4 w-4" />
                    Delete all content
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Clickable Headline */}
      <button
        type="button"
        onClick={onManage}
        className="my-3 block w-full text-start focus-visible:outline-none"
      >
        <h3
          dir="auto"
          className={cn(
            'font-editorial line-clamp-2 font-semibold leading-snug text-foreground transition-colors group-hover:text-primary',
            compact ? 'min-h-[2.4rem] text-sm' : 'min-h-[2.75rem] text-[15px]'
          )}
          title={label}
        >
          {label}
        </h3>
        {avgViews > 0 && (
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] tabular-nums text-muted-foreground">
            <Eye className="h-3 w-3" />
            {Math.round(avgViews).toLocaleString()} avg views
          </p>
        )}
      </button>

      {/* Editorial Footer: Open coverage + Quick Pin/Merge + Stage transition */}
      <div className="mt-auto flex items-center justify-between gap-1.5 border-t border-border/50 pt-2.5">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-8 flex-1 justify-between px-2.5 text-xs font-medium"
          onClick={onManage}
        >
          <span>Open coverage</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
        </Button>

        {!isUncategorized && isSingleton && onMerge ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 shrink-0 px-2 text-xs"
            disabled={busy}
            onClick={onMerge}
            title="Merge this singleton into another story"
          >
            <Combine className="me-1 h-3.5 w-3.5" />
            Merge
          </Button>
        ) : !isUncategorized && onPin ? (
          <Button
            type="button"
            size="icon"
            variant={override?.pin_to_top ? 'default' : 'outline'}
            className="h-8 w-8 shrink-0"
            disabled={busy}
            onClick={override?.pin_to_top ? onClearOverride : onPin}
            title={override?.pin_to_top ? 'Unpin story' : 'Pin to top of feed'}
            aria-label={override?.pin_to_top ? 'Unpin story' : 'Pin story'}
          >
            <Pin className="h-3.5 w-3.5" />
          </Button>
        ) : null}

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 shrink-0 px-2.5 text-xs"
          disabled={busy}
          onClick={onPrimary}
          title={`${stage.actionLabel} all ${count} item${count === 1 ? '' : 's'} in this story`}
        >
          <ActionIcon className="me-1 h-3.5 w-3.5" />
          {stage.actionLabel}
        </Button>
      </div>
    </article>
  );
}
