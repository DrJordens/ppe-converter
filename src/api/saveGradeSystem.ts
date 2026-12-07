import type { GradeSystem } from '../types'

// Base URL of the Cloudflare Worker, injected at build time (see README). Empty when not configured.
export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/+$/, '')
export const saveAvailable = API_URL !== ''

export class SaveError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'SaveError'
    this.status = status
  }
}

// Ask the server to replace `previous` by `updated` for all users. Resolves with the system as stored.
export async function saveGradeSystem(previous: GradeSystem, updated: GradeSystem): Promise<GradeSystem> {
  if (!saveAvailable) throw new SaveError('Opslaan is niet geconfigureerd.')

  let response: Response
  try {
    response = await fetch(`${API_URL}/api/grade-systems`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ previous, updated }),
    })
  } catch {
    throw new SaveError('Geen verbinding met de opslagservice. Controleer uw internetverbinding en probeer het opnieuw.')
  }

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new SaveError(body?.error ?? `Opslaan mislukt (HTTP ${response.status}).`, response.status)
  }
  return body.system as GradeSystem
}
