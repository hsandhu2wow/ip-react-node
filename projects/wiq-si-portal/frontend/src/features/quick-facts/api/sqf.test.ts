import { afterEach, describe, it, expect, vi } from 'vitest'
import { getTitleWidgetCard, getSummaryCards, isSummaryPageErrorResponse, mapGenericCards } from './sqf'
import type { IQuickFactsMixedChart, ISQFMetricCard, ISQFSummaryCardsResponse } from '../../../shared/types/sqf.types'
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
  const validMixedChart: IQuickFactsMixedChart = {
    chart_type: 'doughnut',
    caption: 'Profit',
    config: {
      general: {
        bar_chart_type: 'side_by_side',
        bar_chart_orientation: 'vertical',
        chart_size: 'standard',
        show_custom_tooltip: true,
        show_data_points: false,
        show_bar_data_points: true,
        cutout: '50%',
        circumference: 180,
        rotation: 0,
      },
      x_axis: { labels: ['Week 1', 'Week 2'] },
      y_axis: {
        bar_axis: { title: 'Sales', hide_axis: false, min_value: 0, max_value: 100 },
        bar_secondary_axis: { title: null, hide_axis: true, min_value: -10, max_value: 50 },
        line_axis: { title: 'Margin', hide_axis: false, min_value: 0, max_value: 20, outline_data_points: true },
        line_secondary_axis: { title: 'Target', hide_axis: true, min_value: 1, max_value: 10 },
      },
    },
    data: [{ value: 42, colour: '#123456', legend: 'Sales' }],
    bars: {
      sales: {
        data: [{ value: 42, colour: '#123456', tooltip: 'Sales value' }],
        hidden: false,
        legend: 'Sales',
        categoryPercentage: 0.8,
        barPercentage: 0.9,
      },
    },
    bars_secondary: {
      units: {
        data: [{ value: null, colour: '#654321' }],
        hidden: true,
        legend: 'Units',
      },
    },
    lines: {
      margin: {
        colour: '#123456',
        data: [1, 2],
        data_formatted: ['1%', '2%'],
        legend: 'Margin',
        line_type: 'solid',
        tooltip_data: ['one', null],
        show_data_points: true,
        data_point_outline_colour: '#ffffff',
      },
    },
    lines_secondary: {
      target: {
        colour: '#654321',
        data: [3],
        legend: 'Target',
        line_type: 'dashed',
      },
    },
    target_lines: {
      target: {
        hidden: false,
        target_line_label: 'Target',
        target_line_value: 12,
        target_line_axis: 'y',
        target_line_colour: '#ff0000',
      },
    },
  }
  const validWidget = {
    card_identifier: 'widget_card' as const,
    card_position: 0,
    metric_key: 'widget_card',
    card_contents: {
      card_header_title: 'Profit summary',
      rich_text: 'Current overview',
      mixed_chart: validMixedChart,
    },
  }
  const widgetWithMixedChart = (mixed_chart: unknown) => ({
    ...validWidget,
    card_contents: { mixed_chart },
  })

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
    ['cards wrapper with null widget', { cards: [card('sales')], widget_card: null }, {
      cards: [{
        ...card('sales'),
        jsId: 'js-sales-summary-card-0',
        apiType: 'generic',
        tableOnly: false,
      }],
      widget_card: null,
    }],
    ['period response with null widget', { WTD: [card('sales')], widget_card: null }, {
      WTD: [{
        ...card('sales'),
        jsId: 'js-sales-summary-card-0',
        apiType: 'generic',
        tableOnly: false,
      }],
      widget_card: null,
    }],
    ['cards wrapper with valid widget', { cards: [], widget_card: validWidget }, { cards: [], widget_card: validWidget }],
    ['period response with valid widget', { WTD: [], widget_card: validWidget }, { WTD: [], widget_card: validWidget }],
    ['empty no-data object', {}, {}],
  ] as const
  const malformedWidgets = [
    ['string value', 'not a widget'],
    ['empty object', {}],
    ['missing identifier', { card_position: 0, metric_key: 'widget_card' }],
    ['wrong identifier', { ...validWidget, card_identifier: 'other' }],
    ['missing position', { card_identifier: 'widget_card', metric_key: 'widget_card' }],
    ['non-numeric position', { ...validWidget, card_position: '0' }],
    ['missing metric key', { card_identifier: 'widget_card', card_position: 0 }],
    ['invalid hasError type', { ...validWidget, hasError: 1 }],
    ['non-object card_contents', { ...validWidget, card_contents: 'bad' }],
    ['invalid card header scalar', { ...validWidget, card_contents: { card_header_title: 1 } }],
    ['invalid rich text scalar', { ...validWidget, card_contents: { rich_text: false } }],
    ['non-object mixed_chart', widgetWithMixedChart('bad')],
    ['invalid mixed_chart scalar', widgetWithMixedChart({ chart_type: 'bar' })],
    ['mixed chart data not an array', widgetWithMixedChart({ data: 'bad' })],
    ['malformed doughnut data entry', widgetWithMixedChart({ data: [{ value: '42', colour: '#123456' }] })],
    ['config not an object', widgetWithMixedChart({ config: 'bad' })],
    ['config general cutout not a string', widgetWithMixedChart({ config: { general: { cutout: 42 } } })],
    ['config general enum invalid', widgetWithMixedChart({ config: { general: { chart_size: 'large' } } })],
    ['x_axis labels invalid', widgetWithMixedChart({ config: { x_axis: { labels: [1] } } })],
    ['y_axis option invalid', widgetWithMixedChart({ config: { y_axis: { bar_axis: { max_value: '100' } } } })],
    ['bars record invalid', widgetWithMixedChart({ bars: 'bad' })],
    ['bar series data invalid', widgetWithMixedChart({ bars: { sales: { data: [{ value: '42', colour: '#123456' }], legend: 'Sales' } } })],
    ['bars_secondary series invalid', widgetWithMixedChart({ bars_secondary: { units: { data: [], legend: 42 } } })],
    ['lines record invalid', widgetWithMixedChart({ lines: 'bad' })],
    ['line series data invalid', widgetWithMixedChart({ lines: { margin: { colour: '#123456', data: ['1'], legend: 'Margin' } } })],
    ['lines_secondary line type invalid', widgetWithMixedChart({ lines_secondary: { target: { colour: '#123456', data: [], legend: 'Target', line_type: 'dotted' } } })],
    ['target_lines record invalid', widgetWithMixedChart({ target_lines: 'bad' })],
    ['target line value invalid', widgetWithMixedChart({ target_lines: { target: { target_line_value: '12' } } })],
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
    ['infoNumbers not an array', [card('sales', { infoNumbers: {} })]],
    ['infoNumbers entry missing displayValue', [card('sales', { infoNumbers: [{ text: 'Sales' }] })]],
    ['infoNumbers displayValue has wrong type', [card('sales', {
      infoNumbers: [{ displayValue: {}, text: 'Sales' }],
    })]],
    ['infoNumbers text has wrong type', [card('sales', {
      infoNumbers: [{ displayValue: '42', text: 42 }],
    })]],
    ['infoNumbers optional field has wrong type', [card('sales', {
      infoNumbers: [{ displayValue: '42', text: 'Sales', color: 42 }],
    })]],
    ['infoNumbers infoMessage has wrong type', [card('sales', {
      infoNumbers: [{ displayValue: '42', text: 'Sales', infoMessage: {} }],
    })]],
    ['infoNumbers val has wrong type', [card('sales', {
      infoNumbers: [{ displayValue: '42', text: 'Sales', val: '42' }],
    })]],
    ['dropdowns not an array', [card('sales', { dropdowns: {} })]],
    ['dropdown data not an array', [card('sales', { dropdowns: [{ key: 'period', data: {} }] })]],
    ['dropdown option malformed', [card('sales', { dropdowns: [{ key: 'period', data: [null] }] })]],
    ['dropdown option missing text', [card('sales', { dropdowns: [{ key: 'period', data: [{ key: 'WTD' }] }] })]],
    ['expandable_list not an array', [card('sales', { expandable_list: {} })]],
    ['expandable_list item missing header', [card('sales', { expandable_list: [{}] })]],
    ['cards not an array', [card('sales', { cards: {}, filterKeys: { period: 'day' } })]],
    ['nested card malformed', [card('sales', { cards: [null], filterKeys: { period: 'day' } })]],
    ['nested card malformed content', [card('sales', {
      cards: [card('sales-wtd', { infoNumbers: {} })],
      filterKeys: { period: 'day' },
    })]],
    ['filterKeys not a record', [card('sales', { cards: [], filterKeys: ['day'] })]],
    ['tabs not an array', [card('sales', { tabs: {} })]],
    ['tab malformed', [card('sales', { tabs: [null] })]],
    ['tab chart data malformed', [card('sales', {
      tabs: [{ chartData: { chartType: 'bar', chartOptions: 'bad', datasets: {} } }],
    })]],
    ['chartOptions not a record', [card('sales', {
      chartData: {
        chartType: 'pie',
        chartOptions: 'not options',
        datasets: { Bar_1: { data: [{ value: 42, color: '#123456' }] } },
      },
    })]],
    ['chart row malformed', [card('sales', {
      chartData: {
        chartType: 'bar',
        chartOptions: {},
        datasets: { Bar_1: { data: [null] } },
      },
    })]],
    ['table header malformed', [card('sales', { tableData: { type: 'basic', headers: [null] } })]],
    ['table row malformed', [card('sales', { tableData: { type: 'basic', data: [null] } })]],
    ['basic table headers not an array', [card('sales', { tableData: { type: 'basic', headers: {} } })]],
    ['basic table data not an array', [card('sales', { tableData: { type: 'basic', data: {} } })]],
    ['basic table headers null', [card('sales', { tableData: { type: 'basic', headers: null } })]],
    ['basic table data null', [card('sales', { tableData: { type: 'basic', data: null } })]],
    ['comments mobile headers not an array', [card('sales', {
      tableData: { type: 'comments', mobileHeaders: {} },
    })]],
    ['gauge gradient colors missing', [card('sales', {
      chartData: {
        chartType: 'gauge',
        chartOptions: {},
        datasets: { Bar_1: { data: [{ value: 42, color: '#123456' }] } },
      },
    })]],
    ['gauge gradient colors too short', [card('sales', {
      chartData: {
        chartType: 'gauge',
        chartOptions: { gradientColors: ['#111111', '#222222'] },
        datasets: { Bar_1: { data: [{ value: 42, color: '#123456' }] } },
      },
    })]],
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

  it('accepts valid renderer data on an ordinary metric card', async () => {
    const response = [card('sales', {
      cardTitle: 'Sales',
      cardHeader: '#123456',
      location: 'National - All',
      infoNumbers: [{ displayValue: '$42', text: 'Sales', color: '#123456', infoMessage: 'Weekly total', val: 42 }],
      dropdowns: [{ key: 'period', icon: 'calendar_today', data: [{ key: 'WTD', text: 'Week to date' }] }],
      filterKeys: { period: 'WTD' },
      cards: [card('sales-wtd', { keys: { period: 'WTD' } })],
      expandable_list: [{ header: 'Sales details', content: '<p>Details</p>', isExpanded: false }],
      tabs: [{ tabName: 'Week', chartData: {
        chartType: 'bar',
        chartOptions: { labels: ['WTD'], padding: { top: 4 } },
        datasets: { Bar_1: { data: [{ value: 42, color: '#123456', dataLabel: '$42', tooltip: 'Weekly sales' }] } },
      } }],
      tableData: {
        type: 'basic',
        headers: [{ text: 'Store', tooltip: 'Store name' }],
        data: [{ column0: { displayValue: 'Central' } }],
      },
    })]
    vi.spyOn(client, 'get').mockResolvedValue({ data: response } as never)

    await expect(getSummaryCards(0, '2026-10-19')).resolves.toMatchObject([
      { cardName: 'sales', jsId: 'js-sales-summary-card-0', infoNumbers: response[0].infoNumbers },
    ])
  })

  it('accepts breakdown sub-cards that omit cardName and cardType, as the API sends them', async () => {
    const subCard = {
      keys: { key1: 'department' },
      cardHeader: '#123456',
      infoNumbers: [{ displayValue: '42', text: 'Sales', val: 42 }],
      tableData: { type: 'basic', headers: ['Department'], data: [{ column0: { displayValue: 'Fresh' } }] },
    }
    const response = { WTD: [card('sales', {
      filterKeys: { key1: 'tableBreakdown' },
      dropdowns: [{ key: 'tableBreakdown', data: [{ key: 'department', text: 'Departments' }] }],
      cards: [subCard],
    })] }
    vi.spyOn(client, 'get').mockResolvedValue({ data: response } as never)

    await expect(getSummaryCards(0, '2026-10-19')).resolves.toMatchObject({
      WTD: [{ cardName: 'sales', cards: [subCard] }],
    })
  })

  it('rejects a breakdown sub-card whose optional identity has the wrong type', async () => {
    const response = [card('sales', {
      filterKeys: { key1: 'tableBreakdown' },
      cards: [{ keys: { key1: 'department' }, cardName: 42 }],
    })]
    vi.spyOn(client, 'get').mockResolvedValue({ data: response } as never)

    await expect(getSummaryCards(0, '2026-10-19')).rejects.toThrow('Invalid SQF summary cards response')
  })

  it('accepts gauges with three gradient colors', async () => {
    const response = [card('sales', {
      chartData: {
        chartType: 'gauge',
        chartOptions: {
          gradientColors: ['#111111', '#222222', '#333333'],
          emptyGaugeColor: '#eeeeee',
        },
        datasets: { Bar_1: { data: [{ value: 42, color: '#123456' }] } },
      },
    })]
    vi.spyOn(client, 'get').mockResolvedValue({ data: response } as never)

    await expect(getSummaryCards(0, '2026-10-19')).resolves.toMatchObject([
      { chartData: { chartOptions: { gradientColors: ['#111111', '#222222', '#333333'] } } },
    ])
  })

  it('does not require gauge gradients for non-gauge charts', async () => {
    const response = [card('sales', {
      chartData: {
        chartType: 'pie',
        chartOptions: { labels: ['Sales'] },
        datasets: { Bar_1: { data: [{ value: 42, color: '#123456' }] } },
      },
    })]
    vi.spyOn(client, 'get').mockResolvedValue({ data: response } as never)

    await expect(getSummaryCards(0, '2026-10-19')).resolves.toMatchObject([
      { chartData: { chartType: 'pie' } },
    ])
  })

  it('preserves unknown mixed-chart fields', async () => {
    const response = {
      cards: [],
      widget_card: {
        ...validWidget,
        card_contents: {
          ...validWidget.card_contents,
          mixed_chart: {
            ...validMixedChart,
            future_chart_option: 'supported',
            config: {
              ...validMixedChart.config,
              general: {
                ...validMixedChart.config?.general,
                future_general_option: true,
              },
            },
          },
        },
      },
    }
    vi.spyOn(client, 'get').mockResolvedValue({ data: response } as never)

    await expect(getSummaryCards(0, '2026-10-19')).resolves.toEqual(response)
  })

  it.each(malformedSummaryResponses)('throws for malformed summary response container: %s', async (_label, response) => {
    vi.spyOn(client, 'get').mockResolvedValue({ data: response } as never)

    await expect(getSummaryCards(0, '2026-10-19')).rejects.toThrow(
      'Invalid SQF summary cards response:',
    )
  })

  it.each(malformedWidgets)('rejects malformed widget in both supported containers: %s', async (_label, widget) => {
    const mockGet = vi.spyOn(client, 'get')
    for (const response of [
      { cards: [], widget_card: widget },
      { WTD: [], widget_card: widget },
    ]) {
      mockGet.mockResolvedValueOnce({ data: response } as never)
      await expect(getSummaryCards(0, '2026-10-19')).rejects.toThrow(
        'Invalid SQF summary cards response:',
      )
    }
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

  it('treats a null widget as a valid no-widget value', () => {
    const response: ISQFSummaryCardsResponse = { WTD: [], widget_card: null }

    expect(getTitleWidgetCard(response)).toBeNull()
  })
})
