import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { hideHtmlTooltip, showHtmlTooltip } from '../shared/utils/htmlTooltip'

it('keeps ranking headings together while allowing tooltip body text to wrap', () => {
  const sheet = document.createElement('style')
  sheet.textContent = readFileSync('src/styles/globals.css', 'utf8')
  document.head.append(sheet)
  const host = document.createElement('div')
  try {
    showHtmlTooltip(host, `<div class="wf-tt__section">
      ${['Top', 'Bottom'].map(rank => `<div class="wf-tt__stores">
        <div class="wf-tt__stores-label">${rank} 3 metrics (vs target)</div>
        <div class="wf-tt__store-name">A synthetic name with several words</div>
      </div>`).join('')}
    </div>`, 100)
    const panel = document.querySelector('.wf-html-tooltip-panel')
    const labels = panel.querySelectorAll('.wf-tt__stores-label')
    expect(labels).toHaveLength(2)
    for (const label of labels) expect(getComputedStyle(label).whiteSpace).toBe('nowrap')
    expect(getComputedStyle(panel.querySelector('.wf-tt__store-name')).whiteSpace).toBe('normal')
    expect(getComputedStyle(panel).whiteSpace).not.toBe('nowrap')
  } finally {
    hideHtmlTooltip(host)
    sheet.remove()
  }
})
