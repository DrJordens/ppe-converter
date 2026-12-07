// @vitest-environment jsdom
// Runtime validation coverage for: App integration of "Corrigeer Cijfersysteem"
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import gradeJson from '../public/data/grade-systems.json'

const fetchMock = vi.fn()

async function renderApp() {
  vi.resetModules()
  const { default: App } = await import('./App')
  render(<App />)
  await userEvent.setup().click(await screen.findByText('Nederland — 10-puntsschaal (VWO)'))
  return userEvent.setup()
}

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const { updated } = JSON.parse(init.body as string)
      return new Response(JSON.stringify({ ok: true, system: updated }), { status: 200 })
    }
    return new Response(JSON.stringify(gradeJson), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const rowFor = (label: string) => screen.getByText(label).closest('tr')!

describe('App: Corrigeer Cijfersysteem', () => {
  it('shows the button under the selected system, disabled when saving is not configured', async () => {
    await renderApp()
    const button = screen.getByRole('button', { name: 'Corrigeer Cijfersysteem' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
  })

  it('returns to the previous state when the user cancels', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    const user = await renderApp()

    await user.click(screen.getByRole('button', { name: 'Corrigeer Cijfersysteem' }))
    await user.selectOptions(screen.getByLabelText('Rij 1: PPE'), '4.5')
    await user.click(screen.getByRole('button', { name: 'Annuleer' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(rowFor('≥ 8,5')).getByText('5,0')).toBeTruthy()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('saves after the double confirmation and shows the corrected system', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.test/')
    const user = await renderApp()

    await user.click(screen.getByRole('button', { name: 'Corrigeer Cijfersysteem' }))
    await user.selectOptions(screen.getByLabelText('Rij 1: PPE'), '4.5')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Ja, wijzigingen doorvoeren' }))

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(post[0]).toBe('https://api.test/api/grade-systems')
    const body = JSON.parse(post[1].body)
    expect(body.previous.id).toBe('nl-vwo')
    expect(body.updated.conversions[0]).toEqual({ min: 8.5, ppe: 4.5 })

    expect(await screen.findByRole('status')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(rowFor('≥ 8,5')).getByText('4,5')).toBeTruthy()
  })
})
