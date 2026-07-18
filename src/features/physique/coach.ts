/** ───────────────────────────────────────────────
 *  Physique AI Coach — Weekly Summary & Suggestion
 *
 *  Reads real ProgressionLog and NutritionLog data
 *  to produce a weekly text summary and one concrete
 *  actionable suggestion.
 *
 *  Pure functions — no Firestore, no LLM calls.
 *  Does NOT modify the training agents.
 *  ─────────────────────────────────────────────── */

import { detectOverload } from './program'
import { computeWeeklyAverage } from './nutrition'
import type {
  ProgressionLog,
  NutritionLog,
} from './types'

/* ═══════════════════════════════════════════════
 *  TYPES
 *  ═══════════════════════════════════════════════ */

export interface TrainingAdherence {
  /** Number of unique days with at least one progression log in the week. */
  daysTrained: number
  /** Expected training days (default 6 for PPL×2). */
  expectedDays: number
  /** Rate as a percentage (0–100). */
  rate: number
}

export interface StalledExercise {
  exerciseId: string
  /** Days since the last logged overload (peak weight increase). */
  daysSinceProgress: number
  /** Peak weight from the most recent session. */
  lastPeakWeight: number
}

export interface NutritionConsistency {
  /** Unique days with at least one nutrition log. */
  daysLogged: number
  /** Always 7 for a weekly window. */
  totalDays: number
  /** Rate as a percentage (0–100). */
  rate: number
}

export interface NutritionAdherenceData {
  avgCalories: number
  targetCalories: number
  avgProteinG: number
  targetProteinG: number
}

export interface WeeklySummary {
  weekStartDate: string
  weekEndDate: string
  training: TrainingAdherence
  stalledExercises: StalledExercise[]
  nutrition: NutritionConsistency
  nutritionAdherence: NutritionAdherenceData
  /** High-level health of the week. */
  overallHealth: 'good' | 'needs-attention' | 'critical'
  /** Human-readable text summary. */
  text: string
}

export interface Suggestion {
  priority: 'high' | 'medium' | 'low'
  category: 'training' | 'nutrition' | 'body' | 'general'
  /** One concrete actionable line — never vague. */
  message: string
}

/* ═══════════════════════════════════════════════
 *  CONSTANTS
 *  ═══════════════════════════════════════════════ */

/** Stall threshold: exercise has not progressed in this many days. */
const STALL_DAYS = 14

/** Minimum logs to consider an exercise "established" for stall detection. */
const MIN_LOGS_FOR_STALL = 2

/** Expected PPL training days per week (PPL×2). */
const DEFAULT_EXPECTED_DAYS = 6

/** Nutrition consistency threshold — below this is "inconsistent". */
const NUTRITION_CONSISTENCY_LOW = 0.6 // < 60% = 4/7 days

/* ═══════════════════════════════════════════════
 *  WEEKLY SUMMARY
 *  ═══════════════════════════════════════════════ */

/**
 * Generate a weekly summary from real logged data.
 *
 * @param progressionLogs — ALL progression logs for the user (not filtered to week; the function filters internally).
 * @param nutritionLogs — ALL nutrition logs for the user.
 * @param targets — Phase macro targets from PhysiquePhase.
 * @param anchorDate — The end date of the week to summarise (defaults to now).
 * @param expectedTrainingDays — Override for expected training days (default 6).
 */
export function generateWeeklySummary(
  progressionLogs: ProgressionLog[],
  nutritionLogs: NutritionLog[],
  targets: {
    calorieTarget: number
    proteinTarget: number
    carbTarget: number
    fatTarget: number
  },
  anchorDate: Date = new Date(),
  expectedTrainingDays: number = DEFAULT_EXPECTED_DAYS,
): WeeklySummary {
  const anchor = new Date(anchorDate)
  anchor.setUTCHours(0, 0, 0, 0)
  const weekEnd = new Date(anchor)
  const weekStart = new Date(anchor)
  weekStart.setUTCDate(weekStart.getUTCDate() - 6)

  const weekStartStr = weekStart.toISOString().slice(0, 10)
  const weekEndStr = weekEnd.toISOString().slice(0, 10)

  /* ── Training adherence ──────────────────── */
  const weekProgressionLogs = progressionLogs.filter((log) => {
    const d = log.date.slice(0, 10)
    return d >= weekStartStr && d <= weekEndStr
  })

  const trainingDays = new Set(
    weekProgressionLogs.map((log) => log.date.slice(0, 10)),
  )
  const daysTrained = trainingDays.size
  const trainingRate = Math.round((daysTrained / expectedTrainingDays) * 100)

  const training: TrainingAdherence = {
    daysTrained,
    expectedDays: expectedTrainingDays,
    rate: trainingRate,
  }

  /* ── Stalled exercises ───────────────────── */
  const stalledExercises = detectStalledExercises(
    progressionLogs,
    weekEnd,
    STALL_DAYS,
    MIN_LOGS_FOR_STALL,
  )

  /* ── Nutrition consistency ───────────────── */
  const weekNutritionLogs = nutritionLogs.filter((log) => {
    const d = log.date.slice(0, 10)
    return d >= weekStartStr && d <= weekEndStr
  })

  const nutritionDays = new Set(
    weekNutritionLogs.map((log) => log.date.slice(0, 10)),
  )
  const daysLogged = nutritionDays.size
  const nutritionRate = Math.round((daysLogged / 7) * 100)

  const nutrition: NutritionConsistency = {
    daysLogged,
    totalDays: 7,
    rate: nutritionRate,
  }

  /* ── Nutrition adherence ─────────────────── */
  const weeklyAvg = computeWeeklyAverage(nutritionLogs, anchorDate)
  const nutritionAdherence: NutritionAdherenceData = {
    avgCalories: weeklyAvg.avgCalories,
    targetCalories: targets.calorieTarget,
    avgProteinG: weeklyAvg.avgProteinG,
    targetProteinG: targets.proteinTarget,
  }

  /* ── Overall health ──────────────────────── */
  const overallHealth = assessOverallHealth(
    training,
    stalledExercises,
    nutrition,
  )

  /* ── Text summary ────────────────────────── */
  const text = buildSummaryText(
    training,
    stalledExercises,
    nutrition,
    nutritionAdherence,
  )

  return {
    weekStartDate: weekStartStr,
    weekEndDate: weekEndStr,
    training,
    stalledExercises,
    nutrition,
    nutritionAdherence,
    overallHealth,
    text,
  }
}

/* ═══════════════════════════════════════════════
 *  STALL DETECTION
 *  ═══════════════════════════════════════════════ */

/**
 * Detect exercises that haven't shown overload in `thresholdDays`.
 *
 * For each unique exercise in the logs, check if:
 * 1. The exercise has at least `minLogs` entries
 * 2. The most recent log is within the analysis window
 * 3. `detectOverload` returns `isProgressing: false` AND `loadIncreased: false`
 * 4. The span from first to last log exceeds `thresholdDays`
 */
function detectStalledExercises(
  logs: ProgressionLog[],
  analysisDate: Date,
  thresholdDays: number,
  minLogs: number,
): StalledExercise[] {
  // Group logs by exercise
  const byExercise = new Map<string, ProgressionLog[]>()
  for (const log of logs) {
    const existing = byExercise.get(log.exerciseId) ?? []
    existing.push(log)
    byExercise.set(log.exerciseId, existing)
  }

  const stalled: StalledExercise[] = []
  const analysisMs = analysisDate.getTime()
  const dayMs = 1000 * 60 * 60 * 24

  for (const [exerciseId, exerciseLogs] of byExercise) {
    if (exerciseLogs.length < minLogs) continue

    // Sort by date ascending
    const sorted = [...exerciseLogs].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    )

    const firstDate = new Date(sorted[0]!.date)
    const lastDate = new Date(sorted[sorted.length - 1]!.date)
    const spanDays = (lastDate.getTime() - firstDate.getTime()) / dayMs

    // Only flag as stalled if the exercise has been tracked long enough
    if (spanDays < thresholdDays) continue

    // Check if the most recent overload shows no progress
    const overload = detectOverload(sorted)
    if (!overload.isProgressing && !overload.loadIncreased) {
      const daysSinceProgress = Math.floor(
        (analysisMs - lastDate.getTime()) / dayMs,
      )
      stalled.push({
        exerciseId,
        daysSinceProgress: Math.max(0, daysSinceProgress),
        lastPeakWeight: overload.currentPeakWeight,
      })
    }
  }

  // Sort by daysSinceProgress descending (most stalled first)
  stalled.sort((a, b) => b.daysSinceProgress - a.daysSinceProgress)

  return stalled
}

/* ═══════════════════════════════════════════════
 *  OVERALL HEALTH ASSESSMENT
 *  ═══════════════════════════════════════════════ */

function assessOverallHealth(
  training: TrainingAdherence,
  stalled: StalledExercise[],
  nutrition: NutritionConsistency,
): 'good' | 'needs-attention' | 'critical' {
  // Critical: nutrition barely logged OR barely trained
  if (nutrition.rate < 30 || training.rate < 30) return 'critical'

  // Needs attention: any significant issue
  if (
    nutrition.rate < 60 ||
    training.rate < 60 ||
    stalled.length >= 2
  ) {
    return 'needs-attention'
  }

  return 'good'
}

/* ═══════════════════════════════════════════════
 *  TEXT SUMMARY BUILDER
 *  ═══════════════════════════════════════════════ */

function buildSummaryText(
  training: TrainingAdherence,
  stalled: StalledExercise[],
  nutrition: NutritionConsistency,
  nutritionAdherence: NutritionAdherenceData,
): string {
  const parts: string[] = []

  // Training
  parts.push(
    `Trained ${training.daysTrained}/${training.expectedDays} days this week (${training.rate}%).`,
  )

  // Stalls
  if (stalled.length === 0) {
    parts.push('No exercises are stalling — progression looks healthy.')
  } else {
    const names = stalled.map((s) => formatExerciseName(s.exerciseId))
    if (names.length === 1) {
      parts.push(
        `${names[0]} has not progressed in ${stalled[0]!.daysSinceProgress} days — may need a load increase or rep scheme change.`,
      )
    } else {
      parts.push(
        `${names.join(', ')} ${names.length === 1 ? 'has' : 'have'} not progressed in ${stalled[0]!.daysSinceProgress}+ days.`,
      )
    }
  }

  // Nutrition consistency
  if (nutrition.rate >= 80) {
    parts.push(
      `Nutrition logging is consistent (${nutrition.daysLogged}/7 days).`,
    )
  } else if (nutrition.rate >= 50) {
    parts.push(
      `Nutrition logging is partial (${nutrition.daysLogged}/7 days) — averages may not reflect true intake.`,
    )
  } else {
    parts.push(
      `Nutrition logging is sparse (${nutrition.daysLogged}/7 days) — averages are unreliable.`,
    )
  }

  // Calorie adherence
  if (nutritionAdherence.targetCalories > 0) {
    const calPct = Math.round(
      (nutritionAdherence.avgCalories / nutritionAdherence.targetCalories) * 100,
    )
    if (calPct >= 90 && calPct <= 110) {
      parts.push(`Calorie intake is on target (${calPct}% of goal).`)
    } else if (calPct > 110) {
      parts.push(
        `Calorie intake is ${calPct - 100}% above target — consider reducing portions.`,
      )
    } else if (calPct < 90 && nutritionAdherence.avgCalories > 0) {
      parts.push(
        `Calorie intake is ${100 - calPct}% below target — may be undereating.`,
      )
    }
  }

  return parts.join(' ')
}

/* ═══════════════════════════════════════════════
 *  WEEKLY SUGGESTION
 *  ═══════════════════════════════════════════════ */

/**
 * Generate one concrete actionable suggestion from the weekly summary.
 *
 * Priority rules:
 * 1. Nutrition consistency < 60% → HIGH (can't trust any data without logging)
 * 2. Stalled exercises ≥ 2 → MEDIUM (progression blocked)
 * 3. Training adherence < 60% → MEDIUM (not showing up enough)
 * 4. Calorie over/under by > 15% → MEDIUM
 * 5. All good → LOW (positive reinforcement with a specific number)
 */
export function generateWeeklySuggestion(summary: WeeklySummary): Suggestion {
  /* ── HIGH: Nutrition not logged enough ────── */
  if (summary.nutrition.rate < NUTRITION_CONSISTENCY_LOW * 100) {
    return {
      priority: 'high',
      category: 'nutrition',
      message: buildNutritionConsistencySuggestion(summary.nutrition),
    }
  }

  /* ── MEDIUM: Multiple stalled exercises ───── */
  if (summary.stalledExercises.length >= 2) {
    return {
      priority: 'medium',
      category: 'training',
      message: buildStallSuggestion(summary.stalledExercises),
    }
  }

  /* ── MEDIUM: Training adherence too low ───── */
  if (summary.training.rate < 60) {
    return {
      priority: 'medium',
      category: 'training',
      message: buildTrainingAdherenceSuggestion(summary.training),
    }
  }

  /* ── MEDIUM: Single stalled exercise ──────── */
  if (summary.stalledExercises.length === 1) {
    return {
      priority: 'medium',
      category: 'training',
      message: buildSingleStallSuggestion(summary.stalledExercises[0]!),
    }
  }

  /* ── MEDIUM: Calorie deviation ────────────── */
  const calDeviation = computeCalorieDeviation(summary.nutritionAdherence)
  if (Math.abs(calDeviation) > 15 && summary.nutritionAdherence.avgCalories > 0) {
    return {
      priority: 'medium',
      category: 'nutrition',
      message: buildCalorieDeviationSuggestion(calDeviation, summary.nutritionAdherence),
    }
  }

  /* ── LOW: Everything looks good ───────────── */
  return {
    priority: 'low',
    category: 'general',
    message: buildPositiveSuggestion(summary),
  }
}

/* ── Suggestion builders ────────────────────── */

function buildNutritionConsistencySuggestion(nutrition: NutritionConsistency): string {
  const missing = nutrition.totalDays - nutrition.daysLogged
  if (missing <= 2) {
    return `Log nutrition for ${missing} more day${missing > 1 ? 's' : ''} this week — you logged ${nutrition.daysLogged}/7 and the averages are not reliable enough to guide decisions.`
  }
  return `Only ${nutrition.daysLogged}/7 days logged — commit to logging every meal for at least 5 days so the calorie and protein averages actually reflect your intake.`
}

function buildStallSuggestion(stalled: StalledExercise[]): string {
  const first = stalled[0]!
  const second = stalled[1]!
  const firstName = formatExerciseName(first.exerciseId)
  const secondName = formatExerciseName(second.exerciseId)

  return `${firstName} and ${secondName} are both stalled for ${first.daysSinceProgress}+ days — try adding 2.5kg to ${firstName} next session and switching ${secondName} to a pause variant at the same weight.`
}

function buildSingleStallSuggestion(stalled: StalledExercise): string {
  const name = formatExerciseName(stalled.exerciseId)
  return `${name} has not progressed in ${stalled.daysSinceProgress} days — increase the load by 2.5kg next session or add one extra set to push past the plateau.`
}

function buildTrainingAdherenceSuggestion(training: TrainingAdherence): string {
  const missing = training.expectedDays - training.daysTrained
  return `You trained ${training.daysTrained}/${training.expectedDays} days — add ${missing} more session${missing > 1 ? 's' : ''} this week (e.g. an extra PPL round) to keep volume consistent.`
}

function buildCalorieDeviationSuggestion(
  deviation: number,
  adherence: NutritionAdherenceData,
): string {
  if (deviation > 0) {
    const excess = adherence.avgCalories - adherence.targetCalories
    return `Averaging ${adherence.avgCalories} kcal — that is ${Math.round(excess)} kcal over your ${adherence.targetCalories} target. Reduce portions by roughly 10% or cut one liquid calorie source.`
  }
  const deficit = adherence.targetCalories - adherence.avgCalories
  return `Averaging only ${adherence.avgCalories} kcal — that is ${Math.round(deficit)} kcal under your ${adherence.targetCalories} target. Add a calorie-dense snack (nuts, oats, olive oil) to close the gap.`
}

function buildPositiveSuggestion(summary: WeeklySummary): string {
  // Always give a specific number, never vague encouragement
  const parts: string[] = []

  if (summary.training.rate >= 80) {
    parts.push(`${summary.training.daysTrained}/${summary.training.expectedDays} sessions completed`)
  }
  if (summary.nutrition.rate >= 80) {
    parts.push(`${summary.nutrition.daysLogged}/7 days logged`)
  }
  if (summary.nutritionAdherence.targetCalories > 0) {
    const calPct = Math.round(
      (summary.nutritionAdherence.avgCalories / summary.nutritionAdherence.targetCalories) * 100,
    )
    parts.push(`calories at ${calPct}% of target`)
  }

  const detail = parts.length > 0 ? ` — ${parts.join(', ')}.` : '.'
  return `Strong week${detail} Keep this pace and reassess after 2 more weeks.`
}

/* ═══════════════════════════════════════════════
 *  HELPERS
 *  ═══════════════════════════════════════════════ */

function formatExerciseName(id: string): string {
  return id
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function computeCalorieDeviation(adherence: NutritionAdherenceData): number {
  if (adherence.targetCalories <= 0 || adherence.avgCalories <= 0) return 0
  return (
    ((adherence.avgCalories - adherence.targetCalories) /
      adherence.targetCalories) *
    100
  )
}
