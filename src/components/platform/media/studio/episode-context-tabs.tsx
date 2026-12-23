'use client';

import Link from '@/lib/console-link';
import { useState } from 'react';
import {
    AlertCircle,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock3,
    ExternalLink,
    Layers,
    RefreshCw,
    ShieldCheck,
    X,
} from 'lucide-react';
import { usePathname, useSearchParams } from '@/lib/navigation';
import { canReadConsole, deliveryHref } from '@/lib/operator-destinations';
import { useAuthStore } from '@/lib/stores/auth';
import { useMediaAtomizationParentContext } from '@/hooks/use-media-atomization';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { JourneyActions } from './journey-actions';
import { PageEvidence, useEpisodeJourney, useJourneyLocale } from './media-journey';
import { journeyGuide, journeyNextAction, journeyReason, journeyState } from '@/lib/studio/journey-guide';
import { episodePolicyRows, policyOrigin } from '@/lib/studio/episode-policy';
import type { JourneyGeneration, JourneyStep } from '@/lib/api/cms/media-journey';

function stepDotClass(state: string): string {
    if (state === 'completed') return 'bg-emerald-500';
    if (state === 'running') return 'bg-[#2CBAC6] animate-pulse';
    if (state === 'failed') return 'bg-rose-500';
    if (['waiting', 'reconciling', 'queued', 'blocked'].includes(state)) return 'bg-[#D7A83E]';
    return 'bg-muted-foreground/40';
}

function stepPillClass(state: string, isCurrent: boolean): string {
    if (state === 'failed') return 'border-rose-500/45 bg-rose-500/10 text-rose-400';
    if (state === 'running') return 'border-[#2CBAC6]/50 bg-[#2CBAC6]/10 text-[#2CBAC6]';
    if (state === 'completed') return 'border-emerald-500/30 bg-emerald-500/[0.07] text-emerald-400';
    if (isCurrent || ['waiting', 'reconciling', 'queued', 'blocked'].includes(state)) {
        return 'border-[#D7A83E]/45 bg-[#D7A83E]/10 text-[#D7A83E]';
    }
    return 'border-border/70 bg-muted/20 text-muted-foreground';
}

export function EpisodeContextTab({ id, mode, onClear }: { id: string | null; mode: 'policy' | 'diagnostics'; onClear?: () => void }) {
    const ar = useJourneyLocale() === 'ar';
    if (!id) {
        return (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3">
                <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-foreground">
                        {mode === 'policy' ? (ar ? 'سياسة الحلقة' : 'Episode policy') : (ar ? 'تشخيص الحلقة' : 'Episode diagnostics')}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        {ar
                            ? 'اختر حلقة من سير العمل لعرض إعداداتها وأدلتها. الأقسام أدناه تخص المستأجر وليست حلقة محددة.'
                            : 'Select an episode in Workflow to inspect its effective settings and durable evidence. Sections below cover the tenant.'}
                    </p>
                </div>
                <Button size="sm" variant="outline" render={<Link href="?tab=workflow">{ar ? 'اختيار حلقة' : 'Choose an episode'}</Link>} />
            </section>
        );
    }
    return <SelectedEpisodeContext key={id} id={id} mode={mode} onClear={onClear} />;
}

function SelectedEpisodeContext({ id, mode, onClear }: { id: string; mode: 'policy' | 'diagnostics'; onClear?: () => void }) {
    const locale = useJourneyLocale();
    const ar = locale === 'ar';
    const text = (en: string, arabic: string) => (ar ? arabic : en);
    const params = useSearchParams();
    const pathname = usePathname();
    const query = useEpisodeJourney(id);
    const data = query.data;
    const canTrace = useAuthStore((state) => canReadConsole(state.user, 'aggregation:read'));
    const [policyExpanded, setPolicyExpanded] = useState(false);
    const [chaptersOpen, setChaptersOpen] = useState(false);
    const [eventsOpen, setEventsOpen] = useState(false);

    const href = (tab: string, guide?: string) => {
        const next = new URLSearchParams(params.toString());
        next.set('tab', tab);
        if (guide) next.set('guide', guide);
        return `${pathname}?${next}`;
    };
    const stamp = (value?: string) => (value ? new Date(value).toLocaleString() : text('Not recorded', 'غير مسجل'));

    const currentStep = data?.steps.find((step) => ['failed', 'reconciling', 'running'].includes(step.state))
        ?? data?.steps.find((step) => step.required && !['completed', 'not_required'].includes(step.state));
    const currentStepHelp = currentStep ? journeyGuide[currentStep.key]?.[locale] : undefined;
    const stepAction = (step: JourneyStep) => journeyNextAction(step.reason_code, locale, step.key);

    // Compact collapsible strip for Episode Policy on the Controls tab so tenant controls stay above the fold
    if (mode === 'policy') {
        return (
            <section className="overflow-hidden rounded-xl border border-[#2CBAC6]/35 bg-card" dir={ar ? 'rtl' : 'ltr'}>
                <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#2CBAC6]/[0.05] px-4 py-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <ShieldCheck className="h-4 w-4 shrink-0 text-[#2CBAC6]" />
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="shrink-0 font-semibold uppercase tracking-wider text-[#2CBAC6]">
                                {text('Episode policy', 'سياسة الحلقة')}
                            </span>
                            <span className="text-muted-foreground">·</span>
                            <span className="max-w-md truncate font-medium text-foreground">
                                <bdi dir="auto">{data?.parent.title ?? text('Loading episode…', 'جارٍ تحميل الحلقة…')}</bdi>
                            </span>
                            {data && (
                                <Badge variant="outline" className="h-5 shrink-0 px-2 text-[10px]">
                                    {policyOrigin(data.policy_source, locale)}
                                </Badge>
                            )}
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 px-2.5 text-xs"
                            onClick={() => setPolicyExpanded((prev) => !prev)}
                        >
                            {policyExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            {policyExpanded ? text('Hide details', 'إخفاء التفاصيل') : text('Effective settings', 'الإعدادات الفعلية')}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                            render={<Link href={href('workflow')}><ExternalLink className="mr-1 h-3 w-3" />{text('Journey', 'الرحلة')}</Link>}
                        />
                        {onClear && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                onClick={onClear}
                                title={text('Clear selected episode', 'مسح الحلقة المحددة')}
                            >
                                <X className="h-3.5 w-3.5" />
                            </Button>
                        )}
                    </div>
                </div>

                {query.isError && (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-t border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
                        <span>{query.error.message}</span>
                        <Button size="sm" variant="outline" className="h-6 text-[11px]" onClick={() => void query.refetch()}>
                            {text('Refresh', 'تحديث')}
                        </Button>
                    </div>
                )}

                {policyExpanded && data && (
                    <div className="grid items-start divide-y divide-border/60 border-t border-border/60 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] xl:divide-x xl:divide-y-0">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[460px] text-start text-xs">
                                <thead className="border-b border-border/60 bg-muted/15 text-muted-foreground">
                                    <tr>
                                        {[text('Setting', 'الإعداد'), text('Effective value', 'القيمة الفعلية'), text('Origin', 'المصدر')].map((label) => (
                                            <th key={label} className="px-4 py-2 text-start font-medium">{label}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/50">
                                    {episodePolicyRows(data, locale).map((row) => (
                                        <tr key={row.key} className="hover:bg-muted/15">
                                            <th scope="row" className="px-4 py-2 text-start font-medium text-foreground">{row.label}</th>
                                            <td className="px-4 py-2 font-mono tabular-nums">{row.value}</td>
                                            <td className="px-4 py-2 text-muted-foreground">{row.origin}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="divide-y divide-border/50 px-4">
                            {['download', 'transcript', 'planning', 'review'].map((key) => (
                                <div key={key} className="py-2.5">
                                    <Link className="text-xs font-semibold text-foreground hover:text-[#2CBAC6] hover:underline" href={href(mode, key)}>
                                        {journeyGuide[key][locale].title}
                                    </Link>
                                    <p className="mt-0.5 text-[11px] text-muted-foreground">{journeyGuide[key][locale].action}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </section>
        );
    }

    const renderGeneration = (label: string, value?: JourneyGeneration | null) => (
        <div className="space-y-1.5 py-3.5 first:pt-0 last:pb-0">
            <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</h3>
                {value ? (
                    <Badge variant={value.state === 'published' || value.state === 'completed' ? 'success' : 'secondary'} className="h-5 px-2 text-[10px]">
                        {journeyState(value.state, locale)}
                    </Badge>
                ) : (
                    <span className="text-[11px] text-muted-foreground">—</span>
                )}
            </div>
            {value ? (
                <>
                    <p className="font-mono text-xs text-foreground tabular-nums">
                        {value.completed_units}/{value.expected_units} {text('verified cuts', 'مقاطع متحققة')}
                        <span className="mx-1.5 text-muted-foreground">·</span>
                        <span className="font-sans text-muted-foreground">
                            {text('Plan origin', 'مصدر الخطة')}: {value.plan_origin ?? text('Unavailable', 'غير متاح')}
                        </span>
                    </p>
                    <code className="block truncate rounded bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground" title={value.id}>
                        {value.id}
                    </code>
                </>
            ) : (
                <p className="text-xs text-muted-foreground">
                    {text('No generation recorded in this snapshot.', 'لا يوجد إصدار مسجل في هذه اللقطة.')}
                </p>
            )}
        </div>
    );

    return (
        <section className="space-y-4" dir={ar ? 'rtl' : 'ltr'}>
            {/* Unified Episode Hero Command Strip */}
            <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
                <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-1 text-start">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="brand-overline text-[#2CBAC6]">
                                {text('Episode diagnostics', 'تشخيص الحلقة')}
                            </span>
                            {data && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                    <Clock3 className="h-3 w-3" />
                                    {new Date(query.dataUpdatedAt).toLocaleTimeString()}
                                </span>
                            )}
                        </div>
                        <h2 className="text-start text-lg font-semibold leading-snug text-foreground">
                            <bdi dir="auto">{data?.parent.title ?? text('Loading episode…', 'جارٍ تحميل الحلقة…')}</bdi>
                        </h2>
                        <p className="text-xs text-muted-foreground">
                            {text('Durable CMS state, not historical run badges. A heartbeat is not processing progress.', 'أدلة الحالة الحالية الموثقة وليست شارات التشغيل التاريخية. تجديد الحجز لا يثبت التقدم.')}
                        </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <Button size="sm" variant="outline" className="h-8 text-xs" render={<Link href={href('workflow')}><ExternalLink className="mr-1.5 h-3.5 w-3.5" />{text('Open journey', 'فتح الرحلة')}</Link>} />
                        {canTrace && data && (
                            <EpisodeTraceLink id={data.parent.id} chapter={params.get('chapter')} ar={ar} />
                        )}
                        {onClear && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                                onClick={onClear}
                            >
                                <X className="h-3.5 w-3.5" />
                                {text('Clear', 'مسح')}
                            </Button>
                        )}
                    </div>
                </div>

                {/* Error / stale alert */}
                {query.isError && (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-t border-destructive/35 bg-destructive/10 px-4 py-3 text-xs">
                        <div className="space-y-0.5">
                            <p className="font-medium text-destructive">{query.error.message}</p>
                            <p className="text-muted-foreground">
                                {data
                                    ? text('Showing a cached snapshot; refresh before acting.', 'تُعرض لقطة مخزنة؛ حدّثها قبل اتخاذ إجراء.')
                                    : text('Episode evidence is unavailable. Other sections remain independent.', 'أدلة الحلقة غير متاحة. الأقسام الأخرى مستقلة.')}
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void query.refetch()}>
                                <RefreshCw className="mr-1.5 h-3 w-3" />
                                {text('Refresh', 'تحديث')}
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs" render={<Link href="/platform/system-health">{text('System Health', 'صحة النظام')}</Link>} />
                        </div>
                    </div>
                )}

                {data && (
                    <>
                        {/* Visual Step Pipeline Strip */}
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 bg-muted/15 px-4 py-2.5">
                            {data.steps.map((step) => {
                                const isCurrent = currentStep?.key === step.key;
                                return (
                                    <Link
                                        key={step.key}
                                        href={href(mode, step.key)}
                                        className={cn(
                                            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-85',
                                            stepPillClass(step.state, isCurrent)
                                        )}
                                        title={`${journeyGuide[step.key]?.[locale].title ?? step.key}: ${journeyState(step.state, locale)}`}
                                    >
                                        <span className={cn('h-1.5 w-1.5 rounded-full', stepDotClass(step.state))} />
                                        <span>{journeyGuide[step.key]?.[locale].title ?? step.key}</span>
                                    </Link>
                                );
                            })}
                        </div>

                        {/* Hairline Decision & Actions Footer */}
                        <div className="grid grid-cols-1 divide-y divide-border/60 border-t border-border/60 bg-muted/10 lg:grid-cols-[1fr_1.2fr_auto] lg:divide-x lg:divide-y-0">
                            <div className="px-4 py-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    {text('Current step', 'الخطوة الحالية')}
                                </p>
                                {currentStep ? (
                                    <>
                                        <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                            <span className={cn('h-2 w-2 rounded-full', stepDotClass(currentStep.state))} />
                                            {currentStepHelp?.title ?? currentStep.key}
                                            <span className="font-normal text-muted-foreground">· {journeyState(currentStep.state, locale)}</span>
                                        </p>
                                        <p className="mt-1 text-xs text-muted-foreground">{journeyReason(currentStep.reason_code, locale)}</p>
                                    </>
                                ) : (
                                    <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-emerald-400">
                                        <CheckCircle2 className="h-4 w-4" />
                                        {text('All required steps complete', 'اكتملت جميع الخطوات المطلوبة')}
                                    </p>
                                )}
                            </div>

                            <div className="px-4 py-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#D7A83E]">
                                    {text('Safe next action', 'الإجراء الآمن التالي')}
                                </p>
                                <p className="mt-1 text-xs leading-relaxed text-foreground">
                                    {currentStep
                                        ? stepAction(currentStep)
                                        : text('Inspect publication readiness or latest generation before starting replacement work.', 'افحص جاهزية النشر أو آخر إصدار قبل بدء عمل استبدال.')}
                                </p>
                                {!!currentStep?.depends_on?.length && (
                                    <p className="mt-1 text-[11px] text-muted-foreground">
                                        {text('Depends on', 'يعتمد على')}: {currentStep.depends_on.map((key) => journeyGuide[key]?.[locale].title ?? key).join(', ')}
                                    </p>
                                )}
                                {data.capacity.waiting && (
                                    <p className="mt-1 text-[11px] text-amber-500">
                                        {journeyNextAction('shared_capacity', locale)}
                                        {data.capacity.episode_id && (
                                            <>
                                                {' '}
                                                <Link className="font-medium underline" href={`${pathname}?tab=diagnostics&item=${data.capacity.episode_id}`}>
                                                    <bdi dir="auto">{data.capacity.title ?? text('Open slot holder', 'فتح الحلقة الحاجزة')}</bdi>
                                                </Link>
                                            </>
                                        )}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col justify-center px-4 py-3">
                                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    {text('Actions & recovery', 'الإجراءات والاسترداد')}
                                </p>
                                {data.item ? (
                                    <JourneyActions item={data.item} />
                                ) : (
                                    <span className="text-xs text-muted-foreground">{text('Unavailable', 'غير متاح')}</span>
                                )}
                            </div>
                        </div>
                    </>
                )}
            </div>

            {data && (
                <>
                    {data.progress_unavailable && (
                        <p role="status" className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                            {text('Some timing evidence is unavailable. This does not mean processing has stopped.', 'بعض أدلة التوقيت غير متاحة. هذا لا يعني توقف المعالجة.')}
                        </p>
                    )}
                    {data.item?.lane === 'failed' && data.item.latest_error && (
                        <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <p className="break-words">{data.item.latest_error}</p>
                        </div>
                    )}

                    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
                        <section className="overflow-hidden rounded-xl border border-border/80 bg-card">
                            <div className="border-b border-border/60 bg-muted/20 px-4 py-2.5">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                    {text('Pipeline steps & durable evidence', 'خطوات المسار والأدلة الموثقة')}
                                </h3>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[520px] text-xs">
                                    <thead className="border-b border-border/60 text-muted-foreground">
                                        <tr>
                                            {[text('Step', 'الخطوة'), text('State / reason', 'الحالة / السبب'), text('Confirmed progress', 'التقدم المؤكد')].map((label) => (
                                                <th key={label} className="px-4 py-2.5 text-start font-medium">{label}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border/50">
                                        {data.steps.map((step) => (
                                            <tr key={step.key} className="hover:bg-muted/15">
                                                <th className="px-4 py-2.5 text-start align-top font-medium text-foreground">
                                                    <Link href={href(mode, step.key)} className="inline-flex items-center gap-1.5 hover:text-[#2CBAC6] hover:underline">
                                                        <span className={cn('h-1.5 w-1.5 rounded-full', stepDotClass(step.state))} />
                                                        {journeyGuide[step.key]?.[locale].title ?? step.key}
                                                    </Link>
                                                </th>
                                                <td className="px-4 py-2.5 align-top">
                                                    <span className={cn('font-medium', step.state === 'failed' ? 'text-destructive' : 'text-foreground')}>
                                                        {journeyState(step.state, locale)}
                                                    </span>
                                                    {['waiting', 'failed', 'reconciling', 'queued', 'blocked'].includes(step.state) && (
                                                        <>
                                                            <p className="mt-0.5 break-words text-muted-foreground">{journeyReason(step.reason_code, locale)}</p>
                                                            <p className="mt-1.5 break-words border-t border-border/50 pt-1.5">
                                                                <span className="font-medium text-[#D7A83E]">{text('Next', 'التالي')}:</span> {stepAction(step)}
                                                            </p>
                                                        </>
                                                    )}
                                                    {step.waiting_category && (
                                                        <p className="mt-1 text-[11px] text-muted-foreground">
                                                            {text('Wait category', 'فئة الانتظار')}: {step.waiting_category}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 align-top font-mono text-[11px] text-muted-foreground tabular-nums">
                                                    {stamp(step.last_progress_at ?? step.completed_at)}
                                                    {step.completed != null && (
                                                        <p className="mt-0.5 text-foreground">
                                                            {step.completed}/{step.total} {text('cuts', 'مقاطع')}
                                                        </p>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        <aside className="space-y-4">
                            <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
                                <div className="flex items-center gap-1.5 border-b border-border/60 bg-muted/20 px-4 py-2.5">
                                    <Layers className="h-3.5 w-3.5 text-[#2CBAC6]" />
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        {text('Generations', 'الإصدارات')}
                                    </h3>
                                </div>
                                <div className="divide-y divide-border/60 px-4 py-3">
                                    {renderGeneration(text('Candidate generation', 'الإصدار المرشح'), data.candidate_generation)}
                                    {renderGeneration(text('Published generation', 'الإصدار المنشور'), data.published_generation)}
                                </div>
                                <p className="border-t border-border/60 bg-muted/10 px-4 py-2.5 text-[11px] text-muted-foreground">
                                    {text('Existing publication stays live while a replacement candidate is prepared.', 'يبقى المنشور متاحاً أثناء إعداد البديل.')}
                                </p>
                            </div>

                            <details
                                className="overflow-hidden rounded-xl border border-border/80 bg-card"
                                onToggle={(event) => setChaptersOpen(event.currentTarget.open)}
                            >
                                <summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-foreground hover:bg-muted/20">
                                    {text('Chapter readiness and family holds', 'جاهزية الفصول ومتطلبات الحلقة')}
                                </summary>
                                {chaptersOpen && (
                                    <div className="border-t border-border/60 p-4">
                                        <PageEvidence id={data.parent.id} section="chapters" />
                                    </div>
                                )}
                            </details>

                            <details
                                className="overflow-hidden rounded-xl border border-border/80 bg-card"
                                onToggle={(event) => setEventsOpen(event.currentTarget.open)}
                            >
                                <summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-foreground hover:bg-muted/20">
                                    {text('Execution and event history', 'التنفيذ وسجل الأحداث')}
                                </summary>
                                {eventsOpen && (
                                    <div className="space-y-3 border-t border-border/60 p-4">
                                        <p className="text-[11px] text-muted-foreground">
                                            {text('Lease renewal confirms contact, not work completed. Historical events do not define current failure.', 'تجديد الحجز يثبت الاتصال وليس إنجاز العمل. الأحداث التاريخية لا تحدد الفشل الحالي.')}
                                        </p>
                                        {data.active_execution?.map((execution) => (
                                            <p key={execution.request_id} className="break-words rounded bg-muted/30 px-2.5 py-1.5 font-mono text-[11px]">
                                                {execution.stage} · {execution.state} · {execution.worker} · {text('Lease expires', 'ينتهي الحجز')}: {stamp(execution.lease_expires_at)}
                                            </p>
                                        ))}
                                        <PageEvidence id={data.parent.id} section="events" />
                                    </div>
                                )}
                            </details>
                        </aside>
                    </div>
                </>
            )}
        </section>
    );
}

function EpisodeTraceLink({ id, chapter, ar }: { id: string; chapter: string | null; ar: boolean }) {
    const context = useMediaAtomizationParentContext(id, { enabled: Boolean(chapter) });
    const child = chapter ? context.data?.children.find((item) => item.id === chapter)?.id
        ?? context.data?.chapters.find((item) => item.id === chapter)?.child_content_item_id : undefined;
    const label = child ? (ar ? 'تتبع تسليم الفصل' : 'Chapter trace')
        : chapter ? (ar ? 'تتبع تسليم الحلقة' : 'Episode trace') : (ar ? 'تتبع التسليم' : 'Delivery trace');
    if (chapter && context.isLoading) return <span className="self-center text-xs text-muted-foreground">{ar ? 'جارٍ التحديد…' : 'Finding chapter…'}</span>;
    return (
        <Button size="sm" variant="outline" className="h-8 text-xs" render={<Link href={deliveryHref(child ?? id)}>{label}</Link>} />
    );
}
