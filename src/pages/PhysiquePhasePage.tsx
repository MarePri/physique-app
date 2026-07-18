import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Flame,
  Target,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  fetchActivePhase,
  fetchBodyMetrics,
  fetchNutritionLogs,
} from '@/features/physique/services/physiqueService'
import { evaluatePhaseState } from '@/features/physique/program'
import {
  computeWeeklyAverage,
  computePhaseAdherence,
} from '@/features/physique/nutrition'
import { TelemetryCard } from '@/components/ui/TelemetryCard'
import { Sparkline } from '@/features/physique/components/Sparkline'
import { cn } from '@/lib/utils'
import type {
  PhysiquePhase,
  BodyMetricLog,
  NutritionLog,
} from '@/features/physique/types'

/* ── Phase badge ─────────────────────────────── */

const phaseMeta: Record<
  string,
  { label: string; color: string; icon: typeof Flame }
> = {
  lean_bulk: {
    label: 'Lean Bulk',
    color: 'text-xp border-xp/30 bg-xp/10',
    icon: TrendingUp,
  },
  cut: {
    label: 'Cut',
    color: 'text-danger border-danger/30 bg-danger/10',
    icon: TrendingDown,
  },
  maintenance: {
    label: 'Maintenance',
    color: 'text-primary border-primary/30 bg-primary/10',
    icon: Minus,
  },
}

function PhaseBadge({ phaseType }: { phaseType: string }) {
  const meta = phaseMeta[phaseType] ?? phaseMeta.maintenance
  const Icon = meta.icon
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider',
        meta.color,
      )}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2.5} />
      {meta.label}
    </span>
  )
}

/* ── Macro bar ───────────────────────────────── */

function MacroBar({
  label,
  actual,
  target,
  unit,
}: {
  label: string
  actual: number
  target: number
  unit: string
}) {
  const pct = target > 0 ? Math.min((actual / target) * 100, 150) : 0
  const onTrack = pct >= 85 && pct <= 115

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          {label}
        </span>
        <span className="font-mono text-xs tabular-nums text-text-muted">
          <span className="text-text-primary">{actual}</span>
          {' / '}
          {target}
          {unit}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-border/60">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-300',
            onTrack ? 'bg-primary' : pct > 115 ? 'bg-xp' : 'bg-danger',
          )}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════
 *  MAIN PAGE
 *  ═══════════════════════════════════════════════ */

export function PhysiquePhasePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [phase, setPhase] = useState<PhysiquePhase | null>(null)
  const [metrics, setMetrics] = useState<BodyMetricLog[]>([])
  const [nutritionLogs, setNutritionLogs] = useState<NutritionLog[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    setLoading(true)

    Promise.all([
      fetchActivePhase(user.uid),
      fetchBodyMetrics(user.uid, 90),
      fetchNutritionLogs(user.uid, 90),
    ]).then(([p, m, n]) => {
      setPhase(p)
      setMetrics(m)
      setNutritionLogs(n)
      setLoading(false)
    })
  }, [user])

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-20">
        <Target className="h-6 w-6 text-text-muted" strokeWidth={1.5} />
        <p className="text-sm text-text-muted">Loading phase…</p>
      </div>
    )
  }

  if (!phase) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/physique')}
            className="text-text-muted hover:text-text-primary"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={2} />
          </button>
          <h1 className="font-display text-2xl font-semibold text-text-primary">
            No active phase
          </h1>
        </div>
        <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border bg-surface px-6 py-12 text-center">
          <Target className="h-8 w-8 text-text-muted" strokeWidth={1.5} />
          <p className="text-sm text-text-muted">
            Start a cut, lean bulk, or maintenance phase to track your physique goals.
          </p>
        </div>
      </div>
    )
  }

  const phaseState = evaluatePhaseState(phase, metrics)
  const weeklyAvg = computeWeeklyAverage(nutritionLogs, new Date())
  const adherence = computePhaseAdherence(nutritionLogs, {
    calorieTarget: phase.calorieTarget,
    proteinTarget: phase.proteinTarget,
    carbTarget: phase.carbTarget,
    fatTarget: phase.fatTarget,
  })

  // Trend data (bodyweight, reversed to oldest→newest)
  const bwTrend = [...metrics].reverse().map((m) => m.bodyweight)
  const waistTrend = [...metrics]
    .reverse()
    .map((m) => m.waistCm)
    .filter(Boolean)

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/physique')}
          className="text-text-muted hover:text-text-primary"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2} />
        </button>
        <div className="flex-1">
          <p className="text-sm text-text-muted">Phase Tracker</p>
          <h1 className="font-display text-2xl font-semibold text-text-primary">
            {phaseState.daysElapsed} days
          </h1>
        </div>
        <PhaseBadge phaseType={phase.phaseType} />
      </div>

      {/* Phase evaluation */}
      <div
        className={cn(
          'rounded-card border px-4 py-3 text-sm leading-relaxed',
          phaseState.targetMet
            ? 'border-xp/30 bg-xp/10 text-xp'
            : 'border-border bg-surface text-text-muted',
        )}
      >
        {phaseState.evaluation}
      </div>

      {/* Telemetry grid */}
      <div className="grid grid-cols-2 gap-3">
        <TelemetryCard
          label="Calories"
          value={phase.calorieTarget}
          unit="kcal"
          accent="primary"
          footnote={`${adherence.calorieAdherence}% adherence`}
        />
        <TelemetryCard
          label="Protein"
          value={phase.proteinTarget}
          unit="g"
          accent="primary"
          footnote={`${adherence.proteinAdherence}% adherence`}
        />
        <TelemetryCard
          label="Carbs"
          value={phase.carbTarget}
          unit="g"
          accent="neutral"
          footnote={`${adherence.carbAdherence}% adherence`}
        />
        <TelemetryCard
          label="Fat"
          value={phase.fatTarget}
          unit="g"
          accent="neutral"
          footnote={`${adherence.fatAdherence}% adherence`}
        />
      </div>

      {/* Weekly adherence */}
      <div className="rounded-card border border-border bg-surface px-4 py-4">
        <div className="flex items-center justify-between mb-3">
          <span className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
            This week
          </span>
          <span className="font-mono text-xs tabular-nums text-text-muted">
            {weeklyAvg.daysLogged}/7 days logged
          </span>
        </div>
        <div className="space-y-3">
          <MacroBar
            label="Calories"
            actual={weeklyAvg.avgCalories}
            target={phase.calorieTarget}
            unit=" kcal"
          />
          <MacroBar
            label="Protein"
            actual={weeklyAvg.avgProteinG}
            target={phase.proteinTarget}
            unit="g"
          />
          <MacroBar
            label="Carbs"
            actual={weeklyAvg.avgCarbsG}
            target={phase.carbTarget}
            unit="g"
          />
          <MacroBar
            label="Fat"
            actual={weeklyAvg.avgFatG}
            target={phase.fatTarget}
            unit="g"
          />
        </div>
      </div>

      {/* Trend lines */}
      {bwTrend.length >= 2 && (
        <div className="rounded-card border border-border bg-surface px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <span className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
              Bodyweight trend
            </span>
            <span className="font-mono text-xs tabular-nums text-text-primary">
              {bwTrend[bwTrend.length - 1]} kg
            </span>
          </div>
          <Sparkline data={bwTrend} width={280} height={48} />
        </div>
      )}

      {waistTrend.length >= 2 && (
        <div className="rounded-card border border-border bg-surface px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <span className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
              Waist trend
            </span>
            <span className="font-mono text-xs tabular-nums text-text-primary">
              {waistTrend[waistTrend.length - 1]} cm
            </span>
          </div>
          <Sparkline
            data={waistTrend}
            width={280}
            height={48}
            color="stroke-xp"
            fill={false}
          />
        </div>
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
