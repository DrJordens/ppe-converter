// All valid PPE output values — TypeScript will reject any other number
export type PPEValue = 1.0 | 1.5 | 2.0 | 2.5 | 3.0 | 3.25 | 3.5 | 3.75 | 4.0 | 4.5 | 5.0

export interface RangeConversion {
  min: number
  max: number
  ppe: PPEValue
}

export interface ExactConversion {
  grade: string
  ppe: PPEValue
}

// Threshold: only the minimum grade is stored; the lookup finds the highest min ≤ grade
export interface ThresholdConversion {
  min: number
  ppe: PPEValue
}

export interface RangeGradeSystem {
  id: string
  country: string
  name: string
  type: 'range'
  inverse: boolean
  conversions: RangeConversion[]
}

export interface ExactGradeSystem {
  id: string
  country: string
  name: string
  type: 'exact'
  inverse: boolean
  conversions: ExactConversion[]
}

export interface ThresholdGradeSystem {
  id: string
  country: string
  name: string
  type: 'threshold'
  inverse: boolean
  conversions: ThresholdConversion[]
}

export type GradeSystem = RangeGradeSystem | ExactGradeSystem | ThresholdGradeSystem

export interface GradeData {
  gradeSystems: GradeSystem[]
}
