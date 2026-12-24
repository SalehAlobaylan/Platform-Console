'use client';

import { useState } from 'react';
import Link from '@/lib/console-link';
import { AlertCircle, Info, Sparkles } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePullingEnvironment } from '@/hooks/use-pulling-environment';
import {
    findRouteForSourceType,
    PullOriginBadge,
} from '@/components/platform/sources/pulling/pull-origin-badge';
import {
    deriveRedditSubreddit,
    type RedditConfig,
    type RedditPullMode,
    type RedditSort,
} from '../types';

const SUGGESTED_SUBREDDITS: { slug: string; label: string }[] = [
    { slug: 'artificial', label: 'r/artificial (AI)' },
    { slug: 'LocalLLaMA', label: 'r/LocalLLaMA (LLMs)' },
    { slug: 'MachineLearning', label: 'r/MachineLearning' },
    { slug: 'technology', label: 'r/technology (Tech)' },
    { slug: 'podcasts', label: 'r/podcasts' },
];

interface ConnectRedditProps {
    feedUrl: string;
    reddit: RedditConfig;
    currentName: string;
    onFeedUrl: (url: string) => void;
    onPatch: (patch: Partial<RedditConfig>) => void;
    onSuggestName: (name: string) => void;
}

export function ConnectReddit({
    feedUrl,
    reddit,
    currentName,
    onFeedUrl,
    onPatch,
    onSuggestName,
}: ConnectRedditProps) {
    const pullingEnv = usePullingEnvironment();
    const initialInput = reddit.subreddit ? `r/${reddit.subreddit}` : feedUrl;
    const [rawInput, setRawInput] = useState(initialInput);

    const handleSubredditInput = (value: string) => {
        setRawInput(value);
        const slug = deriveRedditSubreddit(value);
        if (slug) {
            onFeedUrl(`https://www.reddit.com/r/${slug}`);
            onPatch({ subreddit: slug });
            if (!currentName.trim()) {
                onSuggestName(`r/${slug}`);
            }
        } else {
            onFeedUrl(value.trim());
            onPatch({ subreddit: undefined });
        }
    };

    const resolvedSub = reddit.subreddit || deriveRedditSubreddit(feedUrl);
    const hasInvalidText = rawInput.trim().length > 0 && !resolvedSub;
    const redditRoute = findRouteForSourceType('REDDIT', pullingEnv.data);
    const oauthReady = Boolean(
        redditRoute?.fallback_chain?.some((step) => step.toLowerCase().includes('oauth')) &&
            redditRoute?.primary_origin_code === 'official_api'
    );

    return (
        <div className="space-y-5">
            {/* Live Monid Readiness Pill & Role Clarification */}
            <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span className="font-medium text-foreground">Reddit pulling route</span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            News / Community lane
                        </span>
                    </div>
                    <PullOriginBadge
                        sourceType="REDDIT"
                        apiConfig={{ pull_mode: reddit.pull_mode }}
                        pullingEnv={pullingEnv.data}
                    />
                </div>
                <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span>
                        Subreddits added here ingest community posts into <strong className="text-foreground">News</strong>. Podcast citation mining (<code className="font-mono">Reddit graph</code>) is configured separately in{' '}
                        <Link href="/platform/media/sources?tab=policy" className="font-medium text-primary underline underline-offset-4">
                            Media Sources → Policy
                        </Link>
                        .
                    </span>
                </p>
            </div>

            {/* Subreddit input */}
            <div className="space-y-2">
                <Label htmlFor="reddit-subreddit">Subreddit or Reddit URL</Label>
                <Input
                    id="reddit-subreddit"
                    value={rawInput}
                    onChange={(e) => handleSubredditInput(e.target.value)}
                    placeholder="r/artificial, technology, or https://www.reddit.com/r/technology"
                />
                {hasInvalidText ? (
                    <p className="flex items-center gap-1.5 text-xs text-destructive">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        Reddit requires an exact subreddit name without spaces (e.g.{' '}
                        <code className="font-mono">r/artificial</code> or{' '}
                        <code className="font-mono">r/technology</code>).
                    </p>
                ) : (
                    <p className="text-xs text-muted-foreground">
                        {resolvedSub ? (
                            <>
                                Will pull from{' '}
                                <code className="font-mono text-foreground">
                                    https://www.reddit.com/r/{resolvedSub}
                                </code>{' '}
                                (subreddit: <code className="font-mono text-foreground">{resolvedSub}</code>)
                            </>
                        ) : (
                            'Enter an exact subreddit name (e.g. r/artificial or technology) or paste a full subreddit URL.'
                        )}
                    </p>
                )}

                {/* Quick-pick subreddit chips */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-muted-foreground">Quick picks:</span>
                    {SUGGESTED_SUBREDDITS.map((item) => (
                        <button
                            key={item.slug}
                            type="button"
                            onClick={() => handleSubredditInput(`r/${item.slug}`)}
                            className="rounded-full border bg-background px-2.5 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Filters & Pulling route */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                    <Label htmlFor="reddit-sort">Sort</Label>
                    <select
                        id="reddit-sort"
                        value={reddit.sort}
                        onChange={(e) => onPatch({ sort: e.target.value as RedditSort })}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                        <option value="hot">Hot</option>
                        <option value="new">New</option>
                        <option value="top">Top</option>
                    </select>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="reddit-min-score">Min score (optional)</Label>
                    <Input
                        id="reddit-min-score"
                        type="number"
                        min={0}
                        placeholder="0"
                        value={reddit.min_score ?? ''}
                        onChange={(e) =>
                            onPatch({
                                min_score: e.target.value ? Number(e.target.value) : undefined,
                            })
                        }
                    />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="reddit-limit">Items per pull</Label>
                    <Input
                        id="reddit-limit"
                        type="number"
                        min={1}
                        max={100}
                        value={reddit.limit ?? 25}
                        onChange={(e) =>
                            onPatch({
                                limit: e.target.value ? Number(e.target.value) : 25,
                            })
                        }
                    />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="reddit-pull-mode">Pulling route</Label>
                    <select
                        id="reddit-pull-mode"
                        value={reddit.pull_mode}
                        onChange={(e) => onPatch({ pull_mode: e.target.value as RedditPullMode })}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                        <option value="auto">Auto (Monid Mesh first)</option>
                        <option value="monid">Force Monid Mesh</option>
                        <option value="official">
                            {oauthReady ? 'Reddit OAuth API' : 'Reddit OAuth API (not configured)'}
                        </option>
                    </select>
                </div>
            </div>
        </div>
    );
}
