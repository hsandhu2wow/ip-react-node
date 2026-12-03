import client from '../../../shared/api/client'
import type {
  ISQFGenericFilter,
  ISQFMetricCard,
  ISQFCardsResponse,
  ISQFSummaryCardsResponse,
  ISQFSummaryPageError,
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

function isWidgetContents(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (value.card_header_title !== undefined && typeof value.card_header_title !== 'string') return false
  if (value.rich_text !== undefined && typeof value.rich_text !== 'string') return false
  if (value.mixed_chart !== undefined) {
    if (!isRecord(value.mixed_chart)) return false
    if (value.mixed_chart.chart_type !== undefined && value.mixed_chart.chart_type !== 'doughnut') return false
    if (value.mixed_chart.caption !== undefined && typeof value.mixed_chart.caption !== 'string') return false
  }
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
