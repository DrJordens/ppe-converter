import { useState } from 'react'
import { useGradeData } from './hooks/useGradeData'
import { GradeSystemSelector } from './components/GradeSystemSelector'
import { GradeSystemInfo } from './components/GradeSystemInfo'
import { CourseGradeInput } from './components/CourseGradeInput'
import { PriorityAdjuster } from './components/PriorityAdjuster'
import { OutputTable } from './components/OutputTable'
import { convertGrade, stepPPE, parseWeight, weightedMeanPPE } from './utils/ppe'
import type { GradeSystem, PPEValue } from './types'
import logo from './assets/logo_NL_RGB.png'
import { EditGradeSystemDialog } from './components/EditGradeSystemDialog'
import { PasswordDialog } from './components/PasswordDialog'
import { SaveError, saveAvailable, saveGradeSystem, verifyEditPassword } from './api/saveGradeSystem'

// Update this to the address that should receive error reports and system requests
const ADMIN_EMAIL = 'd.r.jordens@uu.nl'

function App() {
  const { gradeData, loading, error, replaceSystem } = useGradeData()

  // Which grade system the user has picked
  const [selectedId, setSelectedId]   = useState<string | null>(null)
  // Raw text from the two input areas — one entry per line
  const [coursesText, setCoursesText] = useState('')
  const [gradesText, setGradesText]   = useState('')
  // Per-row manual PPE tweaks; keyed by row index
  const [adjustments, setAdjustments] = useState<Record<number, PPEValue>>({})
  // Per-row "Hoe vaak meetellen?" as typed by the user; keyed by row index, missing means the default "1"
  const [weights, setWeights]         = useState<Record<number, string>>({})
  // Whether to show the final output section
  const [showOutput, setShowOutput]   = useState(false)
  // "Corrigeer Cijfersysteem": password prompt, edit dialog and the confirmation shown after a successful correction.
  // The edit password is kept in memory only: it is gone after a page reload and never written to storage.
  const [askingPassword, setAskingPassword] = useState(false)
  const [editPassword, setEditPassword]     = useState<string | null>(null)
  const [editing, setEditing]               = useState(false)
  const [notice, setNotice]                 = useState<string | null>(null)

  if (loading) return <p className="p-6 text-gray-500">Laden...</p>
  if (error)   return <p className="p-6 text-red-600">Fout bij laden: {error}</p>

  const systems        = gradeData!.gradeSystems
  const selectedSystem = systems.find(s => s.id === selectedId) ?? null

  // Split input text on both Unix and Windows line endings; filter blanks from grades
  const courseLines = coursesText.split(/\r?\n/).map(l => l.trim())
  const gradeLines  = gradesText.split(/\r?\n/).map(l => l.trim()).filter(l => l !== '')

  const inputError = courseLines.filter(l => l !== '').length > gradeLines.length
    ? 'Het aantal vakken mag niet groter zijn dan het aantal cijfers.'
    : null

  // Build one row object per grade line, with preliminary and adjusted PPE values and the counting weight
  const rows = gradeLines.map((rawGrade, i) => {
    const prelim   = selectedSystem ? convertGrade(rawGrade, selectedSystem) : null
    const adjusted = adjustments[i] ?? prelim
    const weightText = weights[i] ?? '1'
    return {
      course: courseLines[i] ?? '', rawGrade, prelimPPE: prelim, adjustedPPE: adjusted,
      weightText, weight: parseWeight(weightText),
    }
  })

  const hasUnknownGrades = rows.some(r => r.prelimPPE === null)
  const hasInvalidWeights = rows.some(r => r.adjustedPPE !== null && r.weight === null)
  // Every course may count 0 times, but at least one has to count or there is nothing to average
  const nothingCounts = rows.length > 0 && !hasInvalidWeights
    && rows.every(r => r.weight === null || r.weight === 0)
  const canConvert = selectedSystem !== null
    && gradeLines.length > 0
    && inputError === null
    && !hasUnknownGrades
    && !hasInvalidWeights
    && !nothingCounts

  // Rows that have a valid adjusted PPE and weight (used for overall calculation and output)
  const validRows = rows.filter(
    (r): r is typeof r & { adjustedPPE: PPEValue; weight: number } =>
      r.adjustedPPE !== null && r.weight !== null
  )
  const overallPPE = weightedMeanPPE(validRows.map(r => ({ ppe: r.adjustedPPE, weight: r.weight })))

  function handleSelectSystem(id: string) {
    setSelectedId(id)
    setAdjustments({})   // clear tweaks — base conversions are different for every system
    setWeights({})
    setShowOutput(false)
    setNotice(null)
  }

  function handleStartCorrection() {
    setNotice(null)
    if (editPassword !== null) setEditing(true)
    else setAskingPassword(true)
  }

  function handlePasswordVerified(password: string) {
    setEditPassword(password)
    setAskingPassword(false)
    setEditing(true)
  }

  async function handleSave(previous: GradeSystem, updated: GradeSystem) {
    try {
      return await saveGradeSystem(previous, updated, editPassword ?? '')
    } catch (err) {
      if (err instanceof SaveError && err.status === 401) {
        setEditPassword(null) // ask again next time
        throw new SaveError('Het bewerkingswachtwoord is niet (meer) geldig. Annuleer en probeer het opnieuw met het juiste wachtwoord.', 401)
      }
      throw err
    }
  }

  function handleSystemCorrected(stored: GradeSystem) {
    replaceSystem(stored)
    setAdjustments({})   // the conversions changed, so earlier tweaks and results are stale
    setWeights({})
    setShowOutput(false)
    setEditing(false)
    setNotice('Het cijfersysteem is bijgewerkt voor alle gebruikers. Het kan enkele minuten duren voordat de wijziging ook voor anderen zichtbaar is.')
  }

  function handleGradesChange(text: string) {
    setGradesText(text)
    setAdjustments({})   // changing source grades invalidates any existing tweaks
    setWeights({})
    setShowOutput(false)
  }

  function handleWeightChange(index: number, text: string) {
    setWeights(prev => ({ ...prev, [index]: text }))
    setShowOutput(false) // require the user to press Convert again after changing a weight
  }

  function handleAdjust(index: number, direction: 1 | -1) {
    const current = rows[index].adjustedPPE
    if (current === null) return
    setAdjustments(prev => ({ ...prev, [index]: stepPPE(current, direction) }))
    setShowOutput(false) // require the user to press Convert again after adjusting
  }

  function handleClearAll() {
    setSelectedId(null)
    setCoursesText('')
    setGradesText('')
    setAdjustments({})
    setWeights({})
    setShowOutput(false)
  }

  // Pre-fill the mailto subject/body so reports are immediately identifiable
  const mailtoError   = `mailto:${ADMIN_EMAIL}?subject=Foutmelding%20cijfersysteem&body=Systeem%3A%20${encodeURIComponent(selectedSystem?.name ?? '(niet geselecteerd)')}`
  const mailtoRequest = `mailto:${ADMIN_EMAIL}?subject=Verzoek%20nieuw%20cijfersysteem`

  return (
    <div className="min-h-screen bg-gray-50">

      {/* ── Header ─────────────────────────────────────────────────── */}
      <header className="bg-[#FFCD00] border-b border-gray-300 px-6 py-4 flex justify-between items-center shadow-sm">
        <img src={logo} alt="Universiteit Utrecht" width="160" />
        <h1 className="text-xl font-semibold text-[#000000]">
          Faculteit Geesteswetenschappen - PPE-conversietool
        </h1>
        <button
          onClick={handleClearAll}
          className="bg-red-800 text-sm font-medium text-[#FFFFFF] hover:bg-red-700 hover:text-[#FFFFFF] transition-colors"
          style={{ border: '1px solid #82181a', borderRadius: '6px', padding: 12, cursor: 'pointer' }}
        >
          Alles wissen
        </button>
        
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-6">

        {/* ── Stap 1: Cijfersysteem kiezen ───────────────────────────── */}
        <section className="bg-white rounded-lg border border-gray-300 p-6 shadow-sm" >
          <h2 className="text-base font-semibold text-gray-800 mb-4">
            Stap 1 — Kies een cijfersysteem
          </h2>
          <div className="flex gap-6 items-start">
            <GradeSystemSelector
              systems={systems}
              selectedId={selectedId}
              onSelect={handleSelectSystem}
            />
            {selectedSystem && (
              <div className="flex-1 flex flex-col gap-3">
                <GradeSystemInfo system={selectedSystem} />
                <div>
                  <button
                    type="button"
                    onClick={handleStartCorrection}
                    disabled={!saveAvailable}
                    title={saveAvailable ? undefined : 'Niet beschikbaar: de opslagservice is niet geconfigureerd.'}
                    className="text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md px-4 py-2 hover:bg-gray-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Corrigeer Cijfersysteem
                  </button>
                  {notice && (
                    <p role="status" className="mt-3 text-sm text-green-800 bg-green-50 border border-green-200 rounded-md px-3 py-2">
                      {notice}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {askingPassword && (
          <PasswordDialog
            onVerify={verifyEditPassword}
            onVerified={handlePasswordVerified}
            onClose={() => setAskingPassword(false)}
          />
        )}

        {editing && selectedSystem && (
          <EditGradeSystemDialog
            system={selectedSystem}
            onSave={handleSave}
            onSaved={handleSystemCorrected}
            onClose={() => setEditing(false)}
          />
        )}

        {/* ── Stap 2: Vakken en cijfers invoeren ─────────────────────── */}
        {selectedSystem && (
          <section className="bg-white rounded-lg border border-gray-300 p-6 shadow-sm">
            <h2 className="text-base font-semibold text-gray-800 mb-4">
              Stap 2 — Voer vakken en cijfers in
            </h2>
            <CourseGradeInput
              coursesText={coursesText}
              gradesText={gradesText}
              onCoursesChange={setCoursesText}
              onGradesChange={handleGradesChange}
              error={inputError}
            />
          </section>
        )}

        {/* ── Stap 3: Prioritering ───────────────────────────────────── */}
        {rows.length > 0 && inputError === null && (
          <section className="bg-white rounded-lg border border-gray-300 p-6 shadow-sm">
            <h2 className="text-base font-semibold text-gray-800 mb-2">
              Stap 3 — Vakken prioriteit geven (optioneel)
            </h2>
            <div className="text-sm text-gray-500 mb-4">
              <p>Er zijn twee manieren om te prioriteren:</p>
              <ol className="list-decimal pl-5 mt-1 space-y-1">
                <li>Met de knoppen -/+ kun je de actuele PPE-waarde per vak handmatig aanpassen.</li>
                <li>
                  Bij &ldquo;Hoe vaak meetellen?&rdquo; kun je weging introduceren door aan te geven hoe vaak de
                  (aangepaste) PPE-waarde meetelt bij het berekenen van het totaal (default is 1, en decimalen
                  met een komma of punt zijn toegestaan, bijvoorbeeld 1.25 of 1,5).
                </li>
              </ol>
            </div>
            <PriorityAdjuster rows={rows} onAdjust={handleAdjust} onWeightChange={handleWeightChange} />

            {hasUnknownGrades && (
              <p className="mt-3 text-sm text-red-600">
                Een of meer cijfers worden niet herkend in het geselecteerde systeem.
                Corrigeer deze om door te gaan.
              </p>
            )}
            {hasInvalidWeights && (
              <p className="mt-3 text-sm text-red-600">
                Vul bij &ldquo;Hoe vaak meetellen?&rdquo; een getal in van 0 of hoger (bijvoorbeeld 1, 2, 1.25 of 2,5).
              </p>
            )}
            {nothingCounts && (
              <p className="mt-3 text-sm text-red-600">
                Minstens één vak moet meetellen: vul bij ten minste één vak een waarde groter dan 0 in.
              </p>
            )}

            <button
              onClick={() => setShowOutput(true)}
              disabled={!canConvert}
              className={`mt-5 px-7 py-2.5 rounded-md font-semibold text-md text-shadow-sm transition-colors
                ${canConvert
                  ? 'bg-amber-400 outline-amber-600 text-white hover:bg-yellow-500 shadow-md'
                  : 'bg-gray-300 text-gray-400 cursor-not-allowed'}`}
            >
              Converteren
            </button>
          </section>
        )}

        {/* ── Stap 4: Resultaat ─────────────────────────────────────── */}
        {showOutput && overallPPE !== null && selectedSystem && (
          <section className="bg-white rounded-lg border border-gray-300 p-6 shadow-sm">
            <h2 className="text-base font-semibold text-gray-800 mb-4">
              Stap 4 — Resultaat
            </h2>
            <OutputTable
              systemName={selectedSystem.name}
              rows={validRows.map(r => ({
                ...r,
                wasAdjusted: r.prelimPPE !== null && r.adjustedPPE !== r.prelimPPE,
              }))}
              overallPPE={overallPPE}
            />
          </section>
        )}

        {/* ── Footer: fout melden / systeem aanvragen ───────────────── */}
        <footer className="text-center text-md text-gray-500 space-x-4 pb-4">
          <a href={mailtoError}   className="hover:text-gray-600 hover:underline">Fout melden</a>
          <span>·</span>
          <a href={mailtoRequest} className="hover:text-gray-600 hover:underline">Cijfersysteem aanvragen</a>
        </footer>

      </main>
    </div>
  )
}

export default App
