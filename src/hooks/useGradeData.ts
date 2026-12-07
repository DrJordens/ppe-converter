import { useState, useEffect } from 'react'
import type { GradeData } from '../types'

// A custom hook is just a function whose name starts with "use".
// It can call built-in React hooks like useState and useEffect.
// Components call this hook to get the grade data without caring how it's fetched.

export function useGradeData() {
  const [gradeData, setGradeData] = useState<GradeData | null>(null)
  const [loading, setLoading]     = useState<boolean>(true)
  const [error, setError]         = useState<string | null>(null)

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/grade-systems.json`)
      .then(response => {
        if (!response.ok) throw new Error(`Kon cijfersystemen niet laden (HTTP ${response.status})`)
        return response.json()
      })
      .then(data => {
        setGradeData(data)
        setLoading(false)
      })
      .catch(err => {
        setError(err.message)
        setLoading(false)
      })
  }, [])

  return { gradeData, loading, error }
}
