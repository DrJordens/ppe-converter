// Runtime validation coverage for: every sample in test-data/ converts to its documented expected PPE
import { describe, it, expect } from 'vitest'
import gradeJson from '../../public/data/grade-systems.json'
import type { GradeData } from '../types'
import { convertGrade } from './ppe'

const data = gradeJson as unknown as GradeData
const files = import.meta.glob('../../test-data/*.csv', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

function parse(csv: string) {
  const lines = csv.split(/\r?\n/).map(l => l.trim()).filter(l => l !== '')
  const systemId = lines.find(l => l.startsWith('# Systeem-ID:'))?.split(';')[1]?.trim()
  const rows = lines
    .filter(l => !l.startsWith('#') && !l.startsWith('Vak;'))
    .map(l => {
      const [course, grade, expected] = l.split(';')
      return { course, grade, expected }
    })
  return { systemId, rows }
}

describe('test-data samples', () => {
  it('finds all sample files', () => {
    expect(Object.keys(files).length).toBe(10)
  })

  for (const [path, csv] of Object.entries(files)) {
    const name = path.split('/').pop()
    it(`${name} converts to the expected PPE values`, () => {
      const { systemId, rows } = parse(csv)
      const system = data.gradeSystems.find(s => s.id === systemId)
      expect(system, `unknown system ${systemId}`).toBeDefined()
      expect(rows.length).toBeGreaterThan(0)
      for (const row of rows) {
        const expected = row.expected === 'onbekend' ? null : Number(row.expected.replace(',', '.'))
        expect(convertGrade(row.grade, system!), `${row.course} (${row.grade})`).toBe(expected)
      }
    })
  }
})
