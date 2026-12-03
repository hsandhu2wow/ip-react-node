import client from '../../../shared/api/client'
import type {
  ISQFGenericFilter,
  ISQFMetricCard,
  ISQFCardsResponse,
  ISQFSummaryCardsResponse,
  ISQFSummaryPageError,
  IQuickFactsMixedChart,
  IQuickFactsTitleWidget,
  IAvailableMetricCards,
  IDataLoadETA,
} from '../../../shared/types/sqf.types'

/** Returns the hierarchy tree for the filter dropdown */
export async function getUniversalFilter(): Promise<ISQFGenericFilter[]> {
  const res = await client.get<ISQFGenericFilter[]>('/sqf/getUniversalFilterGeneric')
  return res.data
}

/** Stores near the given coordinates (Angular SqfStoreLocatorService.locateStore) */
export async function getNearbyStores(lat: number, lng: number): Promise<ISQFGenericFilter[]> {
  const res = await client.get<ISQFGenericFilter[]>(`/sqf/getNearbyStores/${lat}/${lng}`)
  return res.data
}

/** Returns ETA timestamps for each metric's data load */
export async function getDataLoadETA(): Promise<IDataLoadETA[]> {
  const res = await client.get<IDataLoadETA[]>('/sqf/getDataLoadETA')
  return res.data
}

/** Support email shown in card error states (Angular HelpService.getSupportEmail('SQF')) */
export async function getSupportEmail(portal: 'SQF' | 'BQF' = 'SQF'): Promise<string> {
  const res = await client.get<string>(`/supportEmail/${portal}`, { responseType: 'text' })
  return res.data
}

type CardsResponse = ISQFCardsResponse

const CARD_TYPES: ReadonlySet<ISQFMetricCard['cardType']> = new Set([
  'summary',
  'details',
  'SUMMARY',
  'DETAIL',
  'Summary',
  'Details',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function isOptionalField(
  record: Record<string, unknown>,
  key: string,
  validate: (value: unknown) => boolean,
): boolean {
  return record[key] === undefined || validate(record[key])
}

function isStringOrNull(value: unknown): boolean {
  return value === null || typeof value === 'string'
}

function isNumberOrNull(value: unknown): boolean {
  return value === null || (typeof value === 'number' && Number.isFinite(value))
}

function isRecordOf(
  value: unknown,
  validate: (entry: Record<string, unknown>) => boolean,
): boolean {
  return isRecord(value) && Object.values(value).every(entry => isRecord(entry) && validate(entry))
}

function isArrayOf(
  value: unknown,
  validate: (entry: unknown) => boolean,
): boolean {
  return Array.isArray(value) && value.every(validate)
}

function isAxisConfig(value: unknown, allowOutlineDataPoints = false): boolean {
  if (!isRecord(value)) return false
  return isOptionalField(value, 'title', isStringOrNull) &&
    isOptionalField(value, 'hide_axis', entry => typeof entry === 'boolean') &&
    isOptionalField(value, 'min_value', entry => typeof entry === 'number' && Number.isFinite(entry)) &&
    isOptionalField(value, 'max_value', entry => typeof entry === 'number' && Number.isFinite(entry)) &&
    (!allowOutlineDataPoints || isOptionalField(value, 'outline_data_points', entry => typeof entry === 'boolean'))
}

function isMixedChartConfig(value: unknown): boolean {
  if (!isRecord(value)) return false
  const general = value.general
  const xAxis = value.x_axis
  const yAxis = value.y_axis
  if (general !== undefined) {
    if (!isRecord(general)) return false
    if (
      !isOptionalField(general, 'bar_chart_type', entry =>
        entry === 'superimposed' || entry === 'side_by_side' || entry === 'stacked' || entry === 'superimposedStacked') ||
      !isOptionalField(general, 'bar_chart_orientation', entry => entry === 'vertical' || entry === 'horizontal') ||
      !isOptionalField(general, 'chart_size', entry => entry === 'standard' || entry === 'small') ||
      !isOptionalField(general, 'show_custom_tooltip', entry => typeof entry === 'boolean') ||
      !isOptionalField(general, 'show_data_points', entry => typeof entry === 'boolean') ||
      !isOptionalField(general, 'show_bar_data_points', entry => typeof entry === 'boolean') ||
      !isOptionalField(general, 'cutout', entry => typeof entry === 'string') ||
      !isOptionalField(general, 'circumference', entry => typeof entry === 'number' && Number.isFinite(entry)) ||
      !isOptionalField(general, 'rotation', entry => typeof entry === 'number' && Number.isFinite(entry))
    ) return false
  }
  if (xAxis !== undefined) {
    if (!isRecord(xAxis) || !isOptionalField(xAxis, 'labels', entry => isArrayOf(entry, item => typeof item === 'string'))) {
      return false
    }
  }
  if (yAxis !== undefined) {
    if (!isRecord(yAxis)) return false
    if (
      !isOptionalField(yAxis, 'bar_axis', entry => isAxisConfig(entry)) ||
      !isOptionalField(yAxis, 'bar_secondary_axis', entry => isAxisConfig(entry)) ||
      !isOptionalField(yAxis, 'line_axis', entry => isAxisConfig(entry, true)) ||
      !isOptionalField(yAxis, 'line_secondary_axis', entry => isAxisConfig(entry))
    ) return false
  }
  return true
}

function isDoughnutDataEntry(value: unknown): boolean {
  return isRecord(value) &&
    typeof value.value === 'number' && Number.isFinite(value.value) &&
    typeof value.colour === 'string' &&
    isOptionalField(value, 'legend', isStringOrNull)
}

function isBarDataEntry(value: unknown): boolean {
  return isRecord(value) &&
    isNumberOrNull(value.value) &&
    typeof value.colour === 'string' &&
    isOptionalField(value, 'tooltip', entry => typeof entry === 'string')
}

function isBarSeries(value: Record<string, unknown>): boolean {
  return Array.isArray(value.data) &&
    value.data.every(isBarDataEntry) &&
    typeof value.legend === 'string' &&
    isOptionalField(value, 'hidden', entry => typeof entry === 'boolean') &&
    isOptionalField(value, 'categoryPercentage', entry => typeof entry === 'number' && Number.isFinite(entry)) &&
    isOptionalField(value, 'barPercentage', entry => typeof entry === 'number' && Number.isFinite(entry))
}

function isLineSeries(value: Record<string, unknown>): boolean {
  return typeof value.colour === 'string' &&
    isArrayOf(value.data, entry => typeof entry === 'number' && Number.isFinite(entry)) &&
    typeof value.legend === 'string' &&
    isOptionalField(value, 'data_formatted', entry => isArrayOf(entry, item => typeof item === 'string')) &&
    isOptionalField(value, 'line_type', entry => entry === 'dashed' || entry === 'solid') &&
    isOptionalField(value, 'tooltip_data', entry => isArrayOf(entry, isStringOrNull)) &&
    isOptionalField(value, 'show_data_points', entry => typeof entry === 'boolean') &&
    isOptionalField(value, 'data_point_outline_colour', entry => typeof entry === 'string')
}

function isTargetLine(value: Record<string, unknown>): boolean {
  return isOptionalField(value, 'hidden', entry => typeof entry === 'boolean') &&
    isOptionalField(value, 'target_line_label', isStringOrNull) &&
    isNumberOrNull(value.target_line_value) &&
    isOptionalField(value, 'target_line_axis', entry => typeof entry === 'string') &&
    isOptionalField(value, 'target_line_colour', entry => typeof entry === 'string')
}

function isQuickFactsMixedChart(value: unknown): value is IQuickFactsMixedChart {
  if (!isRecord(value)) return false
  return isOptionalField(value, 'chart_type', entry => entry === 'doughnut') &&
    isOptionalField(value, 'caption', entry => typeof entry === 'string') &&
    isOptionalField(value, 'config', isMixedChartConfig) &&
    isOptionalField(value, 'data', entry => isArrayOf(entry, isDoughnutDataEntry)) &&
    isOptionalField(value, 'bars', entry => isRecordOf(entry, isBarSeries)) &&
    isOptionalField(value, 'bars_secondary', entry => isRecordOf(entry, isBarSeries)) &&
    isOptionalField(value, 'lines', entry => isRecordOf(entry, isLineSeries)) &&
    isOptionalField(value, 'lines_secondary', entry => isRecordOf(entry, isLineSeries)) &&
    isOptionalField(value, 'target_lines', entry => isRecordOf(entry, isTargetLine))
}

function isWidgetContents(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (value.card_header_title !== undefined && typeof value.card_header_title !== 'string') return false
  if (value.rich_text !== undefined && typeof value.rich_text !== 'string') return false
  if (value.mixed_chart !== undefined && !isQuickFactsMixedChart(value.mixed_chart)) return false
  return true
}

function isQuickFactsWidget(value: unknown): value is IQuickFactsTitleWidget {
  return isRecord(value) &&
    value.card_identifier === 'widget_card' &&
    typeof value.card_position === 'number' &&
    Number.isFinite(value.card_position) &&
    typeof value.metric_key === 'string' &&
    (value.hasError === undefined || typeof value.hasError === 'boolean' || typeof value.hasError === 'string') &&
    (value.card_contents === undefined || isWidgetContents(value.card_contents))
}

function isOptionalQuickFactsWidget(value: unknown): boolean {
  return value === null || isQuickFactsWidget(value)
}

function hasSummaryPageErrorMarker(response: unknown): response is [Record<string, unknown>] {
  if (!Array.isArray(response) || response.length !== 1) return false
  const record = response[0]
  return isRecord(record) && record.hasError === true
}

function isSummaryPageErrorRecord(record: Record<string, unknown>): boolean {
  return typeof record.errorTitle === 'string' &&
    typeof record.errorMsg === 'string' &&
    (record.subErrorMsg === undefined || typeof record.subErrorMsg === 'string') &&
    (record.email === undefined || typeof record.email === 'string')
}

export function isSummaryPageErrorResponse(response: unknown): response is [ISQFSummaryPageError] {
  return hasSummaryPageErrorMarker(response) && isSummaryPageErrorRecord(response[0])
}

function isMetricCard(value: unknown): value is ISQFMetricCard {
  return isRecord(value) &&
    typeof value.cardName === 'string' &&
    typeof value.cardType === 'string' &&
    CARD_TYPES.has(value.cardType as ISQFMetricCard['cardType'])
}

function isMetricCardArray(value: unknown): value is ISQFMetricCard[] {
  return Array.isArray(value) && value.every(isMetricCard)
}

function hasOnlyKeys(record: Record<string, unknown>, allowedKeys: readonly string[]): boolean {
  return Object.keys(record).every(key => allowedKeys.includes(key))
}

function isCardsWrapper(value: unknown, allowedKeys: readonly string[]): boolean {
  return isRecord(value) &&
    hasOnlyKeys(value, allowedKeys) &&
    isMetricCardArray(value.cards) &&
    (value.sortBy === undefined || typeof value.sortBy === 'string') &&
    (!Object.prototype.hasOwnProperty.call(value, 'widget_card') || isOptionalQuickFactsWidget(value.widget_card))
}

function isPeriodValue(value: unknown): boolean {
  return isMetricCardArray(value) || isCardsWrapper(value, ['cards', 'sortBy'])
}

function isRegularSummaryCardsResponse(response: unknown): response is ISQFCardsResponse {
  if (isMetricCardArray(response)) return true
  if (!isRecord(response)) return false
  if ('cards' in response) {
    return isCardsWrapper(response, ['cards', 'sortBy', 'widget_card'])
  }
  if (!hasOnlyKeys(response, ['WTD', 'YDAY', 'widget_card'])) return false
  if (Object.prototype.hasOwnProperty.call(response, 'widget_card') && !isOptionalQuickFactsWidget(response.widget_card)) {
    return false
  }
  for (const period of ['WTD', 'YDAY'] as const) {
    if (Object.prototype.hasOwnProperty.call(response, period) && !isPeriodValue(response[period])) return false
  }
  return true
}

export function getTitleWidgetCard(response: ISQFSummaryCardsResponse | undefined): IQuickFactsTitleWidget | null {
  if (!response || Array.isArray(response) || typeof response !== 'object' || !('widget_card' in response)) {
    return null
  }
  const widget = response.widget_card
  return widget && widget.card_identifier === 'widget_card' && !widget.hasError ? widget : null
}

/**
 * SqfMetricCardService.mapData: every successful (non-hasError) generic card gets
 * `jsId = js-${cardName}-${cardType}-card-${index}` and `apiType = 'generic'`. The jsId
 * is the DOM id used to capture cards for export/recognise.
 */
export function mapGenericCards(response: CardsResponse): CardsResponse {
  const mapList = (cards: ISQFMetricCard[]) => {
    let index = 0
    return cards.map(card =>
      card && !(card as { hasError?: boolean }).hasError
        ? {
            ...card,
            jsId: `js-${card.cardName}-${card.cardType}-card-${index++}`,
            apiType: 'generic',
            tableOnly: !card.chartData && !!card.tableData,
          }
        : card,
    )
  }
  const mapValue = (value: unknown): unknown => {
    if (Array.isArray(value)) return mapList(value)
    if (value && typeof value === 'object' && Array.isArray((value as { cards?: unknown }).cards)) {
      const wrapped = value as { cards: ISQFMetricCard[] }
      return { ...wrapped, cards: mapList(wrapped.cards) }
    }
    return value
  }
  if (Array.isArray(response)) return mapList(response)
  if (!response || typeof response !== 'object') return response
  const obj = response as unknown as Record<string, unknown>
  if ('WTD' in obj || 'YDAY' in obj) {
    const out: Record<string, unknown> = { ...obj }
    for (const period of ['WTD', 'YDAY']) {
      if (period in obj) out[period] = mapValue(obj[period])
    }
    return out as unknown as CardsResponse
  }
  return mapValue(obj) as CardsResponse
}

/** Angular UserService.getCFCChildCodes — directory used by legacy card availability. */
export async function getCFCChildCodes(): Promise<string[]> {
  const res = await client.get<{ cfc_codes: string[] }>('/sqf/getCFCChildCodes')
  return res.data.cfc_codes
}

/** Angular IMemberProfile (core-qf/typings/IQFMemberProfile.d.ts) */
export interface IMemberProfile {
  email: string
  first_name: string
  last_name: string
  phone_number: string
  profile_photo: string
  success_factors_role: string
  full_name?: string
}

/** Angular SqfFilterService.getMemberProfile — the team member responsible for an area. */
export async function getTeamMemberArea(apiDepth: number, code: string): Promise<IMemberProfile> {
  const res = await client.get<IMemberProfile>(`/sqf/getTeamMemberArea/${apiDepth}/${code}`)
  return res.data
}

/** Returns which cards are available and their configuration */
export async function getSQFCardStatus(): Promise<IAvailableMetricCards> {
  const res = await client.get<IAvailableMetricCards>('/sqf/getSQFMetricCardsStatus')
  return res.data
}

/**
 * Returns summary metric cards for the selected location and date.
 * @param apiDepth  0 = national (no code), >0 = regional/store (requires code)
 * @param date      "yyyy-MM-dd"
 * @param code      Location code (omit or undefined when apiDepth === 0)
 */
export async function getSummaryCards(
  apiDepth: number,
  date: string,
  code?: string
): Promise<ISQFSummaryCardsResponse> {
  const path = apiDepth && code
    ? `/sqf/summaryCards/${apiDepth}/${date}/${code}`
    : `/sqf/summaryCards/0/${date}`
  const res = await client.get<ISQFSummaryCardsResponse>(path)
  if (hasSummaryPageErrorMarker(res.data)) {
    if (!isSummaryPageErrorResponse(res.data)) {
      throw new Error(
        'Invalid SQF summary page error response: expected string errorTitle and errorMsg, and optional string subErrorMsg and email.',
      )
    }
    return res.data
  }
  if (!isRegularSummaryCardsResponse(res.data)) {
    throw new Error(
      'Invalid SQF summary cards response: expected an array of metric cards, a { cards } response, or WTD/YDAY period values.',
    )
  }
  return mapGenericCards(res.data)
}

/**
 * Returns detail cards for a specific metric type.
 * @param metric   Card name, e.g. "sales", "stockloss"
 * @param apiDepth 0 = national (no code), >0 = regional/store
 * @param date     "yyyy-MM-dd"
 * @param code     Location code (omit when apiDepth === 0)
 */
export async function getDetailCard(
  metric: string,
  apiDepth: number,
  date: string,
  code?: string
): Promise<ISQFCardsResponse> {
  const path = apiDepth && code
    ? `/sqf/detailCard/${metric}/${apiDepth}/${date}/${code}`
    : `/sqf/detailCard/${metric}/0/${date}`
  const res = await client.get<ISQFCardsResponse>(path)
  return mapGenericCards(res.data)
}

export { fetchSeasonalCards, getSeasonalMetric, mapSeasonalCards } from './seasonal'
