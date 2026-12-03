import { afterEach, describe, it, expect, vi } from 'vitest'
import { getTitleWidgetCard, getSummaryCards, isSummaryPageErrorResponse, mapGenericCards } from './sqf'
import type { ISQFMetricCard } from '../../../shared/types/sqf.types'
import client from '../../../shared/api/client'

const card = (cardName: string, extra: object = {}) => ({ cardName, cardType: 'summary', ...extra }) as ISQFMetricCard

afterEach(() => {
  vi.restoreAllMocks()
})

describe('mapGenericCards (SqfMetricCardService.mapData)', () => {
  const validPageError = {
    hasError: true as const,
    errorTitle: 'Summary unavailable',
    errorMsg: 'Retry later',
  }

  const malformedPageErrors = [
    ['missing errorTitle', { hasError: true, errorMsg: 'Retry later' }],
    ['non-string errorTitle', { ...validPageError, errorTitle: 123 }],
    ['non-string errorMsg', { ...validPageError, errorMsg: null }],
    ['non-string subErrorMsg', { ...validPageError, subErrorMsg: 123 }],
    ['non-string email', { ...validPageError, email: false }],
  ] as const
  const supportedSummaryResponses = [
    ['card array', [card('sales')], [{
      ...card('sales'),
      jsId: 'js-sales-summary-card-0',
      apiType: 'generic',
      tableOnly: false,
    }]],
    ['cards wrapper', { cards: [card('sales')], sortBy: 'az' }, {
      cards: [{
        ...card('sales'),
        jsId: 'js-sales-summary-card-0',
        apiType: 'generic',
        tableOnly: false,
      }],
      sortBy: 'az',
    }],
    ['WTD/YDAY periods', { WTD: [card('sales')], YDAY: { cards: [card('stockloss')], sortBy: 'az' } }, {
      WTD: [{
        ...card('sales'),
        jsId: 'js-sales-summary-card-0',
        apiType: 'generic',
        tableOnly: false,
      }],
      YDAY: {
        cards: [{
          ...card('stockloss'),
          jsId: 'js-stockloss-summary-card-0',
          apiType: 'generic',
          tableOnly: false,
        }],
        sortBy: 'az',
      },
    }],
    ['empty no-data object', {}, {}],
  ] as const
  const malformedSummaryResponses = [
    ['null', null],
    ['string primitive', 'not cards'],
    ['numeric primitive', 42],
    ['boolean primitive', true],
    ['card missing required fields', [{}]],
    ['card array containing null', [null]],
    ['cards property not an array', { cards: { cardName: 'sales' } }],
    ['cards array with malformed card', { cards: [{}] }],
    ['unsupported card type', [card('sales', { cardType: 'unknown' })]],
    ['wrapper sortBy not a string', { cards: [], sortBy: 1 }],
    ['null WTD period', { WTD: null }],
    ['YDAY wrapper cards not an array', { YDAY: { cards: 'not cards' } }],
    ['malformed period card', { WTD: [{}] }],
    ['unsupported period key', { TODAY: [] }],
  ] as const

  it('recognizes only a one-record summary page error response', () => {
    const error = {
      ...validPageError,
      subErrorMsg: 'The service is being checked.',
      email: 'support@example.com',
    }

    expect(isSummaryPageErrorResponse([error])).toBe(true)
    expect(isSummaryPageErrorResponse([{ ...error, hasError: 'true' }])).toBe(false)
    expect(isSummaryPageErrorResponse([error, error])).toBe(false)
  })

  it.each(malformedPageErrors)('rejects malformed summary error field: %s', (_field, record) => {
    expect(isSummaryPageErrorResponse([record])).toBe(false)
  })

  it.each(malformedPageErrors)('throws for a malformed API summary error: %s', async (_field, record) => {
    vi.spyOn(client, 'get').mockResolvedValue({ data: [record] } as never)

    await expect(getSummaryCards(0, '2026-10-19')).rejects.toThrow(
      'Invalid SQF summary page error response: expected string errorTitle and errorMsg, and optional string subErrorMsg and email.',
    )
  })

  it.each(supportedSummaryResponses)('accepts supported summary response container: %s', async (_label, response, expected) => {
    vi.spyOn(client, 'get').mockResolvedValue({ data: response } as never)

    await expect(getSummaryCards(0, '2026-10-19')).resolves.toEqual(expected)
  })

  it.each(malformedSummaryResponses)('throws for malformed summary response container: %s', async (_label, response) => {
    vi.spyOn(client, 'get').mockResolvedValue({ data: response } as never)

    await expect(getSummaryCards(0, '2026-10-19')).rejects.toThrow(
      'Invalid SQF summary cards response:',
    )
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
