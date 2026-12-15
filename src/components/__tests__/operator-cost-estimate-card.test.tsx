import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  OperatorCostEstimateCard,
  isEstimateStaleError,
} from '@/components/platform/operator/operator-cost-estimate-card';
import type { OperatorCostEstimate } from '@/types/platform/operator';

const exactFreeEstimate: OperatorCostEstimate = {
  estimation_basis: 'exact',
  unavailable_reason: null,
  estimated_items_affected: 1,
  estimated_external_calls: 0,
  estimated_external_usd: '0.000000000000',
  estimated_llm_usd: '0.000000000000',
  estimated_stt_minutes: 0,
  estimated_stt_usd: '0.000000000000',
  estimated_total_usd: '0.000000000000',
  budget_utilization_after_pct: 12.5,
  price_book_as_of: '2026-12-15T00:00:00Z',
  estimate_digest: 'a'.repeat(64),
};

const unavailableEstimate: OperatorCostEstimate = {
  estimation_basis: 'unavailable',
  unavailable_reason: 'missing_ai_price_book:llm',
  estimated_items_affected: 12,
  estimated_external_calls: 24,
  estimated_external_usd: null,
  estimated_llm_usd: null,
  estimated_stt_minutes: 0,
  estimated_stt_usd: null,
  estimated_total_usd: null,
  budget_utilization_after_pct: null,
  price_book_as_of: '',
  estimate_digest: 'b'.repeat(64),
};

const boundedUpperEstimate: OperatorCostEstimate = {
  estimation_basis: 'bounded_upper',
  unavailable_reason: null,
  estimated_items_affected: 12,
  estimated_external_calls: 24,
  estimated_external_usd: '0.003600000000',
  estimated_llm_usd: '0.012000000000',
  estimated_stt_minutes: 0,
  estimated_stt_usd: '0.000000000000',
  estimated_total_usd: '0.015600000000',
  budget_utilization_after_pct: 18.4,
  price_book_as_of: '2026-12-15T00:00:00Z',
  estimate_digest: 'c'.repeat(64),
};

describe('OperatorCostEstimateCard', () => {
  it('renders proven-free exact $0.00 distinct from unavailable', () => {
    render(<OperatorCostEstimateCard estimate={exactFreeEstimate} locale="en" />);
    expect(screen.getByTestId('cost-estimate-basis-badge')).toHaveTextContent(
      'Exact'
    );
    expect(screen.getByTestId('cost-estimate-total-usd')).toHaveTextContent(
      '$0.00'
    );
    expect(screen.getByText('12.5%')).toBeInTheDocument();
  });

  it('never displays $0.00 when estimation_basis is unavailable', () => {
    render(
      <OperatorCostEstimateCard estimate={unavailableEstimate} locale="en" />
    );
    expect(screen.getByTestId('cost-estimate-basis-badge')).toHaveTextContent(
      'Unavailable'
    );
    expect(screen.getByTestId('cost-estimate-total-usd')).toHaveTextContent(
      'Unavailable'
    );
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument();
    expect(
      screen.getByTestId('cost-estimate-unavailable-reason')
    ).toHaveTextContent('missing_ai_price_book:llm');
  });

  it('renders Arabic RTL layout with LTR-isolated numbers and stale refresh action', () => {
    const onRefresh = jest.fn();
    render(
      <OperatorCostEstimateCard
        estimate={boundedUpperEstimate}
        locale="ar"
        stale
        onRefreshPreview={onRefresh}
      />
    );
    const section = screen.getByRole('region', {
      name: 'تقدير التكلفة والأثر قبل التنفيذ',
    });
    expect(section).toHaveAttribute('dir', 'rtl');
    expect(screen.getByTestId('cost-estimate-basis-badge')).toHaveTextContent(
      'حد أعلى'
    );
    const totalEl = screen.getByTestId('cost-estimate-total-usd');
    expect(totalEl).toHaveTextContent('$0.0156');
    expect(totalEl.querySelector('bdi')).toHaveAttribute('dir', 'ltr');

    expect(screen.getByTestId('cost-estimate-stale-alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'تحديث المعاينة' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('detects ESTIMATE_STALE errors cleanly', () => {
    expect(isEstimateStaleError('ESTIMATE_STALE')).toBe(true);
    expect(
      isEstimateStaleError(
        'Pre-flight cost estimate changed; refresh preview before approving'
      )
    ).toBe(true);
    expect(isEstimateStaleError('Confirmation does not match')).toBe(false);
  });
});
