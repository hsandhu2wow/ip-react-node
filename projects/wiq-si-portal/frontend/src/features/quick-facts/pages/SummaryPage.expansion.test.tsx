import { useEffect } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, vi } from 'vitest'
import { FilterProvider, useFilter } from '../../../shared/context/FilterContext'
import { server } from '../../../test/server'
import styles from '../components/SummaryCard/SummaryCard.module.scss'
import { SummaryPage } from './SummaryPage'

vi.mock('react-chartjs-2', () => ({ Bar: () => <canvas aria-label="Summary chart" /> }))

function Navigation() {
  const { initTree, treeNodes, setSelectedNode, setSelectedBreakdownAxis } = useFilter()
  useEffect(() => initTree([{
    name: 'Store', code: 'S', level: 4, level_desc: 'Store',
    children: [{ name: 'Department', code: 'S-D', level: 5, level_desc: 'Department' }],
  }]), [initTree])
  return <>
    {treeNodes.map(node => <button key={node.code} onClick={() => setSelectedNode(node)}>{node.code}</button>)}
    <button onClick={() => setSelectedBreakdownAxis('department')}>Department breakdown</button>
  </>
}

function show() {
  server.use(
    http.get('*/api/sqf/getSQFMetricCardsStatus', () => HttpResponse.json({
      sales: { summary: 1, sequence: 1 }, voc: { summary: 1, sequence: 2 },
    })),
    http.get('*/api/sqf/summaryCards/:depth/:date/:code', ({ params }) => HttpResponse.json({
      WTD: ['sales', 'voc'].map(name => ({
        cardType: 'summary', cardName: name, cardTitle: `${name} ${params.code}`,
        cssClass: 'header-highlight', autoExpandForMobile: name === 'voc',
        chartData: { chartType: 'bar', chartOptions: {}, datasets: { Bar_1: { data: [{ value: 10, color: '#ccc' }] } } },
        tableData: { type: 'basic', headers: ['Location'], data: [{ column0: { displayValue: 'Row' } }] },
      })),
    })),
    http.get('*/api/sqf/getDataLoadETA', () => HttpResponse.json([])),
    http.get('*/api/supportEmail/SQF', () => HttpResponse.text('help@example.com')),
    http.get('*/api/triggerNPSSurvey/', () => HttpResponse.json({ triggerNPSPopup: 'No' })),
    http.get('*/api/getUserdetails', () => HttpResponse.json({})),
  )
  render(<MemoryRouter initialEntries={['/quick-facts/summary?code=S&axis=department']}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <FilterProvider><Navigation /><SummaryPage /></FilterProvider>
    </QueryClientProvider>
  </MemoryRouter>)
}

async function checkCard(name: string, expanded: boolean) {
  const title = await screen.findByText(name)
  const card = within(title.closest<HTMLElement>('.header-highlight')!)
  expect(card.getByLabelText('Summary chart')).toBeInTheDocument()
  const table = card.getByText('Row').closest(`.${styles.collapsible}`)
  expect(table).not.toBeNull()
  expect(card.getByTestId('expand-toggle')).toHaveAttribute('aria-expanded', String(expanded))
  expect(table!.classList.contains(styles.collapsibleExpanded)).toBe(expanded)
}

afterEach(() => vi.restoreAllMocks())

it('does not replay a previous header expansion when store/department chart+table summaries load', async () => {
  show()
  await checkCard('sales S', false)
  await checkCard('voc S', false)
  fireEvent.click(screen.getByText('Department breakdown'))
  await checkCard('sales S', true)
  await checkCard('voc S', true)
  fireEvent.click(screen.getByRole('button', { name: 'S-D' }))
  await checkCard('sales S-D', false)
  await checkCard('voc S-D', false)
})

it('starts collapsed again when returning to cached store summaries after expanding a department card', async () => {
  show()
  await checkCard('sales S', false)
  fireEvent.click(screen.getByRole('button', { name: 'S-D' }))
  await checkCard('sales S-D', false)
  fireEvent.click(screen.getAllByTestId('expand-toggle')[0])
  await checkCard('sales S-D', true)
  fireEvent.click(screen.getByRole('button', { name: 'S' }))
  await checkCard('sales S', false)
})

it('opens only explicitly configured chart+table summaries on mobile', async () => {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('iPhone Mobile Safari')
  show()
  await checkCard('sales S', false)
  await checkCard('voc S', true)
})
