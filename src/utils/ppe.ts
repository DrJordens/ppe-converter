import type { GradeSystem, PPEValue } from '../types'

// Every valid PPE output value in ascending order — drives all stepping and rounding logic
export const PPE_VALUES: PPEValue[] = [1.0, 1.5, 2.0, 2.5, 3.0, 3.25, 3.5, 3.75, 4.0, 4.5, 5.0]

// Accept both '.' and ',' as decimal separators; transcripts arrive in many locale formats
export function parseGrade(input: string): number | null {
  const normalized = input.trim().replace(',', '.')
  const num = parseFloat(normalized)
  return isNaN(num) ? null : num
}

// Format a PPE value using the Dutch decimal comma; 3.25 and 3.75 need two decimal places
export function formatPPE(value: PPEValue): string {
  const decimals = value === 3.25 || value === 3.75 ? 2 : 1
  return value.toFixed(decimals).replace('.', ',')
}

// Format a raw boundary number (e.g. 8.99) for Dutch display in the conversion table
export function formatNumber(value: number): string {
  return value.toString().replace('.', ',')
}

// Round an arbitrary mean to the nearest valid PPE step
export function roundToPPE(value: number): PPEValue {
  return PPE_VALUES.reduce((prev, curr) =>
    Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev
  )
}

// Move one step up (+1) or down (-1) on the PPE scale; clamped to [1.0, 5.0]
export function stepPPE(value: PPEValue, direction: 1 | -1): PPEValue {
  const idx = PPE_VALUES.indexOf(value)
  const newIdx = Math.max(0, Math.min(PPE_VALUES.length - 1, idx + direction))
  return PPE_VALUES[newIdx]
}

export const MAX_WEIGHT = 1000

// "Hoe vaak meetellen?": a number of 0 or more, with comma or dot as decimal separator.
// Returns null for anything else (empty, negative, text, absurdly large).
export function parseWeight(input: string): number | null {
  const text = input.trim()
  if (!/^\d+([.,]\d+)?$/.test(text)) return null
  const weight = Number(text.replace(',', '.'))
  return weight <= MAX_WEIGHT ? weight : null
}

export function formatWeight(weight: number): string {
  return String(weight).replace('.', ',')
}

// Weighted mean of PPE values, rounded to the nearest PPE step. A weight of 3 counts the value three times.
// Returns null when there is nothing to average (no items, or all weights 0).
export function weightedMeanPPE(items: { ppe: PPEValue; weight: number }[]): PPEValue | null {
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0)
  if (totalWeight <= 0) return null
  return roundToPPE(items.reduce((sum, item) => sum + item.ppe * item.weight, 0) / totalWeight)
}

// Look up a raw grade string in a grade system and return the corresponding PPE value
// Returns null if the grade is unrecognised or outside all defined ranges
export function convertGrade(rawGrade: string, system: GradeSystem): PPEValue | null {
  if (system.type === 'exact') {
    const match = system.conversions.find(
      c => c.grade.toLowerCase() === rawGrade.trim().toLowerCase()
    )
    return match?.ppe ?? null
  }

  if (system.type === 'range') {
    const num = parseGrade(rawGrade)
    if (num === null) return null
    const match = system.conversions.find(c => num >= c.min && num <= c.max)
    return match?.ppe ?? null
  }

  // threshold: scan ascending by min, keep the last entry whose min is <= grade
  const num = parseGrade(rawGrade)
  if (num === null) return null
  const sorted = [...system.conversions].sort((a, b) => a.min - b.min)
  let result: PPEValue | null = null
  for (const c of sorted) {
    if (num >= c.min) result = c.ppe
    else break
  }
  return result
}
