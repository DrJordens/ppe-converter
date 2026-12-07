// Runtime validation coverage for: PPE grade conversion logic and the shipped grade data
import { describe, it, expect } from 'vitest'
import gradeJson from '../../public/data/grade-systems.json'
import type { GradeData, GradeSystem } from '../types'
import { PPE_VALUES, convertGrade, formatPPE, parseGrade, roundToPPE, stepPPE } from './ppe'

const data = gradeJson as unknown as GradeData
const byId = (id: string): GradeSystem => {
  const system = data.gradeSystems.find(s => s.id === id)
  if (!system) throw new Error(`Unknown grade system: ${id}`)
  return system
}

describe('parseGrade', () => {
  it('accepts dot and comma decimals', () => {
    expect(parseGrade('7.5')).toBe(7.5)
    expect(parseGrade(' 7,5 ')).toBe(7.5)
  })

  it('returns null for non-numeric input', () => {
    expect(parseGrade('abc')).toBeNull()
  })
})

describe('PPE scale helpers', () => {
  it('rounds a mean to the nearest PPE step', () => {
    expect(roundToPPE(3.1)).toBe(3.0)
    expect(roundToPPE(3.4)).toBe(3.5)
    expect(roundToPPE(0)).toBe(1.0)
    expect(roundToPPE(9)).toBe(5.0)
  })

  it('steps up and down and clamps at both ends', () => {
    expect(stepPPE(3.0, 1)).toBe(3.25)
    expect(stepPPE(3.0, -1)).toBe(2.5)
    expect(stepPPE(5.0, 1)).toBe(5.0)
    expect(stepPPE(1.0, -1)).toBe(1.0)
  })

  it('formats with a Dutch decimal comma', () => {
    expect(formatPPE(3.25)).toBe('3,25')
    expect(formatPPE(4.0)).toBe('4,0')
  })
})

describe('convertGrade', () => {
  it('converts threshold systems (Dutch VWO)', () => {
    const vwo = byId('nl-vwo')
    expect(convertGrade('8.5', vwo)).toBe(5.0)
    expect(convertGrade('7,26', vwo)).toBe(3.75)
    expect(convertGrade('7.0', vwo)).toBe(3.5)
    expect(convertGrade('6', vwo)).toBe(2.0)
    expect(convertGrade('abc', vwo)).toBeNull()
  })

  it('converts exact systems case-insensitively (US letters)', () => {
    const usa = byId('usa-letters')
    expect(convertGrade('A', usa)).toBe(4.5)
    expect(convertGrade(' b+ ', usa)).toBe(3.75)
    expect(convertGrade('Z', usa)).toBeNull()
  })

  it('converts range systems', () => {
    const range: GradeSystem = {
      id: 'test-range',
      country: 'Test',
      name: 'Test',
      type: 'range',
      inverse: false,
      conversions: [
        { min: 0, max: 49, ppe: 1.0 },
        { min: 50, max: 100, ppe: 3.0 },
      ],
    }
    expect(convertGrade('49', range)).toBe(1.0)
    expect(convertGrade('50', range)).toBe(3.0)
    expect(convertGrade('101', range)).toBeNull()
  })
})

describe('grade-systems.json integrity', () => {
  it('has unique ids and non-empty conversions', () => {
    const ids = data.gradeSystems.map(s => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const system of data.gradeSystems) {
      expect(system.conversions.length, system.id).toBeGreaterThan(0)
    }
  })

  it('only maps to valid PPE values', () => {
    for (const system of data.gradeSystems) {
      for (const c of system.conversions) {
        expect(PPE_VALUES, `${system.id} -> ${c.ppe}`).toContain(c.ppe)
      }
    }
  })
})
