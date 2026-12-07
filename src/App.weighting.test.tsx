// @vitest-environment jsdom
// Runtime validation coverage for: step 3 "Hoe vaak meetellen?" and its effect on the result (step 4)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import gradeJson from '../public/data/grade-systems.json'
import App from './App'

type User = ReturnType<typeof userEvent.setup>

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(gradeJson), { status: 200 })))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Dutch VWO: 9,2 -> PPE 5,0 and 6,6 -> PPE 3,0
async function setup(): Promise<User> {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByText('Nederland — 10-puntsschaal (VWO)'))
  await user.type(screen.getByPlaceholderText(/Wiskunde/), 'Wiskunde{Enter}Frans')
  await user.type(screen.getByPlaceholderText(/^9/), '9,2{Enter}6,6')
  return user
}

const weightInput = (course: string) => screen.getByLabelText(`Hoe vaak meetellen? ${course}`) as HTMLInputElement
const convert = (user: User) => user.click(screen.getByRole('button', { name: 'Converteren' }))
const totalRow = () => screen.getByText('Totaal PPE', { selector: 'td' }).closest('tr')!

describe('Stap 3: Hoe vaak meetellen?', () => {
  it('adds the column after PPE-waarde with default 1 for every course', async () => {
    await setup()
    const headers = screen.getAllByRole('columnheader').map(h => h.textContent)
    expect(headers.indexOf('Hoe vaak meetellen?')).toBe(headers.indexOf('PPE-waarde') + 1)
    expect(weightInput('Wiskunde').value).toBe('1')
    expect(weightInput('Frans').value).toBe('1')
  })

  it('gives the plain mean with default weights and shows no weight column in the result', async () => {
    const user = await setup()
    await convert(user)
    expect(within(totalRow()).getByText('4,0')).toBeTruthy()
    expect(screen.queryByText('Hoe vaak meegeteld')).toBeNull()
  })

  it('counts a course as often as its weight and reports it in the result', async () => {
    const user = await setup()
    await user.clear(weightInput('Frans'))
    await user.type(weightInput('Frans'), '3')
    await convert(user)

    // (5,0 + 3 x 3,0) / 4 = 3,5
    expect(within(totalRow()).getByText('3,5')).toBeTruthy()
    expect(screen.getByText('Hoe vaak meegeteld')).toBeTruthy()
  })

  it('uses the adjusted PPE together with the weight and accepts a decimal comma', async () => {
    const user = await setup()
    await user.click(screen.getAllByLabelText('Verhogen')[1]) // Frans: 3,0 -> 3,25
    await user.clear(weightInput('Wiskunde'))
    await user.type(weightInput('Wiskunde'), '1,5')
    await convert(user)

    // (5,0 x 1,5 + 3,25 x 1) / 2,5 = 4,3 -> nearest PPE step is 4,5
    expect(within(totalRow()).getByText('4,5')).toBeTruthy()
  })

  it('blocks converting on an invalid weight and explains why', async () => {
    const user = await setup()
    await user.clear(weightInput('Frans'))
    await user.type(weightInput('Frans'), 'veel')
    expect((screen.getByRole('button', { name: 'Converteren' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/een getal in van 0 of hoger/)).toBeTruthy()
    expect(weightInput('Frans').getAttribute('aria-invalid')).toBe('true')
  })

  it('needs at least one course to count', async () => {
    const user = await setup()
    for (const course of ['Wiskunde', 'Frans']) {
      await user.clear(weightInput(course))
      await user.type(weightInput(course), '0')
    }
    expect((screen.getByRole('button', { name: 'Converteren' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/Minstens één vak moet meetellen/)).toBeTruthy()
  })

  it('hides an earlier result when a weight changes, so the user converts again', async () => {
    const user = await setup()
    await convert(user)
    expect(screen.getByText('Stap 4 — Resultaat')).toBeTruthy()
    await user.clear(weightInput('Frans'))
    await user.type(weightInput('Frans'), '2')
    expect(screen.queryByText('Stap 4 — Resultaat')).toBeNull()
  })

  it('resets weights when the grades change', async () => {
    const user = await setup()
    await user.clear(weightInput('Frans'))
    await user.type(weightInput('Frans'), '3')
    await user.type(screen.getByPlaceholderText(/^9/), '{Enter}7')
    expect(weightInput('Frans').value).toBe('1')
  })
})
