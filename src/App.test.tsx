// @vitest-environment jsdom
// Runtime validation coverage for: App integration of "Corrigeer Cijfersysteem" (edit password, edit dialog, saving)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import gradeJson from '../public/data/grade-systems.json'

const PASSWORD = 'correct-horse-battery'
const fetchMock = vi.fn()
let rejectSaves = false

type User = ReturnType<typeof userEvent.setup>

async function renderApp() {
  vi.resetModules()
  const { default: App } = await import('./App')
  render(<App />)
  const user = userEvent.setup()
  await user.click(await screen.findByText('Nederland — 10-puntsschaal (VWO)'))
  return user
}

async function unlock(user: User, password = PASSWORD) {
  await user.click(screen.getByRole('button', { name: 'Corrigeer Cijfersysteem' }))
  await user.type(screen.getByLabelText('Bewerkingswachtwoord'), password)
  await user.click(screen.getByRole('button', { name: 'Doorgaan' }))
}

const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')
const rowFor = (label: string) => screen.getByText(label).closest('tr')!
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  rejectSaves = false
  fetchMock.mockReset()
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method !== 'POST') return json(gradeJson)
    const auth = (init.headers as Record<string, string>).Authorization
    if (auth !== `Bearer ${PASSWORD}`) return json({ error: 'Onjuist wachtwoord.' }, 401)
    if (url.endsWith('/api/verify')) return json({ ok: true })
    if (rejectSaves) return json({ error: 'Onjuist wachtwoord.' }, 401)
    const { updated } = JSON.parse(init.body as string)
    return json({ ok: true, system: updated })
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('App: Corrigeer Cijfersysteem', () => {
  it('shows the button under the selected system, disabled when saving is not configured', async () => {
    await renderApp()
    const button = screen.getByRole('button', { name: 'Corrigeer Cijfersysteem' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
  })

  it('does not require a password to use the tool itself', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    await renderApp()
    expect(within(rowFor('≥ 8,5')).getByText('5,0')).toBeTruthy()
    expect(posts()).toHaveLength(0)
  })

  it('asks for the password first and keeps the edit dialog closed until it is correct', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    const user = await renderApp()

    await unlock(user, 'wrong-password')
    expect((await screen.findByRole('alert')).textContent).toBe('Onjuist wachtwoord.')
    expect(screen.queryByLabelText('Rij 1: PPE')).toBeNull()

    await user.clear(screen.getByLabelText('Bewerkingswachtwoord'))
    await user.type(screen.getByLabelText('Bewerkingswachtwoord'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Doorgaan' }))
    expect(await screen.findByLabelText('Rij 1: PPE')).toBeTruthy()
    expect(screen.queryByLabelText('Bewerkingswachtwoord')).toBeNull()
  })

  it('returns to the previous state when the password prompt is cancelled', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    const user = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Corrigeer Cijfersysteem' }))
    await user.click(screen.getByRole('button', { name: 'Annuleer' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(rowFor('≥ 8,5')).getByText('5,0')).toBeTruthy()
    expect(posts()).toHaveLength(0)
  })

  it('returns to the previous state when the user cancels while editing', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    const user = await renderApp()

    await unlock(user)
    await user.selectOptions(await screen.findByLabelText('Rij 1: PPE'), '4.5')
    await user.click(screen.getByRole('button', { name: 'Annuleer' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(rowFor('≥ 8,5')).getByText('5,0')).toBeTruthy()
    expect(posts().filter(([url]) => String(url).endsWith('/api/grade-systems'))).toHaveLength(0)
  })

  it('saves with the password after the double confirmation and does not ask again this session', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.test/')
    const user = await renderApp()

    await unlock(user)
    await user.selectOptions(await screen.findByLabelText('Rij 1: PPE'), '4.5')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    expect(posts().filter(([url]) => String(url).endsWith('/api/grade-systems'))).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Ja, wijzigingen doorvoeren' }))

    const save = posts().find(([url]) => String(url).endsWith('/api/grade-systems'))!
    expect(save[0]).toBe('https://api.test/api/grade-systems')
    expect(save[1].headers.Authorization).toBe(`Bearer ${PASSWORD}`)
    const body = JSON.parse(save[1].body)
    expect(body.previous.id).toBe('nl-vwo')
    expect(body.updated.conversions[0]).toEqual({ min: 8.5, ppe: 4.5 })
    // the password travels in the header only, never in the body
    expect(save[1].body).not.toContain(PASSWORD)

    expect(await screen.findByRole('status')).toBeTruthy()
    expect(within(rowFor('≥ 8,5')).getByText('4,5')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Corrigeer Cijfersysteem' }))
    expect(screen.queryByLabelText('Bewerkingswachtwoord')).toBeNull()
    expect(await screen.findByLabelText('Rij 1: PPE')).toBeTruthy()
  })

  it('asks for the password again when the server no longer accepts it', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    const user = await renderApp()

    await unlock(user)
    await user.selectOptions(await screen.findByLabelText('Rij 1: PPE'), '4.5')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    rejectSaves = true
    await user.click(screen.getByRole('button', { name: 'Ja, wijzigingen doorvoeren' }))
    expect((await screen.findByText(/niet \(meer\) geldig/)).textContent).toContain('Annuleer')

    const cancels = screen.getAllByRole('button', { name: 'Annuleer' })
    await user.click(cancels[cancels.length - 1])
    await user.click(screen.getByRole('button', { name: 'Corrigeer Cijfersysteem' }))
    expect(screen.getByLabelText('Bewerkingswachtwoord')).toBeTruthy()
    expect(within(rowFor('≥ 8,5')).getByText('5,0')).toBeTruthy()
  })
})
