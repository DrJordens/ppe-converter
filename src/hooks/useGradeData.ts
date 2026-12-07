import { useState, useEffect, useCallback } from 'react'
import type { GradeData, GradeSystem } from '../types'

// A custom hook is just a function whose name starts with "use".
// It can call built-in React hooks like useState and useEffect.
// Components call this hook to get the grade data without caring how it's fetched.

export function useGradeData() {
  const [gradeData, setGradeData] = useState<GradeData | null>(null)
  const [loading, setLoading]     = useState<boolean>(true)
  const [error, setError]         = useState<string | null>(null)

  useEffect(() => {
    // no-cache: always revalidate so a correction made by a colleague shows up on the next page load
    fetch(`${import.meta.env.BASE_URL}data/grade-systems.json`, { cache: 'no-cache' })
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

  // Swap in a corrected system locally so the author sees the change immediately,
  // before the redeployed site reaches other users
  const replaceSystem = useCallback((system: GradeSystem) => {
    setGradeData(prev => prev && {
      ...prev,
      gradeSystems: prev.gradeSystems.map(s => (s.id === system.id ? system : s)),
    })
  }, [])

  return { gradeData, loading, error, replaceSystem }
}
