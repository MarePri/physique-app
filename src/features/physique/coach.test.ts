/** ───────────────────────────────────────────────
 *  Physique AI Coach — Unit Tests
 *
 *  Covers weekly summary generation, stall detection,
 *  suggestion prioritisation, and edge cases.
 *  ─────────────────────────────────────────────── */

import { describe, it, expect } from 'vitest'
import { generateWeeklySummary, generateWeeklySuggestion } from './coach'
import type {
  ProgressionLog,
  NutritionLog,
  SetRecord,
} from './types'

/* ── Helpers ──────────────────────────────────── */

function makeProgressionLog(
  date: string,
  exerciseId: string,
  sets: SetRecord[],
): ProgressionLog {
  return {
    userId: 'user-1',
    exerciseId,
    date,
    setsCompleted: sets,
    createdAt: date,
  }
}

function makeNutritionLog(
  date: string,
  overrides: Partial<Omit<NutritionLog, 'id' | 'userId' | 'date' | 'createdAt'>> = {},
): NutritionLog {
  return {
    userId: 'user-1',
    date,
    calories: 2400,
    proteinG: 180,
    carbsG: 250,
    fatG: 70,
    source: 'manual',
    createdAt: date,
    ...overrides,
  }
}

function sets(...pairs: [number, number][]): SetRecord[] {
  return pairs.map(([weight, reps]) => ({ weight, reps }))
}

const TARGETS = {
  calorieTarget: 2400,
  proteinTarget: 180,
  carbTarget: 250,
  fatTarget: 70,
}

/* ═══════════════════════════════════════════════
 *  WEEKLY SUMMARY
 *  ═══════════════════════════════════════════════ */

describe('generateWeeklySummary', () => {
  const anchor = new Date('2026-07-15T12:00:00.000Z') // Tuesday

  it('returns empty/zero state when no logs provided', () => {
    const summary = generateWeeklySummary([], [], TARGETS, anchor)

    expect(summary.training.daysTrained).toBe(0)
    expect(summary.training.rate).toBe(0)
    expect(summary.stalledExercises).toEqual([])
    expect(summary.nutrition.daysLogged).toBe(0)
    expect(summary.overallHealth).toBe('critical')
  })

  it('counts training days correctly (multiple logs on same day = 1 day)', () => {
    const logs = [
      makeProgressionLog('2026-07-14T10:00:00.000Z', 'bench-press', sets([80, 8])),
      makeProgressionLog('2026-07-14T11:00:00.000Z', 'squat', sets([100, 5])),
      makeProgressionLog('2026-07-15T10:00:00.000Z', 'deadlift', sets([120, 5])),
    ]

    const summary = generateWeeklySummary(logs, [], TARGETS, anchor)
    expect(summary.training.daysTrained).toBe(2) // Jul 14 + Jul 15
  })

  it('training rate uses expected days from parameter', () => {
    const logs = [
      makeProgressionLog('2026-07-14T10:00:00.000Z', 'bench-press', sets([80, 8])),
    ]

    const summary = generateWeeklySummary(logs, [], TARGETS, anchor, 3)
    expect(summary.training.expectedDays).toBe(3)
    expect(summary.training.rate).toBe(33) // 1/3 ≈ 33%
  })

  it('nutrition consistency counts unique days', () => {
    const logs = [
      makeNutritionLog('2026-07-10T08:00:00.000Z'),
      makeNutritionLog('2026-07-10T19:00:00.000Z'), // same day
      makeNutritionLog('2026-07-12T12:00:00.000Z'),
      makeNutritionLog('2026-07-14T12:00:00.000Z'),
    ]

    const summary = generateWeeklySummary([], logs, TARGETS, anchor)
    expect(summary.nutrition.daysLogged).toBe(3)
    expect(summary.nutrition.rate).toBe(43) // 3/7 ≈ 43%
  })

  it('detects stalled exercises spanning 14+ days with no progress', () => {
    // bench-press: 21 days of logs, all at 80kg (no overload)
    const logs: ProgressionLog[] = []
    for (let i = 21; i >= 0; i -= 3) {
      const d = new Date('2026-07-15T00:00:00.000Z')
      d.setUTCDate(d.getUTCDate() - i)
      logs.push(
        makeProgressionLog(d.toISOString(), 'bench-press', sets([80, 8])),
      )
    }

    const summary = generateWeeklySummary(logs, [], TARGETS, anchor)
    const benchStall = summary.stalledExercises.find(
      (s) => s.exerciseId === 'bench-press',
    )
    expect(benchStall).toBeDefined()
    expect(benchStall!.lastPeakWeight).toBe(80)
  })

  it('does NOT flag exercise as stalled if progressing', () => {
    // bench-press: weight going up each session
    const logs: ProgressionLog[] = []
    for (let i = 21; i >= 0; i -= 7) {
      const d = new Date('2026-07-15T00:00:00.000Z')
      const weight = 80 + Math.floor((21 - i) / 7) * 5
      d.setUTCDate(d.getUTCDate() - i)
      logs.push(
        makeProgressionLog(d.toISOString(), 'bench-press', sets([weight, 8])),
      )
    }

    const summary = generateWeeklySummary(logs, [], TARGETS, anchor)
    const benchStall = summary.stalledExercises.find(
      (s) => s.exerciseId === 'bench-press',
    )
    expect(benchStall).toBeUndefined()
  })

  it('overallHealth is good when everything looks fine', () => {
    const trainingLogs: ProgressionLog[] = []
    // 6 training days with progressing exercises
    for (let i = 0; i < 6; i++) {
      const d = new Date('2026-07-10T00:00:00.000Z')
      d.setUTCDate(d.getUTCDate() + i)
      trainingLogs.push(
        makeProgressionLog(d.toISOString(), 'bench-press', sets([80 + i, 8])),
      )
    }

    const nutritionLogs: NutritionLog[] = []
    for (let i = 0; i < 7; i++) {
      const d = new Date('2026-07-09T00:00:00.000Z')
      d.setUTCDate(d.getUTCDate() + i)
      nutritionLogs.push(makeNutritionLog(d.toISOString()))
    }

    const summary = generateWeeklySummary(
      trainingLogs,
      nutritionLogs,
      TARGETS,
      anchor,
    )
    expect(summary.overallHealth).toBe('good')
  })

  it('text summary includes training, stall, and nutrition info', () => {
    const summary = generateWeeklySummary([], [], TARGETS, anchor)

    expect(summary.text).toContain('Trained 0/')
    expect(summary.text).toContain('No exercises are stalling')
    expect(summary.text).toContain('sparse')
  })

  it('is pure — does not mutate input arrays', () => {
    const logs = [
      makeProgressionLog('2026-07-14T10:00:00.000Z', 'bench-press', sets([80, 8])),
    ]
    const originalDate = logs[0]!.date

    generateWeeklySummary(logs, [], TARGETS, anchor)
    expect(logs[0]!.date).toBe(originalDate)
  })
})

/* ═══════════════════════════════════════════════
 *  WEEKLY SUGGESTION
 *  ═══════════════════════════════════════════════ */

describe('generateWeeklySuggestion', () => {
  it('HIGH priority when nutrition logging is sparse', () => {
    const summary = generateWeeklySummary([], [], TARGETS, new Date('2026-07-15T12:00:00.000Z'))
    // 0/7 days logged = critical

    const suggestion = generateWeeklySuggestion(summary)
    expect(suggestion.priority).toBe('high')
    expect(suggestion.category).toBe('nutrition')
    expect(suggestion.message).toContain('0/7')
    expect(suggestion.message.toLowerCase()).toContain('log')
  })

  it('MEDIUM priority when multiple exercises stalled', () => {
    // Create a summary with 2 stalled exercises
    const summary = generateWeeklySummary([], [], TARGETS, new Date('2026-07-15T12:00:00.000Z'))
    // Override with stalled data
    summary.stalledExercises = [
      { exerciseId: 'bench-press', daysSinceProgress: 21, lastPeakWeight: 80 },
      { exerciseId: 'squat', daysSinceProgress: 18, lastPeakWeight: 100 },
    ]
    summary.nutrition = { daysLogged: 6, totalDays: 7, rate: 86 } // consistent
    summary.training = { daysTrained: 5, expectedDays: 6, rate: 83 }

    const suggestion = generateWeeklySuggestion(summary)
    expect(suggestion.priority).toBe('medium')
    expect(suggestion.category).toBe('training')
    expect(suggestion.message).toContain('Bench Press')
    expect(suggestion.message).toContain('Squat')
  })

  it('MEDIUM priority when training adherence is low', () => {
    const summary = generateWeeklySummary([], [], TARGETS, new Date('2026-07-15T12:00:00.000Z'))
    summary.training = { daysTrained: 2, expectedDays: 6, rate: 33 }
    summary.nutrition = { daysLogged: 6, totalDays: 7, rate: 86 }
    summary.stalledExercises = []

    const suggestion = generateWeeklySuggestion(summary)
    expect(suggestion.priority).toBe('medium')
    expect(suggestion.category).toBe('training')
    expect(suggestion.message).toContain('2/6')
    expect(suggestion.message).toContain('4 more')
  })

  it('MEDIUM priority when single exercise stalled', () => {
    const summary = generateWeeklySummary([], [], TARGETS, new Date('2026-07-15T12:00:00.000Z'))
    summary.stalledExercises = [
      { exerciseId: 'deadlift', daysSinceProgress: 21, lastPeakWeight: 140 },
    ]
    summary.nutrition = { daysLogged: 6, totalDays: 7, rate: 86 }
    summary.training = { daysTrained: 5, expectedDays: 6, rate: 83 }

    const suggestion = generateWeeklySuggestion(summary)
    expect(suggestion.priority).toBe('medium')
    expect(suggestion.category).toBe('training')
    expect(suggestion.message).toContain('Deadlift')
    expect(suggestion.message).toContain('21')
  })

  it('MEDIUM priority when calorie deviation > 15%', () => {
    const summary = generateWeeklySummary([], [], TARGETS, new Date('2026-07-15T12:00:00.000Z'))
    summary.nutritionAdherence = {
      avgCalories: 3000,
      targetCalories: 2400,
      avgProteinG: 180,
      targetProteinG: 180,
    }
    summary.nutrition = { daysLogged: 7, totalDays: 7, rate: 100 }
    summary.training = { daysTrained: 6, expectedDays: 6, rate: 100 }
    summary.stalledExercises = []

    const suggestion = generateWeeklySuggestion(summary)
    expect(suggestion.priority).toBe('medium')
    expect(suggestion.category).toBe('nutrition')
    expect(suggestion.message).toContain('3000')
    expect(suggestion.message).toContain('2400')
    expect(suggestion.message).toContain('over')
  })

  it('LOW priority with specific positive reinforcement when all good', () => {
    const summary = generateWeeklySummary([], [], TARGETS, new Date('2026-07-15T12:00:00.000Z'))
    summary.training = { daysTrained: 6, expectedDays: 6, rate: 100 }
    summary.nutrition = { daysLogged: 7, totalDays: 7, rate: 100 }
    summary.stalledExercises = []
    summary.nutritionAdherence = {
      avgCalories: 2400,
      targetCalories: 2400,
      avgProteinG: 180,
      targetProteinG: 180,
    }

    const suggestion = generateWeeklySuggestion(summary)
    expect(suggestion.priority).toBe('low')
    expect(suggestion.category).toBe('general')
    expect(suggestion.message).toContain('6/6')
    expect(suggestion.message).toContain('7/7')
    expect(suggestion.message).toContain('100%')
    expect(suggestion.message).not.toContain('Great') // no vague praise
    expect(suggestion.message).not.toContain('Amazing')
  })

  it('suggestion message is never vague — always contains specific numbers', () => {
    const summary = generateWeeklySummary([], [], TARGETS, new Date('2026-07-15T12:00:00.000Z'))
    const suggestion = generateWeeklySuggestion(summary)

    // Should contain at least one number
    expect(suggestion.message).toMatch(/\d/)
  })
})

/* ═══════════════════════════════════════════════
 *  PRIORITY ORDERING
 *  ═══════════════════════════════════════════════ */

describe('suggestion priority ordering', () => {
  it('nutrition consistency takes precedence over stalls', () => {
    const summary = generateWeeklySummary([], [], TARGETS, new Date('2026-07-15T12:00:00.000Z'))
    summary.nutrition = { daysLogged: 1, totalDays: 7, rate: 14 } // sparse
    summary.stalledExercises = [
      { exerciseId: 'bench-press', daysSinceProgress: 21, lastPeakWeight: 80 },
    ]

    const suggestion = generateWeeklySuggestion(summary)
    expect(suggestion.priority).toBe('high')
    expect(suggestion.category).toBe('nutrition')
  })

  it('multiple stalls take precedence over single stall', () => {
    const summary = generateWeeklySummary([], [], TARGETS, new Date('2026-07-15T12:00:00.000Z'))
    summary.nutrition = { daysLogged: 6, totalDays: 7, rate: 86 }
    summary.training = { daysTrained: 5, expectedDays: 6, rate: 83 }
    summary.stalledExercises = [
      { exerciseId: 'bench-press', daysSinceProgress: 21, lastPeakWeight: 80 },
      { exerciseId: 'squat', daysSinceProgress: 18, lastPeakWeight: 100 },
    ]

    const suggestion = generateWeeklySuggestion(summary)
    expect(suggestion.priority).toBe('medium')
    expect(suggestion.message).toContain('Bench Press')
    expect(suggestion.message).toContain('Squat')
  })
})
