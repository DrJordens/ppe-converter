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

async function postJson(path: string, body: unknown, password: string): Promise<{ response: Response; data: any }> {
  if (!saveAvailable) throw new SaveError('Opslaan is niet geconfigureerd.')

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${password}` },
      body: JSON.stringify(body),
    })
  } catch {
    throw new SaveError('Geen verbinding met de opslagservice. Controleer uw internetverbinding en probeer het opnieuw.')
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new SaveError(data?.error ?? `Opslaan mislukt (HTTP ${response.status}).`, response.status)
  }
  return { response, data }
}

// Checks the shared edit password with the server. Resolves when correct, rejects with a SaveError otherwise.
export async function verifyEditPassword(password: string): Promise<void> {
  await postJson('/api/verify', {}, password)
}

// Ask the server to replace `previous` by `updated` for all users. Resolves with the system as stored.
export async function saveGradeSystem(previous: GradeSystem, updated: GradeSystem, password: string): Promise<GradeSystem> {
  const { data } = await postJson('/api/grade-systems', { previous, updated }, password)
  return data.system as GradeSystem
}
