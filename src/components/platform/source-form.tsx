'use client';

import Link from '@/lib/console-link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ExternalLink, Loader2, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePullingEnvironment } from '@/hooks/use-pulling-environment';
import { cn } from '@/lib/utils';
import type { ContentSource, NormalizationMode, SourceType } from '@/types/platform/source';
import { NORMALIZATION_MODE_LABELS, SOURCE_TYPE_LABELS } from '@/types/platform/source';

const sourceSchema = z.object({
    name: z.string().min(1, 'Name is required'),
    type: z.enum(['RSS', 'PODCAST', 'YOUTUBE', 'TWITTER', 'REDDIT', 'TELEGRAM', 'TIKTOK', 'INSTAGRAM', 'MANUAL'] as const),
    normalization_mode: z.enum(['auto_route', 'news_dispatches_only', 'news_and_digest_pods', 'long_pods_only', 'clip_radar_only'] as const).optional(),
    is_verified_official: z.boolean().default(false),
    feed_url: z.string().url('Must be a valid URL').optional().or(z.literal('')),
    image_url: z.string().url('Must be a valid URL').optional().or(z.literal('')),
    fetch_interval_minutes: z.coerce.number().min(1, 'Minimum 1 minute'),
    is_active: z.boolean(),
    media_acquisition_mode: z.enum(['inherit', 'automatic', 'manual']).default('inherit'),
    telegram_channel_username: z.string().optional(),
    telegram_min_duration_sec: z.coerce.number().min(1, 'Minimum 1 second').optional(),
    telegram_max_duration_sec: z.coerce.number().min(1, 'Minimum 1 second').optional(),
    telegram_media_audio: z.boolean().default(true),
    telegram_media_voice: z.boolean().default(true),
    telegram_media_video: z.boolean().default(false),
    telegram_media_photo: z.boolean().default(false),
    telegram_media_text: z.boolean().default(false),
    telegram_max_results: z.coerce.number().min(1, 'Minimum 1').max(200, 'Maximum 200').optional(),
    telegram_max_age_hours: z.coerce.number().min(1, 'Minimum 1 hour').optional(),
    telegram_min_text_length: z.coerce.number().min(1, 'Minimum 1').max(2000, 'Maximum 2000').optional(),
    youtube_max_results: z.coerce.number().min(1, 'Minimum 1').max(50, 'Maximum 50').optional(),
    youtube_max_age_hours: z.coerce.number().min(1, 'Minimum 1 hour').optional(),
    youtube_min_duration_minutes: z.coerce.number().min(0, 'Minimum 0').optional(),
    youtube_max_duration_minutes: z.coerce.number().min(1, 'Minimum 1 minute').optional(),
});

type SourceFormData = z.infer<typeof sourceSchema>;
type SourceFormSubmitData = {
    name: SourceFormData['name'];
    type: SourceFormData['type'];
    normalization_mode?: NormalizationMode;
    is_verified_official?: boolean;
    feed_url?: string;
    image_url?: string;
    fetch_interval_minutes: SourceFormData['fetch_interval_minutes'];
    is_active: SourceFormData['is_active'];
    media_acquisition_mode?: SourceFormData['media_acquisition_mode'];
    api_config?: Record<string, unknown>;
};

interface SourceFormProps {
    source?: ContentSource;
    onSubmit: (data: SourceFormSubmitData) => void;
    isLoading?: boolean;
}

export function SourceForm({ source, onSubmit, isLoading }: SourceFormProps) {
    const pullingEnv = usePullingEnvironment();
    const sourceApiConfig = source?.api_config as Record<string, unknown> | undefined;
    const sourceMediaTypes = Array.isArray(sourceApiConfig?.['media_types'])
        ? sourceApiConfig?.['media_types'].filter(
            (value): value is string => typeof value === 'string'
        )
        : [];

    const {
        register,
        handleSubmit,
        setValue,
        watch,
        formState: { errors },
    } = useForm<SourceFormData>({
        resolver: zodResolver(sourceSchema),
        defaultValues: {
            name: source?.name || '',
            type: source?.type || 'RSS',
            normalization_mode: source?.normalization_mode || 'auto_route',
            is_verified_official: source?.is_verified_official ?? false,
            feed_url: source?.feed_url || '',
            image_url: source?.image_url || '',
            fetch_interval_minutes: source?.fetch_interval_minutes || 60,
            is_active: source?.is_active ?? true,
            media_acquisition_mode: source?.media_acquisition_mode ?? 'inherit',
            telegram_channel_username: typeof sourceApiConfig?.['channel_username'] === 'string'
                ? sourceApiConfig['channel_username']
                : '',
            telegram_min_duration_sec: typeof sourceApiConfig?.['min_duration_sec'] === 'number'
                ? sourceApiConfig['min_duration_sec']
                : 120,
            telegram_max_duration_sec: typeof sourceApiConfig?.['max_duration_sec'] === 'number'
                ? sourceApiConfig['max_duration_sec']
                : undefined,
            telegram_media_audio: sourceMediaTypes.length === 0 || sourceMediaTypes.includes('audio'),
            telegram_media_voice: sourceMediaTypes.length === 0 || sourceMediaTypes.includes('voice'),
            telegram_media_video: sourceMediaTypes.includes('video'),
            telegram_media_photo: sourceMediaTypes.includes('photo'),
            telegram_media_text: sourceMediaTypes.includes('text'),
            telegram_max_results: typeof sourceApiConfig?.['max_results'] === 'number'
                ? sourceApiConfig['max_results']
                : undefined,
            telegram_max_age_hours: typeof sourceApiConfig?.['max_age_hours'] === 'number'
                ? sourceApiConfig['max_age_hours']
                : undefined,
            telegram_min_text_length: typeof sourceApiConfig?.['min_text_length'] === 'number'
                ? sourceApiConfig['min_text_length']
                : undefined,
            youtube_max_results: typeof sourceApiConfig?.['max_results'] === 'number'
                ? sourceApiConfig['max_results']
                : 20,
            youtube_max_age_hours: typeof sourceApiConfig?.['max_age_hours'] === 'number'
                ? sourceApiConfig['max_age_hours']
                : undefined,
            youtube_min_duration_minutes: typeof sourceApiConfig?.['min_duration_minutes'] === 'number'
                ? sourceApiConfig['min_duration_minutes']
                : undefined,
            youtube_max_duration_minutes: typeof sourceApiConfig?.['max_duration_minutes'] === 'number'
                ? sourceApiConfig['max_duration_minutes']
                : undefined,
        },
    });

    const selectedType = watch('type');
    const selectedNormalizationMode = watch('normalization_mode') ?? 'auto_route';
    const isVerifiedOfficial = watch('is_verified_official');
    const isActive = watch('is_active');
    const telegramMediaAudio = watch('telegram_media_audio');
    const telegramMediaVoice = watch('telegram_media_voice');
    const telegramMediaVideo = watch('telegram_media_video');
    const telegramMediaPhoto = watch('telegram_media_photo');
    const telegramMediaText = watch('telegram_media_text');

    // Duration fields are only relevant when fetching timed media (audio / voice / video)
    const showDurationFields = telegramMediaAudio || telegramMediaVoice || telegramMediaVideo;
    // Text limit fields only relevant when text posts are enabled
    const showTextLimits = telegramMediaText;

    const showFeedUrl = ['RSS', 'PODCAST', 'YOUTUBE', 'TELEGRAM', 'TIKTOK', 'INSTAGRAM'].includes(selectedType);
    const showShortFormConfig = selectedType === 'TIKTOK' || selectedType === 'INSTAGRAM';
    const showTelegramConfig = selectedType === 'TELEGRAM';
    const showYoutubeConfig = selectedType === 'YOUTUBE';

    const submitForm = (data: SourceFormData) => {
        const isShortForm = data.type === 'TIKTOK' || data.type === 'INSTAGRAM';
        const payload: SourceFormSubmitData = {
            name: data.name,
            type: data.type,
            ...(isShortForm ? { normalization_mode: data.normalization_mode || 'auto_route' } : {}),
            is_verified_official: data.is_verified_official,
            fetch_interval_minutes: data.fetch_interval_minutes,
            is_active: data.is_active,
            media_acquisition_mode: data.media_acquisition_mode,
            feed_url: data.feed_url || undefined,
            image_url: data.image_url || undefined,
        };

        if (data.type === 'TELEGRAM') {
            const mediaTypes = [
                data.telegram_media_audio ? 'audio' : null,
                data.telegram_media_voice ? 'voice' : null,
                data.telegram_media_video ? 'video' : null,
                data.telegram_media_photo ? 'photo' : null,
                data.telegram_media_text ? 'text' : null,
            ].filter((value): value is 'audio' | 'voice' | 'video' | 'photo' | 'text' => value !== null);

            const hasDurationMedia = data.telegram_media_audio || data.telegram_media_voice || data.telegram_media_video;

            payload.api_config = {
                channel_username: data.telegram_channel_username?.trim() || undefined,
                ...(hasDurationMedia ? {
                    min_duration_sec: data.telegram_min_duration_sec || 120,
                    max_duration_sec: data.telegram_max_duration_sec || undefined,
                } : {}),
                media_types: mediaTypes.length > 0 ? mediaTypes : ['audio', 'voice'],
                ...(data.telegram_max_results ? { max_results: data.telegram_max_results } : {}),
                ...(data.telegram_max_age_hours ? { max_age_hours: data.telegram_max_age_hours } : {}),
                ...(data.telegram_min_text_length ? { min_text_length: data.telegram_min_text_length } : {}),
            };
        } else if (data.type === 'YOUTUBE') {
            payload.api_config = {
                ...(data.youtube_max_results ? { max_results: data.youtube_max_results } : {}),
                ...(data.youtube_max_age_hours ? { max_age_hours: data.youtube_max_age_hours } : {}),
                ...(data.youtube_min_duration_minutes ? { min_duration_minutes: data.youtube_min_duration_minutes } : {}),
                ...(data.youtube_max_duration_minutes ? { max_duration_minutes: data.youtube_max_duration_minutes } : {}),
            };
        } else {
            payload.api_config = source?.api_config;
        }

        onSubmit(payload);
    };

    return (
        <form onSubmit={handleSubmit(submitForm)} className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>Source Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="name">Name</Label>
                            <Input
                                id="name"
                                placeholder="My RSS Feed"
                                {...register('name')}
                                disabled={isLoading}
                            />
                            {errors.name && (
                                <p className="text-sm text-destructive">{errors.name.message}</p>
                            )}
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="type">Type</Label>
                            <Select
                                value={selectedType}
                                onValueChange={(value) => setValue('type', value as SourceType)}
                                disabled={isLoading}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Select type" />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.entries(SOURCE_TYPE_LABELS).map(([value, label]) => (
                                        <SelectItem key={value} value={value}>
                                            {label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {errors.type && (
                                <p className="text-sm text-destructive">{errors.type.message}</p>
                            )}
                        </div>
                    </div>

                    {showShortFormConfig && (
                        <Card className="border-dashed">
                            <CardHeader className="pb-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                                        Short-Form Routing &amp; Monid
                                    </CardTitle>
                                    <Link
                                        href="/platform/sources?tab=monid"
                                        className={cn(
                                            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-80',
                                            pullingEnv.data?.monid_configured === false
                                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                                                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                        )}
                                    >
                                        <Sparkles className="h-3 w-3" />
                                        {pullingEnv.data === undefined
                                            ? 'Monid Mesh'
                                            : pullingEnv.data.monid_configured
                                              ? 'Monid Connected · Configure'
                                              : 'Monid Key Missing · Configure'}
                                        <ExternalLink className="h-2.5 w-2.5" />
                                    </Link>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                <Label htmlFor="normalization_mode">Normalization Mode</Label>
                                <Select
                                    value={selectedNormalizationMode}
                                    onValueChange={(value) => setValue('normalization_mode', value as NormalizationMode)}
                                    disabled={isLoading}
                                >
                                    <SelectTrigger id="normalization_mode">
                                        <SelectValue placeholder="Select normalization mode" />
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
                                    Controls whether short-form clips are auto-routed across News Dispatches, Long Pods, and Clip Radar, or pinned to a single destination.
                                </p>
                                {errors.normalization_mode && (
                                    <p className="text-sm text-destructive">{errors.normalization_mode.message}</p>
                                )}
                                <label className="mt-3 flex items-start gap-2.5 rounded-md border p-3 text-sm">
                                    <Checkbox
                                        checked={isVerifiedOfficial}
                                        onCheckedChange={(checked) => setValue('is_verified_official', Boolean(checked))}
                                        disabled={isLoading}
                                    />
                                    <span className="space-y-0.5">
                                        <span className="block font-medium">Verified official account</span>
                                        <span className="block text-xs text-muted-foreground">
                                            Grants fast-lane editorial lead priority for official ministry, agency, or spokesperson dispatches.
                                        </span>
                                    </span>
                                </label>
                            </CardContent>
                        </Card>
                    )}

                    {showFeedUrl && (
                        <div className="space-y-2">
                            <Label htmlFor="feed_url">
                                {selectedType === 'TELEGRAM'
                                    ? 'Channel URL'
                                    : showShortFormConfig
                                      ? 'Profile URL'
                                      : 'Feed URL'}
                            </Label>
                            <Input
                                id="feed_url"
                                type="url"
                                placeholder={
                                    selectedType === 'TELEGRAM'
                                        ? 'https://t.me/channel_name'
                                        : showShortFormConfig
                                          ? 'Creator profile URL'
                                          : 'https://example.com/feed.xml'
                                }
                                {...register('feed_url')}
                                disabled={isLoading}
                            />
                            {errors.feed_url && (
                                <p className="text-sm text-destructive">{errors.feed_url.message}</p>
                            )}
                        </div>
                    )}

                    <div className="space-y-2">
                        <Label htmlFor="image_url">Source Image URL</Label>
                        <Input
                            id="image_url"
                            type="url"
                            placeholder="https://example.com/logo.png"
                            {...register('image_url')}
                            disabled={isLoading}
                        />
                        <p className="text-xs text-muted-foreground">
                            Used on News cards when an item does not provide its own image.
                        </p>
                        {errors.image_url && (
                            <p className="text-sm text-destructive">{errors.image_url.message}</p>
                        )}
                    </div>

                    {['YOUTUBE', 'PODCAST', 'TELEGRAM'].includes(selectedType) && (
                        <div className="space-y-2">
                            <Label htmlFor="media_acquisition_mode">Media acquisition</Label>
                            <Select
                                value={watch('media_acquisition_mode')}
                                onValueChange={(value) => setValue('media_acquisition_mode', value as 'inherit' | 'automatic' | 'manual')}
                                disabled={isLoading}
                            >
                                <SelectTrigger id="media_acquisition_mode">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="inherit">Inherit tenant default</SelectItem>
                                    <SelectItem value="automatic">Automatic download and processing</SelectItem>
                                    <SelectItem value="manual">Preview first; require approval</SelectItem>
                                </SelectContent>
                            </Select>
                            <p className="text-xs text-muted-foreground">
                                Discovery metadata is always saved. Manual mode does not download media until you approve an item.
                            </p>
                        </div>
                    )}

                    {showTelegramConfig && (
                        <div className="grid gap-4 md:grid-cols-2" data-testid="telegram-config">
                            <div className="space-y-2">
                                <Label htmlFor="telegram_channel_username">Channel Username (optional)</Label>
                                <Input
                                    id="telegram_channel_username"
                                    placeholder="@channel_name"
                                    {...register('telegram_channel_username')}
                                    disabled={isLoading}
                                />
                                <p className="text-xs text-muted-foreground">
                                    Leave empty to derive from Channel URL.
                                </p>
                            </div>
                            {showDurationFields && (
                                <>
                                    <div className="space-y-2">
                                        <Label htmlFor="telegram_min_duration_sec">Minimum Audio Duration (seconds)</Label>
                                        <Input
                                            id="telegram_min_duration_sec"
                                            type="number"
                                            min={1}
                                            {...register('telegram_min_duration_sec')}
                                            disabled={isLoading}
                                        />
                                        {errors.telegram_min_duration_sec && (
                                            <p className="text-sm text-destructive">
                                                {errors.telegram_min_duration_sec.message}
                                            </p>
                                        )}
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="telegram_max_duration_sec">Maximum Duration (seconds, optional)</Label>
                                        <Input
                                            id="telegram_max_duration_sec"
                                            type="number"
                                            min={1}
                                            {...register('telegram_max_duration_sec')}
                                            disabled={isLoading}
                                        />
                                        {errors.telegram_max_duration_sec && (
                                            <p className="text-sm text-destructive">
                                                {errors.telegram_max_duration_sec.message}
                                            </p>
                                        )}
                                    </div>
                                </>
                            )}
                            <div className="space-y-2 md:col-span-2">
                                <Label>Content Types to Fetch</Label>
                                <p className="text-xs text-muted-foreground">
                                    Audio / Voice / Video → <strong>Pods</strong> feed &nbsp;·&nbsp; Text Posts / Photos → <strong>News</strong> feed
                                </p>
                                <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                                    <label className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            checked={telegramMediaAudio}
                                            onCheckedChange={(checked) => setValue('telegram_media_audio', Boolean(checked))}
                                            disabled={isLoading}
                                        />
                                        Audio Files
                                    </label>
                                    <label className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            checked={telegramMediaVoice}
                                            onCheckedChange={(checked) => setValue('telegram_media_voice', Boolean(checked))}
                                            disabled={isLoading}
                                        />
                                        Voice Notes
                                    </label>
                                    <label className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            checked={telegramMediaVideo}
                                            onCheckedChange={(checked) => setValue('telegram_media_video', Boolean(checked))}
                                            disabled={isLoading}
                                        />
                                        Videos
                                    </label>
                                    <label className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            checked={telegramMediaPhoto}
                                            onCheckedChange={(checked) => setValue('telegram_media_photo', Boolean(checked))}
                                            disabled={isLoading}
                                        />
                                        Photos
                                    </label>
                                    <label className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            checked={telegramMediaText}
                                            onCheckedChange={(checked) => setValue('telegram_media_text', Boolean(checked))}
                                            disabled={isLoading}
                                        />
                                        <span>
                                            Text Posts{' '}
                                            <span className="text-muted-foreground">(News)</span>
                                        </span>
                                    </label>
                                </div>
                            </div>
                        </div>
                    )}

                    {showTelegramConfig && (
                        <Card className="border-dashed">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                                    Fetch Limits
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-4 md:grid-cols-2">
                                {/* Max Posts per Fetch — applies to all content types */}
                                <div className="space-y-2">
                                    <Label htmlFor="telegram_max_results">Max Posts per Fetch</Label>
                                    <Input
                                        id="telegram_max_results"
                                        type="number"
                                        min={1}
                                        max={200}
                                        placeholder="50"
                                        {...register('telegram_max_results')}
                                        disabled={isLoading}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        Max messages scanned per fetch cycle (1–200). Default: 50.
                                    </p>
                                    {errors.telegram_max_results && (
                                        <p className="text-sm text-destructive">{errors.telegram_max_results.message}</p>
                                    )}
                                </div>

                                {/* Max Post Age — useful for news channels to avoid pulling history */}
                                <div className="space-y-2">
                                    <Label htmlFor="telegram_max_age_hours">
                                        Max Post Age (hours)
                                    </Label>
                                    <Input
                                        id="telegram_max_age_hours"
                                        type="number"
                                        min={1}
                                        placeholder="e.g. 24"
                                        {...register('telegram_max_age_hours')}
                                        disabled={isLoading}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        Skip posts older than this. Leave empty for no limit.
                                        Recommended for high-volume news channels (e.g. 24 or 48).
                                    </p>
                                    {errors.telegram_max_age_hours && (
                                        <p className="text-sm text-destructive">{errors.telegram_max_age_hours.message}</p>
                                    )}
                                </div>

                                {/* Min Text Length — only relevant for text posts */}
                                {showTextLimits && (
                                    <div className="space-y-2">
                                        <Label htmlFor="telegram_min_text_length">
                                            Min Text Length (characters)
                                        </Label>
                                        <Input
                                            id="telegram_min_text_length"
                                            type="number"
                                            min={1}
                                            max={2000}
                                            placeholder="20"
                                            {...register('telegram_min_text_length')}
                                            disabled={isLoading}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Discard text posts shorter than this (e.g. reactions,
                                            emoji-only). Default: 20.
                                        </p>
                                        {errors.telegram_min_text_length && (
                                            <p className="text-sm text-destructive">{errors.telegram_min_text_length.message}</p>
                                        )}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {showYoutubeConfig && (
                        <Card className="border-dashed">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                                    YouTube Fetch Limits
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-4 md:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="youtube_max_results">Max Videos per Fetch</Label>
                                    <Input
                                        id="youtube_max_results"
                                        type="number"
                                        min={1}
                                        max={50}
                                        placeholder="20"
                                        {...register('youtube_max_results')}
                                        disabled={isLoading}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        Max videos to fetch per cycle (1–50). Default: 20.
                                    </p>
                                    {errors.youtube_max_results && (
                                        <p className="text-sm text-destructive">{errors.youtube_max_results.message}</p>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="youtube_max_age_hours">
                                        Max Video Age (hours)
                                    </Label>
                                    <Input
                                        id="youtube_max_age_hours"
                                        type="number"
                                        min={1}
                                        placeholder="e.g. 24"
                                        {...register('youtube_max_age_hours')}
                                        disabled={isLoading}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        Skip videos older than this. Leave empty for no limit.
                                    </p>
                                    {errors.youtube_max_age_hours && (
                                        <p className="text-sm text-destructive">{errors.youtube_max_age_hours.message}</p>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="youtube_min_duration_minutes">
                                        Min Duration (minutes)
                                    </Label>
                                    <Input
                                        id="youtube_min_duration_minutes"
                                        type="number"
                                        min={0}
                                        placeholder="e.g. 1"
                                        {...register('youtube_min_duration_minutes')}
                                        disabled={isLoading}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        Skip videos shorter than this. Leave empty for no minimum.
                                    </p>
                                    {errors.youtube_min_duration_minutes && (
                                        <p className="text-sm text-destructive">{errors.youtube_min_duration_minutes.message}</p>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="youtube_max_duration_minutes">
                                        Max Duration (minutes)
                                    </Label>
                                    <Input
                                        id="youtube_max_duration_minutes"
                                        type="number"
                                        min={1}
                                        placeholder="e.g. 15"
                                        {...register('youtube_max_duration_minutes')}
                                        disabled={isLoading}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        Skip videos longer than this. Prevents long podcasts from overwhelming FFmpeg.
                                    </p>
                                    {errors.youtube_max_duration_minutes && (
                                        <p className="text-sm text-destructive">{errors.youtube_max_duration_minutes.message}</p>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="fetch_interval_minutes">Fetch Interval (minutes)</Label>
                            <Input
                                id="fetch_interval_minutes"
                                type="number"
                                min={1}
                                {...register('fetch_interval_minutes')}
                                disabled={isLoading}
                            />
                            {errors.fetch_interval_minutes && (
                                <p className="text-sm text-destructive">
                                    {errors.fetch_interval_minutes.message}
                                </p>
                            )}
                        </div>

                        <div className="space-y-2">
                            <Label>Status</Label>
                            <div className="flex items-center gap-4 pt-2">
                                <Button
                                    type="button"
                                    variant={isActive ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => setValue('is_active', true)}
                                    disabled={isLoading}
                                >
                                    Active
                                </Button>
                                <Button
                                    type="button"
                                    variant={!isActive ? 'destructive' : 'outline'}
                                    size="sm"
                                    onClick={() => setValue('is_active', false)}
                                    disabled={isLoading}
                                >
                                    Disabled
                                </Button>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <div className="flex justify-end gap-4">
                <Button type="submit" disabled={isLoading}>
                    {isLoading ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Saving...
                        </>
                    ) : source ? (
                        'Update Source'
                    ) : (
                        'Create Source'
                    )}
                </Button>
            </div>
        </form>
    );
}
