'use client';

import { MessageSquareQuote } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
    useStoryPerspectivesPolicy,
    useUpdateStoryPerspectivesPolicy,
} from '@/hooks/use-short-form-policy';

export function StoryPerspectivesPolicyCard() {
    const { data: policy, isLoading } = useStoryPerspectivesPolicy();
    const update = useUpdateStoryPerspectivesPolicy();

    if (isLoading || !policy) {
        return null;
    }

    return (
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
                        <Badge variant={policy.enabled ? 'success' : 'secondary'}>
                            {policy.enabled ? 'Enabled' : 'Kill-Switch Off'}
                        </Badge>
                        <Switch
                            checked={policy.enabled}
                            disabled={update.isPending}
                            aria-label="Enable story perspectives layer"
                            onCheckedChange={(enabled) => update.mutate({ enabled })}
                        />
                    </div>
                </div>
                <CardDescription>
                    Controls creator reaction attachment to existing stories, anti-astroturf caps, and shared-audio linking.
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
                        defaultValue={policy.max_reactions_per_story}
                        onBlur={(e) => {
                            const val = Math.min(20, Math.max(1, Math.floor(Number(e.target.value) || 5)));
                            if (val !== policy.max_reactions_per_story) {
                                update.mutate({ max_reactions_per_story: val });
                            }
                        }}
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
                        defaultValue={policy.max_per_creator_per_story}
                        onBlur={(e) => {
                            const val = Math.min(3, Math.max(1, Math.floor(Number(e.target.value) || 1)));
                            if (val !== policy.max_per_creator_per_story) {
                                update.mutate({ max_per_creator_per_story: val });
                            }
                        }}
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
                        defaultValue={policy.min_cosine_attach}
                        onBlur={(e) => {
                            const raw = Number(e.target.value);
                            const val = Number.isFinite(raw)
                                ? Math.round(Math.min(0.95, Math.max(0.5, raw)) * 100) / 100
                                : 0.72;
                            if (val !== policy.min_cosine_attach) {
                                update.mutate({ min_cosine_attach: val });
                            }
                        }}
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
                        checked={policy.allow_standalone_story}
                        disabled={update.isPending}
                        aria-label="Allow standalone reaction stories"
                        onCheckedChange={(allow_standalone_story) =>
                            update.mutate({ allow_standalone_story })
                        }
                    />
                </label>
            </CardContent>
        </Card>
    );
}
