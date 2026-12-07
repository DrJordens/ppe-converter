import type { GradeData, GradeSystem, PPEValue } from '../types'
import { PPE_VALUES, formatNumber, formatPPE } from './ppe'

// Shared by the browser (edit dialog) and the Cloudflare Worker (server-side check before committing).

export const MAX_ROWS = 200
export const MAX_GRADE_LENGTH = 30
const MAX_ABS_VALUE = 1_000_000

export interface DraftRow {
  grade: string
  min: string
  max: string
  ppe: string
}

export interface Change {
  kind: 'changed' | 'added' | 'removed'
  label: string
  from?: PPEValue
  to?: PPEValue
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPPE(value: unknown): value is PPEValue {
  return typeof value === 'number' && (PPE_VALUES as number[]).includes(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_ABS_VALUE
}

// Strict number parsing for form fields: accepts "7,5" and "7.5" but rejects "7abc" and ""
export function parseStrictNumber(input: string): number | null {
  const text = input.trim()
  if (!/^-?\d+([.,]\d+)?$/.test(text)) return null
  const num = Number(text.replace(',', '.'))
  return isFiniteNumber(num) ? num : null
}

// Threshold systems are stored best-first (highest minimum first), like the shipped data file
export function normalizeSystem(system: GradeSystem): GradeSystem {
  if (system.type === 'threshold') {
    return { ...system, conversions: [...system.conversions].sort((a, b) => b.min - a.min) }
  }
  return system
}

// Structural check of a (possibly untrusted) grade system plus cross-row rules.
// Returns Dutch messages; an empty array means the system is valid.
export function validateSystem(value: unknown): string[] {
  if (!isRecord(value)) return ['Ongeldig cijfersysteem.']
  const errors: string[] = []

  for (const key of ['id', 'country', 'name'] as const) {
    if (typeof value[key] !== 'string' || value[key].trim() === '') {
      errors.push(`Veld "${key}" ontbreekt.`)
    }
  }
  if (typeof value.inverse !== 'boolean') errors.push('Veld "inverse" ontbreekt.')
  if (value.type !== 'threshold' && value.type !== 'range' && value.type !== 'exact') {
    errors.push('Onbekend type cijfersysteem.')
  }
  if (!Array.isArray(value.conversions)) return [...errors, 'De conversietabel ontbreekt.']

  const rows = value.conversions
  if (rows.length === 0) errors.push('Het cijfersysteem moet minstens één rij bevatten.')
  if (rows.length > MAX_ROWS) errors.push(`Het cijfersysteem mag maximaal ${MAX_ROWS} rijen bevatten.`)
  if (errors.length > 0) return errors

  const seen = new Set<string>()
  const ranges: { min: number; max: number; n: number }[] = []

  rows.forEach((row: unknown, index) => {
    const n = index + 1
    if (!isRecord(row)) {
      errors.push(`Rij ${n}: ongeldige rij.`)
      return
    }
    if (!isPPE(row.ppe)) errors.push(`Rij ${n}: kies een geldige PPE-waarde.`)

    if (value.type === 'exact') {
      const grade = row.grade
      if (typeof grade !== 'string' || grade.trim() === '') {
        errors.push(`Rij ${n}: vul een cijfer of letter in.`)
      } else if (grade !== grade.trim() || grade.length > MAX_GRADE_LENGTH) {
        errors.push(`Rij ${n}: cijfer/letter mag geen spaties aan de randen hebben en maximaal ${MAX_GRADE_LENGTH} tekens bevatten.`)
      } else if (seen.has(grade.toLowerCase())) {
        errors.push(`Rij ${n}: "${grade}" komt meer dan één keer voor.`)
      } else {
        seen.add(grade.toLowerCase())
      }
    } else if (value.type === 'threshold') {
      if (!isFiniteNumber(row.min)) {
        errors.push(`Rij ${n}: vul een geldig getal in bij "vanaf cijfer".`)
      } else if (seen.has(String(row.min))) {
        errors.push(`Rij ${n}: ondergrens ${formatNumber(row.min)} komt meer dan één keer voor.`)
      } else {
        seen.add(String(row.min))
      }
    } else if (value.type === 'range') {
      if (!isFiniteNumber(row.min) || !isFiniteNumber(row.max)) {
        errors.push(`Rij ${n}: vul geldige getallen in voor minimum en maximum.`)
      } else if (row.min > row.max) {
        errors.push(`Rij ${n}: het minimum mag niet hoger zijn dan het maximum.`)
      } else {
        ranges.push({ min: row.min, max: row.max, n })
      }
    }
  })

  if (value.type === 'range') {
    const sorted = [...ranges].sort((a, b) => a.min - b.min)
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].min <= sorted[i - 1].max) {
        errors.push(`Rij ${sorted[i - 1].n} en rij ${sorted[i].n}: de bereiken overlappen.`)
      }
    }
  }

  return errors
}

export function toDraft(system: GradeSystem): DraftRow[] {
  const normalized = normalizeSystem(system)
  switch (normalized.type) {
    case 'exact':
      return normalized.conversions.map(c => ({ grade: c.grade, min: '', max: '', ppe: String(c.ppe) }))
    case 'range':
      return normalized.conversions.map(c => ({
        grade: '', min: formatNumber(c.min), max: formatNumber(c.max), ppe: String(c.ppe),
      }))
    case 'threshold':
      return normalized.conversions.map(c => ({
        grade: '', min: formatNumber(c.min), max: '', ppe: String(c.ppe),
      }))
  }
}

export function emptyDraftRow(): DraftRow {
  return { grade: '', min: '', max: '', ppe: '' }
}

// Turn the form fields back into a grade system. `system` is null when any field is invalid.
export function draftToSystem(
  base: GradeSystem,
  rows: DraftRow[],
): { system: GradeSystem | null; errors: string[] } {
  const fieldErrors: string[] = []
  const conversions = rows.map((row, index) => {
    const n = index + 1
    const ppe = Number(row.ppe)
    const entry: Record<string, unknown> = { ppe: row.ppe === '' ? NaN : ppe }
    if (base.type === 'exact') {
      entry.grade = row.grade.trim()
    } else {
      const min = parseStrictNumber(row.min)
      if (min === null) fieldErrors.push(`Rij ${n}: vul een geldig getal in${base.type === 'range' ? ' bij minimum' : ' bij "vanaf cijfer"'}.`)
      entry.min = min
      if (base.type === 'range') {
        const max = parseStrictNumber(row.max)
        if (max === null) fieldErrors.push(`Rij ${n}: vul een geldig getal in bij maximum.`)
        entry.max = max
      }
    }
    return entry
  })

  if (fieldErrors.length > 0) return { system: null, errors: fieldErrors }

  const candidate = normalizeSystem({ ...base, conversions } as unknown as GradeSystem)
  const errors = validateSystem(candidate)
  return { system: errors.length === 0 ? candidate : null, errors }
}

function rowKey(system: GradeSystem, index: number): { key: string; label: string; ppe: PPEValue } {
  switch (system.type) {
    case 'exact': {
      const c = system.conversions[index]
      return { key: c.grade, label: c.grade, ppe: c.ppe }
    }
    case 'range': {
      const c = system.conversions[index]
      return { key: `${c.min}-${c.max}`, label: `${formatNumber(c.min)} – ${formatNumber(c.max)}`, ppe: c.ppe }
    }
    case 'threshold': {
      const c = system.conversions[index]
      return { key: String(c.min), label: `vanaf ${formatNumber(c.min)}`, ppe: c.ppe }
    }
  }
}

// Row-level differences, matched on the grade/boundary. Editing a boundary shows as removed + added.
export function diffSystems(previous: GradeSystem, next: GradeSystem): Change[] {
  const before = new Map(previous.conversions.map((_, i) => {
    const r = rowKey(previous, i)
    return [r.key, r] as const
  }))
  const after = new Map(next.conversions.map((_, i) => {
    const r = rowKey(next, i)
    return [r.key, r] as const
  }))

  const changes: Change[] = []
  for (const [key, row] of after) {
    const old = before.get(key)
    if (!old) changes.push({ kind: 'added', label: row.label, to: row.ppe })
    else if (old.ppe !== row.ppe) changes.push({ kind: 'changed', label: row.label, from: old.ppe, to: row.ppe })
  }
  for (const [key, row] of before) {
    if (!after.has(key)) changes.push({ kind: 'removed', label: row.label, from: row.ppe })
  }
  return changes
}

export function describeChange(change: Change): string {
  switch (change.kind) {
    case 'changed':
      return `${change.label}: PPE ${formatPPE(change.from!)} → ${formatPPE(change.to!)}`
    case 'added':
      return `${change.label}: toegevoegd (PPE ${formatPPE(change.to!)})`
    case 'removed':
      return `${change.label}: verwijderd (was PPE ${formatPPE(change.from!)})`
  }
}

// ---- Serialization that reproduces the formatting of public/data/grade-systems.json ----
// (2-space indent, numbers written like Python floats: 5.0, 7.26) so a saved change shows up as a minimal git diff.

function formatJsonNumber(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value)
}

export function serializeSystem(system: GradeSystem): string {
  const rows = system.conversions.map(c => {
    const fields: string[] = []
    if ('grade' in c) fields.push(`"grade": ${JSON.stringify(c.grade)}`)
    if ('min' in c) fields.push(`"min": ${formatJsonNumber(c.min)}`)
    if ('max' in c) fields.push(`"max": ${formatJsonNumber(c.max)}`)
    fields.push(`"ppe": ${formatJsonNumber(c.ppe)}`)
    return `        {\n${fields.map(f => `          ${f}`).join(',\n')}\n        }`
  })
  return [
    '    {',
    `      "id": ${JSON.stringify(system.id)},`,
    `      "country": ${JSON.stringify(system.country)},`,
    `      "name": ${JSON.stringify(system.name)},`,
    `      "type": ${JSON.stringify(system.type)},`,
    `      "inverse": ${system.inverse},`,
    '      "conversions": [',
    rows.join(',\n'),
    '      ]',
    '    }',
  ].join('\n')
}

export function serializeFile(data: GradeData, options: { eol?: '\n' | '\r\n'; trailingNewline?: boolean } = {}): string {
  const eol = options.eol ?? '\n'
  const body = `{\n  "gradeSystems": [\n${data.gradeSystems.map(serializeSystem).join(',\n')}\n  ]\n}${options.trailingNewline ? '\n' : ''}`
  return eol === '\n' ? body : body.replace(/\n/g, eol)
}
