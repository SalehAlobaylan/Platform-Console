'use client';

import { AlertTriangle, Cpu, Globe, Radio, Sparkles, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
    PullingEnvironmentResponse,
    PullingRouteInfo,
    PullOriginCode,
    SourceType,
} from '@/types/platform/source';

export type PullModeOverride = 'auto' | 'monid' | 'native' | 'official';

export function readPullModeOverride(apiConfig?: Record<string, unknown>): PullModeOverride {
    const raw = typeof apiConfig?.pull_mode === 'string' ? apiConfig.pull_mode.toLowerCase().trim() : '';
    if (raw === 'monid' || raw === 'native' || raw === 'official') return raw;
    return 'auto';
}

export function findRouteForSourceType(
    sourceType: string,
    pullingEnv?: PullingEnvironmentResponse | null
): PullingRouteInfo | undefined {
    const key = sourceType.toUpperCase();
    return pullingEnv?.routes?.find((r) => r.source_type.toUpperCase() === key);
}

const ORIGIN_STYLES: Record<
    PullOriginCode,
    { label: string; className: string; icon: typeof Zap }
> = {
    monid_t1_free: {
        label: 'Monid T1 Free',
        className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        icon: Sparkles,
    },
    monid_t2_paid: {
        label: 'Monid T2 Paid',
        className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
        icon: Zap,
    },
    native: {
        label: 'Native',
        className: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
        icon: Globe,
    },
    official_api: {
        label: 'Official API',
        className: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
        icon: Radio,
    },
    enrichment: {
        label: 'Scrapling',
        className: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
        icon: Cpu,
    },
    not_configured: {
        label: 'Needs Setup',
        className: 'border-destructive/30 bg-destructive/10 text-destructive',
        icon: AlertTriangle,
    },
};

export function getOriginMeta(code: PullOriginCode) {
    return ORIGIN_STYLES[code] ?? ORIGIN_STYLES.not_configured;
}

interface PullOriginBadgeProps {
    sourceType: SourceType | string;
    apiConfig?: Record<string, unknown>;
    pullingEnv?: PullingEnvironmentResponse | null;
    /** Explicit origin override (e.g. when rendering from a live pull_trace). */
    originCode?: PullOriginCode | 'unknown';
    originLabel?: string;
    compact?: boolean;
    className?: string;
}

export function PullOriginBadge({
    sourceType,
    apiConfig,
    pullingEnv,
    originCode,
    originLabel,
    compact = false,
    className,
}: PullOriginBadgeProps) {
    const mode = readPullModeOverride(apiConfig);
    const route = findRouteForSourceType(sourceType, pullingEnv);

    const normalizedOrigin: PullOriginCode | undefined =
        originCode === 'unknown' ? 'not_configured' : originCode;
    let code: PullOriginCode = normalizedOrigin ?? route?.primary_origin_code ?? 'native';
    let label = originLabel ?? route?.primary_origin_label;

    if (!originCode && !route) {
        const upper = sourceType.toUpperCase();
        if (upper === 'REDDIT' || upper === 'INSTAGRAM') {
            code = 'monid_t1_free';
            label = 'Monid T1 Free';
        } else if (upper === 'TIKTOK') {
            code = 'monid_t2_paid';
            label = 'Monid T2 Paid';
        } else if (upper === 'RSS' || upper === 'PODCAST' || upper === 'YOUTUBE' || upper === 'TELEGRAM') {
            code = 'native';
            label = 'Native';
        } else if (upper === 'TWITTER') {
            code = 'official_api';
            label = 'Official API';
        } else {
            code = 'native';
            label = 'Manual';
        }
    }

    if (!originCode && mode !== 'auto') {
        if (mode === 'monid') {
            code = route?.tier1_free_enabled
                ? 'monid_t1_free'
                : route?.tier2_paid_enabled
                  ? 'monid_t2_paid'
                  : 'not_configured';
            label = compact ? 'Override: Monid' : `Override: ${getOriginMeta(code).label}`;
        } else if (mode === 'native') {
            code = 'native';
            label = 'Override: Native';
        } else if (mode === 'official') {
            code = 'official_api';
            label = 'Override: Official API';
        }
    }

    const meta = getOriginMeta(code);
    const Icon = meta.icon;
    const displayText = label || meta.label;

    const tooltipParts: string[] = [`Pulling via: ${displayText}`];
    if (mode !== 'auto') {
        tooltipParts.push(`Per-source override: ${mode}`);
    }
    if (route?.fallback_chain && route.fallback_chain.length > 0) {
        tooltipParts.push(`Fallback chain: ${route.fallback_chain.join(' → ')}`);
    }
    if (route && route.calls_24h > 0) {
        tooltipParts.push(`24h calls: ${route.ok_24h}/${route.calls_24h} ok ($${Number(route.settled_cost_24h_usd || 0).toFixed(4)})`);
    }
    if (route?.blocker_reason) {
        tooltipParts.push(`Blocker: ${route.blocker_reason}`);
    }

    return (
        <span
            title={tooltipParts.join('\n')}
            className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap',
                meta.className,
                className
            )}
        >
            <Icon className="h-3 w-3 shrink-0" />
            <span>{displayText}</span>
        </span>
    );
}
