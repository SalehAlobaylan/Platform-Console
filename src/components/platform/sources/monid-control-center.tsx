'use client';

import { useState } from 'react';
import Link from '@/lib/console-link';
import {
    ChevronDown,
    ChevronRight,
    ExternalLink,
    Layers,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Zap,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DecisionEnginePanel } from '@/components/platform/economics/decision-engine-panel';
import { ExternalProvidersPanel } from '@/components/platform/economics/external-providers-panel';
import { PlatformQuickControls } from '@/components/platform/sources/platform-quick-controls';
import { PullingEnvironmentBar } from '@/components/platform/sources/pulling/pulling-environment-bar';
import { useAuth } from '@/hooks/use-auth';
import { usePullingEnvironment } from '@/hooks/use-pulling-environment';

const TIER_EXPLAINERS = [
    {
        tier: 'Tier 0 · Native Free',
        badge: 'Default On',
        badgeVariant: 'success' as const,
        icon: ShieldCheck,
        summary: 'Direct RSS/Atom, public Telegram MTProto, and native yt-dlp/RSS pulls with zero third-party cost.',
    },
    {
        tier: 'Tier 1 · Monid Free Burst',
        badge: 'Opt-in / Cap',
        badgeVariant: 'info' as const,
        icon: Sparkles,
        summary: 'Monid free daily quota for Instagram Reels & posts, Reddit subreddits, YouTube backup, and TikTok transcripts/comments.',
    },
    {
        tier: 'Tier 2 · Monid Paid',
        badge: 'Guarded Cap',
        badgeVariant: 'warning' as const,
        icon: Zap,
        summary: 'Guarded paid adapters ($0.00015–$0.0045/call) for TikTok creator profiles, Telegram/X fallback, and Instagram paid overflow.',
    },
    {
        tier: 'Tier 3 · Official API',
        badge: 'Fallback',
        badgeVariant: 'secondary' as const,
        icon: Layers,
        summary: 'Official platform APIs (YouTube Data API v3, Reddit OAuth, X API v2) used when enabled and credentials exist.',
    },
];

/**
 * MonidControlCenter — simple-first platform controls up front (1-click enable for
 * TikTok, Instagram, Reddit, Telegram, YouTube, X) with full per-capability matrix,
 * adapter health telemetry, and Decision Engine tucked cleanly under Advanced Controls.
 */
export function MonidControlCenter() {
    const pullingEnv = usePullingEnvironment();
    const { user } = useAuth();
    const [showAdvanced, setShowAdvanced] = useState(false);

    const canEdit =
        user?.role === 'admin' ||
        Boolean(
            user?.permissions?.some(
                (p) => p === 'content:write' || p === '*' || p === '*:*',
            ),
        );

    return (
        <div className="space-y-5">
            {/* Live Pulling Environment & Rolling Budget */}
            <PullingEnvironmentBar category="all" data={pullingEnv.data} hideConfigureLink />

            {/* Simple-First One-Click Platform Controls */}
            <PlatformQuickControls pullingEnv={pullingEnv.data} canEdit={canEdit} />

            {/* Progressive Disclosure: Advanced Per-Capability Matrix & Decision Engine */}
            <Card className="border-dashed">
                <CardHeader className="py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={() => setShowAdvanced((v) => !v)}
                            className="flex items-center gap-2.5 text-left"
                        >
                            {showAdvanced ? (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            ) : (
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            )}
                            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold">
                                        Advanced Controls
                                    </span>
                                    <Badge variant="outline" className="text-[10px]">
                                        21 Capabilities · Cost Caps · Adapter Health · Decision Engine
                                    </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Fine-tune individual capability tiers, custom USD ceilings, daily soft caps, and Monid Jev decision routing.
                                </p>
                            </div>
                        </button>

                        <div className="flex items-center gap-2">
                            <Link
                                href="/platform/economics"
                                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                            >
                                Full Economics
                                <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setShowAdvanced((v) => !v)}
                            >
                                {showAdvanced ? 'Hide Advanced' : 'Show Advanced'}
                            </Button>
                        </div>
                    </div>
                </CardHeader>

                {showAdvanced && (
                    <CardContent className="space-y-6 border-t pt-5">
                        <div className="space-y-2">
                            <div>
                                <CardTitle className="text-sm">
                                    How Wahb Pulling &amp; Monid Tiers Resolve
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Every capability resolves in strict tier order (Tier 0 → Tier 1 → Tier 2 → Tier 3) with hard per-call USD caps and automatic circuit breakers.
                                </CardDescription>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                {TIER_EXPLAINERS.map(
                                    ({ tier, badge, badgeVariant, icon: Icon, summary }) => (
                                        <div key={tier} className="rounded-lg border bg-muted/20 p-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                                                    <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                                                    {tier}
                                                </span>
                                                <Badge variant={badgeVariant} className="text-[10px]">
                                                    {badge}
                                                </Badge>
                                            </div>
                                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                                                {summary}
                                            </p>
                                        </div>
                                    ),
                                )}
                            </div>
                        </div>

                        <ExternalProvidersPanel />

                        <DecisionEnginePanel canEdit={canEdit} />
                    </CardContent>
                )}
            </Card>
        </div>
    );
}
