'use client';

import Link from '@/lib/console-link';
import { usePathname } from '@/lib/navigation';
import { Activity, Newspaper, Radar, Rss, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const TABS: { label: string; href: string; icon: LucideIcon }[] = [
  { label: 'News desk', href: '/platform/news', icon: Newspaper },
  { label: 'Sources', href: '/platform/news/sources', icon: Rss },
  { label: 'Feeds Finding', href: '/platform/news/finding', icon: Radar },
  { label: 'Circulation', href: '/platform/news/circulation', icon: Activity },
];

export function NewsSectionNav() {
  const pathname = usePathname();
  const normalized = pathname.replace(/\/$/, '');

  return (
    <nav
      aria-label="News sections"
      className="inline-flex w-full flex-wrap items-center gap-1 rounded-xl border border-border/80 bg-card/70 p-1 shadow-sm sm:w-auto"
    >
      {TABS.map((tab) => {
        const active = normalized === tab.href;
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-initial sm:text-sm',
              active
                ? 'border border-news/30 bg-news/12 text-foreground shadow-sm'
                : 'border border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            )}
          >
            <Icon
              className={cn(
                'h-3.5 w-3.5 shrink-0',
                active ? 'text-news' : 'text-muted-foreground'
              )}
            />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
