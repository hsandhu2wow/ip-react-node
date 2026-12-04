import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useFilter } from '../../../shared/context/FilterContext'
import { useEnrichedSummaryCards } from '../hooks/useEnrichedSummaryCards'
import { SummaryPage } from './SummaryPage'
import type { IAvailableMetricCards, ISeasonalCard, ISQFMetricCard } from '../../../shared/types/sqf.types'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { mapSeasonalCards } from '../api/seasonal'
import { seasonalAPI } from '../../../test/fixtures/seasonal'
import { CardsPreviewContext, type CardsPreviewContextValue } from '../../../shared/components/PreviewDialog/cardsPreviewContext'
import { StellaProvider } from '../../../shared/context/StellaContext'
import { PageLoadedProvider, usePageLoaded } from '../../../shared/context/PageLoadedContext'

vi.mock('../../../shared/context/FilterContext', () => ({
  useFilter: vi.fn(),
  useOptionalFilter: () => null,
}))
vi.mock('../hooks/useEnrichedSummaryCards', () => ({ useEnrichedSummaryCards: vi.fn() }))

const card = (name: string, seq?: number): ISQFMetricCard => ({
  cardName: name, cardTitle: name, cardType: 'summary', seq,
})

describe('SummaryPage', () => {
  beforeEach(() => {
    seasonal = undefined
    portal = 'SI'
    vi.mocked(useFilter).mockReturnValue({
      isLoaded: true, breakdownAxisChangeCount: 0,
      selectedNode: { name: 'National', code: 'N', apiDepth: 0, depth: 0, level: '0', level_desc: 'National', expandable: true },
      selectedBreakdownAxis: 'childLevel', selectedPeriod: 'WTD',
      treeNodes: [], selectedDate: '2026-10-19', initTree: vi.fn(),
      setSelectedNode: vi.fn(), setSelectedDate: vi.fn(),
      setSelectedPeriod: vi.fn(), setSelectedBreakdownAxis: vi.fn(),
    })
    vi.mocked(useEnrichedSummaryCards).mockReturnValue({
      data: [], cardStatus: {}, isLoading: false, isError: false,
    })
  })

  function show() {
    return render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><SummaryPage /></QueryClientProvider></MemoryRouter>)
  }

  it.each([
    ['is still loading', { isLoading: true, isError: false }, 'false'],
    ['failed', { isLoading: false, isError: true }, 'true'],
    ['loaded', { isLoading: false, isError: false }, 'true'],
  ])('sets the alert-list page-loaded signal when summary data %s (Angular notifyPageLoaded)', (_state, result, expected) => {
    vi.mocked(useEnrichedSummaryCards).mockReturnValue({ data: [], cardStatus: {}, ...result })
    function Probe() { return <span data-testid="page-loaded">{String(usePageLoaded())}</span> }
    render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
      <PageLoadedProvider><SummaryPage /><Probe /></PageLoadedProvider>
    </QueryClientProvider></MemoryRouter>)
    expect(screen.getByTestId('page-loaded')).toHaveTextContent(expected)
  })

  it('wraps the cards, not the title, in the Stella panel (Angular sqf-summary-home)', () => {
    const { container } = render(
      <MemoryRouter><QueryClientProvider client={new QueryClient()}>
        <StellaProvider enabled><SummaryPage /></StellaProvider>
      </QueryClientProvider></MemoryRouter>
    )
    const panelContainer = screen.getByTestId('stella-panel').parentElement
    expect(panelContainer).toContainElement(container.querySelector('.card-grid') as HTMLElement)
    expect(panelContainer).not.toContainElement(screen.getByRole('heading', { level: 1 }))
  })

  it('shows one labelled loading indicator until the hierarchy is ready', () => {
    vi.mocked(useFilter).mockReturnValue({
      ...useFilter(), isLoaded: false, selectedNode: null,
    })
    show()
    expect(screen.getByRole('progressbar', { name: /loading summary/i })).toBeInTheDocument()
    expect(screen.queryByTestId('metric-card-skeleton')).not.toBeInTheDocument()
  })

  it('orders cards by configured sequence only, like Angular getCardSequence', () => {
    vi.mocked(useEnrichedSummaryCards).mockReturnValue({
      data: [card('NoApiSequence'), card('Zero'), card('TieB'), card('TieA'), card('Explicit', 1), { ...card('Hidden', 0), hidden: true }],
      cardStatus: {
        NoApiSequence: { summary: 1, sequence: 100 },
        TieA: { summary: 1, sequence: 5 },
        TieB: { summary: 1, sequence: 5 },
        Explicit: { summary: 1, sequence: 10 },
        Zero: { summary: 1, sequence: 0 },
        Hidden: { summary: 1, sequence: 0 },
      },
      isLoading: false, isError: false,
    })
    const { container } = show()
    expect(screen.getByRole('heading', { name: /Daily.*powered by Quick Facts/ })).toBeInTheDocument()
    const slots = [...container.querySelectorAll('.metric-card-slot')]
    // API seq is ignored; zero/missing config sequence → 100; ties keep config-key order.
    expect(slots.map(slot => slot.querySelector('[class*="cardTitle"]')?.textContent)).toEqual([
      'TieA', 'TieB', 'Explicit', 'NoApiSequence', 'Zero',
    ])
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument()
  })

  it('renders only non-hidden generic cards configured as summary-available', () => {
    vi.mocked(useEnrichedSummaryCards).mockReturnValue({
      data: [card('Configured'), card('Unavailable'), card('Unconfigured')],
      cardStatus: {
        Configured: { summary: 1, sequence: 1 },
        Unavailable: { summary: 0, sequence: 2 },
      },
      isLoading: false,
      isError: false,
    })

    show()

    expect(screen.getByText('Configured')).toBeInTheDocument()
    expect(screen.queryByText('Unavailable')).not.toBeInTheDocument()
    expect(screen.queryByText('Unconfigured')).not.toBeInTheDocument()
  })

  it('shows a query error rather than silently displaying an empty success', () => {
    vi.mocked(useEnrichedSummaryCards).mockReturnValue({
      data: [], cardStatus: {}, isLoading: false, isError: true,
    })
    show()
    expect(screen.getByText('Failed to load metrics. Please try again.')).toBeInTheDocument()
  })

  it('renders a structured summary error instead of metric cards', () => {
    vi.mocked(useEnrichedSummaryCards).mockReturnValue({
      data: [card('Metric that must not render')],
      cardStatus: { 'Metric that must not render': { summary: 1, sequence: 1 } },
      isLoading: false,
      isError: false,
      pageError: {
        hasError: true,
        errorTitle: 'Summary unavailable',
        errorMsg: 'Retry later',
        subErrorMsg: 'The service is being checked.',
        email: 'support@example.com',
      },
    })

    show()

    expect(screen.getByRole('heading', { name: 'Summary unavailable' })).toBeInTheDocument()
    expect(screen.getByText('Retry later')).toBeInTheDocument()
    expect(screen.getByText('The service is being checked.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'support@example.com' })).toHaveAttribute('href', 'mailto:support@example.com')
    expect(screen.getByRole('img', { name: 'Processing' })).toHaveAttribute('src', '/assets/images/weekly-facts-no-data.svg')
    expect(screen.queryByText('Metric that must not render')).not.toBeInTheDocument()
  })

  it('renders the title widget beside the Summary title', () => {
    vi.mocked(useEnrichedSummaryCards).mockReturnValue({
      data: [], cardStatus: {}, isLoading: false, isError: false,
      widgetCard: {
        card_identifier: 'widget_card',
        card_position: 0,
        metric_key: 'widget_card',
        card_contents: { card_header_title: 'Profit summary' },
      },
    })

    show()

    expect(screen.getByText('Profit summary')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: /Daily/ })).toBeInTheDocument()
  })
})

let seasonal: ISeasonalCard | undefined
let genericCards: ISQFMetricCard[] = []
let cardStatus: IAvailableMetricCards = { profileCard: { sequence: 3 } }
const seasonalFixture = mapSeasonalCards([seasonalAPI], { node: { apiDepth: 0, code: 'AU', level_desc: '' }, date: '', config: { titleText: 'Summer Event', sequence: 2 } })[0]
vi.mock('../hooks/useSeasonalCard', () => ({ useSeasonalCard: () => ({ data: seasonal ? [seasonal] : undefined, isLoading: false }) }))
vi.mock('../components/SeasonalCard/SeasonalBarChart', () => ({ SeasonalBarChart: () => null }))

let portal = 'METRO'
let levelDesc = 'Store'
const getStoreProfileCard = vi.fn()
vi.mock('../../../shared/context/AuthContext', () => ({ useAuth: () => ({ user: { name: 'x', portal } }) }))
vi.mock('../hooks/useSupportEmail', () => ({ useSupportEmail: () => ({ data: 'help@x.com' }) }))
vi.mock('../../../shared/components/NpsSurvey/NpsSurvey', () => ({ NpsSurvey: () => null }))
vi.mock('../api/storeProfile', () => ({ getStoreProfileCard: (...a: unknown[]) => getStoreProfileCard(...a), getStoreProfileRoleNames: vi.fn() }))

const renderPage = (registerPageCards = vi.fn<CardsPreviewContextValue['registerPageCards']>(() => () => {})) => {
  vi.mocked(useFilter).mockReturnValue({
    ...useFilter(), isLoaded: true, selectedBreakdownAxis: 'childLevel',
    selectedNode: { code: '1248', name: 'Town Hall - 1248', level_desc: levelDesc, apiDepth: 4, depth: 4, level: '4', expandable: false },
  })
  vi.mocked(useEnrichedSummaryCards).mockReturnValue({ isLoading: false, isError: false, data: genericCards, cardStatus })
  return render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <CardsPreviewContext.Provider value={{ preview: () => Promise.resolve(), registerPageCards }}><SummaryPage /></CardsPreviewContext.Provider>
  </QueryClientProvider></MemoryRouter>)
}

beforeEach(() => {
  seasonal = undefined
  genericCards = []
  cardStatus = { profileCard: { sequence: 3 } }
  getStoreProfileCard.mockReset().mockResolvedValue({ title: 'Town Hall - 1248', jsId: 'js-profile-card', profile: {}, storeAddress: {}, roles: [] })
})

describe('SummaryPage store profile card (Angular showProfileCard)', () => {
  it.each(['METRO', 'PEL'])('shows for the %s portal at Store level', async p => {
    portal = p
    levelDesc = 'Store'
    renderPage()
    await waitFor(() => expect(screen.getByText('STORE PROFILE')).toBeDefined())
    expect(getStoreProfileCard).toHaveBeenCalledWith(expect.objectContaining({ code: '1248' }))
  })

  it('is hidden for other portals or above Store level', () => {
    portal = 'SI'
    levelDesc = 'Store'
    const { unmount } = renderPage()
    expect(screen.queryByText('STORE PROFILE')).toBeNull()
    unmount()
    portal = 'METRO'
    levelDesc = 'State'
    renderPage()
    expect(screen.queryByText('STORE PROFILE')).toBeNull()
    expect(getStoreProfileCard).not.toHaveBeenCalled()
  })
})


describe('SummaryPage Seasonal', () => {
  it('inserts seasonal by sequence among generic cards and registers the same page print order', () => {
    portal = 'SI'
    genericCards = [
      { cardName: 'later', cardType: 'summary', cardTitle: 'Later', jsId: 'js-later', seq: 1 },
      { cardName: 'earlier', cardType: 'summary', cardTitle: 'Earlier', jsId: 'js-earlier', seq: 3 },
    ]
    seasonal = seasonalFixture
    cardStatus = { later: { summary: 1, sequence: 3 }, earlier: { summary: 1, sequence: 1 }, seasonal: { sequence: 2, summary: 1 } }
    const register = vi.fn<CardsPreviewContextValue['registerPageCards']>(() => () => {})
    renderPage(register)
    expect(screen.getByText('SUMMER EVENT')).toBeInTheDocument()
    expect([...document.querySelectorAll('.metric-card-slot > [id]')].map(el => el.id)).toEqual(['js-earlier', seasonal.jsId, 'js-later'])
    expect(register.mock.calls[0][0]().map(c => c.jsId)).toEqual(['js-earlier', seasonal.jsId, 'js-later'])
  })

  it.each(['unavailable', 'hidden'])('does not render or export an %s seasonal card', mode => {
    portal = 'SI'
    seasonal = { ...seasonalFixture, hidden: mode === 'hidden' }
    cardStatus = { seasonal: { sequence: 2, summary: mode === 'unavailable' ? 0 : 1 } }
    const register = vi.fn<CardsPreviewContextValue['registerPageCards']>(() => () => {})
    renderPage(register)
    expect(screen.queryByText('SUMMER EVENT')).toBeNull()
    expect(register.mock.calls[0][0]()).toEqual([])
  })

  it('uses Angular max sequence 100 for zero sequence and keeps seasonal before tied profile cards', async () => {
    portal = 'METRO'
    levelDesc = 'Store'
    seasonal = seasonalFixture
    genericCards = [{ cardName: 'earlier', cardType: 'summary', cardTitle: 'Earlier', jsId: 'js-earlier' }]
    cardStatus = { earlier: { summary: 1, sequence: 99 }, seasonal: { summary: 1, sequence: 0 }, profileCard: { sequence: 100 } }
    renderPage()
    await waitFor(() => expect(screen.getByText('STORE PROFILE')).toBeInTheDocument())
    expect([...document.querySelectorAll('.metric-card-slot > [id]')].map(el => el.id)).toEqual(['js-earlier', seasonal.jsId, 'js-profile-card'])
  })
})
