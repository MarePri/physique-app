/** ───────────────────────────────────────────────
 *  Physique Nutrition Engine — Unit Tests
 *
 *  Covers:
 *  - Mifflin-St Jeor BMR calculation
 *  - Macro-target calculator (all 3 phases, floors, infeasibility)
 *  - Weekly average computation
 *  - Phase adherence reporting
 *  ─────────────────────────────────────────────── */

import { describe, it, expect } from 'vitest'
import {
  mifflinStJeor,
  maintenanceFromProfile,
  calculateMacroTargets,
  computeWeeklyAverage,
  computePhaseAdherence,
} from './nutrition'
import type { UserProfile, NutritionLog, PhaseType } from './types'

/* ── Helpers ──────────────────────────────────── */

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    userId: 'user-1',
    sex: 'male',
    age: 30,
    heightCm: 180,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function makeNutritionLog(
  date: string,
  overrides: Partial<Omit<NutritionLog, 'id' | 'userId' | 'date' | 'createdAt'>> = {},
): NutritionLog {
  return {
    userId: 'user-1',
    date,
    calories: 2200,
    proteinG: 160,
    carbsG: 250,
    fatG: 70,
    source: 'manual',
    createdAt: date,
    ...overrides,
  }
}

/* ═══════════════════════════════════════════════
 *  MIFFLIN-ST JEOR
 *  ═══════════════════════════════════════════════ */

describe('mifflinStJeor', () => {
  it('computes male BMR correctly (known reference value)', () => {
    // 80kg, 180cm, 30yo male
    // 10×80 + 6.25×180 − 5×30 + 5 = 800 + 1125 − 150 + 5 = 1780
    const bmr = mifflinStJeor('male', 80, 180, 30)
    expect(bmr).toBe(1780)
  })

  it('computes female BMR correctly (known reference value)', () => {
    // 65kg, 165cm, 28yo female
    // 10×65 + 6.25×165 − 5×28 − 161 = 650 + 1031.25 − 140 − 161 = 1380.25
    const bmr = mifflinStJeor('female', 65, 165, 28)
    expect(bmr).toBeCloseTo(1380.25, 0)
  })

  it('returns higher BMR for male vs female with same stats', () => {
    const male = mifflinStJeor('male', 80, 180, 30)
    const female = mifflinStJeor('female', 80, 180, 30)
    expect(male).toBeGreaterThan(female)
    // Difference should be 166 (5 − (−161))
    expect(male - female).toBe(166)
  })

  it('BMR increases with weight', () => {
    const light = mifflinStJeor('male', 70, 180, 30)
    const heavy = mifflinStJeor('male', 90, 180, 30)
    expect(heavy).toBeGreaterThan(light)
    // 10 × 20kg difference = 200 kcal
    expect(heavy - light).toBe(200)
  })

  it('BMR decreases with age', () => {
    const young = mifflinStJeor('male', 80, 180, 25)
    const old = mifflinStJeor('male', 80, 180, 45)
    expect(young).toBeGreaterThan(old)
    // 5 × 20 years = 100 kcal
    expect(young - old).toBe(100)
  })

  it('BMR increases with height', () => {
    const short = mifflinStJeor('male', 80, 170, 30)
    const tall = mifflinStJeor('male', 80, 190, 30)
    expect(tall).toBeGreaterThan(short)
    // 6.25 × 20cm = 125 kcal
    expect(tall - short).toBe(125)
  })
})

/* ═══════════════════════════════════════════════
 *  MAINTENANCE FROM PROFILE
 *  ═══════════════════════════════════════════════ */

describe('maintenanceFromProfile', () => {
  it('applies default ×1.55 multiplier', () => {
    const profile = makeProfile()
    // BMR = 1780, maintenance = 1780 × 1.55 = 2759
    const maintenance = maintenanceFromProfile(profile, 80)
    expect(maintenance).toBe(2759)
  })

  it('applies custom multiplier', () => {
    const profile = makeProfile()
    const sedentary = maintenanceFromProfile(profile, 80, 1.2)
    const active = maintenanceFromProfile(profile, 80, 1.9)
    expect(active).toBeGreaterThan(sedentary)
  })

  it('rounds to nearest integer', () => {
    const profile = makeProfile()
    const maintenance = maintenanceFromProfile(profile, 80)
    expect(Number.isInteger(maintenance)).toBe(true)
  })
})

/* ═══════════════════════════════════════════════
 *  MACRO TARGET CALCULATOR
 *  ═══════════════════════════════════════════════ */

describe('calculateMacroTargets', () => {
  const profile80kgMale = makeProfile()
  // maintenance for 80kg/180cm/30yo male = 2759 kcal

  describe('lean_bulk', () => {
    it('computes correct targets for 80kg male', () => {
      const result = calculateMacroTargets(80, 'lean_bulk', profile80kgMale)

      expect(result.infeasible).toBe(false)
      expect(result.calorieTarget).toBe(3009) // 2759 + 250
      expect(result.proteinTarget).toBe(144)  // 1.8 × 80
      expect(result.fatTarget).toBe(72)       // 0.9 × 80
      // carbs = (3009 − 144×4 − 72×9) / 4 = (3009 − 576 − 648) / 4 = 1785 / 4 = 446
      expect(result.carbTarget).toBe(446)
      expect(result.message.toLowerCase()).toContain('lean bulk')
    })

    it('protein × 4 + carbs × 4 + fat × 9 ≈ calorieTarget', () => {
      const result = calculateMacroTargets(80, 'lean_bulk', profile80kgMale)
      const total =
        result.proteinTarget * 4 +
        result.carbTarget * 4 +
        result.fatTarget * 9
      // Allow ±3 kcal rounding
      expect(Math.abs(total - result.calorieTarget)).toBeLessThanOrEqual(3)
    })
  })

  describe('cut', () => {
    it('computes correct targets for 80kg male', () => {
      const result = calculateMacroTargets(80, 'cut', profile80kgMale)

      expect(result.infeasible).toBe(false)
      expect(result.calorieTarget).toBe(2359) // 2759 − 400
      expect(result.proteinTarget).toBe(176)   // 2.2 × 80
      expect(result.fatTarget).toBe(64)        // 0.8 × 80
      // carbs = (2359 − 176×4 − 64×9) / 4 = (2359 − 704 − 576) / 4 = 1079 / 4 = 270
      expect(result.carbTarget).toBe(270)
      expect(result.message.toLowerCase()).toContain('cut')
    })

    it('protein × 4 + carbs × 4 + fat × 9 ≈ calorieTarget', () => {
      const result = calculateMacroTargets(80, 'cut', profile80kgMale)
      const total =
        result.proteinTarget * 4 +
        result.carbTarget * 4 +
        result.fatTarget * 9
      expect(Math.abs(total - result.calorieTarget)).toBeLessThanOrEqual(3)
    })
  })

  describe('maintenance', () => {
    it('uses maintenance calories with no surplus/deficit', () => {
      const result = calculateMacroTargets(80, 'maintenance', profile80kgMale)

      expect(result.infeasible).toBe(false)
      expect(result.calorieTarget).toBe(2759) // same as maintenance
      expect(result.proteinTarget).toBe(144)   // 1.8 × 80
      expect(result.fatTarget).toBe(72)        // 0.9 × 80
      expect(result.carbTarget).toBe(384)       // (2759 − 576 − 648) / 4 = 1535 / 4 = 383.75 → 384
      expect(result.message.toLowerCase()).toContain('maintenance')
    })
  })

  describe('manual maintenance override', () => {
    it('uses manual maintenance when no profile provided', () => {
      const result = calculateMacroTargets(80, 'cut', null, 2500)

      expect(result.infeasible).toBe(false)
      expect(result.calorieTarget).toBe(2100) // 2500 − 400
      expect(result.proteinTarget).toBe(176)   // 2.2 × 80
      expect(result.fatTarget).toBe(64)        // 0.8 × 80
      expect(result.carbTarget).toBe(205)      // (2100 − 704 − 576) / 4 = 820 / 4 = 205
    })

    it('ignores manual override when profile is provided', () => {
      const result = calculateMacroTargets(80, 'cut', profile80kgMale, 1000)
      // Should use profile-derived maintenance (2759), not manual (1000)
      expect(result.calorieTarget).toBe(2359)
    })
  })

  describe('infeasibility detection', () => {
    it('flags infeasible when calorie target is too low for floors', () => {
      // Cut for a 120kg male with very low maintenance
      // maintenance for a tiny person: 120kg, 155cm, 25yo female
      // BMR = 10×120 + 6.25×155 − 5×25 − 161 = 1200 + 968.75 − 125 − 161 = 1882.75
      // maintenance = 1882.75 × 1.55 = 2918
      // cut = 2918 − 400 = 2518
      // protein = 2.2 × 120 = 264g → 1056 kcal
      // fat = 0.8 × 120 = 96g → 864 kcal
      // floor = 1920 kcal < 2518 → NOT infeasible for this case

      // Use a very low manual maintenance to force infeasibility
      const result = calculateMacroTargets(100, 'cut', null, 800)

      expect(result.infeasible).toBe(true)
      expect(result.carbTarget).toBe(0)
      expect(result.message).toContain('exceeds')
      expect(result.message).toContain('too low')
    })

    it('does NOT flag infeasible when targets are feasible', () => {
      const result = calculateMacroTargets(80, 'lean_bulk', profile80kgMale)
      expect(result.infeasible).toBe(false)
    })

    it('flags infeasible when no profile AND no manual override', () => {
      const result = calculateMacroTargets(80, 'cut')
      expect(result.infeasible).toBe(true)
      expect(result.message).toContain('No user profile')
    })

    it('flags infeasible when manual maintenance is 0', () => {
      const result = calculateMacroTargets(80, 'cut', null, 0)
      expect(result.infeasible).toBe(true)
    })

    it('flags infeasible when manual maintenance is negative', () => {
      const result = calculateMacroTargets(80, 'cut', null, -100)
      expect(result.infeasible).toBe(true)
    })
  })

  describe('floor enforcement', () => {
    it('protein is never reduced below phase g/kg rate', () => {
      // Cut: 2.2g/kg × 80kg = 176g, never reduced
      const result = calculateMacroTargets(80, 'cut', profile80kgMale)
      expect(result.proteinTarget).toBe(176)
    })

    it('fat is never reduced below phase g/kg rate', () => {
      const result = calculateMacroTargets(80, 'cut', profile80kgMale)
      expect(result.fatTarget).toBe(64) // 0.8 × 80
    })

    it('only carbs absorb the remainder', () => {
      // With a tight calorie budget, carbs should be the smallest macro
      const tightResult = calculateMacroTargets(100, 'cut', null, 2000)
      if (!tightResult.infeasible) {
        // Carbs should be less than protein in kcal
        expect(tightResult.carbTarget * 4).toBeLessThanOrEqual(
          tightResult.proteinTarget * 4,
        )
      }
    })
  })

  describe('bodyweight sensitivity', () => {
    it('heavier person gets more calories (same profile type)', () => {
      const light = calculateMacroTargets(60, 'cut', makeProfile())
      const heavy = calculateMacroTargets(100, 'cut', makeProfile())
      expect(heavy.calorieTarget).toBeGreaterThan(light.calorieTarget)
    })

    it('heavier person gets more protein', () => {
      const light = calculateMacroTargets(60, 'cut', makeProfile())
      const heavy = calculateMacroTargets(100, 'cut', makeProfile())
      expect(heavy.proteinTarget).toBeGreaterThan(light.proteinTarget)
    })
  })

  describe('edge cases', () => {
    it('very light person (50kg) with cut phase', () => {
      const result = calculateMacroTargets(50, 'cut', makeProfile())
      expect(result.infeasible).toBe(false)
      expect(result.proteinTarget).toBe(110) // 2.2 × 50
      expect(result.fatTarget).toBe(40)      // 0.8 × 50
    })

    it('very heavy person (150kg) with cut phase', () => {
      // 150kg male, 180cm, 30yo
      // BMR = 1500 + 1125 − 150 + 5 = 2480
      // maintenance = 2480 × 1.55 = 3844
      // cut = 3844 − 400 = 3444
      // protein = 2.2 × 150 = 330g → 1320 kcal
      // fat = 0.8 × 150 = 120g → 1080 kcal
      // floor = 2400 < 3444 → feasible
      const result = calculateMacroTargets(150, 'cut', makeProfile())
      expect(result.infeasible).toBe(false)
      expect(result.proteinTarget).toBe(330)
      expect(result.fatTarget).toBe(120)
    })
  })
})

/* ═══════════════════════════════════════════════
 *  WEEKLY AVERAGES
 *  ═══════════════════════════════════════════════ */

describe('computeWeeklyAverage', () => {
  it('returns zeros when no logs provided', () => {
    const result = computeWeeklyAverage([], new Date('2026-07-15T12:00:00.000Z'))
    expect(result.daysLogged).toBe(0)
    expect(result.avgCalories).toBe(0)
    expect(result.avgProteinG).toBe(0)
  })

  it('computes 7-day average for single log', () => {
    const logs = [makeNutritionLog('2026-07-15T00:00:00.000Z', { calories: 2200 })]
    const result = computeWeeklyAverage(logs, new Date('2026-07-15T12:00:00.000Z'))

    expect(result.daysLogged).toBe(1)
    expect(result.avgCalories).toBe(2200)
    expect(result.weekStartDate).toBe('2026-07-09')
    expect(result.weekEndDate).toBe('2026-07-15')
  })

  it('averages across multiple days in the window', () => {
    const logs = [
      makeNutritionLog('2026-07-13T00:00:00.000Z', { calories: 2000 }),
      makeNutritionLog('2026-07-14T00:00:00.000Z', { calories: 2400 }),
      makeNutritionLog('2026-07-15T00:00:00.000Z', { calories: 2200 }),
    ]
    const result = computeWeeklyAverage(logs, new Date('2026-07-15T12:00:00.000Z'))

    expect(result.daysLogged).toBe(3)
    expect(result.avgCalories).toBe(2200) // (2000 + 2400 + 2200) / 3
  })

  it('sums multiple logs on the same day', () => {
    const logs = [
      makeNutritionLog('2026-07-15T08:00:00.000Z', { calories: 500, proteinG: 30 }),
      makeNutritionLog('2026-07-15T12:00:00.000Z', { calories: 800, proteinG: 40 }),
      makeNutritionLog('2026-07-15T19:00:00.000Z', { calories: 900, proteinG: 50 }),
    ]
    const result = computeWeeklyAverage(logs, new Date('2026-07-15T23:00:00.000Z'))

    expect(result.daysLogged).toBe(1)
    expect(result.avgCalories).toBe(2200) // 500 + 800 + 900
    expect(result.avgProteinG).toBe(120)   // 30 + 40 + 50
  })

  it('skips days without logs (does not count as zeros)', () => {
    const logs = [
      makeNutritionLog('2026-07-10T00:00:00.000Z', { calories: 2000 }),
      // 11, 12, 13, 14 — no logs
      makeNutritionLog('2026-07-15T00:00:00.000Z', { calories: 2400 }),
    ]
    const result = computeWeeklyAverage(logs, new Date('2026-07-15T12:00:00.000Z'))

    expect(result.daysLogged).toBe(2)
    expect(result.avgCalories).toBe(2200) // (2000 + 2400) / 2
  })

  it('ignores logs outside the 7-day window', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', { calories: 1000 }), // outside
      makeNutritionLog('2026-07-14T00:00:00.000Z', { calories: 2000 }),
      makeNutritionLog('2026-07-15T00:00:00.000Z', { calories: 2400 }),
    ]
    const result = computeWeeklyAverage(logs, new Date('2026-07-15T12:00:00.000Z'))

    expect(result.daysLogged).toBe(2)
    expect(result.avgCalories).toBe(2200)
  })

  it('rounds averages to nearest integer', () => {
    const logs = [
      makeNutritionLog('2026-07-14T00:00:00.000Z', { calories: 2001 }),
      makeNutritionLog('2026-07-15T00:00:00.000Z', { calories: 2002 }),
    ]
    const result = computeWeeklyAverage(logs, new Date('2026-07-15T12:00:00.000Z'))

    expect(result.avgCalories).toBe(2002) // (2001 + 2002) / 2 = 2001.5 → rounds
    expect(Number.isInteger(result.avgCalories)).toBe(true)
  })

  it('averages all macros correctly', () => {
    const logs = [
      makeNutritionLog('2026-07-14T00:00:00.000Z', {
        calories: 2000, proteinG: 150, carbsG: 200, fatG: 60,
      }),
      makeNutritionLog('2026-07-15T00:00:00.000Z', {
        calories: 2400, proteinG: 170, carbsG: 300, fatG: 80,
      }),
    ]
    const result = computeWeeklyAverage(logs, new Date('2026-07-15T12:00:00.000Z'))

    expect(result.avgCalories).toBe(2200)
    expect(result.avgProteinG).toBe(160)
    expect(result.avgCarbsG).toBe(250)
    expect(result.avgFatG).toBe(70)
  })

  it('is pure — does not mutate the input array', () => {
    const logs = [
      makeNutritionLog('2026-07-15T00:00:00.000Z', { calories: 2200 }),
    ]
    const originalDate = logs[0]!.date

    computeWeeklyAverage(logs, new Date('2026-07-15T12:00:00.000Z'))
    expect(logs[0]!.date).toBe(originalDate)
  })

  it('handles anchorDate at midnight correctly', () => {
    const logs = [
      makeNutritionLog('2026-07-15T00:00:00.000Z', { calories: 2200 }),
    ]
    const result = computeWeeklyAverage(logs, new Date('2026-07-15T00:00:00.000Z'))
    expect(result.daysLogged).toBe(1)
    expect(result.weekEndDate).toBe('2026-07-15')
  })

  it('handles many logs (14 days — two full weeks, only last 7 count)', () => {
    const logs: ReturnType<typeof makeNutritionLog>[] = []
    for (let i = 0; i < 14; i++) {
      const d = new Date('2026-07-02T00:00:00.000Z')
      d.setUTCDate(d.getUTCDate() + i)
      logs.push(makeNutritionLog(d.toISOString(), { calories: 1000 + i * 100 }))
    }

    const result = computeWeeklyAverage(logs, new Date('2026-07-15T12:00:00.000Z'))

    // Window: Jul 9–15 (indices 7–13 in the array)
    // Calories: 1700, 1800, 1900, 2000, 2100, 2200, 2300
    expect(result.daysLogged).toBe(7)
    expect(result.avgCalories).toBe(2000) // (1700+1800+1900+2000+2100+2200+2300)/7
  })
})

/* ═══════════════════════════════════════════════
 *  PHASE ADHERENCE
 *  ═══════════════════════════════════════════════ */

describe('computePhaseAdherence', () => {
  const targets = {
    calorieTarget: 2400,
    proteinTarget: 180,
    carbTarget: 250,
    fatTarget: 70,
  }

  it('returns zeros when no logs provided', () => {
    const result = computePhaseAdherence([], targets)
    expect(result.totalDaysLogged).toBe(0)
    expect(result.avgCalories).toBe(0)
    expect(result.calorieAdherence).toBe(0)
  })

  it('computes perfect adherence (100%) when averages match targets', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', {
        calories: 2400, proteinG: 180, carbsG: 250, fatG: 70,
      }),
    ]
    const result = computePhaseAdherence(logs, targets)

    expect(result.totalDaysLogged).toBe(1)
    expect(result.calorieAdherence).toBe(100)
    expect(result.proteinAdherence).toBe(100)
    expect(result.carbAdherence).toBe(100)
    expect(result.fatAdherence).toBe(100)
    expect(result.overeating).toBe(false)
    expect(result.undereating).toBe(false)
  })

  it('detects overeating (>110% of calorie target)', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', { calories: 2700 }),
    ]
    const result = computePhaseAdherence(logs, targets)

    expect(result.overeating).toBe(true)
    expect(result.undereating).toBe(false)
  })

  it('detects undereating (<90% of calorie target)', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', { calories: 2000 }),
    ]
    const result = computePhaseAdherence(logs, targets)

    expect(result.undereating).toBe(true)
    expect(result.overeating).toBe(false)
  })

  it('not overeating at exactly 110%', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', { calories: 2640 }), // 110% of 2400
    ]
    const result = computePhaseAdherence(logs, targets)
    expect(result.overeating).toBe(false)
  })

  it('not undereating at exactly 90%', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', { calories: 2160 }), // 90% of 2400
    ]
    const result = computePhaseAdherence(logs, targets)
    expect(result.undereating).toBe(false)
  })

  it('averages across multiple days', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', { calories: 2200 }),
      makeNutritionLog('2026-07-02T00:00:00.000Z', { calories: 2600 }),
    ]
    const result = computePhaseAdherence(logs, targets)

    expect(result.totalDaysLogged).toBe(2)
    expect(result.avgCalories).toBe(2400)
    expect(result.calorieAdherence).toBe(100)
  })

  it('sums multiple logs on the same day', () => {
    const logs = [
      makeNutritionLog('2026-07-01T08:00:00.000Z', { calories: 1000, proteinG: 80 }),
      makeNutritionLog('2026-07-01T19:00:00.000Z', { calories: 1400, proteinG: 100 }),
    ]
    const result = computePhaseAdherence(logs, targets)

    expect(result.totalDaysLogged).toBe(1)
    expect(result.avgCalories).toBe(2400)
    expect(result.avgProteinG).toBe(180)
    expect(result.calorieAdherence).toBe(100)
    expect(result.proteinAdherence).toBe(100)
  })

  it('computes percentage adherence correctly', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', {
        calories: 2000, proteinG: 150, carbsG: 200, fatG: 60,
      }),
    ]
    const result = computePhaseAdherence(logs, targets)

    expect(result.calorieAdherence).toBe(83)  // 2000/2400 × 100 = 83.3 → 83
    expect(result.proteinAdherence).toBe(83)   // 150/180 × 100 = 83.3 → 83
    expect(result.carbAdherence).toBe(80)       // 200/250 × 100 = 80
    expect(result.fatAdherence).toBe(86)        // 60/70 × 100 = 85.7 → 86
  })

  it('handles zero targets gracefully (no division by zero)', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', { calories: 2000 }),
    ]
    const result = computePhaseAdherence(logs, {
      calorieTarget: 0,
      proteinTarget: 0,
      carbTarget: 0,
      fatTarget: 0,
    })

    expect(result.calorieAdherence).toBe(0)
    expect(result.overeating).toBe(false)
    expect(result.undereating).toBe(false)
  })

  it('is pure — does not mutate the input array', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z', { calories: 2000 }),
    ]
    const originalCalories = logs[0]!.calories

    computePhaseAdherence(logs, targets)
    expect(logs[0]!.calories).toBe(originalCalories)
  })

  it('reports correct totalDaysLogged over a full phase', () => {
    const logs = [
      makeNutritionLog('2026-07-01T00:00:00.000Z'),
      makeNutritionLog('2026-07-02T00:00:00.000Z'),
      makeNutritionLog('2026-07-02T12:00:00.000Z'), // same day
      makeNutritionLog('2026-07-03T00:00:00.000Z'),
      // 4, 5 — no logs
      makeNutritionLog('2026-07-06T00:00:00.000Z'),
    ]
    const result = computePhaseAdherence(logs, targets)

    expect(result.totalDaysLogged).toBe(4) // Jul 1, 2, 3, 6
  })
})
