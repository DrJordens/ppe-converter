interface Props {
  coursesText: string
  gradesText: string
  onCoursesChange: (text: string) => void
  onGradesChange: (text: string) => void
  error: string | null
}

export function CourseGradeInput({ coursesText, gradesText, onCoursesChange, onGradesChange, error }: Props) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">
        Plak een lijst vakken (optioneel) en een lijst cijfers — één per regel. Zowel een punt als een komma zijn geldig als decimaalteken.
      </p>

      <div className="flex gap-4 items-start">
        {/* Course column — optional, so styled more softly */}
        <div className="flex-1">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Vakken <span className="text-gray-400 font-normal">(optioneel)</span>
          </label>
          <textarea
            value={coursesText}
            onChange={e => onCoursesChange(e.target.value)}
            rows={8}
            placeholder={'Wiskunde\nGeschiedenis\nSport\n...'}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-amber-400 resize-none"
            spellCheck={false}
          />
        </div>

        {/* Grade column — required */}
        <div className="w-36">
          <label className="block text-sm font-medium text-gray-700 mb-1">Cijfers</label>
          <textarea
            value={gradesText}
            onChange={e => onGradesChange(e.target.value)}
            rows={8}
            placeholder={'9\n7\n7,5\n...'}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-amber-400 resize-none"
            spellCheck={false}
          />
        </div>
      </div>

      {/* Validation error shown below the inputs */}
      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}
    </div>
  )
}
