import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  TrendingDown,
  Minus,
  Dumbbell,
} from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { fetchActiveProgram } from '@/features/physique/services/physiqueService'
import { detectOverload } from '@/features/physique/program'
import { getMovementById } from '@/features/training/data/movements'
import { cn } from '@/lib/utils'
import type { TrainingProgram, ProgressionLog } from '@/features/physique/types'
import { Input } from '@/components/ui/Input'

/* ── Helpers ──────────────────────────────────── */

const DAY_NAMES = ['Push', 'Pull', 'Legs'] as const

function getTodayPPLIndex(program: TrainingProgram): number {
  const start = new Date(program.startDate)
  const now = new Date()
  const diffDays = Math.floor(
    (now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
  )
  return ((diffDays % 3) + 3) % 3 // safe modulo for negative values
}

/* ── Overload indicator ──────────────────────── */

function OverloadDot({ logs }: { logs: ProgressionLog[] }) {
  if (logs.length < 2) {
    return (
      <span className="h-2 w-2 rounded-full bg-border" title="Not enough data" />
    )
  }
  const result = detectOverload(logs)
  if (result.isProgressing) {
    return (
      <span
        className="flex h-2 w-2 items-center gap-1"
        title={result.summary}
      >
        <span className="h-2 w-2 rounded-full bg-xp" />
        <TrendingUp className="h-3 w-3 text-xp" strokeWidth={2.5} />
      </span>
    )
  }
  if (result.loadIncreased === false && result.currentPeakWeight < result.previousPeakWeight) {
    return (
      <span className="flex h-2 w-2 items-center gap-1" title={result.summary}>
        <span className="h-2 w-2 rounded-full bg-danger" />
        <TrendingDown className="h-3 w-3 text-danger" strokeWidth={2.5} />
      </span>
    )
  }
  return (
    <span className="flex h-2 w-2 items-center gap-1" title={result.summary}>
      <span className="h-2 w-2 rounded-full bg-text-muted" />
      <Minus className="h-3 w-3 text-text-muted" strokeWidth={2.5} />
    </span>
  )
}

/* ── Set input row ───────────────────────────── */

function SetInputRow({
  setIndex,
  weight,
  reps,
  onWeightChange,
  onRepsChange,
}: {
  setIndex: number
  weight: string
  reps: string
  onWeightChange: (v: string) => void
  onRepsChange: (v: string) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-5 text-right text-[10px] font-mono text-text-muted">
        {setIndex + 1}
      </span>
      <Input
        type="number"
        inputMode="decimal"
        placeholder="kg"
        value={weight}
        onChange={(e) => onWeightChange(e.target.value)}
        className="h-9 px-2 text-center font-mono text-sm tabular-nums"
      />
      <span className="text-text-muted">×</span>
      <Input
        type="number"
        inputMode="numeric"
        placeholder="reps"
        value={reps}
        onChange={(e) => onRepsChange(e.target.value)}
        className="h-9 px-2 text-center font-mono text-sm tabular-nums"
      />
    </div>
  )
}

/* ── Exercise card ───────────────────────────── */

interface ExerciseEntry {
  exerciseId: string
  sets: number
  repRange: string
  loggedSets: { weight: string; reps: string }[]
}

function ExerciseCard({
  entry,
  onSetUpdate,
  overloadLogs,
  collapsed,
  onToggle,
}: {
  entry: ExerciseEntry
  onSetUpdate: (setIdx: number, field: 'weight' | 'reps', value: string) => void
  overloadLogs: ProgressionLog[]
  collapsed: boolean
  onToggle: () => void
}) {
  const template = getMovementById(entry.exerciseId)
  const name = template?.name ?? entry.exerciseId
  const allLogged = entry.loggedSets.every(
    (s) => s.weight !== '' && s.reps !== '',
  )

  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-surface-elevated/50"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className={cn(
              'h-2 w-2 shrink-0 rounded-full transition-colors',
              allLogged ? 'bg-xp' : 'bg-border',
            )}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-sm font-medium text-text-primary">
              {name}
            </p>
            <p className="mt-0.5 text-[11px] text-text-muted">
              {entry.sets}×{entry.repRange}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <OverloadDot logs={overloadLogs} />
          {collapsed ? (
            <ChevronDown className="h-4 w-4 text-text-muted" strokeWidth={2} />
          ) : (
            <ChevronUp className="h-4 w-4 text-text-muted" strokeWidth={2} />
          )}
        </div>
      </button>

      {!collapsed && (
        <div className="space-y-2 border-t border-border px-4 py-3">
          {entry.loggedSets.map((s, i) => (
            <SetInputRow
              key={i}
              setIndex={i}
              weight={s.weight}
              reps={s.reps}
              onWeightChange={(v) => onSetUpdate(i, 'weight', v)}
              onRepsChange={(v) => onSetUpdate(i, 'reps', v)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════
 *  MAIN PAGE
 *  ═══════════════════════════════════════════════ */

export function PhysiqueDashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [program, setProgram] = useState<TrainingProgram | null>(null)
  const [loading, setLoading] = useState(true)
  const [collapsedExercises, setCollapsedExercises] = useState<Set<number>>(
    new Set(),
  )
  const [entries, setEntries] = useState<ExerciseEntry[]>([])
  const [saved, setSaved] = useState(false)

  // Load program
  useEffect(() => {
    if (!user) return
    setLoading(true)
    fetchActiveProgram(user.uid).then((p) => {
      setProgram(p)
      if (p) {
        const idx = getTodayPPLIndex(p)
        const day = p.days[idx]
        if (day) {
          setEntries(
            day.exercises.map((ex) => ({
              exerciseId: ex.exerciseId,
              sets: ex.sets,
              repRange: ex.repRange,
              loggedSets: Array.from({ length: ex.sets }, () => ({
                weight: '',
                reps: '',
              })),
            })),
          )
        }
      }
      setLoading(false)
    })
  }, [user])

  const toggleCollapse = useCallback((idx: number) => {
    setCollapsedExercises((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }, [])

  const updateSet = useCallback(
    (exIdx: number, setIdx: number, field: 'weight' | 'reps', value: string) => {
      setEntries((prev) => {
        const next = [...prev]
        const entry = { ...next[exIdx] }
        const loggedSets = [...entry.loggedSets]
        loggedSets[setIdx] = { ...loggedSets[setIdx]!, [field]: value }
        entry.loggedSets = loggedSets
        next[exIdx] = entry
        return next
      })
    },
    [],
  )

  const handleSave = useCallback(() => {
    // In a real implementation this would persist to Firestore.
    // For now, show a confirmation state.
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }, [])

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-20">
        <Dumbbell className="h-6 w-6 text-text-muted" strokeWidth={1.5} />
        <p className="text-sm text-text-muted">Loading program…</p>
      </div>
    )
  }

  if (!program) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-sm text-text-muted">Physique</p>
          <h1 className="font-display text-2xl font-semibold text-text-primary">
            No program yet
          </h1>
        </div>
        <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border bg-surface px-6 py-12 text-center">
          <Dumbbell className="h-8 w-8 text-text-muted" strokeWidth={1.5} />
          <p className="text-sm text-text-muted">
            Create a physique program to start tracking your training.
          </p>
        </div>
      </div>
    )
  }

  const todayIdx = getTodayPPLIndex(program)
  const dayName = DAY_NAMES[todayIdx]
  const day = program.days[todayIdx]

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm text-text-muted">
            Week {program.currentWeek} · {dayName} Day
          </p>
          <h1 className="font-display text-2xl font-semibold text-text-primary">
            {day?.name ?? dayName}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate('/physique/phase')}
          className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
        >
          Phase
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
        </button>
      </div>

      {/* Exercises */}
      <div className="space-y-3">
        {entries.map((entry, i) => (
          <ExerciseCard
            key={entry.exerciseId}
            entry={entry}
            onSetUpdate={(setIdx, field, value) => updateSet(i, setIdx, field, value)}
            overloadLogs={[]} // Would be populated from Firestore progression logs
            collapsed={collapsedExercises.has(i)}
            onToggle={() => toggleCollapse(i)}
          />
        ))}
      </div>

      {/* Save */}
      {saved ? (
        <div className="flex items-center justify-center gap-2 rounded-card border border-xp/30 bg-xp/10 py-3 text-sm font-medium text-xp">
          <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
          Logged
        </div>
      ) : (
        <button
          type="button"
          onClick={handleSave}
          className="rounded-card bg-primary py-3 text-center font-display text-sm font-semibold text-white transition-colors hover:bg-primary-hover shadow-glow"
        >
          Save session
        </button>
      )}

      {/* Log metrics shortcut */}
      <button
        type="button"
        onClick={() => navigate('/physique/log-metrics')}
        className="self-start text-xs font-medium text-text-muted hover:text-text-primary"
      >
        Log body metrics →
      </button>
    </div>
  )
}
