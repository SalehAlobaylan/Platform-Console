'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { OperatorCostEstimate } from '@/types/platform/operator';
import type { OperatorLocale } from './operator-copy';

const COPY = {
  en: {
    title: 'Pre-flight cost & impact estimate',
    itemsAffected: 'Items affected',
    externalCalls: 'External calls',
    externalUsd: 'External USD',
    llmUsd: 'LLM USD',
    sttUsd: 'STT USD',
    totalUsd: 'Estimated total USD',
    budgetAfter: 'Budget utilization after',
    basisExact: 'Exact',
    basisBoundedUpper: 'Upper bound',
    basisUnavailable: 'Unavailable',
    unavailableValue: 'Unavailable',
    staleBanner:
      'The pre-flight cost estimate is stale because targets or pricing changed. Refresh the preview before approving.',
    refreshPreview: 'Refresh preview',
  },
  ar: {
    title: 'تقدير التكلفة والأثر قبل التنفيذ',
    itemsAffected: 'العناصر المتأثرة',
    externalCalls: 'الاستدعاءات الخارجية',
    externalUsd: 'تكلفة خارجية (USD)',
    llmUsd: 'تكلفة النماذج (USD)',
    sttUsd: 'تكلفة التفريغ (USD)',
    totalUsd: 'الإجمالي التقديري (USD)',
    budgetAfter: 'استخدام الميزانية بعد التنفيذ',
    basisExact: 'دقيق',
    basisBoundedUpper: 'حد أعلى',
    basisUnavailable: 'غير متاح',
    unavailableValue: 'غير متاح',
    staleBanner:
      'تقدير التكلفة لم يعد محدّثًا بسبب تغيّر العناصر أو التسعير. يرجى تحديث المعاينة قبل الموافقة.',
    refreshPreview: 'تحديث المعاينة',
  },
} as const;

export function isEstimateStaleError(message?: string | null): boolean {
  if (!message) return false;
  const normalized = message.toLowerCase();
  return (
    normalized.includes('estimate_stale') ||
    normalized.includes('cost estimate changed') ||
    normalized.includes('refresh preview')
  );
}

function formatUsdDisplay(
  value: string | null,
  basis: OperatorCostEstimate['estimation_basis'],
  unavailableLabel: string
): { text: string; isUnavailable: boolean } {
  if (basis === 'unavailable' || value === null) {
    return { text: unavailableLabel, isUnavailable: true };
  }
  const num = Number.parseFloat(value);
  if (!Number.isFinite(num)) {
    return { text: unavailableLabel, isUnavailable: true };
  }
  if (num === 0) {
    return { text: '$0.00', isUnavailable: false };
  }
  const formatted = num < 0.01 ? `$${num.toFixed(6)}` : `$${num.toFixed(4)}`;
  return { text: formatted, isUnavailable: false };
}

export function OperatorCostEstimateCard({
  estimate,
  locale,
  stale = false,
  onRefreshPreview,
}: {
  estimate: OperatorCostEstimate;
  locale: OperatorLocale;
  stale?: boolean;
  onRefreshPreview?: () => void;
}) {
  const t = COPY[locale];
  const isRtl = locale === 'ar';

  const basisLabel =
    estimate.estimation_basis === 'exact'
      ? t.basisExact
      : estimate.estimation_basis === 'bounded_upper'
        ? t.basisBoundedUpper
        : t.basisUnavailable;

  const basisVariant =
    estimate.estimation_basis === 'unavailable'
      ? 'destructive'
      : estimate.estimation_basis === 'bounded_upper'
        ? 'secondary'
        : 'outline';

  const extUsd = formatUsdDisplay(
    estimate.estimated_external_usd,
    estimate.estimation_basis,
    t.unavailableValue
  );
  const llmUsd = formatUsdDisplay(
    estimate.estimated_llm_usd,
    estimate.estimation_basis,
    t.unavailableValue
  );
  const sttUsd = formatUsdDisplay(
    estimate.estimated_stt_usd,
    estimate.estimation_basis,
    t.unavailableValue
  );
  const totalUsd = formatUsdDisplay(
    estimate.estimated_total_usd,
    estimate.estimation_basis,
    t.unavailableValue
  );

  return (
    <section
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label={t.title}
      className="space-y-3 rounded-lg border bg-muted/30 p-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-foreground">{t.title}</h4>
        <Badge variant={basisVariant} data-testid="cost-estimate-basis-badge">
          {basisLabel}
        </Badge>
      </div>

      {estimate.estimation_basis === 'unavailable' &&
      estimate.unavailable_reason ? (
        <p
          className="text-muted-foreground"
          data-testid="cost-estimate-unavailable-reason"
        >
          <bdi dir="ltr" className="font-mono">
            {estimate.unavailable_reason}
          </bdi>
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">{t.itemsAffected}</dt>
          <dd className="font-medium text-foreground">
            <bdi dir="ltr">{estimate.estimated_items_affected}</bdi>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t.externalCalls}</dt>
          <dd className="font-medium text-foreground">
            <bdi dir="ltr">{estimate.estimated_external_calls}</bdi>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t.totalUsd}</dt>
          <dd
            className="font-semibold text-foreground"
            data-testid="cost-estimate-total-usd"
          >
            {totalUsd.isUnavailable ? (
              <span>{totalUsd.text}</span>
            ) : (
              <bdi dir="ltr" className="font-mono">
                {totalUsd.text}
              </bdi>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t.externalUsd}</dt>
          <dd className="text-foreground">
            {extUsd.isUnavailable ? (
              <span>{extUsd.text}</span>
            ) : (
              <bdi dir="ltr" className="font-mono">
                {extUsd.text}
              </bdi>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t.llmUsd}</dt>
          <dd className="text-foreground">
            {llmUsd.isUnavailable ? (
              <span>{llmUsd.text}</span>
            ) : (
              <bdi dir="ltr" className="font-mono">
                {llmUsd.text}
              </bdi>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t.sttUsd}</dt>
          <dd className="text-foreground">
            {sttUsd.isUnavailable ? (
              <span>{sttUsd.text}</span>
            ) : (
              <bdi dir="ltr" className="font-mono">
                {sttUsd.text}
              </bdi>
            )}
          </dd>
        </div>
        {estimate.budget_utilization_after_pct !== null ? (
          <div className="col-span-2 sm:col-span-3">
            <dt className="text-muted-foreground">{t.budgetAfter}</dt>
            <dd className="font-medium text-foreground">
              <bdi dir="ltr" className="font-mono">
                {estimate.budget_utilization_after_pct.toFixed(1)}%
              </bdi>
            </dd>
          </div>
        ) : null}
      </dl>

      {stale ? (
        <div
          role="alert"
          data-testid="cost-estimate-stale-alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-destructive"
        >
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" />
            <span>{t.staleBanner}</span>
          </span>
          {onRefreshPreview ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRefreshPreview}
            >
              <RefreshCw className="size-3.5" />
              {t.refreshPreview}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
