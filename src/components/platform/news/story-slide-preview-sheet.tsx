'use client';

import Link from '@/lib/console-link';
import { formatDistanceToNow } from 'date-fns';
import {
  ArrowRight,
  Ban,
  Clock3,
  EyeOff,
  Layers3,
  Newspaper,
  Pin,
  Sparkles,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type {
  CirculationStorySlide,
  NewsLifecycle,
  NewsStoryOverride,
} from '@/types/platform/news';

const LIFECYCLE_BADGE: Record<NewsLifecycle, { label: string; cls: string }> = {
  breaking: {
    label: 'Breaking',
    cls: 'border-red-500/40 bg-red-500/10 text-red-400',
  },
  active: {
    label: 'Active',
    cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400',
  },
  cooling: {
    label: 'Cooling',
    cls: 'border-amber-500/40 bg-amber-500/10 text-amber-400',
  },
  historical: {
    label: 'Historical',
    cls: 'border-border bg-muted/60 text-muted-foreground',
  },
};

interface StorySlidePreviewSheetProps {
  slide: CirculationStorySlide | null;
  rank?: number;
  override?: NewsStoryOverride;
  busy?: boolean;
  onClose: () => void;
  onPin: (storyId: string) => void;
  onSuppress: (storyId: string) => void;
  onExclude: (storyId: string) => void;
  onClearOverride: (storyId: string) => void;
  onOpenStoryBoard: (storyId: string) => void;
}

export function StorySlidePreviewSheet({
  slide,
  rank,
  override,
  busy = false,
  onClose,
  onPin,
  onSuppress,
  onExclude,
  onClearOverride,
  onOpenStoryBoard,
}: StorySlidePreviewSheetProps) {
  const featured = slide?.featured;
  const bullets = featured?.bullets?.filter(Boolean) ?? [];
  const lifecycle = featured ? LIFECYCLE_BADGE[featured.lifecycle] : null;
  const sourceCount = featured?.source_count || featured?.member_count || 0;

  return (
    <Sheet open={slide !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        {slide && featured && (
          <>
            <SheetHeader className="border-b border-border/70 px-5 py-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {rank !== undefined && (
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    Slide #{rank}
                  </Badge>
                )}
                {lifecycle && (
                  <Badge
                    variant="outline"
                    className={cn('text-[10px] uppercase', lifecycle.cls)}
                  >
                    <TrendingUp className="me-1 h-3 w-3" />
                    {lifecycle.label}
                  </Badge>
                )}
                {featured.is_carryover && (
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-400"
                  >
                    Carryover
                  </Badge>
                )}
                {featured.reason && (
                  <Badge variant="outline" className="text-[10px]">
                    {featured.reason}
                  </Badge>
                )}
                {override?.pin_to_top && (
                  <Badge className="bg-primary/20 text-primary text-[10px]">
                    Pinned
                  </Badge>
                )}
                {override?.suppress && (
                  <Badge variant="warning" className="text-[10px]">
                    Suppressed
                  </Badge>
                )}
              </div>
              <SheetTitle
                dir="auto"
                className="font-editorial pt-1 text-start text-lg leading-snug"
              >
                {featured.title || featured.label}
              </SheetTitle>
              <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="font-medium text-foreground/80">
                  Covered by {sourceCount} source{sourceCount === 1 ? '' : 's'} ·{' '}
                  {featured.member_count} post
                  {featured.member_count === 1 ? '' : 's'}
                </span>
                {featured.last_member_at && (
                  <span className="inline-flex items-center gap-1">
                    <Clock3 className="h-3 w-3" />
                    Updated{' '}
                    {formatDistanceToNow(new Date(featured.last_member_at), {
                      addSuffix: true,
                    })}
                  </span>
                )}
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {/* Hero Visual as Delivered */}
              {featured.thumbnail_url && (
                <div className="relative overflow-hidden rounded-xl border border-border/70 bg-muted">
                  <img
                    src={featured.thumbnail_url}
                    alt=""
                    className="aspect-[16/9] w-full object-cover"
                  />
                  <div className="absolute bottom-2.5 end-2.5 inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                    <Layers3 className="h-3.5 w-3.5" />
                    Covered by {sourceCount}
                  </div>
                </div>
              )}

              {/* AI Story Digest vs Excerpt Fallback */}
              <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-news" />
                    {bullets.length > 0
                      ? 'Story Digest (delivered on slide)'
                      : 'Lead Excerpt (no AI digest yet)'}
                  </span>
                  {featured.label && featured.label !== featured.title && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Tag className="h-3 w-3" />
                      <span dir="auto" className="max-w-[180px] truncate">
                        {featured.label}
                      </span>
                    </span>
                  )}
                </div>

                {featured.summary && (
                  <p
                    dir="auto"
                    className="text-xs font-medium leading-relaxed text-foreground/90"
                  >
                    {featured.summary}
                  </p>
                )}

                {bullets.length > 0 ? (
                  <ul className="space-y-1.5 pt-1">
                    {bullets.map((b, i) => (
                      <li
                        key={i}
                        dir="auto"
                        className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-news" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                ) : featured.excerpt ? (
                  <p
                    dir="auto"
                    className="text-xs leading-relaxed text-muted-foreground"
                  >
                    {featured.excerpt}
                  </p>
                ) : (
                  <p className="text-xs italic text-muted-foreground">
                    No digest or excerpt available — slide renders headline only.
                  </p>
                )}
              </div>

              {/* Coverage Stack (Members) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Coverage stack ({featured.members.length} hydrated of{' '}
                    {featured.member_count})
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStoryBoard(featured.story_id);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Manage all items
                    <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                  </button>
                </div>
                <div className="space-y-2">
                  {featured.members.map((member, idx) => (
                    <Link
                      key={member.id}
                      href={`/platform/content/${member.id}`}
                      className="flex items-start gap-3 rounded-lg border border-border/70 bg-card/60 p-2.5 transition-colors hover:border-border hover:bg-muted/40"
                    >
                      <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                        {member.thumbnail_url ? (
                          <img
                            src={member.thumbnail_url}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <Newspaper className="absolute inset-0 m-auto h-4 w-4 text-muted-foreground/50" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {idx === 0 && (
                            <Badge
                              variant="outline"
                              className="border-news/40 bg-news/10 px-1.5 py-0 text-[9px] text-news"
                            >
                              Lead
                            </Badge>
                          )}
                          <span className="truncate text-[11px] font-medium text-muted-foreground">
                            {member.source_name || member.type}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            ·{' '}
                            {formatDistanceToNow(new Date(member.published_at), {
                              addSuffix: true,
                            })}
                          </span>
                        </div>
                        <p
                          dir="auto"
                          className="mt-0.5 line-clamp-2 text-xs font-medium text-foreground"
                        >
                          {member.title || member.excerpt || '(untitled)'}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>

              {/* Paired Related Stories */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Paired related stories ({slide.related.length})
                </h4>
                {slide.related.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border/70 px-3 py-4 text-center text-xs text-muted-foreground">
                    No related stories paired on this slide (cosine &lt; 0.55).
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {slide.related.map((rel) => (
                      <div
                        key={rel.story_id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-card/40 px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p
                            dir="auto"
                            className="truncate text-xs font-medium text-foreground"
                          >
                            {rel.title || rel.label}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {rel.source_name || 'Mixed sources'} ·{' '}
                            {rel.member_count} post
                            {rel.member_count === 1 ? '' : 's'}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() => {
                            onClose();
                            onOpenStoryBoard(rel.story_id);
                          }}
                        >
                          Open
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Editorial Delivery Steering Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-card/80 px-5 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={override?.pin_to_top ? 'default' : 'outline'}
                  className="h-8 text-xs"
                  disabled={busy}
                  onClick={() =>
                    override?.pin_to_top
                      ? onClearOverride(featured.story_id)
                      : onPin(featured.story_id)
                  }
                >
                  <Pin className="me-1.5 h-3.5 w-3.5" />
                  {override?.pin_to_top ? 'Pinned' : 'Pin to top'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  disabled={busy}
                  onClick={() => onSuppress(featured.story_id)}
                >
                  <EyeOff className="me-1.5 h-3.5 w-3.5" />
                  Suppress
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs text-destructive hover:text-destructive"
                  disabled={busy}
                  onClick={() => onExclude(featured.story_id)}
                >
                  <Ban className="me-1.5 h-3.5 w-3.5" />
                  Exclude
                </Button>
                {override && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-xs"
                    disabled={busy}
                    onClick={() => onClearOverride(featured.story_id)}
                  >
                    <X className="me-1 h-3.5 w-3.5" />
                    Reset
                  </Button>
                )}
              </div>

              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenStoryBoard(featured.story_id);
                }}
              >
                Edit story
                <ArrowRight className="ms-1.5 h-3.5 w-3.5 rtl:rotate-180" />
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
