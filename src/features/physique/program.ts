/** ───────────────────────────────────────────────
 *  PRIXI V2 — Physique Program Engine
 *
 *  Training program seed, progressive overload
 *  detection, and physique phase state logic.
 *  ─────────────────────────────────────────────── */

import { getMovementById } from '@/features/training/data/movements'
import type {
  TrainingProgram,
  WorkoutDay,
  ExerciseSlot,
  ProgressionLog,
  SetRecord,
  PhysiquePhase,
  BodyMetricLog,
} from './types'

/* ═══════════════════════════════════════════════
 *  DEFAULT PPL PROGRAM SEED
 *  ═══════════════════════════════════════════════ */

const DEFAULT_PPL_DAYS: WorkoutDay[] = [
  {
    name: 'Push',
    exercises: [
      { exerciseId: 'bench-press',      sets: 4, repRange: '6-8',  targetLoad: undefined },
      { exerciseId: 'overhead-press',   sets: 3, repRange: '8-10', targetLoad: undefined },
      { exerciseId: 'incline-db-press', sets: 3, repRange: '10-12', targetLoad: undefined },
      { exerciseId: 'db-lateral-raise', sets: 4, repRange: '12-15', targetLoad: undefined },
      { exerciseId: 'triceps-pushdown', sets: 3, repRange: '10-12', targetLoad: undefined },
    ],
  },
  {
    name: 'Pull',
    exercises: [
      { exerciseId: 'deadlift',     sets: 3, repRange: '5-6',  targetLoad: undefined },
      { exerciseId: 'pull-ups',     sets: 4, repRange: '8-10', targetLoad: undefined },
      { exerciseId: 'barbell-row',  sets: 3, repRange: '8-10', targetLoad: undefined },
      { exerciseId: 'face-pull',    sets: 3, repRange: '15',   targetLoad: undefined },
      { exerciseId: 'barbell-curl', sets: 3, repRange: '10-12', targetLoad: undefined },
    ],
  },
  {
    name: 'Legs',
    exercises: [
      { exerciseId: 'back-squat',         sets: 4, repRange: '6-8',  targetLoad: undefined },
      { exerciseId: 'romanian-deadlift',   sets: 3, repRange: '8-10', targetLoad: undefined },
      { exerciseId: 'leg-press',           sets: 3, repRange: '10-12', targetLoad: undefined },
      { exerciseId: 'leg-curl',            sets: 3, repRange: '12',   targetLoad: undefined },
      { exerciseId: 'calf-raise',          sets: 4, repRange: '15',   targetLoad: undefined },
    ],
  },
]

/**
 * Create the default PPL program for a user.
 * Returns the program object AND a list of any exercises
 * that don't exist in the movement library.
 */
export function createDefaultPPLProgram(
  userId: string,
  startDate: string = new Date().toISOString(),
): { program: Omit<TrainingProgram, 'id' | 'createdAt'>; missingExercises: string[] } {
  const validation = validateProgramExercises(DEFAULT_PPL_DAYS)

  const program: Omit<TrainingProgram, 'id' | 'createdAt'> = {
    userId,
    splitType: 'PPL',
    days: DEFAULT_PPL_DAYS,
    startDate,
    currentWeek: 1,
  }

  return { program, missingExercises: validation.missing }
}

/* ═══════════════════════════════════════════════
 *  EXERCISE VALIDATION
 *  ═══════════════════════════════════════════════ */

export interface ExerciseValidation {
  exerciseId: string
  found: boolean
  matchedName: string | null
}

/**
 * Validate every exercise in a program against the movement library.
 * Returns per-exercise results AND a convenience `missing` list.
 */
export function validateProgramExercises(days: WorkoutDay[]): {
  results: ExerciseValidation[]
  missing: string[]
} {
  const results: ExerciseValidation[] = []
  const missing: string[] = []

  for (const day of days) {
    for (const slot of day.exercises) {
      const template = getMovementById(slot.exerciseId)
      const found = !!template
      results.push({
        exerciseId: slot.exerciseId,
        found,
        matchedName: template?.name ?? null,
      })
      if (!found) {
        missing.push(slot.exerciseId)
      }
    }
  }

  return { results, missing }
}

/**
 * Returns the default PPL day names (for program display / scheduling).
 */
export function getDefaultPPLDayNames(): string[] {
  return DEFAULT_PPL_DAYS.map((d) => d.name)
}

/* ═══════════════════════════════════════════════
 *  PROGRESSIVE OVERLOAD DETECTOR
 *
 *  Compares the two most recent logged sessions
 *  for a given exercise.  "Overload" means at least
 *  one of these improved:
 *    - Peak weight (max single-set load) went up
 *    - Total volume (sum of weight x reps across
 *      all sets) went up
 *
 *  The UI can consume the boolean status OR the
 *  detailed breakdown.
 *  ═══════════════════════════════════════════════ */

export interface OverloadResult {
  /** True if load or volume increased between the two sessions. */
  isProgressing: boolean
  /** True if peak weight increased. */
  loadIncreased: boolean
  /** True if total volume increased. */
  volumeIncreased: boolean
  /** Peak weight of the most recent session. */
  currentPeakWeight: number
  /** Peak weight of the previous session. */
  previousPeakWeight: number
  /** Total volume (weight × reps) of the most recent session. */
  currentVolume: number
  /** Total volume (weight × reps) of the previous session. */
  previousVolume: number
  /** Number of sessions in the log (for UI context). */
  sessionCount: number
  /** Human-readable summary. */
  summary: string
}

/**
 * Analyse progressive overload for a single exercise.
 *
 * @param logs — ProgressionLog entries for ONE exercise, sorted by date descending (most recent first).
 * @returns OverloadResult with boolean flags and numeric deltas.
 */
export function detectOverload(logs: ProgressionLog[]): OverloadResult {
  const empty: OverloadResult = {
    isProgressing: false,
    loadIncreased: false,
    volumeIncreased: false,
    currentPeakWeight: 0,
    previousPeakWeight: 0,
    currentVolume: 0,
    previousVolume: 0,
    sessionCount: logs.length,
    summary: 'Not enough data — log at least 2 sessions to track progress.',
  }

  if (logs.length < 2) return empty

  // Sort by date ascending to get chronological order
  const sorted = [...logs].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  )

  const previous = sorted[sorted.length - 2]!
  const current = sorted[sorted.length - 1]!

  const prevPeak = peakWeight(previous.setsCompleted)
  const currPeak = peakWeight(current.setsCompleted)
  const prevVol = totalVolume(previous.setsCompleted)
  const currVol = totalVolume(current.setsCompleted)

  const loadIncreased = currPeak > prevPeak
  const volumeIncreased = currVol > prevVol
  const isProgressing = loadIncreased || volumeIncreased

  const summary = buildOverloadSummary(
    isProgressing,
    loadIncreased,
    volumeIncreased,
    currPeak,
    prevPeak,
    currVol,
    prevVol,
  )

  return {
    isProgressing,
    loadIncreased,
    volumeIncreased,
    currentPeakWeight: currPeak,
    previousPeakWeight: prevPeak,
    currentVolume: currVol,
    previousVolume: prevVol,
    sessionCount: logs.length,
    summary,
  }
}

function peakWeight(sets: SetRecord[]): number {
  return sets.reduce((max, s) => Math.max(max, s.weight), 0)
}

function totalVolume(sets: SetRecord[]): number {
  return sets.reduce((sum, s) => sum + s.weight * s.reps, 0)
}

function buildOverloadSummary(
  progressing: boolean,
  loadUp: boolean,
  volUp: boolean,
  currPeak: number,
  prevPeak: number,
  currVol: number,
  prevVol: number,
): string {
  if (progressing) {
    const parts: string[] = []
    if (loadUp) {
      const delta = currPeak - prevPeak
      parts.push(`Load up ${delta}kg`)
    }
    if (volUp) {
      const delta = currVol - prevVol
      parts.push(`Volume up ${delta}kg`)
    }
    return `Progressing — ${parts.join(', ')}.`
  }

  // Not progressing — diagnose why
  if (currPeak < prevPeak) {
    return `Deload detected — peak weight dropped from ${prevPeak}kg to ${currPeak}kg.`
  }
  if (currVol < prevVol) {
    return `Volume decreased — total volume dropped from ${prevVol}kg to ${currVol}kg.`
  }

  return 'Plateau — load and volume are unchanged from the previous session.'
}

/* ═══════════════════════════════════════════════
 *  PHASE STATE LOGIC
 *
 *  Given a PhysiquePhase + recent BodyMetricLog
 *  entries, compute:
 *    - Days elapsed since phase start
 *    - Whether the target condition is met
 *    - Contextual recommendation
 *  ═══════════════════════════════════════════════ */

export interface PhaseState {
  /** Days since the phase started. */
  daysElapsed: number
  /** Whether the target end condition has been met. */
  targetMet: boolean
  /** Human-readable explanation of the evaluation. */
  evaluation: string
  /** The most recent body metric snapshot (if available). */
  latestMetric: BodyMetricLog | null
}

/**
 * Evaluate phase state against body metric data.
 *
 * Target condition format (stored in `PhysiquePhase.targetEndCondition`):
 *   - "waist<=80"       — waist at or below 80 cm
 *   - "waist<=80cm"     — same, with unit suffix
 *   - "bodyfat<=15"     — body fat at or below 15%
 *   - "bodyfat<=15%"    — same, with unit suffix
 *   - "weight>=85"      — bodyweight at or above 85 kg
 *   - "weight>=85kg"    — same, with unit suffix
 *   - "weight<=75"      — bodyweight at or below 75 kg
 *   - "weight<=75kg"    — same, with unit suffix
 *
 * @param phase — The physique phase to evaluate.
 * @param metrics — BodyMetricLog entries sorted by date descending (most recent first). Empty array is safe.
 * @param now — Current date (injectable for testing).
 */
export function evaluatePhaseState(
  phase: PhysiquePhase,
  metrics: BodyMetricLog[],
  now: Date = new Date(),
): PhaseState {
  const daysElapsed = Math.floor(
    (now.getTime() - new Date(phase.startDate).getTime()) / (1000 * 60 * 60 * 24),
  )

  const latestMetric = metrics.length > 0 ? metrics[0]! : null

  if (!latestMetric) {
    return {
      daysElapsed,
      targetMet: false,
      evaluation: `Phase started ${daysElapsed} days ago. No body metrics logged yet — log a weigh-in to track progress.`,
      latestMetric: null,
    }
  }

  const parsed = parseTargetCondition(phase.targetEndCondition)

  if (!parsed) {
    return {
      daysElapsed,
      targetMet: false,
      evaluation: `Phase started ${daysElapsed} days ago. Could not parse target condition "${phase.targetEndCondition}".`,
      latestMetric,
    }
  }

  const currentValue = extractMetricValue(parsed.metric, latestMetric)
  if (currentValue === null) {
    return {
      daysElapsed,
      targetMet: false,
      evaluation: `Phase started ${daysElapsed} days ago. Target requires ${parsed.metric} data, but the latest log does not include it.`,
      latestMetric,
    }
  }

  const targetMet = compareMetric(parsed.operator, currentValue, parsed.threshold)

  const evaluation = buildPhaseEvaluation(
    phase.phaseType,
    daysElapsed,
    parsed.metric,
    parsed.operator,
    parsed.threshold,
    currentValue,
    targetMet,
  )

  return { daysElapsed, targetMet, evaluation, latestMetric }
}

/* ── Target condition parser ──────────────────── */

interface ParsedCondition {
  metric: 'waist' | 'bodyfat' | 'weight'
  operator: '<=' | '>='
  threshold: number
}

/**
 * Parse a target condition string like "waist<=80" or "weight>=85kg".
 * Returns null if the string is unrecognised.
 */
export function parseTargetCondition(condition: string): ParsedCondition | null {
  // Strip whitespace and lowercase
  const raw = condition.toLowerCase().trim()

  // Match: metric operator number (optional unit suffix)
  const match = raw.match(/^(waist|bodyfat|weight)\s*(<=|>=)\s*(\d+(?:\.\d+)?)\s*(cm|%|kg)?$/)
  if (!match) return null

  const metric = match[1] as ParsedCondition['metric']
  const operator = match[2] as ParsedCondition['operator']
  const threshold = parseFloat(match[3]!)

  return { metric, operator, threshold }
}

function extractMetricValue(
  metric: ParsedCondition['metric'],
  latest: BodyMetricLog,
): number | null {
  switch (metric) {
    case 'waist':
      return latest.waistCm
    case 'bodyfat':
      return latest.bodyFatPct ?? null
    case 'weight':
      return latest.bodyweight
  }
}

function compareMetric(
  operator: ParsedCondition['operator'],
  current: number,
  threshold: number,
): boolean {
  switch (operator) {
    case '<=':
      return current <= threshold
    case '>=':
      return current >= threshold
  }
}

function buildPhaseEvaluation(
  phaseType: string,
  daysElapsed: number,
  metric: string,
  operator: string,
  threshold: number,
  current: number,
  met: boolean,
): string {
  const metricLabel =
    metric === 'waist' ? 'waist circumference' :
    metric === 'bodyfat' ? 'body fat %' :
    'bodyweight'

  const operatorLabel = operator === '<=' ? 'dropped to or below' : 'reached or exceeded'

  if (met) {
    return `Target met after ${daysElapsed} days — ${metricLabel} is ${current} (target: ${operator} ${threshold}). Consider transitioning to the next phase.`
  }

  const gap = operator === '<=' ? current - threshold : threshold - current
  const direction = operator === '<=' ? 'decrease' : 'increase'

  if (gap <= 2) {
    return `Almost there after ${daysElapsed} days — ${metricLabel} is ${current}, just ${gap.toFixed(1)} away from the ${threshold} target.`
  }

  return `Phase in progress (${daysElapsed} days) — ${metricLabel} is ${current}, needs to ${direction} by ${gap.toFixed(1)} to reach the ${threshold} target.`
}
