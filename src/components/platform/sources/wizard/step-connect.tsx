'use client';

import type { Dispatch } from 'react';
import Link from '@/lib/console-link';
import { ExternalLink, Sparkles } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { usePullingEnvironment } from '@/hooks/use-pulling-environment';
import { cn } from '@/lib/utils';
import { NORMALIZATION_MODE_LABELS, type NormalizationMode } from '@/types/platform/source';

const NORMALIZATION_MODE_HELPERS: Record<NormalizationMode, string> = {
    auto_route: 'Routes spoken briefings to News Dispatches, photo slides to Carousels, >=4.5m talkers to Pods, and drops pure visual noise zero-byte.',
    news_and_digest_pods: 'Dual Lane: publishes each spoken explainer immediately as a News Dispatch AND bundles 3–6 recent reports (with CTA outros trimmed) into a chaptered Digest Pod.',
    news_dispatches_only: 'Only ingests spoken news dispatches and high-density text carousels into the News desk.',
    long_pods_only: 'Only promotes sustained spoken monologues (>= 270s) and multi-part series into the Pods pipeline.',
    clip_radar_only: 'Only scans short podcast clips to surface anchor hooks without creating standalone News or Pods items.',
};
import type { WizardAction, WizardState } from './types';
import { ConnectYoutube } from './connect/youtube';
import { ConnectTelegram } from './connect/telegram';
import { ConnectRss } from './connect/rss';
import { ConnectPodcast } from './connect/podcast';
import { ConnectReddit } from './connect/reddit';
import { ConnectGeneric, ConnectManual } from './connect/generic';

interface StepConnectProps {
    state: WizardState;
    dispatch: Dispatch<WizardAction>;
}

export function StepConnect({ state, dispatch }: StepConnectProps) {
    const setUrl = (url: string) => dispatch({ kind: 'set_feed_url', url });
    const pullingEnv = usePullingEnvironment();

    switch (state.type) {
        case 'YOUTUBE':
            return (
                <ConnectYoutube
                    value={state.feedUrl}
                    onChange={setUrl}
                    onResolved={(channel) => {
                        if (channel.thumbnail) dispatch({ kind: 'set_image_url', url: channel.thumbnail });
                        if (channel.title && !state.name.trim())
                            dispatch({ kind: 'set_name', name: channel.title });
                    }}
                />
            );
        case 'TELEGRAM':
            return (
                <ConnectTelegram
                    feedUrl={state.feedUrl}
                    onFeedUrl={setUrl}
                    telegram={state.telegram}
                    onPatch={(patch) => dispatch({ kind: 'patch_telegram', patch })}
                    onToggleMedia={(media, on) =>
                        dispatch({ kind: 'toggle_telegram_media', media, on })
                    }
                />
            );
        case 'RSS':
            return (
                <ConnectRss
                    value={state.feedUrl}
                    onChange={setUrl}
                    label="RSS / Atom feed URL"
                    placeholder="https://example.com/feed.xml"
                    enableDiscover
                />
            );
        case 'PODCAST':
            return (
                <ConnectPodcast
                    value={state.feedUrl}
                    onChange={setUrl}
                    onPick={(podcast) => {
                        dispatch({ kind: 'set_feed_url', url: podcast.feed_url });
                        if (podcast.image_url) dispatch({ kind: 'set_image_url', url: podcast.image_url });
                        if (podcast.name) dispatch({ kind: 'set_name', name: podcast.name });
                    }}
                />
            );
        case 'TWITTER':
            return (
                <ConnectGeneric
                    value={state.feedUrl}
                    onChange={setUrl}
                    label="Twitter / X URL"
                    placeholder="https://x.com/username"
                    helper="User profile URL or list URL."
                />
            );
        case 'REDDIT':
            return (
                <ConnectReddit
                    feedUrl={state.feedUrl}
                    reddit={state.reddit}
                    currentName={state.name}
                    onFeedUrl={setUrl}
                    onPatch={(patch) => dispatch({ kind: 'patch_reddit', patch })}
                    onSuggestName={(name) => dispatch({ kind: 'set_name', name })}
                />
            );
        case 'TIKTOK':
        case 'INSTAGRAM': {
            const monidReady = pullingEnv.data?.monid_configured;
            const platformRoute = pullingEnv.data?.routes?.find(
                (r) => r.source_type.toUpperCase() === state.type
            );
            return (
                <div className="space-y-4">
                    <div
                        className={cn(
                            'flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs',
                            monidReady === false
                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                        )}
                    >
                        <div className="flex flex-wrap items-center gap-2">
                            <Sparkles className="h-3.5 w-3.5 shrink-0" />
                            <span className="font-medium">
                                {monidReady === undefined
                                    ? 'Checking Monid Mesh status…'
                                    : monidReady
                                      ? `Monid Mesh Connected${platformRoute?.primary_origin_label ? ` · ${platformRoute.primary_origin_label}` : ''}`
                                      : 'Monid API Key Missing — pulls will stay paused until configured'}
                            </span>
                        </div>
                        <Link
                            href="/platform/sources?tab=monid"
                            className="inline-flex items-center gap-1 font-medium underline underline-offset-4 hover:opacity-80"
                        >
                            Configure Monid &amp; Tiers
                            <ExternalLink className="h-3 w-3" />
                        </Link>
                    </div>
                    <ConnectGeneric
                        value={state.feedUrl}
                        onChange={setUrl}
                        label={state.type === 'TIKTOK' ? 'TikTok Profile URL' : 'Instagram Profile URL'}
                        placeholder={state.type === 'TIKTOK' ? 'https://www.tiktok.com/@creator' : 'https://www.instagram.com/creator/'}
                        helper="Public creator profile URL. Media is only downloaded for items surviving the intake router."
                    />
                    <div className="space-y-2">
                        <Label htmlFor="wizard_normalization_mode">How should Wahb route this creator?</Label>
                        <Select
                            value={state.normalizationMode}
                            onValueChange={(value) =>
                                dispatch({ kind: 'set_normalization_mode', mode: value as NormalizationMode })
                            }
                        >
                            <SelectTrigger id="wizard_normalization_mode">
                                <SelectValue placeholder="Select routing mode" />
                            </SelectTrigger>
                            <SelectContent>
                                {Object.entries(NORMALIZATION_MODE_LABELS).map(([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                        {label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                            {NORMALIZATION_MODE_HELPERS[state.normalizationMode]}
                        </p>
                    </div>
                    <label className="flex items-start gap-2.5 rounded-md border p-3 text-sm">
                        <Checkbox
                            id="wizard_is_verified_official"
                            checked={state.isVerifiedOfficial}
                            onCheckedChange={(checked) =>
                                dispatch({ kind: 'set_is_verified_official', verified: Boolean(checked) })
                            }
                        />
                        <span className="space-y-0.5">
                            <span className="block font-medium">Verified official account</span>
                            <span className="block text-xs text-muted-foreground">
                                Grants fast-lane editorial lead priority for official ministry, agency, or spokesperson dispatches.
                            </span>
                        </span>
                    </label>
                </div>
            );
        }
        case 'MANUAL':
            return <ConnectManual />;
        default:
            return null;
    }
}
