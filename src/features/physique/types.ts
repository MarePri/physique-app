/** ───────────────────────────────────────────────
 *  PRIXI V2 — Physique Program Types
 *
 *  Training programs, progression tracking, body
 *  composition phases, metrics, and nutrition.
 *  ─────────────────────────────────────────────── */

/* ── Enums ────────────────────────────────────── */

export type SplitType = 'PPL'

export type PhaseType = 'lean_bulk' | 'cut' | 'maintenance'

export type NutritionSource = 'manual' | 'estimated'

/* ── Training Program ─────────────────────────── */

export interface ExerciseSlot {
  exerciseId: string
  sets: number
  repRange: string
  targetLoad?: number
}

export interface WorkoutDay {
  name: string
  exercises: ExerciseSlot[]
}

export interface TrainingProgram {
  id?: string
  userId: string
  splitType: SplitType
  days: WorkoutDay[]
  startDate: string // ISO string
  currentWeek: number
  createdAt: string // ISO string
}

/* ── Progression Log ──────────────────────────── */

export interface SetRecord {
  weight: number
  reps: number
}

export interface ProgressionLog {
  id?: string
  userId: string
  exerciseId: string
  date: string // ISO string
  setsCompleted: SetRecord[]
  rpe?: number
  createdAt: string // ISO string
}

/* ── Physique Phase ───────────────────────────── */

export interface PhysiquePhase {
  id?: string
  userId: string
  phaseType: PhaseType
  startDate: string // ISO string
  targetEndCondition: string
  calorieTarget: number
  proteinTarget: number
  carbTarget: number
  fatTarget: number
  createdAt: string // ISO string
}

/* ── Body Metric Log ──────────────────────────── */

export interface BodyMetricLog {
  id?: string
  userId: string
  date: string // ISO string
  bodyweight: number
  waistCm: number
  bodyFatPct?: number
  progressPhotoUrl?: string
  createdAt: string // ISO string
}

/* ── Nutrition Log ────────────────────────────── */

export interface NutritionLog {
  id?: string
  userId: string
  date: string // ISO string
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  source: NutritionSource
  createdAt: string // ISO string
}

/* ── User Profile (Mifflin-St Jeor inputs) ───── */

export type BiologicalSex = 'male' | 'female'

export interface UserProfile {
  id?: string
  userId: string
  sex: BiologicalSex
  age: number // years
  heightCm: number // centimetres
  createdAt: string // ISO string
}
