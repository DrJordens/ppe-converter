import { useState } from 'react'
import type { GradeSystem } from '../types'
import { COUNTRY_SEARCH_TAGS } from '../utils/searchTags'

interface Props {
  systems: GradeSystem[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export function GradeSystemSelector({ systems, selectedId, onSelect }: Props) {
  const [filter, setFilter] = useState('')

  // Sort alphabetically by country, then by system name within the same country
  const sorted = [...systems].sort(
    (a, b) => a.country.localeCompare(b.country) || a.name.localeCompare(b.name)
  )

  const filtered = sorted.filter(s => {
    // Build one searchable string from the system fields plus any country aliases
    const aliases = COUNTRY_SEARCH_TAGS[s.country] ?? []
    const searchable = [s.name, s.country, ...aliases].join(' ')
    return searchable.toLowerCase().includes(filter.toLowerCase())
  })

  return (
    <div className="w-72 flex flex-col gap-2">
      <input
        type="text"
        value={filter}
        onChange={e => setFilter(e.target.value)}
        placeholder="Zoek cijfersysteem..."
        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-amber-400"
      />
      <ul className="border border-gray-300 rounded-sm bg-white max-h-64 overflow-y-auto shadow-sm">
        {filtered.length === 0 && (
          <li className="px-3 py-2 text-sm text-gray-400">Geen resultaten</li>
        )}
        {filtered.map(system => (
          <li
            key={system.id}
            onClick={() => onSelect(system.id)}
            className={`px-3 py-2 text-sm cursor-pointer hover:bg-amber-50 transition-colors
              ${system.id === selectedId
                ? 'bg-amber-100 font-semibold text-black'
                : 'text-gray-700'}`}
          >
            {system.country} — {system.name}
          </li>
        ))}
      </ul>
    </div>
  )
}