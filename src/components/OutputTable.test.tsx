// @vitest-environment jsdom
// Runtime validation coverage for: weights in the result table and in the Excel (TSV) exports
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OutputTable } from './OutputTable'

afterEach(cleanup)

const rows = (weights: [number, number]) => [
  { course: 'Wiskunde', rawGrade: '9,2', prelimPPE: 5.0 as const, adjustedPPE: 5.0 as const, wasAdjusted: false, weight: weights[0] },
  { course: 'Frans', rawGrade: '6,6', prelimPPE: 3.0 as const, adjustedPPE: 3.25 as const, wasAdjusted: true, weight: weights[1] },
]

async function copy(buttonName: string, weights: [number, number]) {
  const user = userEvent.setup() // installs a clipboard stub that we then spy on
  const writeText = vi.spyOn(navigator.clipboard, 'writeText')
  render(<OutputTable systemName="VWO" rows={rows(weights)} overallPPE={4.0} />)
  await user.click(screen.getByRole('button', { name: buttonName }))
  return writeText.mock.calls[0][0]
}

describe('OutputTable weights', () => {
  it('omits the weight column and export column when every weight is 1', async () => {
    const text = await copy('Kopieer volledige uitvoer', [1, 1])
    expect(text).not.toContain('Hoe vaak meegeteld')
    expect(text.split('\n')[2]).toBe('Vak\tOrigineel cijfer\tPPE (voorlopig)\tPPE (definitief)\tAangepast')
    expect(text).toContain('Frans\t6,6\t3,0\t3,25\t↑')
  })

  it('adds the weight to the table and the full export when a weight differs from 1', async () => {
    const full = await copy('Kopieer volledige uitvoer', [1, 1.5])
    expect(full.split('\n')[2]).toContain('\tHoe vaak meegeteld')
    expect(full).toContain('Frans\t6,6\t3,0\t3,25\t↑\t1,5')
    expect(screen.getByText('Hoe vaak meegeteld')).toBeTruthy()
    expect(screen.getByText('1,5')).toBeTruthy()
  })

  it('adds the weight to the short export when a weight differs from 1', async () => {
    const short = await copy('Kopieer vakken + PPE', [2, 1])
    expect(short).toContain('Wiskunde\t9,2\t5,0\t2')
    expect(short).toContain('Frans\t6,6\t3,25\t1')
  })
})
