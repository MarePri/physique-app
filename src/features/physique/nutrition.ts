/** ───────────────────────────────────────────────
 *  Physique — Nutrition Engine
 *
 *  Pure functions: macro-target calculation via
 *  Mifflin-St Jeor, weekly-average computation,
 *  and phase-adherence reporting.
 *
 *  No Firestore calls — pure logic only.
 *  ─────────────────────────────────────────────── */

import type {
  PhaseType,
  BiologicalSex,
  UserProfile,
  NutritionLog,
} from './types'

/* ═══════════════════════════════════════════════
 *  MAINTENANCE CALORIES (Mifflin-St Jeor)
 * ═══════════════════════════════════════════════
 *
 *  Men:   10 × weight(kg) + 6.25 × height(cm) − 5 × age(y) + 5
 *  Women: 10 × weight(kg) + 6.25 × height(cm) − 5 × age(y) − 161
 *
 *  Activity multiplier is deliberately left OUT here.
 *  The caller applies their own multiplier (typically
 *  ×1.55 for moderate activity) before passing the
 *  result into calculateMacroTargets.
 *  ─────────────────────────────────────────────── */

export function mifflinStJeor(
  sex: BiologicalSex,
  weightKg: number,
  heightCm: number,
  ageYears: number,
): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears
  return sex === 'male' ? base + 5 : base - 161
}

/**
 * Compute maintenance calories from a UserProfile + current bodyweight.
 * Applies a default ×1.55 activity multiplier (moderate exercise 3-5×/week).
 *
 * If no profile is available, the caller should supply a manual override
 * via `calculateMacroTargets`.
 */
export function maintenanceFromProfile(
  profile: UserProfile,
  bodyweightKg: number,
  activityMultiplier = 1.55,
): number {
  const bmr = mifflinStJeor(profile.sex, bodyweightKg, profile.heightCm, profile.age)
  return Math.round(bmr * activityMultiplier)
}

/* ═══════════════════════════════════════════════
 *  MACRO TARGETS
 * ═══════════════════════════════════════════════ */

/** Grams-per-kg floors and rates for each phase. */
const PHASE_MACROS = {
  lean_bulk: { proteinPerKg: 1.8, fatPerKg: 0.9, calorieSurplusDeficit: +250 },
  cut:       { proteinPerKg: 2.2, fatPerKg: 0.8, calorieSurplusDeficit: -400 },
  maintenance: { proteinPerKg: 1.8, fatPerKg: 0.9, calorieSurplusDeficit: 0 },
} as const

/** 4 kcal per gram for protein and carbs; 9 kcal per gram for fat. */
const KCAL_PROTEIN = 4
const KCAL_CARB = 4
const KCAL_FAT = 9

export interface MacroTargets {
  calorieTarget: number
  proteinTarget: number // grams
  carbTarget: number    // grams
  fatTarget: number     // grams
  infeasible: boolean
  /** Human-readable explanation when infeasible, otherwise success message. */
  message: string
}

/**
 * Compute daily macro targets.
 *
 * @param bodyweightKg  — current bodyweight in kilograms
 * @param phaseType     — lean_bulk | cut | maintenance
 * @param profile       — optional UserProfile for Mifflin-St Jeor
 * @param manualMaintenance — manual maintenance calorie override (used when no profile)
 * @param activityMultiplier — multiplier applied to BMR (default 1.55)
 *
 * Rules:
 *  1. If no profile AND no manual override → infeasible
 *  2. Protein = phase rate × bodyweight (floor, never reduced)
 *  3. Fat     = phase rate × bodyweight (floor, never reduced)
 *  4. Carbs   = remainder kcal ÷ 4
 *  5. If protein_kcal + fat_kcal > calorieTarget → infeasible
 *     (flag it, don't silently violate the floors)
 */
export function calculateMacroTargets(
  bodyweightKg: number,
  phaseType: PhaseType,
  profile?: UserProfile | null,
  manualMaintenance?: number,
  activityMultiplier = 1.55,
): MacroTargets {
  /* ── Resolve maintenance calories ────────────── */
  const maintenance = profile
    ? maintenanceFromProfile(profile, bodyweightKg, activityMultiplier)
    : manualMaintenance

  if (maintenance === undefined || maintenance === null || maintenance <= 0) {
    return {
      calorieTarget: 0,
      proteinTarget: 0,
      carbTarget: 0,
      fatTarget: 0,
      infeasible: true,
      message:
        'No user profile or manual calorie override provided — cannot compute targets.',
    }
  }

  const phase = PHASE_MACROS[phaseType]

  /* ── Calorie target ─────────────────────────── */
  const calorieTarget = Math.round(maintenance + phase.calorieSurplusDeficit)

  /* ── Protein & fat (floors — never reduced) ─── */
  const proteinTarget = Math.round(phase.proteinPerKg * bodyweightKg)
  const fatTarget = Math.round(phase.fatPerKg * bodyweightKg)

  const proteinKcal = proteinTarget * KCAL_PROTEIN
  const fatKcal = fatTarget * KCAL_FAT
  const floorKcal = proteinKcal + fatKcal

  /* ── Infeasibility check ─────────────────────── */
  if (floorKcal > calorieTarget) {
    const deficit = floorKcal - calorieTarget
    return {
      calorieTarget,
      proteinTarget,
      carbTarget: 0,
      fatTarget,
      infeasible: true,
      message:
        `Protein (${proteinTarget}g) and fat (${fatTarget}g) alone total ${floorKcal} kcal, ` +
        `which exceeds the ${calorieTarget} kcal target by ${deficit} kcal. ` +
        `Carbs cannot be negative — the calorie target is too low for this bodyweight ` +
        `and phase. Increase the calorie target or reduce bodyweight.`,
    }
  }

  /* ── Carbs absorb the remainder ──────────────── */
  const carbKcal = calorieTarget - floorKcal
  const carbTarget = Math.round(carbKcal / KCAL_CARB)

  const phaseLabel =
    phaseType === 'lean_bulk' ? 'lean bulk' :
    phaseType === 'cut' ? 'cut' : 'maintenance'

  return {
    calorieTarget,
    proteinTarget,
    carbTarget,
    fatTarget,
    infeasible: false,
    message:
      `${phaseLabel.charAt(0).toUpperCase() + phaseLabel.slice(1)} targets: ` +
      `${calorieTarget} kcal — P ${proteinTarget}g / C ${carbTarget}g / F ${fatTarget}g ` +
      `(based on ${bodyweightKg}kg bodyweight, ${maintenance} kcal maintenance).`,
  }
}

/**
 * Convenience: build the macro targets and return them in the shape
 * needed to create a PhysiquePhase (minus the phase-level metadata
 * like startDate, targetEndCondition, etc.).
 *
 * This is the "wiring" between the calculator and the PhysiquePhase entity.
 */
export function buildPhaseTargets(
  bodyweightKg: number,
  phaseType: PhaseType,
  profile?: UserProfile | null,
  manualMaintenance?: number,
  activityMultiplier = 1.55,
): {
  calorieTarget: number
  proteinTarget: number
  carbTarget: number
  fatTarget: number
  infeasible: boolean
  message: string
} {
  return calculateMacroTargets(
    bodyweightKg,
    phaseType,
    profile,
    manualMaintenance,
    activityMultiplier,
  )
}

/* ═══════════════════════════════════════════════
 *  WEEKLY AVERAGES
 * ═══════════════════════════════════════════════ */

export interface DailySnapshot {
  date: string   // YYYY-MM-DD
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
}

export interface WeeklyAverages {
  /** ISO date of the first day of the window (inclusive). */
  weekStartDate: string
  /** ISO date of the last day of the window (inclusive). */
  weekEndDate: string
  /** Number of days in the window that had at least one log entry. */
  daysLogged: number
  /** Average calories across logged days. */
  avgCalories: number
  /** Average protein (g) across logged days. */
  avgProteinG: number
  /** Average carbs (g) across logged days. */
  avgCarbsG: number
  /** Average fat (g) across logged days. */
  avgFatG: number
}

/**
 * Deduplicate multiple logs on the same date by summing them
 * (a user might log breakfast + lunch separately).
 *
 * Input logs are assumed to be for a single user and may
 * contain multiple entries per calendar day.
 */
function aggregateByDay(logs: NutritionLog[]): Map<string, DailySnapshot> {
  const byDay = new Map<string, DailySnapshot>()

  for (const log of logs) {
    const day = log.date.slice(0, 10) // YYYY-MM-DD
    const existing = byDay.get(day)

    if (existing) {
      existing.calories += log.calories
      existing.proteinG += log.proteinG
      existing.carbsG += log.carbsG
      existing.fatG += log.fatG
    } else {
      byDay.set(day, {
        date: day,
        calories: log.calories,
        proteinG: log.proteinG,
        carbsG: log.carbsG,
        fatG: log.fatG,
      })
    }
  }

  return byDay
}

/**
 * Compute the 7-day rolling average ending on `anchorDate`.
 *
 * The window is [anchorDate − 6 days … anchorDate], inclusive.
 * Days without logs are skipped (not counted as zeros).
 * If zero days have logs, all averages are 0.
 */
export function computeWeeklyAverage(
  logs: NutritionLog[],
  anchorDate: Date,
): WeeklyAverages {
  const byDay = aggregateByDay(logs)

  // Normalise anchor to midnight UTC
  const anchor = new Date(anchorDate)
  anchor.setUTCHours(0, 0, 0, 0)

  const endDate = new Date(anchor)
  const startDate = new Date(anchor)
  startDate.setUTCDate(startDate.getUTCDate() - 6)

  const weekStart = startDate.toISOString().slice(0, 10)
  const weekEnd = endDate.toISOString().slice(0, 10)

  let totalCal = 0
  let totalProtein = 0
  let totalCarbs = 0
  let totalFat = 0
  let daysLogged = 0

  // Walk each day in the 7-day window
  const cursor = new Date(startDate)
  while (cursor <= endDate) {
    const dayKey = cursor.toISOString().slice(0, 10)
    const snapshot = byDay.get(dayKey)

    if (snapshot) {
      totalCal += snapshot.calories
      totalProtein += snapshot.proteinG
      totalCarbs += snapshot.carbsG
      totalFat += snapshot.fatG
      daysLogged++
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }

  return {
    weekStartDate: weekStart,
    weekEndDate: weekEnd,
    daysLogged,
    avgCalories:      daysLogged > 0 ? Math.round(totalCal / daysLogged) : 0,
    avgProteinG:      daysLogged > 0 ? Math.round(totalProtein / daysLogged) : 0,
    avgCarbsG:        daysLogged > 0 ? Math.round(totalCarbs / daysLogged) : 0,
    avgFatG:          daysLogged > 0 ? Math.round(totalFat / daysLogged) : 0,
  }
}

/* ═══════════════════════════════════════════════
 *  PHASE ADHERENCE (full-phase average vs targets)
 * ═══════════════════════════════════════════════ */

export interface AdherenceReport {
  /** Average daily calories across all logged days. */
  avgCalories: number
  /** Average daily protein (g). */
  avgProteinG: number
  /** Average daily carbs (g). */
  avgCarbsG: number
  /** Average daily fat (g). */
  avgFatG: number
  /** Number of distinct days with at least one log. */
  totalDaysLogged: number
  /** Calorie adherence: avgCalories / target × 100 (100 = perfect). */
  calorieAdherence: number
  /** Protein adherence: avgProteinG / target × 100. */
  proteinAdherence: number
  /** Carb adherence: avgCarbsG / target × 100. */
  carbAdherence: number
  /** Fat adherence: avgFatG / target × 100. */
  fatAdherence: number
  /** True if the average calorie intake exceeds the target by >10%. */
  overeating: boolean
  /** True if the average calorie intake is below the target by >10%. */
  undereating: boolean
}

export interface PhaseTargets {
  calorieTarget: number
  proteinTarget: number
  carbTarget: number
  fatTarget: number
}

/**
 * Compute adherence across ALL NutritionLog entries in a phase
 * vs the target macros stored on the PhysiquePhase.
 *
 * @param logs    — all NutritionLog entries for the phase period
 * @param targets — the targets from PhysiquePhase
 */
export function computePhaseAdherence(
  logs: NutritionLog[],
  targets: PhaseTargets,
): AdherenceReport {
  const byDay = aggregateByDay(logs)
  const days = Array.from(byDay.values())

  const totalDaysLogged = days.length

  if (totalDaysLogged === 0) {
    return {
      avgCalories: 0,
      avgProteinG: 0,
      avgCarbsG: 0,
      avgFatG: 0,
      totalDaysLogged: 0,
      calorieAdherence: 0,
      proteinAdherence: 0,
      carbAdherence: 0,
      fatAdherence: 0,
      overeating: false,
      undereating: false,
    }
  }

  const sum = days.reduce(
    (acc, d) => ({
      cal: acc.cal + d.calories,
      pro: acc.pro + d.proteinG,
      carb: acc.carb + d.carbsG,
      fat: acc.fat + d.fatG,
    }),
    { cal: 0, pro: 0, carb: 0, fat: 0 },
  )

  const avgCalories = Math.round(sum.cal / totalDaysLogged)
  const avgProteinG = Math.round(sum.pro / totalDaysLogged)
  const avgCarbsG = Math.round(sum.carb / totalDaysLogged)
  const avgFatG = Math.round(sum.fat / totalDaysLogged)

  const pct = (avg: number, target: number) =>
    target > 0 ? Math.round((avg / target) * 100) : 0

  const calorieAdherence = pct(avgCalories, targets.calorieTarget)
  const proteinAdherence = pct(avgProteinG, targets.proteinTarget)
  const carbAdherence = pct(avgCarbsG, targets.carbTarget)
  const fatAdherence = pct(avgFatG, targets.fatTarget)

  const overeating = targets.calorieTarget > 0 && avgCalories > targets.calorieTarget * 1.1
  const undereating = targets.calorieTarget > 0 && avgCalories < targets.calorieTarget * 0.9

  return {
    avgCalories,
    avgProteinG,
    avgCarbsG,
    avgFatG,
    totalDaysLogged,
    calorieAdherence,
    proteinAdherence,
    carbAdherence,
    fatAdherence,
    overeating,
    undereating,
  }
}
