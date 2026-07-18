/** ───────────────────────────────────────────────
 *  Physique Program Engine — Unit Tests
 *
 *  Covers progressive overload detection and
 *  phase completion logic — the two places a bug
 *  would silently mislead the user about progress.
 *  ─────────────────────────────────────────────── */

import { describe, it, expect } from 'vitest'
import {
  detectOverload,
  evaluatePhaseState,
  parseTargetCondition,
  createDefaultPPLProgram,
  validateProgramExercises,
} from './program'
import type { ProgressionLog, PhysiquePhase, BodyMetricLog, SetRecord } from './types'

/* ── Helpers ──────────────────────────────────── */

function makeLog(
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

function sets(...pairs: [number, number][]): SetRecord[] {
  return pairs.map(([weight, reps]) => ({ weight, reps }))
}

function makePhase(
  overrides: Partial<PhysiquePhase> = {},
): PhysiquePhase {
  return {
    userId: 'user-1',
    phaseType: 'cut',
    startDate: '2026-06-01T00:00:00.000Z',
    targetEndCondition: 'waist<=80',
    calorieTarget: 2000,
    proteinTarget: 160,
    carbTarget: 150,
    fatTarget: 70,
    createdAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  }
}

function makeMetric(overrides: Partial<BodyMetricLog> = {}): BodyMetricLog {
  return {
    userId: 'user-1',
    date: '2026-07-15T00:00:00.000Z',
    bodyweight: 80,
    waistCm: 82,
    createdAt: '2026-07-15T00:00:00.000Z',
    ...overrides,
  }
}

/* ═══════════════════════════════════════════════
 *  PROGRESSIVE OVERLOAD DETECTOR
 *  ═══════════════════════════════════════════════ */

describe('detectOverload', () => {
  it('returns not enough data for 0 logs', () => {
    const result = detectOverload([])
    expect(result.isProgressing).toBe(false)
    expect(result.sessionCount).toBe(0)
    expect(result.summary).toContain('Not enough data')
  })

  it('returns not enough data for 1 log', () => {
    const result = detectOverload([
      makeLog('2026-07-01', 'bench-press', sets([80, 8])),
    ])
    expect(result.isProgressing).toBe(false)
    expect(result.sessionCount).toBe(1)
    expect(result.summary).toContain('Not enough data')
  })

  it('detects load increase when peak weight goes up', () => {
    const logs = [
      makeLog('2026-07-01', 'bench-press', sets([80, 8], [80, 7], [75, 8])),
      makeLog('2026-07-08', 'bench-press', sets([85, 8], [85, 7], [80, 8])),
    ]

    const result = detectOverload(logs)
    expect(result.isProgressing).toBe(true)
    expect(result.loadIncreased).toBe(true)
    expect(result.volumeIncreased).toBe(true)
    expect(result.currentPeakWeight).toBe(85)
    expect(result.previousPeakWeight).toBe(80)
    expect(result.summary).toContain('Load up 5kg')
  })

  it('detects volume increase when load stays same but reps go up', () => {
    const logs = [
      makeLog('2026-07-01', 'bench-press', sets([80, 6], [80, 6], [80, 6])),
      makeLog('2026-07-08', 'bench-press', sets([80, 8], [80, 7], [80, 8])),
    ]

    const result = detectOverload(logs)
    expect(result.isProgressing).toBe(true)
    expect(result.loadIncreased).toBe(false)   // peak same
    expect(result.volumeIncreased).toBe(true)   // more reps = more volume
  })

  it('detects plateau when nothing changes', () => {
    const logs = [
      makeLog('2026-07-01', 'bench-press', sets([80, 8], [80, 7], [80, 8])),
      makeLog('2026-07-08', 'bench-press', sets([80, 8], [80, 7], [80, 8])),
    ]

    const result = detectOverload(logs)
    expect(result.isProgressing).toBe(false)
    expect(result.loadIncreased).toBe(false)
    expect(result.volumeIncreased).toBe(false)
    expect(result.summary).toContain('Plateau')
  })

  it('detects deload when peak weight drops', () => {
    const logs = [
      makeLog('2026-07-01', 'bench-press', sets([85, 8], [85, 7])),
      makeLog('2026-07-08', 'bench-press', sets([80, 8], [80, 7])),
    ]

    const result = detectOverload(logs)
    expect(result.isProgressing).toBe(false)
    expect(result.loadIncreased).toBe(false)
    expect(result.summary).toContain('Deload detected')
  })

  it('handles more than 2 sessions (only compares last two)', () => {
    const logs = [
      makeLog('2026-07-01', 'bench-press', sets([70, 8])),
      makeLog('2026-07-08', 'bench-press', sets([75, 8])),
      makeLog('2026-07-15', 'bench-press', sets([80, 8])),
    ]

    const result = detectOverload(logs)
    expect(result.isProgressing).toBe(true)
    expect(result.currentPeakWeight).toBe(80)
    expect(result.previousPeakWeight).toBe(75)
    expect(result.sessionCount).toBe(3)
  })

  it('handles out-of-order dates correctly (sorts chronologically)', () => {
    const logs = [
      makeLog('2026-07-15', 'bench-press', sets([85, 8])),
      makeLog('2026-07-01', 'bench-press', sets([80, 8])),
    ]

    const result = detectOverload(logs)
    expect(result.isProgressing).toBe(true)
    expect(result.currentPeakWeight).toBe(85)
    expect(result.previousPeakWeight).toBe(80)
  })

  it('single set per session works correctly', () => {
    const logs = [
      makeLog('2026-07-01', 'squat', sets([100, 5])),
      makeLog('2026-07-08', 'squat', sets([105, 5])),
    ]

    const result = detectOverload(logs)
    expect(result.isProgressing).toBe(true)
    expect(result.loadIncreased).toBe(true)
    expect(result.currentPeakWeight).toBe(105)
    expect(result.previousPeakWeight).toBe(100)
  })

  it('volume decrease with same peak is not progressing', () => {
    const logs = [
      makeLog('2026-07-01', 'bench-press', sets([80, 10], [80, 10], [80, 10])),
      makeLog('2026-07-08', 'bench-press', sets([80, 8], [80, 8], [80, 8])),
    ]

    const result = detectOverload(logs)
    expect(result.isProgressing).toBe(false)
    expect(result.loadIncreased).toBe(false)
    expect(result.volumeIncreased).toBe(false)
  })

  it('is pure — does not mutate the input array', () => {
    const logs = [
      makeLog('2026-07-15', 'bench-press', sets([85, 8])),
      makeLog('2026-07-01', 'bench-press', sets([80, 8])),
    ]
    const originalFirstDate = logs[0]!.date

    detectOverload(logs)
    expect(logs[0]!.date).toBe(originalFirstDate)
  })
})

/* ═══════════════════════════════════════════════
 *  PHASE STATE LOGIC
 *  ═══════════════════════════════════════════════ */

describe('evaluatePhaseState', () => {
  const phaseStart = '2026-06-01T00:00:00.000Z'
  const now = new Date('2026-07-15T00:00:00.000Z') // 44 days later

  it('returns no-metrics message when metrics array is empty', () => {
    const phase = makePhase({ startDate: phaseStart, targetEndCondition: 'waist<=80' })
    const result = evaluatePhaseState(phase, [], now)

    expect(result.daysElapsed).toBe(44)
    expect(result.targetMet).toBe(false)
    expect(result.latestMetric).toBeNull()
    expect(result.evaluation).toContain('No body metrics logged')
  })

  it('cut phase: target met when waist <= 80', () => {
    const phase = makePhase({
      phaseType: 'cut',
      targetEndCondition: 'waist<=80',
      startDate: phaseStart,
    })
    const metrics = [makeMetric({ waistCm: 79.5, date: '2026-07-15T00:00:00.000Z' })]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(true)
    expect(result.evaluation).toContain('Target met')
    expect(result.evaluation).toContain('79.5')
  })

  it('cut phase: target NOT met when waist > 80', () => {
    const phase = makePhase({
      phaseType: 'cut',
      targetEndCondition: 'waist<=80',
      startDate: phaseStart,
    })
    const metrics = [makeMetric({ waistCm: 84, date: '2026-07-15T00:00:00.000Z' })]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(false)
    expect(result.evaluation).toContain('needs to decrease')
    expect(result.evaluation).toContain('4')
  })

  it('cut phase: almost there when within 2cm', () => {
    const phase = makePhase({
      phaseType: 'cut',
      targetEndCondition: 'waist<=80',
      startDate: phaseStart,
    })
    const metrics = [makeMetric({ waistCm: 81.3, date: '2026-07-15T00:00:00.000Z' })]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(false)
    expect(result.evaluation).toContain('Almost there')
    expect(result.evaluation).toContain('1.3')
  })

  it('lean_bulk: target met when weight >= 85', () => {
    const phase = makePhase({
      phaseType: 'lean_bulk',
      targetEndCondition: 'weight>=85',
      startDate: phaseStart,
    })
    const metrics = [makeMetric({ bodyweight: 85.2, date: '2026-07-15T00:00:00.000Z' })]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(true)
    expect(result.evaluation).toContain('Target met')
  })

  it('lean_bulk: target NOT met when weight < 85', () => {
    const phase = makePhase({
      phaseType: 'lean_bulk',
      targetEndCondition: 'weight>=85',
      startDate: phaseStart,
    })
    const metrics = [makeMetric({ bodyweight: 82, date: '2026-07-15T00:00:00.000Z' })]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(false)
    expect(result.evaluation).toContain('needs to increase')
  })

  it('cut phase: bodyfat target met', () => {
    const phase = makePhase({
      phaseType: 'cut',
      targetEndCondition: 'bodyfat<=15',
      startDate: phaseStart,
    })
    const metrics = [
      makeMetric({ bodyFatPct: 14.5, waistCm: 80, date: '2026-07-15T00:00:00.000Z' }),
    ]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(true)
    expect(result.evaluation).toContain('14.5')
  })

  it('bodyfat target: returns message when bodyFatPct is not logged', () => {
    const phase = makePhase({
      phaseType: 'cut',
      targetEndCondition: 'bodyfat<=15',
      startDate: phaseStart,
    })
    const metrics = [
      makeMetric({ bodyFatPct: undefined, waistCm: 80, date: '2026-07-15T00:00:00.000Z' }),
    ]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(false)
    expect(result.evaluation).toContain('bodyfat data')
  })

  it('uses the most recent metric (first in desc-sorted array)', () => {
    const phase = makePhase({
      phaseType: 'cut',
      targetEndCondition: 'waist<=80',
      startDate: phaseStart,
    })
    const metrics = [
      makeMetric({ waistCm: 79, date: '2026-07-15T00:00:00.000Z' }), // most recent
      makeMetric({ waistCm: 83, date: '2026-07-01T00:00:00.000Z' }), // older
    ]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(true)
    expect(result.latestMetric!.waistCm).toBe(79)
  })

  it('daysElapsed is 0 on the start date', () => {
    const today = new Date('2026-07-15T12:00:00.000Z')
    const phase = makePhase({ startDate: '2026-07-15T00:00:00.000Z' })
    const result = evaluatePhaseState(phase, [], today)

    expect(result.daysElapsed).toBe(0)
  })

  it('handles unparseable target condition gracefully', () => {
    const phase = makePhase({
      targetEndCondition: 'look good naked',
      startDate: phaseStart,
    })
    const metrics = [makeMetric({ waistCm: 79 })]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(false)
    expect(result.evaluation).toContain('Could not parse')
  })

  it('handles condition with unit suffix (waist<=80cm)', () => {
    const phase = makePhase({
      targetEndCondition: 'waist<=80cm',
      startDate: phaseStart,
    })
    const metrics = [makeMetric({ waistCm: 79 })]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(true)
  })

  it('handles condition with percent suffix (bodyfat<=15%)', () => {
    const phase = makePhase({
      targetEndCondition: 'bodyfat<=15%',
      startDate: phaseStart,
    })
    const metrics = [makeMetric({ bodyFatPct: 15 })]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(true) // 15 <= 15
  })

  it('handles condition with kg suffix (weight>=85kg)', () => {
    const phase = makePhase({
      targetEndCondition: 'weight>=85kg',
      startDate: phaseStart,
    })
    const metrics = [makeMetric({ bodyweight: 85 })]
    const result = evaluatePhaseState(phase, metrics, now)

    expect(result.targetMet).toBe(true) // 85 >= 85
  })
})

/* ═══════════════════════════════════════════════
 *  TARGET CONDITION PARSER
 *  ═══════════════════════════════════════════════ */

describe('parseTargetCondition', () => {
  it('parses waist<=80', () => {
    const result = parseTargetCondition('waist<=80')
    expect(result).toEqual({ metric: 'waist', operator: '<=', threshold: 80 })
  })

  it('parses weight>=85kg', () => {
    const result = parseTargetCondition('weight>=85kg')
    expect(result).toEqual({ metric: 'weight', operator: '>=', threshold: 85 })
  })

  it('parses bodyfat<=15%', () => {
    const result = parseTargetCondition('bodyfat<=15%')
    expect(result).toEqual({ metric: 'bodyfat', operator: '<=', threshold: 15 })
  })

  it('parses with spaces', () => {
    const result = parseTargetCondition('waist <= 80')
    expect(result).toEqual({ metric: 'waist', operator: '<=', threshold: 80 })
  })

  it('parses decimal thresholds', () => {
    const result = parseTargetCondition('waist<=78.5')
    expect(result).toEqual({ metric: 'waist', operator: '<=', threshold: 78.5 })
  })

  it('returns null for unrecognised strings', () => {
    expect(parseTargetCondition('look good')).toBeNull()
    expect(parseTargetCondition('')).toBeNull()
    expect(parseTargetCondition('waist==80')).toBeNull()
    expect(parseTargetCondition('bicep<=15')).toBeNull()
  })
})

/* ═══════════════════════════════════════════════
 *  DEFAULT PPL PROGRAM SEED
 *  ═══════════════════════════════════════════════ */

describe('createDefaultPPLProgram', () => {
  it('creates a valid PPL program with 3 days', () => {
    const { program } = createDefaultPPLProgram('user-1')

    expect(program.splitType).toBe('PPL')
    expect(program.days).toHaveLength(3)
    expect(program.days[0]!.name).toBe('Push')
    expect(program.days[1]!.name).toBe('Pull')
    expect(program.days[2]!.name).toBe('Legs')
    expect(program.currentWeek).toBe(1)
  })

  it('every exercise in the seed maps to a real library entry', () => {
    const { missingExercises } = createDefaultPPLProgram('user-1')
    void missingExercises
    expect(createDefaultPPLProgram('user-1').missingExercises).toEqual([])
  })

  it('Push day has exactly 5 exercises', () => {
    const { program } = createDefaultPPLProgram('user-1')
    expect(program.days[0]!.exercises).toHaveLength(5)
  })

  it('Pull day has exactly 5 exercises', () => {
    const { program } = createDefaultPPLProgram('user-1')
    expect(program.days[1]!.exercises).toHaveLength(5)
  })

  it('Legs day has exactly 5 exercises', () => {
    const { program } = createDefaultPPLProgram('user-1')
    expect(program.days[2]!.exercises).toHaveLength(5)
  })

  it('sets the provided userId', () => {
    const { program } = createDefaultPPLProgram('user-42')
    expect(program.userId).toBe('user-42')
  })
})

/* ═══════════════════════════════════════════════
 *  EXERCISE VALIDATION
 *  ═══════════════════════════════════════════════ */

describe('validateProgramExercises', () => {
  it('returns all found for the default PPL', () => {
    const { program } = createDefaultPPLProgram('user-1')
    const { results, missing } = validateProgramExercises(program.days)

    expect(results.every((r) => r.found)).toBe(true)
    expect(missing).toEqual([])
  })

  it('flags exercises that do not exist in the library', () => {
    const fakeDays = [
      {
        name: 'Test',
        exercises: [
          { exerciseId: 'bench-press', sets: 3, repRange: '8' },
          { exerciseId: 'nonexistent-exercise', sets: 3, repRange: '10' },
        ],
      },
    ]

    const { results, missing } = validateProgramExercises(fakeDays)
    expect(results).toHaveLength(2)
    expect(results[0]!.found).toBe(true)
    expect(results[1]!.found).toBe(false)
    expect(missing).toEqual(['nonexistent-exercise'])
  })
})
