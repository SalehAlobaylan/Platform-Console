'use client';

import { Film } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { useShortFormPolicy, useUpdateShortFormPolicy } from '@/hooks/use-short-form-policy';

export function ShortFormPolicyCard() {
    const { data: policy, isLoading } = useShortFormPolicy();
    const update = useUpdateShortFormPolicy();

    if (isLoading || !policy) {
        return null;
    }

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <Film className="h-4 w-4 text-muted-foreground" />
                        <CardTitle className="text-base">Short-Form Intake Policy (TikTok &amp; Instagram)</CardTitle>
                    </div>
                    <div className="flex items-center gap-3">
                        <Badge variant={policy.enabled ? 'success' : 'secondary'}>
                            {policy.enabled ? 'Enabled' : 'Safe-Off'}
                        </Badge>
                        <Switch
                            checked={policy.enabled}
                            disabled={update.isPending}
                            aria-label="Enable short-form intake"
                            onCheckedChange={(enabled) => update.mutate({ enabled })}
                        />
                    </div>
                </div>
                <CardDescription>
                    Controls whether TikTok and Instagram fetchers run, cover re-hosting to S3, and intake thresholds.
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
                        defaultValue={policy.min_transcript_words_news}
                        onBlur={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (val !== policy.min_transcript_words_news) {
                                update.mutate({ min_transcript_words_news: val });
                            }
                        }}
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
                        defaultValue={policy.min_speech_wpm_pods}
                        onBlur={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (val !== policy.min_speech_wpm_pods) {
                                update.mutate({ min_speech_wpm_pods: val });
                            }
                        }}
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
                        defaultValue={policy.max_daily_posts_per_source}
                        onBlur={(e) => {
                            const val = Math.max(1, Math.floor(Number(e.target.value) || 1));
                            if (val !== policy.max_daily_posts_per_source) {
                                update.mutate({ max_daily_posts_per_source: val });
                            }
                        }}
                    />
                </div>
                <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                    <span className="text-xs font-medium">Re-host covers to S3</span>
                    <Switch
                        checked={policy.rehost_cover_images}
                        disabled={update.isPending}
                        onCheckedChange={(rehost_cover_images) => update.mutate({ rehost_cover_images })}
                    />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                    <span className="text-xs font-medium">Companion audio (Dispatches)</span>
                    <Switch
                        checked={policy.enable_dispatch_companion_audio}
                        disabled={update.isPending}
                        onCheckedChange={(enable_dispatch_companion_audio) =>
                            update.mutate({ enable_dispatch_companion_audio })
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
                        defaultValue={policy.max_companion_audio_sec}
                        onBlur={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (val !== policy.max_companion_audio_sec) {
                                update.mutate({ max_companion_audio_sec: val });
                            }
                        }}
                    />
                </div>
                <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                    <span className="text-xs font-medium">Carousel OCR articles</span>
                    <Switch
                        checked={policy.enable_carousel_ocr}
                        disabled={update.isPending}
                        onCheckedChange={(enable_carousel_ocr) =>
                            update.mutate({ enable_carousel_ocr })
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
                        defaultValue={policy.min_carousel_ocr_confidence}
                        onBlur={(e) => {
                            const raw = Number(e.target.value);
                            const val = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0.55;
                            if (val !== policy.min_carousel_ocr_confidence) {
                                update.mutate({ min_carousel_ocr_confidence: val });
                            }
                        }}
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
                        defaultValue={policy.min_carousel_word_count}
                        onBlur={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (val !== policy.min_carousel_word_count) {
                                update.mutate({ min_carousel_word_count: val });
                            }
                        }}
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
                        defaultValue={policy.max_carousel_slides}
                        onBlur={(e) => {
                            const val = Math.min(12, Math.max(2, Math.floor(Number(e.target.value) || 12)));
                            if (val !== policy.max_carousel_slides) {
                                update.mutate({ max_carousel_slides: val });
                            }
                        }}
                    />
                </div>
            </CardContent>
        </Card>
    );
}
