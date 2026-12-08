// Runtime validation coverage for: editing logic (validation, diff, serialization) used by "Corrigeer Cijfersysteem"
import { describe, it, expect } from 'vitest'
import gradeJson from '../../public/data/grade-systems.json'
import rawFile from '../../public/data/grade-systems.json?raw'
import type { GradeData, GradeSystem } from '../types'
import {
  describeChange, diffSystems, draftToSystem, normalizeSystem, parseStrictNumber,
  serializeFile, toDraft, validateSystem,
} from './gradeSystemEdit'

const data = gradeJson as unknown as GradeData
const systemById = (id: string): GradeSystem => data.gradeSystems.find(s => s.id === id)!

describe('serializeFile', () => {
  it('reproduces the shipped data file exactly (so saved changes are minimal diffs)', () => {
    const eol = rawFile.includes('\r\n') ? '\r\n' : '\n'
    const out = serializeFile(data, { eol, trailingNewline: rawFile.endsWith('\n') })
    expect(out).toBe(rawFile)
  })
})

describe('validateSystem', () => {
  it('accepts every shipped grade system', () => {
    for (const system of data.gradeSystems) {
      expect(validateSystem(system), system.id).toEqual([])
    }
  })

  it('rejects invalid PPE values, duplicates and empty tables', () => {
    const vwo = systemById('nl-vwo')
    expect(validateSystem({ ...vwo, conversions: [{ min: 6, ppe: 2.2 }] })).toHaveLength(1)
    expect(validateSystem({ ...vwo, conversions: [{ min: 6, ppe: 2 }, { min: 6, ppe: 3 }] })).toHaveLength(1)
    expect(validateSystem({ ...vwo, conversions: [] })).not.toEqual([])
    expect(validateSystem(null)).not.toEqual([])
  })

  it('rejects overlapping ranges and inverted ranges', () => {
    const range: GradeSystem = {
      id: 'r', country: 'T', name: 'T', inverse: false,
      conversions: [{ min: 0, max: 50, ppe: 1 }, { min: 50, max: 100, ppe: 3 }],
    }
    expect(validateSystem(range).join(' ')).toContain('overlappen')
    expect(validateSystem({ ...range, conversions: [{ min: 9, max: 1, ppe: 1 }] }).join(' ')).toContain('minimum')
  })

  it('treats exact grades case-insensitively for duplicates', () => {
    const usa = systemById('usa-letters')
    expect(validateSystem({ ...usa, conversions: [{ grade: 'A', ppe: 4.5 }, { grade: 'a', ppe: 4 }] })).toHaveLength(1)
  })

  it('accepts a grade and numeric threshold as equivalents in one row', () => {
    const system: GradeSystem = {
      id: 'china-five-scale', country: 'China', name: 'Five-Scale', inverse: false,
      conversions: [{ grade: 'A', min: 90, ppe: 4.5 }],
    }
    expect(validateSystem(system)).toEqual([])
  })

  it('requires each row to have at least one matcher', () => {
    const vwo = systemById('nl-vwo')
    expect(validateSystem({ ...vwo, conversions: [{ ppe: 4.5 }] }).join(' ')).toContain('cijfer/letter')
  })
})

describe('draft conversion', () => {
  it('round-trips an unchanged system', () => {
    for (const system of data.gradeSystems) {
      const { system: back, errors } = draftToSystem(system, toDraft(system))
      expect(errors, system.id).toEqual([])
      expect(back, system.id).toEqual(normalizeSystem(system))
    }
  })

  it('applies edits and accepts decimal commas', () => {
    const vwo = systemById('nl-vwo')
    const rows = toDraft(vwo)
    rows[3] = { ...rows[3], min: '7,3', ppe: '3.5' }
    const { system, errors } = draftToSystem(vwo, rows)
    expect(errors).toEqual([])
    expect(system?.conversions.find(c => c.min === 7.3)?.ppe).toBe(3.5)
  })

  it('reports unparsable fields and missing PPE', () => {
    const vwo = systemById('nl-vwo')
    const rows = toDraft(vwo)
    rows[0] = { ...rows[0], min: '8x' }
    expect(draftToSystem(vwo, rows).errors.join(' ')).toContain('Rij 1')
    rows[0] = { ...rows[0], min: '8', ppe: '' }
    expect(draftToSystem(vwo, rows).system).toBeNull()
  })

  it('parseStrictNumber is strict', () => {
    expect(parseStrictNumber('7,5')).toBe(7.5)
    expect(parseStrictNumber('7.5')).toBe(7.5)
    expect(parseStrictNumber('7.5.1')).toBeNull()
    expect(parseStrictNumber('')).toBeNull()
  })

  it('round-trips exact and threshold matchers on the same row', () => {
    const system: GradeSystem = {
      id: 'mixed', country: 'Test', name: 'Mixed', inverse: false,
      conversions: [{ grade: 'A', min: 90, ppe: 4.5 }],
    }
    expect(draftToSystem(system, toDraft(system))).toEqual({
      system: normalizeSystem(system),
      errors: [],
    })
  })
})

describe('diffSystems', () => {
  it('describes changed, added and removed rows', () => {
    const vwo = systemById('nl-vwo')
    const rows = toDraft(vwo)
    rows[0] = { ...rows[0], ppe: '4.5' } // 8.5: 5.0 -> 4.5
    rows.pop()                            // remove the lowest row (min 1.0)
    rows.push({ grade: '', min: '5,5', max: '', ppe: '1.5' })
    const next = draftToSystem(vwo, rows).system!

    const lines = diffSystems(vwo, next).map(describeChange)
    expect(lines).toContain('vanaf 8,5: PPE 5,0 → 4,5')
    expect(lines).toContain('vanaf 5,5: toegevoegd (PPE 1,5)')
    expect(lines).toContain('vanaf 1: verwijderd (was PPE 1,0)')
  })

  it('reports nothing for an identical system', () => {
    const vwo = systemById('nl-vwo')
    expect(diffSystems(vwo, normalizeSystem(vwo))).toEqual([])
  })
})
