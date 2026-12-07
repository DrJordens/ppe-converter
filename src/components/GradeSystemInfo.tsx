import type { GradeSystem } from '../types'
import { formatPPE, formatNumber } from '../utils/ppe'

interface Props {
  system: GradeSystem
}

export function GradeSystemInfo({ system }: Props) {
  return (
    <div className="flex-1 bg-white border border-gray-300 rounded-lg p-4">
      <h3 className="font-semibold text-gray-800 mb-1">{system.country} — {system.name}</h3>

      {/* Warn the user when a lower grade means a better result (e.g. the German system) */}
      {system.inverse && (
        <p className="text-xs text-amber-600 mb-3">
          Let op: in dit systeem betekent een lager cijfer een hogere PPE-waarde.
        </p>
      )}

      <table className="text-sm w-full">
        <thead>
          <tr className="border-b border-gray-300">
            <th className="text-left pb-1 pr-4 text-gray-500 font-medium">Cijfer</th>
            <th className="text-left pb-1 text-gray-500 font-medium">PPE</th>
          </tr>
        </thead>
        <tbody>
          {system.type === 'exact'
            ? system.conversions.map((c, i) => (
                <tr key={i} className="border-b border-gray-200 last:border-0">
                  <td className="py-1 pr-4 text-gray-700">{c.grade}</td>
                  <td className="py-1 text-gray-700">{formatPPE(c.ppe)}</td>
                </tr>
              ))
            : system.type === 'range'
            ? system.conversions.map((c, i) => (
                <tr key={i} className="border-b border-gray-200 last:border-0">
                  <td className="py-1 pr-4 text-gray-700">
                    {formatNumber(c.min)} – {formatNumber(c.max)}
                  </td>
                  <td className="py-1 text-gray-700">{formatPPE(c.ppe)}</td>
                </tr>
              ))
            // threshold: show sorted by PPE descending (best first)
            : [...system.conversions]
                .sort((a, b) => b.ppe - a.ppe)
                .map((c, i) => (
                  <tr key={i} className="border-b border-gray-200 last:border-0">
                    <td className="py-1 pr-4 text-gray-700">≥ {formatNumber(c.min)}</td>
                    <td className="py-1 text-gray-700">{formatPPE(c.ppe)}</td>
                  </tr>
                ))
          }
        </tbody>
      </table>
    </div>
  )
}
