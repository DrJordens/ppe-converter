// Runtime validation coverage for: PPE grade conversion logic and the shipped grade data
import { describe, it, expect } from 'vitest'
import gradeJson from '../../public/data/grade-systems.json'
import type { GradeData, GradeSystem } from '../types'
import { PPE_VALUES, convertGrade, formatPPE, formatWeight, parseGrade, parseWeight, roundToPPE, stepPPE, weightedMeanPPE } from './ppe'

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

describe('weighting ("Hoe vaak meetellen?")', () => {
  it('parses weights: 0 or more, comma or dot', () => {
    expect(parseWeight('1')).toBe(1)
    expect(parseWeight(' 2 ')).toBe(2)
    expect(parseWeight('1,5')).toBe(1.5)
    expect(parseWeight('0.5')).toBe(0.5)
    expect(parseWeight('0')).toBe(0)
  })

  it('rejects anything that is not a plain non-negative number', () => {
    for (const bad of ['', ' ', '-1', 'a', '1x', '1.2.3', '1,', ',5', '1e3', '1001', 'Infinity']) {
      expect(parseWeight(bad), bad).toBeNull()
    }
  })

  it('formats weights with a decimal comma', () => {
    expect(formatWeight(1.5)).toBe('1,5')
    expect(formatWeight(2)).toBe('2')
  })

  it('equals the plain mean when every weight is 1', () => {
    const items = [{ ppe: 5.0 as const, weight: 1 }, { ppe: 3.0 as const, weight: 1 }]
    expect(weightedMeanPPE(items)).toBe(roundToPPE(4))
  })

  it('counts a value as many times as its weight', () => {
    // 5.0 counted 3 times and 3.0 once: (15 + 3) / 4 = 4.5
    expect(weightedMeanPPE([{ ppe: 5.0, weight: 3 }, { ppe: 3.0, weight: 1 }])).toBe(4.5)
    // 3.0 counted 3 times: (5 + 9) / 4 = 3.5
    expect(weightedMeanPPE([{ ppe: 5.0, weight: 1 }, { ppe: 3.0, weight: 3 }])).toBe(3.5)
    // decimals work: (5 * 1.5 + 3 * 0.5) / 2 = 4.5
    expect(weightedMeanPPE([{ ppe: 5.0, weight: 1.5 }, { ppe: 3.0, weight: 0.5 }])).toBe(4.5)
  })

  it('ignores courses with weight 0 and returns null when nothing counts', () => {
    expect(weightedMeanPPE([{ ppe: 5.0, weight: 0 }, { ppe: 2.0, weight: 1 }])).toBe(2.0)
    expect(weightedMeanPPE([{ ppe: 5.0, weight: 0 }])).toBeNull()
    expect(weightedMeanPPE([])).toBeNull()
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

  it('supports exact and numeric equivalencies in the same row', () => {
    const chinese: GradeSystem = {
      id: 'china-five-scale',
      country: 'China',
      name: 'Five-Scale',
      inverse: false,
      conversions: [
        { grade: 'A', min: 90, ppe: 4.5 },
        { grade: 'B', min: 80, ppe: 4.0 },
      ],
    }
    expect(convertGrade('A', chinese)).toBe(4.5)
    expect(convertGrade('95', chinese)).toBe(4.5)
    expect(convertGrade('85', chinese)).toBe(4.0)
  })

  it('prefers exact grades and bounded ranges over threshold fallbacks', () => {
    const mixed: GradeSystem = {
      id: 'mixed',
      country: 'Test',
      name: 'Mixed',
      inverse: false,
      conversions: [
        { min: 0, ppe: 1.0 },
        { grade: '90', min: 90, max: 100, ppe: 4.5 },
      ],
    }
    expect(convertGrade('90', mixed)).toBe(4.5)
    expect(convertGrade('95', mixed)).toBe(4.5)
    expect(convertGrade('101', mixed)).toBe(1.0)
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
