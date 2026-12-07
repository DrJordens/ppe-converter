import type { PPEValue } from '../types'
import { formatPPE } from '../utils/ppe'

interface Row {
  course: string
  rawGrade: string
  prelimPPE: PPEValue | null
  adjustedPPE: PPEValue | null
}

interface Props {
  rows: Row[]
  onAdjust: (index: number, direction: 1 | -1) => void
}

export function PriorityAdjuster({ rows, onAdjust }: Props) {
  return (
    <div className="bg-white border border-gray-300 rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b border-gray-300">
          <tr>
            <th className="text-left px-4 py-2 font-medium text-gray-600">Vak</th>
            <th className="text-left px-4 py-2 font-medium text-gray-600">Origineel cijfer</th>
            <th className="text-center px-4 py-2 font-medium text-gray-600" colSpan={3}>PPE-waarde</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-gray-300 last:border-0">
              {/* Course name; show a dash when absent */}
              <td className="px-4 py-2 text-gray-700">
                {row.course || <span className="text-gray-400">—</span>}
              </td>

              {/* Raw grade with decimal comma for display */}
              <td className="px-4 py-2 text-gray-700">
                {row.rawGrade.replace('.', ',')}
              </td>

              {row.adjustedPPE !== null ? (
                <>
                  <td className="px-2 py-2 text-center w-10">
                    <button
                      onClick={() => onAdjust(i, -1)}
                      className="w-7 h-7 rounded border border-gray-300 hover:bg-gray-100 text-gray-600 font-bold leading-none"
                      aria-label="Verlagen"
                    >
                      −
                    </button>
                  </td>
                  <td className="px-3 py-2 text-center font-semibold text-gray-800 w-16 tabular-nums">
                    {formatPPE(row.adjustedPPE)}
                  </td>
                  <td className="px-2 py-2 text-center w-10">
                    <button
                      onClick={() => onAdjust(i, 1)}
                      className="w-7 h-7 rounded border border-gray-300 hover:bg-gray-100 text-gray-600 font-bold leading-none"
                      aria-label="Verhogen"
                    >
                      +
                    </button>
                  </td>
                </>
              ) : (
                // Grade string was not found in the selected system
                <td colSpan={3} className="px-4 py-2 text-red-500 text-sm italic">
                  Cijfer niet herkend
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
