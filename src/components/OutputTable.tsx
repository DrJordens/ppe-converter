import { useState } from 'react'
import type { PPEValue } from '../types'
import { formatPPE, formatWeight } from '../utils/ppe'

interface OutputRow {
  course: string
  rawGrade: string
  prelimPPE: PPEValue | null
  adjustedPPE: PPEValue  // always non-null at this stage
  wasAdjusted: boolean
  weight: number         // how many times the adjusted PPE counts in the total (default 1)
}

interface Props {
  systemName: string
  rows: OutputRow[]
  overallPPE: PPEValue
}

export function OutputTable({ systemName, rows, overallPPE }: Props) {
  // Tracks which copy button was last pressed so we can show a brief confirmation
  const [copied, setCopied] = useState<'overall' | 'short' | 'full' | null>(null)
  // Only mention weights in the output when at least one course does not simply count once
  const hasWeights = rows.some(r => r.weight !== 1)

  function copyText(text: string, key: 'overall' | 'short' | 'full') {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key)
      setTimeout(() => setCopied(null), 2000)
    })
  }

  // TSV (tab-separated) format pastes cleanly into Excel
  function buildFullTSV(): string {
    const lines = [
      `Geselecteerd systeem: ${systemName}`,
      '',
      ['Vak', 'Origineel cijfer', 'PPE (voorlopig)', 'PPE (definitief)', 'Aangepast', ...(hasWeights ? ['Hoe vaak meegeteld'] : [])].join('\t'),
      ...rows.map(r => {
        const prelim = r.prelimPPE !== null ? formatPPE(r.prelimPPE) : '—'
        const direction = r.wasAdjusted && r.prelimPPE !== null
          ? r.adjustedPPE > r.prelimPPE ? '↑' : '↓'
          : ''
        return [
          r.course, r.rawGrade.replace('.', ','), prelim, formatPPE(r.adjustedPPE), direction,
          ...(hasWeights ? [formatWeight(r.weight)] : []),
        ].join('\t')
      }),
      '',
      `Totaal PPE\t\t\t${formatPPE(overallPPE)}`,
    ]
    return lines.join('\n')
  }

  // Compact format: course, original grade, adjusted PPE, and the overall at the bottom
  function buildShortTSV(): string {
    const lines = [
      ...rows.map(r =>
        [
          r.course, r.rawGrade.replace('.', ','), formatPPE(r.adjustedPPE),
          ...(hasWeights ? [formatWeight(r.weight)] : []),
        ].join('\t')
      ),
      '',
      `Totaal PPE\t\t${formatPPE(overallPPE)}`,
    ]
    return lines.join('\n')
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        Geselecteerd systeem: <strong>{systemName}</strong>
      </p>

      <div className="bg-white border border-gray-300 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-300">
            <tr>
              <th className="text-left px-4 py-2 font-medium text-gray-600">Vak</th>
              <th className="text-left px-4 py-2 font-medium text-gray-600">Origineel cijfer</th>
              <th className="text-left px-4 py-2 font-medium text-gray-600">PPE (voorlopig)</th>
              <th className="text-left px-4 py-2 font-medium text-gray-600">PPE (definitief)</th>
              {hasWeights && (
                <th className="text-left px-4 py-2 font-medium text-gray-600">Hoe vaak meegeteld</th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-2 text-gray-700">
                  {row.course || <span className="text-gray-400">—</span>}
                </td>
                <td className="px-4 py-2 text-gray-700 tabular-nums">
                  {row.rawGrade.replace('.', ',')}
                </td>
                <td className="px-4 py-2 text-gray-400 tabular-nums">
                  {row.prelimPPE !== null ? formatPPE(row.prelimPPE) : '—'}
                </td>
                <td className="px-4 py-2 font-medium tabular-nums">
                  {formatPPE(row.adjustedPPE)}
                  {/* Arrows flag rows where the user manually changed the PPE */}
                  {row.wasAdjusted && row.prelimPPE !== null && row.adjustedPPE > row.prelimPPE && (
                    <span className="ml-1 text-green-600 text-md font-bold">↑</span>
                  )}
                  {row.wasAdjusted && row.prelimPPE !== null && row.adjustedPPE < row.prelimPPE && (
                    <span className="ml-1 text-red-500 text-md font-bold">↓</span>
                  )}
                </td>
                {hasWeights && (
                  <td className="px-4 py-2 text-gray-700 tabular-nums">{formatWeight(row.weight)}</td>
                )}
              </tr>
            ))}

            {/* Overall PPE row — weighted mean of all adjusted values, rounded to nearest PPE step */}
            <tr className="bg-gray-50 border-t-2 border-gray-300 font-semibold">
              <td className="px-4 py-2 text-gray-800" colSpan={3}>Totaal PPE</td>
              <td className="px-4 py-2 text-gray-900 text-sm tabular-nums">
                {formatPPE(overallPPE)}
              </td>
              {hasWeights && <td />}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Copy buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => copyText(formatPPE(overallPPE), 'overall')}
          className="text-sm px-3 py-1.5 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
        >
          {copied === 'overall' ? '✓ Gekopieerd' : 'Kopieer totaal PPE'}
        </button>
        <button
          onClick={() => copyText(buildShortTSV(), 'short')}
          className="text-sm px-3 py-1.5 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
        >
          {copied === 'short' ? '✓ Gekopieerd' : 'Kopieer vakken + PPE'}
        </button>
        <button
          onClick={() => copyText(buildFullTSV(), 'full')}
          className="text-sm px-3 py-1.5 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
        >
          {copied === 'full' ? '✓ Gekopieerd' : 'Kopieer volledige uitvoer'}
        </button>
      </div>
    </div>
  )
}
