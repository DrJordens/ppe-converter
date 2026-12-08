// All valid PPE output values — TypeScript will reject any other number
export type PPEValue = 1.0 | 1.5 | 2.0 | 2.5 | 3.0 | 3.25 | 3.5 | 3.75 | 4.0 | 4.5 | 5.0

type ConversionValue = { ppe: PPEValue }

export type GradeConversion = ConversionValue & (
  | { grade: string; min?: number; max?: number }
  | { grade?: string; min: number; max?: number }
)

export interface GradeSystem {
  id: string
  country: string
  name: string
  inverse: boolean
  conversions: GradeConversion[]
}

export interface GradeData {
  gradeSystems: GradeSystem[]
}
