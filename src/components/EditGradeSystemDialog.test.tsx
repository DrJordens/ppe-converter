// @vitest-environment jsdom
// Runtime validation coverage for: the "Corrigeer Cijfersysteem" dialog flow (edit -> confirm -> save / cancel)
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import gradeJson from '../../public/data/grade-systems.json'
import type { GradeData, GradeSystem } from '../types'
import { EditGradeSystemDialog } from './EditGradeSystemDialog'

afterEach(cleanup)

const vwo = (gradeJson as unknown as GradeData).gradeSystems.find(s => s.id === 'nl-vwo')!

function setup(overrides: { onSave?: (p: GradeSystem, u: GradeSystem) => Promise<GradeSystem> } = {}) {
  const onSave = vi.fn(overrides.onSave ?? (async (_p: GradeSystem, u: GradeSystem) => u))
  const onSaved = vi.fn()
  const onClose = vi.fn()
  render(<EditGradeSystemDialog system={vwo} onSave={onSave} onSaved={onSaved} onClose={onClose} />)
  return { onSave, onSaved, onClose, user: userEvent.setup() }
}

const lastButton = (name: string) => {
  const all = screen.getAllByRole('button', { name })
  return all[all.length - 1]
}

describe('EditGradeSystemDialog', () => {
  it('previews the selected system and cannot be saved without changes', () => {
    setup()
    expect(screen.getByText(/Nederland — 10-puntsschaal \(VWO\)/)).toBeTruthy()
    expect((screen.getByLabelText('Rij 1: minimum of vanaf cijfer') as HTMLInputElement).value).toBe('8,5')
    expect((screen.getByLabelText('Rij 1: PPE') as HTMLSelectElement).value).toBe('5')
    expect((screen.getByRole('button', { name: 'Opslaan' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('requires a second confirmation before anything is saved', async () => {
    const { onSave, onSaved, user } = setup()
    await user.selectOptions(screen.getByLabelText('Rij 1: PPE'), '4.5')

    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    expect(screen.getByText(/alle gebruikers/)).toBeTruthy()
    expect(screen.getByText('vanaf 8,5: PPE 5,0 → 4,5')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Ja, wijzigingen doorvoeren' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    const [previous, updated] = onSave.mock.calls[0]
    expect(previous).toBe(vwo)
    expect(updated.conversions[0]).toEqual({ min: 8.5, ppe: 4.5 })
    expect(onSaved).toHaveBeenCalledTimes(1)
  })

  it('Annuleer in the edit dialog closes without saving', async () => {
    const { onSave, onSaved, onClose, user } = setup()
    await user.selectOptions(screen.getByLabelText('Rij 1: PPE'), '4.5')
    await user.click(screen.getByRole('button', { name: 'Annuleer' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('Annuleer in the warning closes everything without saving', async () => {
    const { onSave, onSaved, onClose, user } = setup()
    await user.selectOptions(screen.getByLabelText('Rij 1: PPE'), '4.5')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    await user.click(lastButton('Annuleer'))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('Escape cancels', async () => {
    const { onSave, onClose, user } = setup()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('blocks saving while a field is invalid and explains why', async () => {
    const { user } = setup()
    const min = screen.getByLabelText('Rij 1: minimum of vanaf cijfer')
    await user.clear(min)
    await user.type(min, '8x')
    expect(screen.getByRole('alert').textContent).toContain('Rij 1')
    expect((screen.getByRole('button', { name: 'Opslaan' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('lets users add and remove rows', async () => {
    const { user } = setup()
    const before = screen.getAllByLabelText(/minimum of vanaf cijfer$/).length
    await user.click(screen.getByRole('button', { name: '+ Rij toevoegen' }))
    expect(screen.getAllByLabelText(/minimum of vanaf cijfer$/).length).toBe(before + 1)
    await user.click(screen.getByRole('button', { name: `Verwijder rij ${before + 1}` }))
    expect(screen.getAllByLabelText(/minimum of vanaf cijfer$/).length).toBe(before)
  })

  it('shows the server error and stays open when saving fails', async () => {
    const { onSaved, onClose, user } = setup({
      onSave: async () => { throw new Error('Dit cijfersysteem is intussen gewijzigd.') },
    })
    await user.selectOptions(screen.getByLabelText('Rij 1: PPE'), '4.5')
    await user.click(screen.getByRole('button', { name: 'Opslaan' }))
    await user.click(screen.getByRole('button', { name: 'Ja, wijzigingen doorvoeren' }))
    expect(await screen.findByText('Dit cijfersysteem is intussen gewijzigd.')).toBeTruthy()
    expect(onSaved).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Ja, wijzigingen doorvoeren' }) as HTMLButtonElement).disabled).toBe(false)
  })
})
