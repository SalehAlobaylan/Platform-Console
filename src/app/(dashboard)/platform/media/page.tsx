'use client';

import { useEffect, useState } from 'react';
import Link from '@/lib/console-link';
import { useSearchParams } from '@/lib/navigation';
import { Clapperboard, Mic, Rss, Video } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SttSettingsCard } from '@/components/platform/media/stt-settings-card';
import { PodsPipelineControl } from '@/components/platform/media/pods-pipeline-control';
import { MediaList } from '@/components/platform/media/media-list';
import { cn } from '@/lib/utils';
import type { ContentType } from '@/types/platform/content';

/**
 * Media Library — manages the Pods audio/video corpus: caption-first transcripts,
 * caption-state badges, on-demand STT batches, and storage footprint triage.
 */
export default function MediaPage() {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get('type');
  const [type, setType] = useState<ContentType>(
    typeParam === 'PODCAST' ? 'PODCAST' : 'VIDEO'
  );

  useEffect(() => {
    setType(typeParam === 'PODCAST' ? 'PODCAST' : 'VIDEO');
  }, [typeParam]);

  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 md:p-8">
      {/* Executive Header with Integrated Media Type Switcher */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-gold/40 text-gold">
              Pods
            </Badge>
            <div
              role="group"
              aria-label="Media type"
              className="inline-flex items-center gap-0.5 rounded-lg border border-border/80 bg-card p-0.5"
            >
              <button
                type="button"
                aria-pressed={type === 'VIDEO'}
                onClick={() => setType('VIDEO')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  type === 'VIDEO'
                    ? 'bg-gold text-gold-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Video className="h-3.5 w-3.5" />
                Video
              </button>
              <button
                type="button"
                aria-pressed={type === 'PODCAST'}
                onClick={() => setType('PODCAST')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  type === 'PODCAST'
                    ? 'bg-gold text-gold-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Mic className="h-3.5 w-3.5" />
                Podcast
              </button>
            </div>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Media Library
          </h1>
          <p className="text-sm text-muted-foreground">
            Browse, filter, and manage video and podcast items. Keep captions
            first, then trigger STT batches for weak or missing transcripts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            render={
              <Link href="/platform/media/sources">
                <Rss className="me-2 h-4 w-4" />
                Media Sources
              </Link>
            }
          />
          <Button
            variant="outline"
            render={
              <Link href="/platform/media/atomization?tab=studio">
                <Clapperboard className="me-2 h-4 w-4" />
                Open Studio
              </Link>
            }
          />
        </div>
      </header>

      {/* Compact Operational Controls: Pipeline Status + Collapsible STT Policy */}
      <div className="space-y-3">
        <PodsPipelineControl compact />
        <SttSettingsCard />
      </div>

      {/* Main Corpus Browser */}
      <MediaList type={type} />
    </main>
  );
}
