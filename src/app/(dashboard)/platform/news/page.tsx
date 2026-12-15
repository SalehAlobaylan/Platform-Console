'use client';

import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cmsClient } from '@/lib/api/client';
import { useRecentConsoleRecord } from '@/hooks/use-recent-console-record';
import { useRouter, useSearchParams } from '@/lib/navigation';
import {
  ArrowLeft,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  Library,
  Loader2,
  Plus,
  Rss,
  Sparkles,
  Wand2,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import { TopicBoard } from '@/components/platform/news/topic-board';
import { NewsBoard } from '@/components/platform/news/news-board';
import { NewsOverview } from '@/components/platform/news/news-overview';
import { NewsLibrary } from '@/components/platform/news/news-library';
import { AddNewsSheet } from '@/components/platform/news/add-news-sheet';
import { PullFreshButton } from '@/components/platform/news/run-source-dialog';
import { RecclusterDialog } from '@/components/platform/news/recluster-dialog';
import { FeedsManager } from '@/components/platform/news/feeds-manager';
import { NewsSectionNav } from '@/components/platform/news/news-section-nav';
import { NewsCollectionOverview } from '@/components/platform/sources/manage/news-collection-controls';
import { useReclassify } from '@/hooks/use-news';
import type { TopicSelection } from '@/types/platform/news';

type NewsViewTab = 'overview' | 'topics' | 'library';

const VIEW_SUBTITLES: Record<NewsViewTab, string> = {
  overview:
    'Feed health, lineup distribution, story classification backlog, and fresh arrivals.',
  topics:
    'Rotate the feed by story — publish, archive, and curate whole stories at once.',
  library:
    'Browse, filter, quick-inspect, and manage every news, article, and social item.',
};

export default function NewsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const viewParam = searchParams.get('view');
  const view: NewsViewTab =
    viewParam === 'topics' || viewParam === 'library' ? viewParam : 'overview';

  const storyId = view === 'topics' ? searchParams.get('story') : null;
  const validStoryId = Boolean(
    storyId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        storyId
      )
  );
  const story = useQuery({
    queryKey: ['news', 'exact-story', storyId],
    queryFn: ({ signal }) =>
      cmsClient.get<TopicSelection>(
        '/admin/stories/' + encodeURIComponent(storyId ?? ''),
        undefined,
        signal
      ),
    enabled: validStoryId,
  });
  useRecentConsoleRecord(
    'story',
    story.isSuccess && story.data?.id === storyId ? story.data.id : undefined,
    story.data?.label,
    'News story'
  );
  const active =
    storyId === 'none'
      ? { id: 'none', label: 'Uncategorized' }
      : (story.data ?? null);

  const [addOpen, setAddOpen] = useState(false);
  const [reclusterOpen, setReclusterOpen] = useState(false);
  const [feedsOpen, setFeedsOpen] = useState(false);
  const [classifying, setClassifying] = useState(false);

  const reclassify = useReclassify();

  const setView = useCallback(
    (v: NewsViewTab, extra?: Record<string, string>) => {
      const params = new URLSearchParams();
      if (v !== 'overview') params.set('view', v);
      for (const [k, val] of Object.entries(extra ?? {})) params.set(k, val);
      const qs = params.toString();
      router.replace(`/platform/news${qs ? `?${qs}` : ''}`, { scroll: false });
    },
    [router]
  );

  const runClassify = async () => {
    setClassifying(true);
    try {
      let guard = 0;
      let last = 0;
      while (guard++ < 200) {
        const r = await reclassify.mutateAsync(25);
        last = r.processed;
        if (r.remaining === 0 || r.processed === 0) break;
      }
      toast({
        title: 'Classification complete',
        description: last === 0 ? 'Nothing to classify.' : 'Stories updated.',
        variant: 'success',
      });
    } finally {
      setClassifying(false);
    }
  };

  const drilledIn = view === 'topics' && active !== null;

  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 md:p-8">
      {/* Executive Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          {drilledIn ? (
            <>
              <button
                type="button"
                onClick={() => setView('topics')}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                All stories
              </button>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-news/40 text-news">
                  News desk
                </Badge>
              </div>
              <h1
                dir="auto"
                className="truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
                title={active.label}
              >
                {active.label}
              </h1>
              <p className="text-sm text-muted-foreground">
                Manage this story’s coverage — item by item.
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="border-news/40 text-news">
                  News Center
                </Badge>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                News
              </h1>
              <p className="text-sm text-muted-foreground">
                {VIEW_SUBTITLES[view]}
              </p>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <Button variant="outline" onClick={() => setFeedsOpen(true)}>
            <Rss className="me-2 h-4 w-4" />
            Feeds
          </Button>
          <PullFreshButton />
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="me-2 h-4 w-4" />
            Add news
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline">
                  Auto-stories
                  <ChevronDown className="ms-1.5 h-4 w-4" />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={runClassify} disabled={classifying}>
                {classifying ? (
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="me-2 h-4 w-4" />
                )}
                Classify unsorted
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setReclusterOpen(true)}>
                <Wand2 className="me-2 h-4 w-4" />
                Re-cluster all…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <NewsSectionNav />
      {view === 'overview' && !active && <NewsCollectionOverview />}

      {/* View Switcher */}
      <Tabs value={view} onValueChange={(v) => setView(v as NewsViewTab)}>
        <TabsList
          aria-label="News views"
          className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto"
        >
          <TabsTrigger value="overview" className="gap-1.5 px-3 text-xs sm:text-sm">
            <LayoutDashboard className="hidden h-3.5 w-3.5 sm:inline" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="topics" className="gap-1.5 px-3 text-xs sm:text-sm">
            <FolderKanban className="hidden h-3.5 w-3.5 sm:inline" />
            Stories
          </TabsTrigger>
          <TabsTrigger value="library" className="gap-1.5 px-3 text-xs sm:text-sm">
            <Library className="hidden h-3.5 w-3.5 sm:inline" />
            Library
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-5">
          <NewsOverview
            onOpenLibrary={(preset) =>
              setView(
                'library',
                preset?.status ? { status: preset.status } : undefined
              )
            }
            onOpenTopics={(sid) =>
              setView('topics', sid ? { story: sid } : undefined)
            }
            onClassifyUnsorted={runClassify}
            classifying={classifying}
          />
        </TabsContent>

        <TabsContent value="topics" className="mt-5">
          {active ? (
            <NewsBoard key={active.id} topic={active} />
          ) : storyId ? (
            <div className="space-y-3 rounded-xl border border-border/80 bg-card p-5 shadow-sm">
              <p role="status" className="text-sm text-muted-foreground">
                {validStoryId && story.isPending
                  ? 'Loading story…'
                  : 'This story is unavailable.'}
              </p>
              <Button variant="outline" size="sm" onClick={() => setView('topics')}>
                All stories
              </Button>
            </div>
          ) : (
            <TopicBoard
              onOpenTopic={(topic) => setView('topics', { story: topic.id })}
            />
          )}
        </TabsContent>

        <TabsContent value="library" className="mt-5">
          <NewsLibrary />
        </TabsContent>
      </Tabs>

      <AddNewsSheet open={addOpen} onClose={() => setAddOpen(false)} />
      <RecclusterDialog
        open={reclusterOpen}
        onClose={() => setReclusterOpen(false)}
      />
      <FeedsManager open={feedsOpen} onClose={() => setFeedsOpen(false)} />
    </main>
  );
}
