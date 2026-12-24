'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Gauge, Loader2, Radio, RotateCcw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { MediaCirculationPolicy } from '@/types/platform/media-circulation';

interface SettingsFormProps {
    policy?: MediaCirculationPolicy;
    saving: boolean;
    embedded?: boolean;
    onSave: (data: Partial<MediaCirculationPolicy>) => void;
}

const PRESETS = [
    {
        value: 'conservative',
        label: 'Conservative',
        description: 'Protects current library quality; slow intake.',
        effect: 'High quality bar · slow pull',
        icon: ShieldCheck,
    },
    {
        value: 'balanced',
        label: 'Balanced',
        description: 'Keeps pull and cost hygiene in tension.',
        effect: 'Steady pull · cost-aware',
        icon: Gauge,
    },
    {
        value: 'intake_hungry',
        label: 'Intake hungry',
        description: 'Pulls harder when duration buckets are thin.',
        effect: 'Aggressive on thin buckets',
        icon: Radio,
    },
] as const;

type NumericField = {
    key: keyof MediaCirculationPolicy;
    label: string;
    hint: string;
    step: string;
    suffix?: string;
};

const SCORING_FIELDS: NumericField[] = [
    { key: 'value_floor', label: 'Value floor', hint: 'Minimum quality score to pull', step: '0.01' },
    { key: 'marginal_margin', label: 'Marginal margin', hint: 'Buffer above floor for intake', step: '0.01' },
    { key: 'freshness_demand_weight', label: 'Freshness weight', hint: 'Priority for newer episodes', step: '0.01' },
];

const CADENCE_FIELDS: NumericField[] = [
    { key: 'max_intake_per_cycle', label: 'Cycle intake cap', hint: 'Max items pulled per cycle', step: '1' },
    { key: 'max_intake_per_source_per_cycle', label: 'Per-source cap', hint: 'Max items per source per cycle', step: '1' },
    { key: 'source_min_interval_minutes', label: 'Min source interval', hint: 'Shortest poll interval', step: '1', suffix: 'min' },
    { key: 'source_max_interval_minutes', label: 'Max source interval', hint: 'Longest backoff interval', step: '1', suffix: 'min' },
];

const ALL_NUMERIC_FIELDS = [...SCORING_FIELDS, ...CADENCE_FIELDS];

function formatMinutesCompact(minutes: number): string {
    if (!Number.isFinite(minutes) || minutes <= 0) return '0m';
    if (minutes % 1440 === 0) return `${minutes / 1440}d`;
    if (minutes % 60 === 0 && minutes >= 120) return `${minutes / 60}h`;
    return `${minutes}m`;
}

export function SettingsForm({ policy, saving, embedded = false, onSave }: SettingsFormProps) {
    const [form, setForm] = useState<MediaCirculationPolicy | undefined>(policy);
    const [limitsExpanded, setLimitsExpanded] = useState(false);

    useEffect(() => {
        setForm(policy);
    }, [policy]);

    const limitsDirty = useMemo(() => {
        if (!policy || !form) return false;
        return ALL_NUMERIC_FIELDS.some(({ key }) => Number(form[key] ?? 0) !== Number(policy[key] ?? 0));
    }, [form, policy]);

    if (!form || !policy) {
        return <p className="py-8 text-center text-sm text-muted-foreground">Loading policy…</p>;
    }

    const setNum = (key: keyof MediaCirculationPolicy, value: string) =>
        setForm({ ...form, [key]: value === '' ? 0 : Number(value) });

    const selectPreset = (presetValue: MediaCirculationPolicy['preset']) => {
        if (saving || form.preset === presetValue) return;
        const next = { ...form, preset: presetValue };
        setForm(next);
        onSave(next);
    };

    const resetLimits = () => setForm(policy);

    const isExpanded = limitsExpanded || limitsDirty;
    const sectionClass = embedded ? 'p-5' : 'rounded-xl border border-border bg-card p-5';
    const compactSectionClass = embedded ? 'px-5 py-4' : 'rounded-xl border border-border bg-card px-5 py-4';

    const content = (
        <>
            {/* Tier 1 Control: Operating Mode — always visible, 1-click switch */}
            <section className={sectionClass}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Operating mode</h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Choose how aggressively circulation pulls new media versus protecting storage and quality.
                        </p>
                    </div>
                    {saving ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Saving…
                        </span>
                    ) : null}
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-3" role="radiogroup" aria-label="Operating mode">
                    {PRESETS.map((preset) => {
                        const Icon = preset.icon;
                        const selected = form.preset === preset.value;
                        return (
                            <button
                                key={preset.value}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                disabled={saving}
                                onClick={() => selectPreset(preset.value)}
                                className={cn(
                                    'flex items-start justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors',
                                    selected
                                        ? 'border-news bg-news/10 text-foreground'
                                        : 'border-border bg-background/60 text-foreground hover:bg-muted/50'
                                )}
                            >
                                <div className="flex items-start gap-2.5">
                                    <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', selected ? 'text-news' : 'text-muted-foreground')} />
                                    <div>
                                        <span className="block text-sm font-semibold">{preset.label}</span>
                                        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                                            {preset.description}
                                        </span>
                                        <span className="mt-1.5 inline-block text-[11px] font-medium text-muted-foreground/85">
                                            {preset.effect}
                                        </span>
                                    </div>
                                </div>
                                {selected ? (
                                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-news text-news-foreground">
                                        <Check className="h-3 w-3" />
                                    </span>
                                ) : null}
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* Tier 2 Tuning: Limits & Cadence — collapsed by default to a 1-line live summary */}
            <section className={compactSectionClass}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-sm font-semibold text-foreground">Limits &amp; cadence</h2>
                            {limitsDirty ? (
                                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                                    Unsaved changes
                                </span>
                            ) : null}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
                            <span>Floor {form.value_floor}</span>
                            <span aria-hidden="true">·</span>
                            <span>Margin {form.marginal_margin}</span>
                            <span aria-hidden="true">·</span>
                            <span>Freshness {form.freshness_demand_weight}</span>
                            <span aria-hidden="true">·</span>
                            <span>{form.max_intake_per_cycle}/cycle</span>
                            <span aria-hidden="true">·</span>
                            <span>{form.max_intake_per_source_per_cycle}/src</span>
                            <span aria-hidden="true">·</span>
                            <span>
                                {formatMinutesCompact(form.source_min_interval_minutes)}–
                                {formatMinutesCompact(form.source_max_interval_minutes)}
                            </span>
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        {limitsDirty ? (
                            <>
                                <Button type="button" variant="outline" size="sm" disabled={saving} onClick={resetLimits}>
                                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                    Discard
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={saving}
                                    onClick={() => onSave(form)}
                                    className="bg-news text-news-foreground hover:bg-news/90"
                                >
                                    {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                                    Save limits
                                </Button>
                            </>
                        ) : (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                aria-expanded={isExpanded}
                                onClick={() => setLimitsExpanded((open) => !open)}
                            >
                                {isExpanded ? (
                                    <>
                                        Done
                                        <ChevronUp className="ml-1.5 h-3.5 w-3.5" />
                                    </>
                                ) : (
                                    <>
                                        Edit limits
                                        <ChevronDown className="ml-1.5 h-3.5 w-3.5" />
                                    </>
                                )}
                            </Button>
                        )}
                    </div>
                </div>

                {isExpanded ? (
                    <div className="mt-4 space-y-5 border-t border-border/70 pt-4">
                        <div>
                            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Scoring thresholds
                            </p>
                            <div className="grid gap-4 sm:grid-cols-3">
                                {SCORING_FIELDS.map((field) => (
                                    <LimitInput
                                        key={field.key}
                                        field={field}
                                        value={String(form[field.key] ?? '')}
                                        onChange={(value) => setNum(field.key, value)}
                                    />
                                ))}
                            </div>
                        </div>

                        <div>
                            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Caps &amp; polling cadence
                            </p>
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                {CADENCE_FIELDS.map((field) => (
                                    <LimitInput
                                        key={field.key}
                                        field={field}
                                        value={String(form[field.key] ?? '')}
                                        onChange={(value) => setNum(field.key, value)}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                ) : null}
            </section>
        </>
    );

    return embedded ? content : <div className="space-y-4">{content}</div>;
}

function LimitInput({
    field,
    value,
    onChange,
}: {
    field: NumericField;
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <div className="space-y-1.5">
            <Label htmlFor={`mc-${field.key}`} className="text-xs font-medium text-foreground">
                {field.label}
            </Label>
            <div className="relative">
                <Input
                    id={`mc-${field.key}`}
                    type="number"
                    step={field.step}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className={cn('h-9 tabular-nums', field.suffix && 'pr-12')}
                />
                {field.suffix ? (
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        {field.suffix}
                    </span>
                ) : null}
            </div>
            <p className="text-[11px] text-muted-foreground">{field.hint}</p>
        </div>
    );
}
