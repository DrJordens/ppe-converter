// Runtime validation coverage for: the Cloudflare Worker (validation, commit to GitHub, admin email)
import { beforeEach, describe, expect, it, vi } from 'vitest'
import rawFile from '../../public/data/grade-systems.json?raw'
import type { GradeData, GradeSystem } from '../../src/types'
import { handleRequest, passwordsMatch, type Env } from './index'

const PASSWORD = 'correct-horse-battery-staple'

const env: Env = {
  GITHUB_TOKEN: 'token',
  GITHUB_REPO: 'owner/repo',
  ALLOWED_ORIGINS: 'https://allowed.example',
  ADMIN_EMAIL: 'admin@example.org',
  RESEND_API_KEY: 'resend-key',
  EDIT_PASSWORD: PASSWORD,
}

const original = JSON.parse(rawFile) as GradeData
const vwo = original.gradeSystems.find(s => s.id === 'nl-vwo')!

const toBase64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)))
const fromBase64 = (text: string) => new TextDecoder().decode(Uint8Array.from(atob(text), c => c.charCodeAt(0)))

interface Mock {
  fileText: string
  puts: { message: string; content: string; sha: string; branch: string }[]
  emails: { to: string[]; subject: string; text: string }[]
  failFirstPutWith?: number
  emailStatus: number
}
let mock: Mock

function installFetchMock() {
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = String(input)
    if (url.startsWith('https://api.github.com/') && (init?.method ?? 'GET') === 'GET') {
      return new Response(JSON.stringify({ content: toBase64(mock.fileText), sha: `sha${mock.puts.length}` }), { status: 200 })
    }
    if (url.startsWith('https://api.github.com/') && init?.method === 'PUT') {
      if (mock.failFirstPutWith && mock.puts.length === 0) {
        mock.puts.push(JSON.parse(init.body as string))
        return new Response('{}', { status: mock.failFirstPutWith })
      }
      const body = JSON.parse(init.body as string)
      mock.puts.push(body)
      mock.fileText = fromBase64(body.content)
      return new Response(JSON.stringify({ commit: { html_url: 'https://github.com/owner/repo/commit/abc' } }), { status: 200 })
    }
    if (url === 'https://api.resend.com/emails') {
      mock.emails.push(JSON.parse(init!.body as string))
      return new Response('{}', { status: mock.emailStatus })
    }
    throw new Error(`Unexpected fetch ${url}`)
  }))
}

beforeEach(() => {
  mock = { fileText: rawFile, puts: [], emails: [], emailStatus: 200 }
  installFetchMock()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

function post(
  body: unknown,
  origin: string | null = 'https://allowed.example',
  { password = PASSWORD, config = env, path = '/api/grade-systems' }: { password?: string | null; config?: Env; path?: string } = {},
) {
  return handleRequest(
    new Request(`https://api.test${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(origin ? { Origin: origin } : {}),
        ...(password === null ? {} : { Authorization: `Bearer ${password}` }),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    config,
  )
}

function withPpe(system: GradeSystem, index: number, ppe: number): GradeSystem {
  return { ...system, conversions: system.conversions.map((c, i) => (i === index ? { ...c, ppe } : c)) } as GradeSystem
}

describe('worker: edit password', () => {
  const change = () => ({ previous: vwo, updated: withPpe(vwo, 0, 4.5) })

  it.each([
    ['missing', null],
    ['wrong', 'not-the-password'],
    ['empty', ''],
    ['a prefix of the real one', PASSWORD.slice(0, -1)],
    ['the real one plus extra characters', `${PASSWORD}x`],
  ])('401 and no commit or email when the password is %s', async (_name, password) => {
    const response = await post(change(), 'https://allowed.example', { password })
    expect(response.status).toBe(401)
    expect(mock.puts).toHaveLength(0)
    expect(mock.emails).toHaveLength(0)
    expect(JSON.stringify(await response.json())).not.toContain(PASSWORD)
  })

  it('does not read or process the body before the password is accepted', async () => {
    const response = await post('{not json', 'https://allowed.example', { password: 'wrong' })
    expect(response.status).toBe(401)
  })

  it('fails closed (503) when no password, or a too short one, is configured', async () => {
    for (const EDIT_PASSWORD of [undefined, '', 'short']) {
      const response = await post(change(), 'https://allowed.example', { config: { ...env, EDIT_PASSWORD }, password: EDIT_PASSWORD ?? '' })
      expect(response.status).toBe(503)
    }
    expect(mock.puts).toHaveLength(0)
  })

  it('verify endpoint accepts the right password and rejects others, without touching GitHub', async () => {
    expect((await post({}, 'https://allowed.example', { path: '/api/verify' })).status).toBe(200)
    expect((await post({}, 'https://allowed.example', { path: '/api/verify', password: 'nope' })).status).toBe(401)
    expect(vi.mocked(fetch)).not.toHaveBeenCalled()
  })

  it('429 when the rate limiter refuses the caller, before the password is even compared', async () => {
    const limit = vi.fn(async () => ({ success: false }))
    const response = await post(change(), 'https://allowed.example', { config: { ...env, RATE_LIMITER: { limit } } })
    expect(response.status).toBe(429)
    expect(limit).toHaveBeenCalledTimes(1)
    expect(mock.puts).toHaveLength(0)
  })

  it('passwordsMatch is exact', async () => {
    expect(await passwordsMatch('abc', 'abc')).toBe(true)
    expect(await passwordsMatch('abc', 'abd')).toBe(false)
    expect(await passwordsMatch('', 'abc')).toBe(false)
  })
})

describe('worker: saving a correction', () => {
  it('commits only the changed system as a minimal diff and emails the admin', async () => {
    const response = await post({ previous: vwo, updated: withPpe(vwo, 0, 4.5) })
    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://allowed.example')

    expect(mock.puts).toHaveLength(1)
    expect(mock.puts[0].branch).toBe('main')
    expect(mock.puts[0].sha).toBe('sha0')
    expect(mock.puts[0].message).toContain('Correctie cijfersysteem: Nederland — 10-puntsschaal (VWO) (nl-vwo)')
    expect(mock.puts[0].message).toContain('- vanaf 8,5: PPE 5,0 → 4,5')

    const before = rawFile.split(/\r?\n/)
    const after = fromBase64(mock.puts[0].content).split(/\r?\n/)
    expect(after).toHaveLength(before.length)
    expect(after.filter((line, i) => line !== before[i])).toEqual(['          "ppe": 4.5'])

    expect(mock.emails).toHaveLength(1)
    expect(mock.emails[0].to).toEqual(['admin@example.org'])
    expect(mock.emails[0].subject).toContain('Nederland — 10-puntsschaal (VWO)')
    expect(mock.emails[0].text).toContain('vanaf 8,5: PPE 5,0 → 4,5')
    expect(mock.emails[0].text).toContain('https://github.com/owner/repo/commit/abc')
  })

  it('preserves the line endings of the stored file', async () => {
    const lf = rawFile.replace(/\r\n/g, '\n')
    mock.fileText = lf
    await post({ previous: vwo, updated: withPpe(vwo, 0, 4.5) })
    const committed = fromBase64(mock.puts[0].content)
    expect(committed.includes('\r')).toBe(false)
    expect(committed.split('\n').filter((line, i) => line !== lf.split('\n')[i])).toEqual(['          "ppe": 4.5'])
  })

  it('still succeeds when the email cannot be sent', async () => {
    mock.emailStatus = 500
    const response = await post({ previous: vwo, updated: withPpe(vwo, 0, 4.5) })
    expect(response.status).toBe(200)
    expect((await response.json() as { emailed: boolean }).emailed).toBe(false)
    expect(mock.puts).toHaveLength(1)
  })

  it('retries once when the file changed between read and write', async () => {
    mock.failFirstPutWith = 409
    const response = await post({ previous: vwo, updated: withPpe(vwo, 0, 4.5) })
    expect(response.status).toBe(200)
    expect(mock.puts).toHaveLength(2)
  })

  it('rejects a stale edit when someone else changed the system first (409)', async () => {
    // A colleague already changed the first row of nl-vwo (the first "ppe": 5.0 in the file)
    mock.fileText = rawFile.replace('"ppe": 5.0', '"ppe": 4.5')
    const response = await post({ previous: vwo, updated: withPpe(vwo, 1, 4) })
    expect(response.status).toBe(409)
    expect(mock.puts).toHaveLength(0)
    expect(mock.emails).toHaveLength(0)
  })
})

describe('worker: rejecting bad requests', () => {
  it.each([
    ['invalid PPE value', () => ({ previous: vwo, updated: withPpe(vwo, 0, 2.2) })],
    ['changed system type', () => ({ previous: vwo, updated: { ...vwo, type: 'exact' } })],
    ['changed system name', () => ({ previous: vwo, updated: { ...vwo, name: 'Other' } })],
    ['no changes', () => ({ previous: vwo, updated: vwo })],
    ['missing body fields', () => ({})],
    ['malformed JSON', () => '{nope'],
  ])('400 for %s', async (_name, build) => {
    const response = await post(build())
    expect(response.status).toBe(400)
    expect(mock.puts).toHaveLength(0)
    expect(mock.emails).toHaveLength(0)
  })

  it('413 for oversized bodies', async () => {
    const response = await post(JSON.stringify({ padding: 'x'.repeat(60_000) }))
    expect(response.status).toBe(413)
  })

  it('403 for browser origins that are not allowed', async () => {
    const response = await post({ previous: vwo, updated: withPpe(vwo, 0, 4.5) }, 'https://evil.example')
    expect(response.status).toBe(403)
    expect(mock.puts).toHaveLength(0)
  })

  it('404 for an unknown system', async () => {
    const ghost = { ...vwo, id: 'does-not-exist' }
    const response = await post({ previous: ghost, updated: withPpe(ghost, 0, 4.5) })
    expect(response.status).toBe(404)
  })
})

describe('worker: CORS preflight', () => {
  it('answers OPTIONS for allowed origins', async () => {
    const response = await handleRequest(
      new Request('https://api.test/api/grade-systems', { method: 'OPTIONS', headers: { Origin: 'https://allowed.example' } }),
      env,
    )
    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST')
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
  })
})
