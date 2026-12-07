import { useState } from 'react'
import type { GradeSystem } from '../types'
import { PPE_VALUES, formatPPE } from '../utils/ppe'
import {
  MAX_ROWS, describeChange, diffSystems, draftToSystem, emptyDraftRow, toDraft,
  type DraftRow,
} from '../utils/gradeSystemEdit'
import { Modal } from './Modal'

interface Props {
  system: GradeSystem
  // Stores the change for all users; resolves with the stored system or rejects with an Error
  onSave: (previous: GradeSystem, updated: GradeSystem) => Promise<GradeSystem>
  onSaved: (stored: GradeSystem) => void
  // Closes every dialog without changing anything
  onClose: () => void
}

const inputClass =
  'w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-amber-400'

export function EditGradeSystemDialog({ system, onSave, onSaved, onClose }: Props) {
  const [rows, setRows] = useState<DraftRow[]>(() => toDraft(system))
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const { system: updated, errors } = draftToSystem(system, rows)
  const changes = updated ? diffSystems(system, updated) : []
  const canSave = updated !== null && changes.length > 0

  function updateRow(index: number, patch: Partial<DraftRow>) {
    setRows(prev => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  async function handleConfirm() {
    if (!updated) return
    setSaving(true)
    setSaveError(null)
    try {
      const stored = await onSave(system, updated)
      onSaved(stored)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Opslaan mislukt.')
      setSaving(false)
    }
  }

  const title = `${system.country} — ${system.name}`

  return (
    <>
      <Modal
        title="Corrigeer cijfersysteem"
        onEscape={confirming ? undefined : onClose}
      >
        <div className="px-6 overflow-y-auto flex-1">
          <p className="font-medium text-gray-800">{title}</p>
          {system.inverse && (
            <p className="text-xs text-amber-600 mt-1">
              Let op: in dit systeem betekent een lager cijfer een hogere PPE-waarde.
            </p>
          )}
          <p className="text-sm text-gray-500 mt-2 mb-4">
            Pas de waarden aan. U kunt een komma of een punt als decimaalteken gebruiken.
            Er wordt pas iets gewijzigd nadat u uw wijzigingen hebt bevestigd.
          </p>

          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-300 text-left text-gray-500">
                {system.type === 'exact' && <th className="pb-1 pr-3 font-medium">Cijfer / letter</th>}
                {system.type === 'threshold' && <th className="pb-1 pr-3 font-medium">Vanaf cijfer (≥)</th>}
                {system.type === 'range' && (
                  <>
                    <th className="pb-1 pr-3 font-medium">Minimum</th>
                    <th className="pb-1 pr-3 font-medium">Maximum</th>
                  </>
                )}
                <th className="pb-1 pr-3 font-medium">PPE</th>
                <th className="pb-1 w-10"><span className="sr-only">Verwijderen</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className="border-b border-gray-100">
                  {system.type === 'exact' && (
                    <td className="py-1 pr-3">
                      <input
                        className={inputClass}
                        value={row.grade}
                        onChange={e => updateRow(i, { grade: e.target.value })}
                        aria-label={`Rij ${i + 1}: cijfer of letter`}
                      />
                    </td>
                  )}
                  {system.type !== 'exact' && (
                    <td className="py-1 pr-3">
                      <input
                        className={inputClass}
                        inputMode="decimal"
                        value={row.min}
                        onChange={e => updateRow(i, { min: e.target.value })}
                        aria-label={`Rij ${i + 1}: ${system.type === 'range' ? 'minimum' : 'vanaf cijfer'}`}
                      />
                    </td>
                  )}
                  {system.type === 'range' && (
                    <td className="py-1 pr-3">
                      <input
                        className={inputClass}
                        inputMode="decimal"
                        value={row.max}
                        onChange={e => updateRow(i, { max: e.target.value })}
                        aria-label={`Rij ${i + 1}: maximum`}
                      />
                    </td>
                  )}
                  <td className="py-1 pr-3">
                    <select
                      className={inputClass}
                      value={row.ppe}
                      onChange={e => updateRow(i, { ppe: e.target.value })}
                      aria-label={`Rij ${i + 1}: PPE`}
                    >
                      <option value="">Kies PPE…</option>
                      {PPE_VALUES.map(v => (
                        <option key={v} value={String(v)}>{formatPPE(v)}</option>
                      ))}
                    </select>
                  </td>
                  <td className="py-1 text-right">
                    <button
                      type="button"
                      onClick={() => setRows(prev => prev.filter((_, idx) => idx !== i))}
                      disabled={rows.length === 1}
                      aria-label={`Verwijder rij ${i + 1}`}
                      className="text-gray-400 hover:text-red-700 disabled:opacity-30 disabled:cursor-not-allowed px-2 py-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <button
            type="button"
            onClick={() => setRows(prev => [...prev, emptyDraftRow()])}
            disabled={rows.length >= MAX_ROWS}
            className="mt-3 text-sm text-gray-700 border border-gray-300 rounded-md px-3 py-1.5 hover:bg-gray-50 cursor-pointer disabled:opacity-40"
          >
            + Rij toevoegen
          </button>

          {errors.length > 0 && (
            <ul role="alert" className="mt-4 text-sm text-red-700 list-disc pl-5 space-y-0.5">
              {errors.map(message => <li key={message}>{message}</li>)}
            </ul>
          )}

          <p className="mt-4 mb-4 text-sm text-gray-500" aria-live="polite">
            {changes.length === 0
              ? 'Nog geen wijzigingen.'
              : `${changes.length} ${changes.length === 1 ? 'wijziging' : 'wijzigingen'}`}
          </p>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            Annuleer
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={!canSave}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors
              ${canSave
                ? 'bg-amber-400 text-black hover:bg-yellow-500 cursor-pointer'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}
          >
            Opslaan
          </button>
        </div>
      </Modal>

      {confirming && updated && (
        <Modal title="Weet u het zeker?" tone="warning" onEscape={saving ? undefined : onClose}>
          <div className="px-6 overflow-y-auto flex-1">
            <p className="text-sm text-gray-800">
              <strong className="text-red-800">Let op:</strong> uw wijzigingen aan <strong>{title}</strong> worden
              doorgevoerd voor <strong>alle gebruikers</strong> van deze tool. Er wordt automatisch een e-mail met
              de wijzigingen naar de beheerder gestuurd.
            </p>
            <ul className="mt-3 mb-4 text-sm text-gray-700 list-disc pl-5 space-y-0.5 max-h-48 overflow-y-auto">
              {changes.map(change => (
                <li key={describeChange(change)}>{describeChange(change)}</li>
              ))}
            </ul>
            {saveError && (
              <p role="alert" className="mb-4 text-sm text-red-700">{saveError}</p>
            )}
          </div>
          <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-md border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Annuleer
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={saving}
              className="px-4 py-2 rounded-md bg-red-800 text-white text-sm font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {saving ? 'Bezig met opslaan…' : 'Ja, wijzigingen doorvoeren'}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
