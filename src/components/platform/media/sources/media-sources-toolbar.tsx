'use client';

import { RotateCcw, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { SOURCE_TYPE_LABELS } from '@/types/platform/source';
import type { SourceType } from '@/types/platform/source';
import {
    HEALTH_LABELS,
    HEALTH_ORDER,
} from '@/components/platform/sources/shared/health-meta';
import type {
    ListQueryState,
    SortDir,
    SortField,
} from '@/components/platform/sources/list/use-list-query-state';

// Types that feed the Pods pipeline (Telegram is dual; shown when set to media).
const MEDIA_TYPES: SourceType[] = ['YOUTUBE', 'PODCAST', 'TELEGRAM', 'RSS', 'MANUAL'];

const SORTS: { value: string; label: string; field: SortField; dir: SortDir }[] = [
    { value: 'last_fetched_at:desc', label: 'Recently fetched', field: 'last_fetched_at', dir: 'desc' },
    { value: 'items:desc', label: 'Most items', field: 'items', dir: 'desc' },
    { value: 'last_fetched_at:asc', label: 'Least recent', field: 'last_fetched_at', dir: 'asc' },
    { value: 'name:asc', label: 'Name A–Z', field: 'name', dir: 'asc' },
    { value: 'fetch_interval_minutes:asc', label: 'Fastest cadence', field: 'fetch_interval_minutes', dir: 'asc' },
];

export interface MediaSourceQuickCounts {
    all: number;
    active: number;
    disabled: number;
    stale: number;
    neverRun: number;
    failing: number;
}

interface MediaSourcesToolbarProps {
    state: ListQueryState;
    setState: (patch: Partial<ListQueryState>) => void;
    count: number;
    total: number;
    quickCounts?: MediaSourceQuickCounts;
    failingOnly?: boolean;
    onToggleFailingOnly?: (next: boolean) => void;
}

export function MediaSourcesToolbar({
    state,
    setState,
    count,
    total,
    quickCounts,
    failingOnly = false,
    onToggleFailingOnly,
}: MediaSourcesToolbarProps) {
    const sortValue = `${state.sortField}:${state.sortDir}`;
    const hasActiveFilters =
        Boolean(state.search.trim()) ||
        state.type !== 'all' ||
        state.health !== 'all' ||
        state.status !== 'all' ||
        failingOnly;

    const resetFilters = () => {
        setState({ search: '', type: 'all', health: 'all', status: 'all' });
        onToggleFailingOnly?.(false);
    };

    const quickPills: {
        id: string;
        label: string;
        count: number;
        active: boolean;
        tone?: 'amber' | 'rose' | 'emerald';
        onClick: () => void;
    }[] = quickCounts
        ? [
              {
                  id: 'all',
                  label: 'All',
                  count: quickCounts.all,
                  active: state.status === 'all' && state.health === 'all' && !failingOnly,
                  onClick: () => {
                      setState({ status: 'all', health: 'all' });
                      onToggleFailingOnly?.(false);
                  },
              },
              {
                  id: 'active',
                  label: 'Active',
                  count: quickCounts.active,
                  active: state.status === 'active' && state.health === 'all' && !failingOnly,
                  tone: 'emerald',
                  onClick: () => {
                      setState({ status: 'active', health: 'all' });
                      onToggleFailingOnly?.(false);
                  },
              },
              {
                  id: 'disabled',
                  label: 'Disabled',
                  count: quickCounts.disabled,
                  active: state.status === 'disabled' && state.health === 'all' && !failingOnly,
                  onClick: () => {
                      setState({ status: 'disabled', health: 'all' });
                      onToggleFailingOnly?.(false);
                  },
              },
              ...(quickCounts.stale > 0
                  ? [
                        {
                            id: 'stale',
                            label: 'Stale',
                            count: quickCounts.stale,
                            active: state.health === 'stale' && !failingOnly,
                            tone: 'rose' as const,
                            onClick: () => {
                                setState({ status: 'all', health: 'stale' });
                                onToggleFailingOnly?.(false);
                            },
                        },
                    ]
                  : []),
              ...(quickCounts.neverRun > 0
                  ? [
                        {
                            id: 'never_run',
                            label: 'Never run',
                            count: quickCounts.neverRun,
                            active: state.health === 'never_run' && !failingOnly,
                            tone: 'amber' as const,
                            onClick: () => {
                                setState({ status: 'all', health: 'never_run' });
                                onToggleFailingOnly?.(false);
                            },
                        },
                    ]
                  : []),
              ...(quickCounts.failing > 0 && onToggleFailingOnly
                  ? [
                        {
                            id: 'failing',
                            label: 'Failing',
                            count: quickCounts.failing,
                            active: failingOnly,
                            tone: 'rose' as const,
                            onClick: () => {
                                setState({ status: 'all', health: 'all' });
                                onToggleFailingOnly(!failingOnly);
                            },
                        },
                    ]
                  : []),
          ]
        : [];

    return (
        <div className="space-y-3">
            {quickPills.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                    {quickPills.map((pill) => (
                        <button
                            key={pill.id}
                            type="button"
                            onClick={pill.onClick}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                                pill.active
                                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                                    : 'border-border/80 bg-card/50 text-muted-foreground hover:border-border hover:text-foreground'
                            )}
                        >
                            <span>{pill.label}</span>
                            <span
                                className={cn(
                                    'rounded-full px-1.5 py-0.2 font-mono text-[11px] tabular-nums',
                                    pill.active
                                        ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200'
                                        : pill.tone === 'rose'
                                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                          : pill.tone === 'amber'
                                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                            : pill.tone === 'emerald'
                                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                              : 'bg-muted text-muted-foreground'
                                )}
                            >
                                {pill.count}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[200px] max-w-xs flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        placeholder="Search channels, URL, or interest..."
                        value={state.search}
                        onChange={(e) => setState({ search: e.target.value })}
                        className="pl-9"
                    />
                </div>

                <Select value={state.type} onValueChange={(v) => setState({ type: v as ListQueryState['type'] })}>
                    <SelectTrigger className="w-[135px]"><SelectValue placeholder="Type" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All types</SelectItem>
                        {MEDIA_TYPES.map((t) => (
                            <SelectItem key={t} value={t}>{SOURCE_TYPE_LABELS[t]}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Select
                    value={state.health}
                    onValueChange={(v) => {
                        onToggleFailingOnly?.(false);
                        setState({ health: v as ListQueryState['health'] });
                    }}
                >
                    <SelectTrigger className="w-[135px]"><SelectValue placeholder="Health" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All health</SelectItem>
                        {HEALTH_ORDER.map((h) => (
                            <SelectItem key={h} value={h}>{HEALTH_LABELS[h]}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Select
                    value={state.status}
                    onValueChange={(v) => {
                        onToggleFailingOnly?.(false);
                        setState({ status: v as ListQueryState['status'] });
                    }}
                >
                    <SelectTrigger className="w-[130px]"><SelectValue placeholder="Status" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All statuses</SelectItem>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="disabled">Disabled</SelectItem>
                    </SelectContent>
                </Select>

                <Select
                    value={sortValue}
                    onValueChange={(v) => {
                        const opt = SORTS.find((s) => s.value === v);
                        if (opt) setState({ sortField: opt.field, sortDir: opt.dir });
                    }}
                >
                    <SelectTrigger className="w-[165px]"><SelectValue placeholder="Sort" /></SelectTrigger>
                    <SelectContent>
                        {SORTS.map((s) => (
                            <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                {hasActiveFilters && (
                    <Button type="button" size="sm" variant="ghost" onClick={resetFilters} className="h-9 gap-1.5 text-xs text-muted-foreground">
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                    </Button>
                )}

                <div className="ml-auto text-xs text-muted-foreground tabular-nums">
                    {count} of {total} sources
                </div>
            </div>
        </div>
    );
}
