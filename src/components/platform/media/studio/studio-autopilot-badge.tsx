'use client';

import { Sparkles } from 'lucide-react';
import Link from '@/lib/console-link';
import { Badge } from '@/components/ui/badge';
import type { StudioLatestActionSummary } from '@/types/platform/media-studio-autopilot';

interface StudioAutopilotBadgeProps {
    action?: StudioLatestActionSummary | null;
}

const STATUS_STYLE: Record<string, string> = {
    success: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
    would_apply: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300',
    approval_required: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
    skipped: 'border-border bg-muted text-muted-foreground',
    would_skip: 'border-border bg-muted text-muted-foreground',
    error: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
};

/**
 * Compact attribution badge for a chapter's latest Studio Autopilot action.
 * Uses the batched `latest_autopilot_action` payload (zero per-row API fetches)
 * and links directly to the Autopilot ledger action detail.
 */
export function StudioAutopilotBadge({ action }: StudioAutopilotBadgeProps) {
    if (!action) return null;

    const href = `/platform/media/atomization?tab=autopilot&actionId=${encodeURIComponent(action.action_id)}`;
    const statusLabel = action.status.replaceAll('_', ' ');
    const verdictLabel = action.verdict.replaceAll('_', ' ');
    const title = [
        `Studio Autopilot: ${verdictLabel} (${statusLabel})`,
        action.guardrail ? `Guardrail: ${action.guardrail}` : null,
        action.reason ? action.reason : null,
        'Click to inspect in Autopilot ledger',
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <Link
            href={href}
            title={title}
            className="inline-flex items-center focus:outline-none focus:ring-2 focus:ring-[#2CBAC6] rounded"
        >
            <Badge
                variant="outline"
                className={`gap-1 font-mono text-[11px] transition hover:opacity-90 ${STATUS_STYLE[action.status] ?? ''}`}
            >
                <Sparkles className="h-3 w-3" />
                <span>{verdictLabel}</span>
                <span className="opacity-75">· {statusLabel}</span>
                {action.guardrail && <span className="opacity-75">({action.guardrail})</span>}
            </Badge>
        </Link>
    );
}
