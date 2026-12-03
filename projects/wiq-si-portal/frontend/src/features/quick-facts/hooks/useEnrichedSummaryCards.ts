import { useMemo } from 'react'
import { useSummaryCards } from './useSummaryCards'
import { useCardStatus } from './useCardStatus'
import { useFilter } from '../../../shared/context/FilterContext'
import { usePeriodCards } from './usePeriodCards'
import { useDataLoadETA } from './useDataLoadETA'
import { stampCutOffTimes } from '../utils/eta'
import { getTitleWidgetCard, isSummaryPageErrorResponse } from '../api/sqf'
import type {
  ISQFMetricCard,
  ISQFSummaryPageError,
  IAvailableMetricCards,
  IQuickFactsTitleWidget,
} from '../../../shared/types/sqf.types'

export interface EnrichedSummaryResult {
  data: ISQFMetricCard[]
  isLoading: boolean
  isError: boolean
  cardStatus: IAvailableMetricCards
  widgetCard?: IQuickFactsTitleWidget | null
  pageError?: ISQFSummaryPageError
}

/**
 * Fetches summary cards and enriches each card with `isDetailsPageAvailable`,
 * matching the logic in Angular's SqfCardsService.setupCommonProps().
 *
 * isDetailsPageAvailable = true when:
 *   - cardStatus[cardName].details is true, AND
 *   - selectedNode.apiDepth <= cardStatus[cardName].details_last_level
 */
export function useEnrichedSummaryCards(): EnrichedSummaryResult {
  const { selectedNode, selectedDate } = useFilter()
  const summaryQuery = useSummaryCards()
  const periodCards = usePeriodCards(summaryQuery.data)
  const statusQuery = useCardStatus()
  const etaQuery = useDataLoadETA()

  const cardStatus = statusQuery.data ?? {}
  const apiDepth = selectedNode?.apiDepth ?? 0
  const pageError = isSummaryPageErrorResponse(summaryQuery.data) ? summaryQuery.data[0] : undefined

  const data = useMemo<ISQFMetricCard[]>(
    () =>
      pageError
        ? []
        : stampCutOffTimes(periodCards.cards, etaQuery.data, selectedDate).map(card => ({
            ...card,
            isDetailsPageAvailable:
              !!cardStatus[card.cardName]?.details &&
              apiDepth <= (cardStatus[card.cardName]?.details_last_level ?? 99),
          })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [periodCards.cards, cardStatus, apiDepth, etaQuery.data, selectedDate, pageError]
  )

  return {
    data,
    isLoading: summaryQuery.isLoading || statusQuery.isLoading,
    isError: summaryQuery.isError || statusQuery.isError,
    cardStatus,
    widgetCard: getTitleWidgetCard(summaryQuery.data),
    pageError,
  }
}
