/** ───────────────────────────────────────────────
 *  PRIXI V2 — Physique Firestore Service
 *
 *  CRUD for training programs, progression logs,
 *  physique phases, body metrics, and nutrition.
 *  Follows the same conventions as trainingService.
 *
 *  When Firebase is not configured (no .env), every
 *  function returns a safe empty value so the UI
 *  renders without crashing.
 *  ─────────────────────────────────────────────── */

import {
  collection,
  addDoc,
  getDocs,
  doc as fsDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import type {
  TrainingProgram,
  ProgressionLog,
  PhysiquePhase,
  BodyMetricLog,
  NutritionLog,
  UserProfile,
} from '../types'

/* ═══════════════════════════════════════════════
 *  COLLECTION CONSTANTS
 * ═══════════════════════════════════════════════ */

const PROGRAMS = 'training_programs'
const PROGRESSION = 'progression_logs'
const PHASES = 'physique_phases'
const BODY_METRICS = 'body_metrics'
const NUTRITION = 'nutrition_logs'
const USER_PROFILES = 'user_profiles'

/* ═══════════════════════════════════════════════
 *  TRAINING PROGRAMS
 * ═══════════════════════════════════════════════ */

/** Create a new training program. */
export async function saveProgram(
  userId: string,
  program: Omit<TrainingProgram, 'id' | 'userId' | 'createdAt'>,
): Promise<string> {
  if (!db) return 'demo-id'
  const doc = {
    ...program,
    userId,
    startDate: Timestamp.fromDate(new Date(program.startDate)),
    createdAt: Timestamp.now(),
  }

  const ref = await addDoc(collection(db, PROGRAMS), doc)
  return ref.id
}

/** Update an existing program (e.g. advance currentWeek). */
export async function updateProgram(
  programId: string,
  updates: Partial<Omit<TrainingProgram, 'id' | 'userId' | 'createdAt'>>,
): Promise<void> {
  if (!db) return
  const ref = fsDoc(db, PROGRAMS, programId)
  const data: Record<string, unknown> = { ...updates }

  if (updates.startDate) {
    data.startDate = Timestamp.fromDate(new Date(updates.startDate))
  }

  await updateDoc(ref, data)
}

/** Fetch the active program for a user (most recently created). */
export async function fetchActiveProgram(
  userId: string,
): Promise<TrainingProgram | null> {
  if (!db) return null
  const q = query(
    collection(db, PROGRAMS),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(1),
  )

  const snap = await getDocs(q)
  if (snap.empty) return null

  return mapProgram(snap.docs[0]!)
}

/** Fetch all programs for a user. */
export async function fetchPrograms(
  userId: string,
  max = 20,
): Promise<TrainingProgram[]> {
  if (!db) return []
  const q = query(
    collection(db, PROGRAMS),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(max),
  )

  const snap = await getDocs(q)
  return snap.docs.map(mapProgram)
}

/* ═══════════════════════════════════════════════
 *  PROGRESSION LOGS
 * ═══════════════════════════════════════════════ */

/** Log a completed exercise session. */
export async function saveProgressionLog(
  userId: string,
  log: Omit<ProgressionLog, 'id' | 'userId' | 'createdAt'>,
): Promise<string> {
  if (!db) return 'demo-id'
  const doc = {
    ...log,
    userId,
    date: Timestamp.fromDate(new Date(log.date)),
    createdAt: Timestamp.now(),
  }

  const ref = await addDoc(collection(db, PROGRESSION), doc)
  return ref.id
}

/** Fetch progression logs for a specific exercise. */
export async function fetchProgressionForExercise(
  userId: string,
  exerciseId: string,
  max = 50,
): Promise<ProgressionLog[]> {
  if (!db) return []
  const q = query(
    collection(db, PROGRESSION),
    where('userId', '==', userId),
    where('exerciseId', '==', exerciseId),
    orderBy('date', 'desc'),
    limit(max),
  )

  const snap = await getDocs(q)
  return snap.docs.map(mapProgression)
}

/** Fetch all progression logs for a user. */
export async function fetchProgressionHistory(
  userId: string,
  max = 100,
): Promise<ProgressionLog[]> {
  if (!db) return []
  const q = query(
    collection(db, PROGRESSION),
    where('userId', '==', userId),
    orderBy('date', 'desc'),
    limit(max),
  )

  const snap = await getDocs(q)
  return snap.docs.map(mapProgression)
}

/* ═══════════════════════════════════════════════
 *  PHYSIQUE PHASES
 * ═══════════════════════════════════════════════ */

/** Create a new physique phase. */
export async function savePhase(
  userId: string,
  phase: Omit<PhysiquePhase, 'id' | 'userId' | 'createdAt'>,
): Promise<string> {
  if (!db) return 'demo-id'
  const doc = {
    ...phase,
    userId,
    startDate: Timestamp.fromDate(new Date(phase.startDate)),
    createdAt: Timestamp.now(),
  }

  const ref = await addDoc(collection(db, PHASES), doc)
  return ref.id
}

/** Update a physique phase (e.g. mark as ended). */
export async function updatePhase(
  phaseId: string,
  updates: Partial<Omit<PhysiquePhase, 'id' | 'userId' | 'createdAt'>>,
): Promise<void> {
  if (!db) return
  const ref = fsDoc(db, PHASES, phaseId)
  const data: Record<string, unknown> = { ...updates }

  if (updates.startDate) {
    data.startDate = Timestamp.fromDate(new Date(updates.startDate))
  }

  await updateDoc(ref, data)
}

/** Fetch the active (most recent) physique phase. */
export async function fetchActivePhase(
  userId: string,
): Promise<PhysiquePhase | null> {
  if (!db) return null
  const q = query(
    collection(db, PHASES),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(1),
  )

  const snap = await getDocs(q)
  if (snap.empty) return null

  return mapPhase(snap.docs[0]!)
}

/** Fetch all physique phases for a user. */
export async function fetchPhases(
  userId: string,
  max = 10,
): Promise<PhysiquePhase[]> {
  if (!db) return []
  const q = query(
    collection(db, PHASES),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(max),
  )

  const snap = await getDocs(q)
  return snap.docs.map(mapPhase)
}

/* ═══════════════════════════════════════════════
 *  BODY METRICS
 * ═══════════════════════════════════════════════ */

/** Log a body metric entry. */
export async function saveBodyMetric(
  userId: string,
  metric: Omit<BodyMetricLog, 'id' | 'userId' | 'createdAt'>,
): Promise<string> {
  if (!db) return 'demo-id'
  const doc = {
    ...metric,
    userId,
    date: Timestamp.fromDate(new Date(metric.date)),
    createdAt: Timestamp.now(),
  }

  const ref = await addDoc(collection(db, BODY_METRICS), doc)
  return ref.id
}

/** Fetch body metrics (most recent first). */
export async function fetchBodyMetrics(
  userId: string,
  max = 100,
): Promise<BodyMetricLog[]> {
  if (!db) return []
  const q = query(
    collection(db, BODY_METRICS),
    where('userId', '==', userId),
    orderBy('date', 'desc'),
    limit(max),
  )

  const snap = await getDocs(q)
  return snap.docs.map(mapBodyMetric)
}

/** Fetch the most recent body metric entry. */
export async function fetchLatestBodyMetric(
  userId: string,
): Promise<BodyMetricLog | null> {
  if (!db) return null
  const q = query(
    collection(db, BODY_METRICS),
    where('userId', '==', userId),
    orderBy('date', 'desc'),
    limit(1),
  )

  const snap = await getDocs(q)
  if (snap.empty) return null

  return mapBodyMetric(snap.docs[0]!)
}

/* ═══════════════════════════════════════════════
 *  NUTRITION LOGS
 * ═══════════════════════════════════════════════ */

/** Log a daily nutrition entry. */
export async function saveNutritionLog(
  userId: string,
  log: Omit<NutritionLog, 'id' | 'userId' | 'createdAt'>,
): Promise<string> {
  if (!db) return 'demo-id'
  const doc = {
    ...log,
    userId,
    date: Timestamp.fromDate(new Date(log.date)),
    createdAt: Timestamp.now(),
  }

  const ref = await addDoc(collection(db, NUTRITION), doc)
  return ref.id
}

/** Fetch nutrition logs (most recent first). */
export async function fetchNutritionLogs(
  userId: string,
  max = 30,
): Promise<NutritionLog[]> {
  if (!db) return []
  const q = query(
    collection(db, NUTRITION),
    where('userId', '==', userId),
    orderBy('date', 'desc'),
    limit(max),
  )

  const snap = await getDocs(q)
  return snap.docs.map(mapNutrition)
}

/** Delete a nutrition log entry. */
export async function deleteNutritionLog(logId: string): Promise<void> {
  if (!db) return
  const ref = fsDoc(db, NUTRITION, logId)
  await deleteDoc(ref)
}

/** Update an existing nutrition log entry. */
export async function updateNutritionLog(
  logId: string,
  updates: Partial<Omit<NutritionLog, 'id' | 'userId' | 'createdAt'>>,
): Promise<void> {
  if (!db) return
  const ref = fsDoc(db, NUTRITION, logId)
  const data: Record<string, unknown> = { ...updates }

  if (updates.date) {
    data.date = Timestamp.fromDate(new Date(updates.date))
  }

  await updateDoc(ref, data)
}

/**
 * Fetch nutrition logs within a date range (inclusive).
 * Results are ordered by date ascending (oldest first) so the
 * caller can compute weekly averages without re-sorting.
 */
export async function fetchNutritionLogsForDateRange(
  userId: string,
  startDate: string,
  endDate: string,
): Promise<NutritionLog[]> {
  if (!db) return []
  const start = Timestamp.fromDate(new Date(startDate))
  const end = Timestamp.fromDate(new Date(endDate))

  const q = query(
    collection(db, NUTRITION),
    where('userId', '==', userId),
    where('date', '>=', start),
    where('date', '<=', end),
    orderBy('date', 'asc'),
  )

  const snap = await getDocs(q)
  return snap.docs.map(mapNutrition)
}

/** Fetch all nutrition logs for a specific calendar week (Mon-Sun). */
export async function fetchNutritionLogsForWeek(
  userId: string,
  weekStartISO: string, // Monday YYYY-MM-DD
): Promise<NutritionLog[]> {
  if (!db) return []
  const start = new Date(weekStartISO)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 6)

  return fetchNutritionLogsForDateRange(
    userId,
    start.toISOString(),
    end.toISOString(),
  )
}

/* ═══════════════════════════════════════════════
 *  USER PROFILES
 * ═══════════════════════════════════════════════ */

/** Create a user profile (sex, age, height for Mifflin-St Jeor). */
export async function saveUserProfile(
  userId: string,
  profile: Omit<UserProfile, 'id' | 'userId' | 'createdAt'>,
): Promise<string> {
  if (!db) return 'demo-id'
  const doc = {
    ...profile,
    userId,
    createdAt: Timestamp.now(),
  }

  const ref = await addDoc(collection(db, USER_PROFILES), doc)
  return ref.id
}

/** Fetch the active (most recent) user profile. */
export async function fetchUserProfile(
  userId: string,
): Promise<UserProfile | null> {
  if (!db) return null
  const q = query(
    collection(db, USER_PROFILES),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(1),
  )

  const snap = await getDocs(q)
  if (snap.empty) return null

  return mapUserProfile(snap.docs[0]!)
}

/** Update a user profile. */
export async function updateUserProfile(
  profileId: string,
  updates: Partial<Omit<UserProfile, 'id' | 'userId' | 'createdAt'>>,
): Promise<void> {
  if (!db) return
  const ref = fsDoc(db, USER_PROFILES, profileId)
  await updateDoc(ref, updates)
}

/* ═══════════════════════════════════════════════
 *  MAPPERS
 *
 *  Convert Firestore Timestamps to ISO strings.
 *  Follows the same pattern as trainingService.
 * ═══════════════════════════════════════════════ */

function toDate(d: DocumentData): string {
  const val = d.data().date
  return val instanceof Timestamp ? val.toDate().toISOString() : val
}

function toCreated(d: DocumentData): string {
  const val = d.data().createdAt
  return val instanceof Timestamp ? val.toDate().toISOString() : val
}

function mapProgram(d: DocumentData): TrainingProgram {
  const data = d.data()
  return {
    id: d.id,
    userId: data.userId,
    splitType: data.splitType,
    days: data.days,
    startDate:
      data.startDate instanceof Timestamp
        ? data.startDate.toDate().toISOString()
        : data.startDate,
    currentWeek: data.currentWeek,
    createdAt: toCreated(d),
  }
}

function mapProgression(d: DocumentData): ProgressionLog {
  const data = d.data()
  return {
    id: d.id,
    userId: data.userId,
    exerciseId: data.exerciseId,
    date: toDate(d),
    setsCompleted: data.setsCompleted,
    rpe: data.rpe,
    createdAt: toCreated(d),
  }
}

function mapPhase(d: DocumentData): PhysiquePhase {
  const data = d.data()
  return {
    id: d.id,
    userId: data.userId,
    phaseType: data.phaseType,
    startDate:
      data.startDate instanceof Timestamp
        ? data.startDate.toDate().toISOString()
        : data.startDate,
    targetEndCondition: data.targetEndCondition,
    calorieTarget: data.calorieTarget,
    proteinTarget: data.proteinTarget,
    carbTarget: data.carbTarget,
    fatTarget: data.fatTarget,
    createdAt: toCreated(d),
  }
}

function mapBodyMetric(d: DocumentData): BodyMetricLog {
  const data = d.data()
  return {
    id: d.id,
    userId: data.userId,
    date: toDate(d),
    bodyweight: data.bodyweight,
    waistCm: data.waistCm,
    bodyFatPct: data.bodyFatPct,
    progressPhotoUrl: data.progressPhotoUrl,
    createdAt: toCreated(d),
  }
}

function mapNutrition(d: DocumentData): NutritionLog {
  const data = d.data()
  return {
    id: d.id,
    userId: data.userId,
    date: toDate(d),
    calories: data.calories,
    proteinG: data.proteinG,
    carbsG: data.carbsG,
    fatG: data.fatG,
    source: data.source,
    createdAt: toCreated(d),
  }
}

function mapUserProfile(d: DocumentData): UserProfile {
  const data = d.data()
  return {
    id: d.id,
    userId: data.userId,
    sex: data.sex,
    age: data.age,
    heightCm: data.heightCm,
    createdAt: toCreated(d),
  }
}
