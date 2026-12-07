import type { GradeData, GradeSystem } from '../../src/types'
import {
  describeChange, diffSystems, normalizeSystem, serializeFile, serializeSystem, validateSystem,
} from '../../src/utils/gradeSystemEdit'

// Cloudflare Worker behind the "Corrigeer Cijfersysteem" button.
// It validates a correction, commits it to the repository (history + rollback + automatic redeploy
// by the GitHub Pages workflow) and emails the administrator what changed.

export interface Env {
  GITHUB_TOKEN: string          // secret: fine-grained token, Contents: read & write on the repository
  GITHUB_REPO: string           // "owner/repo"
  GITHUB_BRANCH?: string        // default "main"
  DATA_PATH?: string            // default "public/data/grade-systems.json"
  ALLOWED_ORIGINS: string       // comma-separated origins allowed to call this API from a browser
  ADMIN_EMAIL: string           // receives a notification for every change
  EMAIL_FROM?: string           // sender used for the notification (Resend)
  RESEND_API_KEY?: string       // secret: email notifications are skipped when absent
  EDIT_PASSWORD?: string        // secret: shared password required to correct grade systems (min. 12 characters)
  RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> } // optional Cloudflare rate limit binding
}

const MAX_BODY_BYTES = 50_000
const MIN_PASSWORD_LENGTH = 12
const GITHUB_API = 'https://api.github.com'

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin')
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map(o => o.trim()).filter(Boolean)
  if (!origin || !allowed.includes(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  })
}

function toBase64(text: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function fromBase64(encoded: string): string {
  const binary = atob(encoded.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(binary, c => c.charCodeAt(0)))
}

function github(env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'ppe-converter-api',
      ...(init.headers ?? {}),
    },
  })
}

interface Submission {
  previous: GradeSystem
  updated: GradeSystem
}

function parseSubmission(raw: string): Submission {
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw new HttpError(400, 'Ongeldig verzoek.')
  }
  const { previous, updated } = (body ?? {}) as Record<string, unknown>

  const errors = [...validateSystem(previous), ...validateSystem(updated)]
  if (errors.length > 0) throw new HttpError(400, errors[0])

  const before = previous as GradeSystem
  const after = updated as GradeSystem
  if (
    before.id !== after.id || before.type !== after.type || before.inverse !== after.inverse ||
    before.country !== after.country || before.name !== after.name
  ) {
    throw new HttpError(400, 'Alleen de conversietabel van een cijfersysteem mag worden gewijzigd.')
  }
  return { previous: before, updated: normalizeSystem(after) }
}

interface CommitResult {
  commitUrl: string
  changes: string[]
}

// Replace one grade system in the data file. Retries once when the file changed between read and write.
async function commitChange(env: Env, { previous, updated }: Submission): Promise<CommitResult> {
  const branch = env.GITHUB_BRANCH ?? 'main'
  const dataPath = (env.DATA_PATH ?? 'public/data/grade-systems.json').split('/').map(encodeURIComponent).join('/')
  const contentsUrl = `/repos/${env.GITHUB_REPO}/contents/${dataPath}`

  for (let attempt = 0; attempt < 2; attempt++) {
    const get = await github(env, `${contentsUrl}?ref=${encodeURIComponent(branch)}`)
    if (!get.ok) throw new HttpError(502, 'De huidige cijfersystemen konden niet worden opgehaald. Probeer het later opnieuw.')
    const file = await get.json() as { content: string; sha: string }
    const text = fromBase64(file.content)

    let data: GradeData
    try {
      data = JSON.parse(text)
    } catch {
      throw new HttpError(502, 'Het gegevensbestand is onleesbaar. Neem contact op met de beheerder.')
    }

    const current = data.gradeSystems.find(s => s.id === previous.id)
    if (!current) throw new HttpError(404, 'Dit cijfersysteem bestaat niet meer.')
    if (serializeSystem(current) !== serializeSystem(previous)) {
      throw new HttpError(409, 'Dit cijfersysteem is intussen door iemand anders gewijzigd. Annuleer, laad de pagina opnieuw en probeer het nogmaals.')
    }

    const changes = diffSystems(current, updated).map(describeChange)
    if (changes.length === 0) throw new HttpError(400, 'Er zijn geen wijzigingen om op te slaan.')

    const next: GradeData = {
      ...data,
      gradeSystems: data.gradeSystems.map(s => (s.id === updated.id ? updated : s)),
    }
    const newText = serializeFile(next, {
      eol: text.includes('\r\n') ? '\r\n' : '\n',
      trailingNewline: text.endsWith('\n'),
    })

    const message = [
      `Correctie cijfersysteem: ${updated.country} — ${updated.name} (${updated.id})`,
      '',
      ...changes.map(line => `- ${line}`),
      '',
      'Gewijzigd via de PPE Conversietool.',
    ].join('\n')

    const put = await github(env, contentsUrl, {
      method: 'PUT',
      body: JSON.stringify({ message, content: toBase64(newText), sha: file.sha, branch }),
    })
    if (put.ok) {
      const result = await put.json() as { commit: { html_url: string } }
      return { commitUrl: result.commit.html_url, changes }
    }
    if (put.status !== 409 && put.status !== 422) {
      throw new HttpError(502, 'Opslaan in de repository is mislukt. Probeer het later opnieuw.')
    }
  }
  throw new HttpError(409, 'Het gegevensbestand werd gelijktijdig gewijzigd. Probeer het opnieuw.')
}

// Best effort: a failed email must never undo or fail a change that is already committed
async function notifyAdmin(env: Env, system: GradeSystem, result: CommitResult): Promise<boolean> {
  if (!env.RESEND_API_KEY) {
    console.warn('RESEND_API_KEY is not set; skipping email notification')
    return false
  }
  const text = [
    `Een gebruiker heeft het cijfersysteem "${system.country} — ${system.name}" (${system.id}) gewijzigd.`,
    'De wijziging is doorgevoerd voor alle gebruikers.',
    '',
    'Wijzigingen:',
    ...result.changes.map(line => `- ${line}`),
    '',
    `Tijdstip: ${new Date().toISOString()}`,
    `Bekijk of draai de wijziging terug (Revert): ${result.commitUrl}`,
  ].join('\n')

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.EMAIL_FROM ?? 'PPE Conversietool <onboarding@resend.dev>',
        to: [env.ADMIN_EMAIL],
        subject: `Cijfersysteem gewijzigd: ${system.country} — ${system.name}`,
        text,
      }),
    })
    if (!response.ok) console.warn(`Email notification failed (HTTP ${response.status})`)
    return response.ok
  } catch (err) {
    console.warn('Email notification failed', err)
    return false
  }
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
}

// Compare digests instead of the raw strings so the comparison time does not depend on how much matched
export async function passwordsMatch(supplied: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256(supplied), sha256(expected)])
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i]
  return difference === 0
}

// Every request that changes data (or checks the password) must carry the shared edit password
async function authorize(request: Request, env: Env): Promise<void> {
  // Fail closed: without a sufficiently long password nobody can edit
  if (!env.EDIT_PASSWORD || env.EDIT_PASSWORD.length < MIN_PASSWORD_LENGTH) {
    throw new HttpError(503, 'Bewerken is niet geconfigureerd. Neem contact op met de beheerder.')
  }
  if (env.RATE_LIMITER) {
    const key = request.headers.get('CF-Connecting-IP') ?? 'unknown'
    const { success } = await env.RATE_LIMITER.limit({ key })
    if (!success) throw new HttpError(429, 'Te veel pogingen. Probeer het over een minuut opnieuw.')
  }
  const header = request.headers.get('Authorization') ?? ''
  const supplied = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : ''
  if (!(await passwordsMatch(supplied, env.EDIT_PASSWORD))) throw new HttpError(401, 'Onjuist wachtwoord.')
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const cors = corsHeaders(request, env)
  const url = new URL(request.url)

  if (request.headers.get('Origin') && Object.keys(cors).length === 0) {
    return json({ error: 'Niet toegestaan.' }, 403, {})
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (url.pathname === '/api/health') return json({ ok: true }, 200, cors)
  if (url.pathname !== '/api/grade-systems' && url.pathname !== '/api/verify') {
    return json({ error: 'Niet gevonden.' }, 404, cors)
  }
  if (request.method !== 'POST') return json({ error: 'Methode niet toegestaan.' }, 405, cors)

  try {
    await authorize(request, env)
    // Lets the browser check the password before showing the edit dialog
    if (url.pathname === '/api/verify') return json({ ok: true }, 200, cors)

    const raw = await request.text()
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) throw new HttpError(413, 'Het verzoek is te groot.')

    const submission = parseSubmission(raw)
    const result = await commitChange(env, submission)
    const emailed = await notifyAdmin(env, submission.updated, result)
    return json({ ok: true, system: submission.updated, commit: result.commitUrl, emailed }, 200, cors)
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status, cors)
    console.error(err)
    return json({ error: 'Onverwachte fout. Probeer het later opnieuw.' }, 500, cors)
  }
}

export default {
  fetch: (request: Request, env: Env) => handleRequest(request, env),
}
