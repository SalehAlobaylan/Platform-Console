'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Film, Layers, Loader2, MessageSquareQuote, RefreshCw, RotateCcw, Save } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
    useShortFormPolicy,
    useStoryPerspectivesPolicy,
    useUpdateShortFormPolicy,
    useUpdateStoryPerspectivesPolicy,
} from '@/hooks/use-short-form-policy';
import type {
    ShortFormIntakePolicy,
    StoryPerspectivesPolicy,
    UpdateShortFormPolicyRequest,
    UpdateStoryPerspectivesPolicyRequest,
} from '@/lib/api/cms/short-form';

function clampInt(raw: string, min: number, max: number, fallback: number): number {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(parsed)));
}

function clampFloat(raw: string, min: number, max: number, fallback: number): number {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.round(Math.min(max, Math.max(min, parsed)) * 100) / 100;
}

/**
 * ShortFormPolicyCard — unified, dirty-tracked policy editor combining:
 * 1. Short-Form Intake, News Dispatches, Companion Audio & Carousel OCR
 * 2. Series Stitching & Multi-Voice Briefings (V2 Pods)
 * 3. Story Perspectives & Shared-Audio Layer
 */
export function ShortFormPolicyCard() {
    const shortFormQuery = useShortFormPolicy();
    const perspectivesQuery = useStoryPerspectivesPolicy();
    const updateShortForm = useUpdateShortFormPolicy();
    const updatePerspectives = useUpdateStoryPerspectivesPolicy();

    const sfServer = shortFormQuery.data;
    const spServer = perspectivesQuery.data;

    const [sfDraft, setSfDraft] = useState<ShortFormIntakePolicy | null>(null);
    const [spDraft, setSpDraft] = useState<StoryPerspectivesPolicy | null>(null);

    const sfDirtyPatch = useMemo<UpdateShortFormPolicyRequest>(() => {
        if (!sfServer || !sfDraft) return {};
        const patch: UpdateShortFormPolicyRequest = {};
        if (sfDraft.enabled !== sfServer.enabled) patch.enabled = sfDraft.enabled;
        if (sfDraft.min_transcript_words_news !== sfServer.min_transcript_words_news) {
            patch.min_transcript_words_news = sfDraft.min_transcript_words_news;
        }
        if (sfDraft.min_speech_wpm_pods !== sfServer.min_speech_wpm_pods) {
            patch.min_speech_wpm_pods = sfDraft.min_speech_wpm_pods;
        }
        if (sfDraft.max_daily_posts_per_source !== sfServer.max_daily_posts_per_source) {
            patch.max_daily_posts_per_source = sfDraft.max_daily_posts_per_source;
        }
        if (sfDraft.rehost_cover_images !== sfServer.rehost_cover_images) {
            patch.rehost_cover_images = sfDraft.rehost_cover_images;
        }
        if (sfDraft.enable_dispatch_companion_audio !== sfServer.enable_dispatch_companion_audio) {
            patch.enable_dispatch_companion_audio = sfDraft.enable_dispatch_companion_audio;
        }
        if (sfDraft.max_companion_audio_sec !== sfServer.max_companion_audio_sec) {
            patch.max_companion_audio_sec = sfDraft.max_companion_audio_sec;
        }
        if (sfDraft.enable_carousel_ocr !== sfServer.enable_carousel_ocr) {
            patch.enable_carousel_ocr = sfDraft.enable_carousel_ocr;
        }
        if (sfDraft.min_carousel_ocr_confidence !== sfServer.min_carousel_ocr_confidence) {
            patch.min_carousel_ocr_confidence = sfDraft.min_carousel_ocr_confidence;
        }
        if (sfDraft.min_carousel_word_count !== sfServer.min_carousel_word_count) {
            patch.min_carousel_word_count = sfDraft.min_carousel_word_count;
        }
        if (sfDraft.max_carousel_slides !== sfServer.max_carousel_slides) {
            patch.max_carousel_slides = sfDraft.max_carousel_slides;
        }
        if (sfDraft.enable_series_stitching !== sfServer.enable_series_stitching) {
            patch.enable_series_stitching = sfDraft.enable_series_stitching;
        }
        if (sfDraft.enable_multi_voice_briefings !== sfServer.enable_multi_voice_briefings) {
            patch.enable_multi_voice_briefings = sfDraft.enable_multi_voice_briefings;
        }
        if (sfDraft.series_buffer_window_hours !== sfServer.series_buffer_window_hours) {
            patch.series_buffer_window_hours = sfDraft.series_buffer_window_hours;
        }
        if (sfDraft.min_series_cohesion !== sfServer.min_series_cohesion) {
            patch.min_series_cohesion = sfDraft.min_series_cohesion;
        }
        return patch;
    }, [sfServer, sfDraft]);

    const spDirtyPatch = useMemo<UpdateStoryPerspectivesPolicyRequest>(() => {
        if (!spServer || !spDraft) return {};
        const patch: UpdateStoryPerspectivesPolicyRequest = {};
        if (spDraft.enabled !== spServer.enabled) patch.enabled = spDraft.enabled;
        if (spDraft.max_reactions_per_story !== spServer.max_reactions_per_story) {
            patch.max_reactions_per_story = spDraft.max_reactions_per_story;
        }
        if (spDraft.max_per_creator_per_story !== spServer.max_per_creator_per_story) {
            patch.max_per_creator_per_story = spDraft.max_per_creator_per_story;
        }
        if (spDraft.min_cosine_attach !== spServer.min_cosine_attach) {
            patch.min_cosine_attach = spDraft.min_cosine_attach;
        }
        if (spDraft.allow_standalone_story !== spServer.allow_standalone_story) {
            patch.allow_standalone_story = spDraft.allow_standalone_story;
        }
        return patch;
    }, [spServer, spDraft]);

    const sfDirtyCount = Object.keys(sfDirtyPatch).length;
    const spDirtyCount = Object.keys(spDirtyPatch).length;
    const totalDirty = sfDirtyCount + spDirtyCount;
    const isSaving = updateShortForm.isPending || updatePerspectives.isPending;

    useEffect(() => {
        if (sfServer && sfDirtyCount === 0) {
            setSfDraft(sfServer);
        }
    }, [sfServer, sfDirtyCount]);

    useEffect(() => {
        if (spServer && spDirtyCount === 0) {
            setSpDraft(spServer);
        }
    }, [spServer, spDirtyCount]);

    const handleDiscard = () => {
        if (sfServer) setSfDraft(sfServer);
        if (spServer) setSpDraft(spServer);
    };

    const handleSave = async () => {
        if (totalDirty === 0 || isSaving) return;
        const tasks: Array<Promise<unknown>> = [];
        if (sfDirtyCount > 0) {
            tasks.push(updateShortForm.mutateAsync(sfDirtyPatch));
        }
        if (spDirtyCount > 0) {
            tasks.push(updatePerspectives.mutateAsync(spDirtyPatch));
        }
        await Promise.allSettled(tasks);
    };

    if (shortFormQuery.isLoading && !sfDraft) {
        return (
            <Card>
                <CardContent className="space-y-3 py-6">
                    <Skeleton className="h-8 w-64" />
                    <Skeleton className="h-28 w-full" />
                    <Skeleton className="h-24 w-full" />
                </CardContent>
            </Card>
        );
    }

    if (shortFormQuery.isError && !sfDraft) {
        return (
            <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-5">
                    <div className="flex items-center gap-2 text-xs text-destructive">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>Could not load short-form routing policies. Check CMS connectivity and retry.</span>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                            void shortFormQuery.refetch();
                            void perspectivesQuery.refetch();
                        }}
                    >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        Retry
                    </Button>
                </CardContent>
            </Card>
        );
    }

    if (!sfDraft) {
        return null;
    }

    return (
        <div className="space-y-4">
            {/* Section 1: Intake & News Routing */}
            <Card>
                <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <Film className="h-4 w-4 text-muted-foreground" />
                            <CardTitle className="text-base">
                                Intake &amp; News Routing Policy
                            </CardTitle>
                        </div>
                        <div className="flex items-center gap-3">
                            <Badge variant={sfDraft.enabled ? 'success' : 'secondary'}>
                                {sfDraft.enabled ? 'Enabled' : 'Safe-Off'}
                            </Badge>
                            <Switch
                                checked={sfDraft.enabled}
                                disabled={isSaving}
                                aria-label="Enable short-form intake"
                                onCheckedChange={(enabled) =>
                                    setSfDraft((prev) => (prev ? { ...prev, enabled } : prev))
                                }
                            />
                        </div>
                    </div>
                    <CardDescription>
                        Controls TikTok &amp; Instagram fetchers, S3 cover re-hosting, News Dispatch companion audio, and Carousel OCR thresholds.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-min-words" className="text-xs">
                            Min words (News)
                        </Label>
                        <Input
                            id="sf-min-words"
                            type="number"
                            min={0}
                            value={sfDraft.min_transcript_words_news}
                            onChange={(e) =>
                                setSfDraft((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              min_transcript_words_news: clampInt(
                                                  e.target.value,
                                                  0,
                                                  10000,
                                                  0,
                                              ),
                                          }
                                        : prev,
                                )
                            }
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-min-wpm" className="text-xs">
                            Min speech WPM (Pods)
                        </Label>
                        <Input
                            id="sf-min-wpm"
                            type="number"
                            min={0}
                            value={sfDraft.min_speech_wpm_pods}
                            onChange={(e) =>
                                setSfDraft((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              min_speech_wpm_pods: clampInt(
                                                  e.target.value,
                                                  0,
                                                  500,
                                                  0,
                                              ),
                                          }
                                        : prev,
                                )
                            }
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-max-daily" className="text-xs">
                            Max daily posts / source
                        </Label>
                        <Input
                            id="sf-max-daily"
                            type="number"
                            min={1}
                            value={sfDraft.max_daily_posts_per_source}
                            onChange={(e) =>
                                setSfDraft((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              max_daily_posts_per_source: clampInt(
                                                  e.target.value,
                                                  1,
                                                  500,
                                                  1,
                                              ),
                                          }
                                        : prev,
                                )
                            }
                        />
                    </div>
                    <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                        <span className="text-xs font-medium">Re-host covers to S3</span>
                        <Switch
                            checked={sfDraft.rehost_cover_images}
                            disabled={isSaving}
                            onCheckedChange={(rehost_cover_images) =>
                                setSfDraft((prev) => (prev ? { ...prev, rehost_cover_images } : prev))
                            }
                        />
                    </label>
                    <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                        <span className="text-xs font-medium">Companion audio (Dispatches)</span>
                        <Switch
                            checked={sfDraft.enable_dispatch_companion_audio}
                            disabled={isSaving}
                            onCheckedChange={(enable_dispatch_companion_audio) =>
                                setSfDraft((prev) =>
                                    prev ? { ...prev, enable_dispatch_companion_audio } : prev,
                                )
                            }
                        />
                    </label>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-max-companion-audio" className="text-xs">
                            Max companion audio (sec)
                        </Label>
                        <Input
                            id="sf-max-companion-audio"
                            type="number"
                            min={0}
                            value={sfDraft.max_companion_audio_sec}
                            onChange={(e) =>
                                setSfDraft((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              max_companion_audio_sec: clampInt(
                                                  e.target.value,
                                                  0,
                                                  600,
                                                  0,
                                              ),
                                          }
                                        : prev,
                                )
                            }
                        />
                    </div>
                    <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                        <span className="text-xs font-medium">Carousel OCR articles</span>
                        <Switch
                            checked={sfDraft.enable_carousel_ocr}
                            disabled={isSaving}
                            onCheckedChange={(enable_carousel_ocr) =>
                                setSfDraft((prev) => (prev ? { ...prev, enable_carousel_ocr } : prev))
                            }
                        />
                    </label>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-min-carousel-conf" className="text-xs">
                            Min OCR confidence (0–1)
                        </Label>
                        <Input
                            id="sf-min-carousel-conf"
                            type="number"
                            step="0.05"
                            min={0}
                            max={1}
                            value={sfDraft.min_carousel_ocr_confidence}
                            onChange={(e) =>
                                setSfDraft((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              min_carousel_ocr_confidence: clampFloat(
                                                  e.target.value,
                                                  0,
                                                  1,
                                                  0.55,
                                              ),
                                          }
                                        : prev,
                                )
                            }
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-min-carousel-words" className="text-xs">
                            Min carousel OCR words
                        </Label>
                        <Input
                            id="sf-min-carousel-words"
                            type="number"
                            min={0}
                            value={sfDraft.min_carousel_word_count}
                            onChange={(e) =>
                                setSfDraft((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              min_carousel_word_count: clampInt(
                                                  e.target.value,
                                                  0,
                                                  5000,
                                                  0,
                                              ),
                                          }
                                        : prev,
                                )
                            }
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-max-carousel-slides" className="text-xs">
                            Max carousel slides (2–12)
                        </Label>
                        <Input
                            id="sf-max-carousel-slides"
                            type="number"
                            min={2}
                            max={12}
                            value={sfDraft.max_carousel_slides}
                            onChange={(e) =>
                                setSfDraft((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              max_carousel_slides: clampInt(
                                                  e.target.value,
                                                  2,
                                                  12,
                                                  12,
                                              ),
                                          }
                                        : prev,
                                )
                            }
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Section 2: Pods Routing (Series Stitching & Multi-Voice Briefings) */}
            <Card>
                <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <Layers className="h-4 w-4 text-muted-foreground" />
                            <CardTitle className="text-base">
                                Pods Routing · Series Stitching &amp; Multi-Voice Briefings
                            </CardTitle>
                        </div>
                        <Badge
                            variant={
                                sfDraft.enable_series_stitching || sfDraft.enable_multi_voice_briefings
                                    ? 'success'
                                    : 'secondary'
                            }
                        >
                            {sfDraft.enable_series_stitching || sfDraft.enable_multi_voice_briefings
                                ? 'Opt-In Active'
                                : 'Off (Default)'}
                        </Badge>
                    </div>
                    <CardDescription>
                        Stitches coherent sequential Part 1..N creator posts (270s–2400s) or multi-voice story takes into audio-first Pods episodes.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                        <span className="text-xs font-medium">Same-creator series stitching</span>
                        <Switch
                            checked={sfDraft.enable_series_stitching}
                            disabled={isSaving}
                            aria-label="Enable same-creator series stitching"
                            onCheckedChange={(enable_series_stitching) =>
                                setSfDraft((prev) =>
                                    prev ? { ...prev, enable_series_stitching } : prev,
                                )
                            }
                        />
                    </label>
                    <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                        <span className="text-xs font-medium">Multi-voice story briefings</span>
                        <Switch
                            checked={sfDraft.enable_multi_voice_briefings}
                            disabled={isSaving}
                            aria-label="Enable multi-voice story briefings"
                            onCheckedChange={(enable_multi_voice_briefings) =>
                                setSfDraft((prev) =>
                                    prev ? { ...prev, enable_multi_voice_briefings } : prev,
                                )
                            }
                        />
                    </label>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-series-window" className="text-xs">
                            Buffer window (hours, 1–168)
                        </Label>
                        <Input
                            id="sf-series-window"
                            type="number"
                            min={1}
                            max={168}
                            value={sfDraft.series_buffer_window_hours}
                            onChange={(e) =>
                                setSfDraft((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              series_buffer_window_hours: clampInt(
                                                  e.target.value,
                                                  1,
                                                  168,
                                                  48,
                                              ),
                                          }
                                        : prev,
                                )
                            }
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="sf-series-cohesion" className="text-xs">
                            Min cohesion (0.50–0.95)
                        </Label>
                        <Input
                            id="sf-series-cohesion"
                            type="number"
                            step="0.01"
                            min={0.5}
                            max={0.95}
                            value={sfDraft.min_series_cohesion}
                            onChange={(e) =>
                                setSfDraft((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              min_series_cohesion: clampFloat(
                                                  e.target.value,
                                                  0.5,
                                                  0.95,
                                                  0.75,
                                              ),
                                          }
                                        : prev,
                                )
                            }
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Section 3: Story Perspectives & Shared-Audio */}
            {spDraft && (
                <Card>
                    <CardHeader className="pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <MessageSquareQuote className="h-4 w-4 text-muted-foreground" />
                                <CardTitle className="text-base">
                                    Story Perspectives &amp; Shared-Audio Policy
                                </CardTitle>
                            </div>
                            <div className="flex items-center gap-3">
                                <Badge variant={spDraft.enabled ? 'success' : 'secondary'}>
                                    {spDraft.enabled ? 'Enabled' : 'Kill-Switch Off'}
                                </Badge>
                                <Switch
                                    checked={spDraft.enabled}
                                    disabled={isSaving}
                                    aria-label="Enable story perspectives layer"
                                    onCheckedChange={(enabled) =>
                                        setSpDraft((prev) => (prev ? { ...prev, enabled } : prev))
                                    }
                                />
                            </div>
                        </div>
                        <CardDescription>
                            Controls creator reaction attachment to existing News stories, anti-astroturf caps, and shared-audio linking.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="sp-max-reactions" className="text-xs">
                                Max perspectives / story (1–20)
                            </Label>
                            <Input
                                id="sp-max-reactions"
                                type="number"
                                min={1}
                                max={20}
                                value={spDraft.max_reactions_per_story}
                                onChange={(e) =>
                                    setSpDraft((prev) =>
                                        prev
                                            ? {
                                                  ...prev,
                                                  max_reactions_per_story: clampInt(
                                                      e.target.value,
                                                      1,
                                                      20,
                                                      5,
                                                  ),
                                              }
                                            : prev,
                                    )
                                }
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="sp-max-per-creator" className="text-xs">
                                Max / creator / story (1–3)
                            </Label>
                            <Input
                                id="sp-max-per-creator"
                                type="number"
                                min={1}
                                max={3}
                                value={spDraft.max_per_creator_per_story}
                                onChange={(e) =>
                                    setSpDraft((prev) =>
                                        prev
                                            ? {
                                                  ...prev,
                                                  max_per_creator_per_story: clampInt(
                                                      e.target.value,
                                                      1,
                                                      3,
                                                      1,
                                                  ),
                                              }
                                            : prev,
                                    )
                                }
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="sp-min-cosine" className="text-xs">
                                Min cosine attach (0.50–0.95)
                            </Label>
                            <Input
                                id="sp-min-cosine"
                                type="number"
                                step="0.01"
                                min={0.5}
                                max={0.95}
                                value={spDraft.min_cosine_attach}
                                onChange={(e) =>
                                    setSpDraft((prev) =>
                                        prev
                                            ? {
                                                  ...prev,
                                                  min_cosine_attach: clampFloat(
                                                      e.target.value,
                                                      0.5,
                                                      0.95,
                                                      0.72,
                                                  ),
                                              }
                                            : prev,
                                    )
                                }
                            />
                        </div>
                        <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                            <div className="space-y-0.5">
                                <span className="block text-xs font-medium">Allow standalone stories</span>
                                <span className="block text-[11px] text-muted-foreground">
                                    Keep off to prevent orphan reaction slides
                                </span>
                            </div>
                            <Switch
                                checked={spDraft.allow_standalone_story}
                                disabled={isSaving}
                                aria-label="Allow standalone reaction stories"
                                onCheckedChange={(allow_standalone_story) =>
                                    setSpDraft((prev) =>
                                        prev ? { ...prev, allow_standalone_story } : prev,
                                    )
                                }
                            />
                        </label>
                    </CardContent>
                </Card>
            )}

            {/* Unified Save / Discard Action Bar */}
            <div
                className={
                    totalDirty > 0
                        ? 'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/[0.04] px-4 py-3'
                        : 'flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/80 px-4 py-3'
                }
            >
                <div className="text-xs text-muted-foreground">
                    {totalDirty > 0 ? (
                        <span className="font-medium text-foreground">
                            {totalDirty} unsaved {totalDirty === 1 ? 'change' : 'changes'} across short-form policies
                        </span>
                    ) : (
                        <span>All short-form routing &amp; perspectives policies are saved.</span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={totalDirty === 0 || isSaving}
                        onClick={handleDiscard}
                    >
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        Discard
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        disabled={totalDirty === 0 || isSaving}
                        onClick={() => void handleSave()}
                    >
                        {isSaving ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <Save className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Save changes
                    </Button>
                </div>
            </div>
        </div>
    );
}
