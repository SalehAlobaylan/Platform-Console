'use client';

import { Badge } from '@/components/ui/badge';
import { NewsCirculationCard } from '@/components/platform/news/news-circulation-card';
import { NewsSectionNav } from '@/components/platform/news/news-section-nav';

export default function NewsCirculationPage() {
  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 md:p-8">
      <header className="space-y-1.5">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="border-news/40 text-news">
            News Center
          </Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Circulation
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage story freshness windows, carryover policy, and source cadence
          for the News feed.
        </p>
      </header>

      <NewsSectionNav />
      <NewsCirculationCard />
    </main>
  );
}
