import { describe, it, expect } from 'vitest'
import { getTitleWidgetCard, isSummaryPageErrorResponse, mapGenericCards } from './sqf'
import type { ISQFMetricCard } from '../../../shared/types/sqf.types'

const card = (cardName: string, extra: object = {}) => ({ cardName, cardType: 'summary', ...extra }) as ISQFMetricCard

describe('mapGenericCards (SqfMetricCardService.mapData)', () => {
  it('recognizes only a one-record summary page error response', () => {
    const error = {
      hasError: true as const,
      errorTitle: 'Summary unavailable',
      errorMsg: 'Retry later',
      subErrorMsg: 'The service is being checked.',
      email: 'support@example.com',
    }

    expect(isSummaryPageErrorResponse([error])).toBe(true)
    expect(isSummaryPageErrorResponse([{ ...error, hasError: 'true' }])).toBe(false)
    expect(isSummaryPageErrorResponse([error, error])).toBe(false)
  })

  it('assigns jsId by index among non-error cards and apiType generic', () => {
    const out = mapGenericCards([card('sales'), card('nps', { hasError: true }), card('wastage')]) as ISQFMetricCard[]
    expect(out.map(c => c.jsId)).toEqual(['js-sales-summary-card-0', undefined, 'js-wastage-summary-card-1'])
    expect(out.map(c => c.apiType)).toEqual(['generic', undefined, 'generic'])
  })

  it('maps each period of a multi-period response, plain or wrapped', () => {
    const out = mapGenericCards({ WTD: [card('sales')], YDAY: { cards: [card('sales')], sortBy: 'az' } } as never) as Record<string, unknown>
    expect((out.WTD as ISQFMetricCard[])[0].jsId).toBe('js-sales-summary-card-0')
    expect((out.YDAY as { cards: ISQFMetricCard[]; sortBy: string }).cards[0].jsId).toBe('js-sales-summary-card-0')
    expect((out.YDAY as { sortBy: string }).sortBy).toBe('az')
  })

  it('derives the table-only layout from direct API content like Angular', () => {
    const tableData = { type: 'basic', headers: ['State'], data: [] }
    const out = mapGenericCards([
      card('table', { tableData }),
      card('chart', { tableData, chartData: { chartType: 'bar' } }),
      card('nested', { cards: [card('child', { tableData })] }),
    ]) as ISQFMetricCard[]
    expect(out.map(c => c.tableOnly)).toEqual([true, false, false])
  })

  it('preserves and validates the optional title widget in a period response', () => {
    const widget = {
      card_identifier: 'widget_card',
      card_position: 0,
      metric_key: 'widget_card',
      card_contents: { card_header_title: 'Profit summary' },
    }
    const mapped = mapGenericCards({ WTD: [], widget_card: widget } as never)

    expect(mapped).toMatchObject({ widget_card: widget })
    expect(getTitleWidgetCard(mapped)).toEqual(widget)
    expect(getTitleWidgetCard({
      WTD: [],
      widget_card: { ...widget, hasError: true },
    } as never)).toBeNull()
    expect(getTitleWidgetCard({
      WTD: [],
      widget_card: { ...widget, card_identifier: 'metric_card' },
    } as never)).toBeNull()
  })
})
