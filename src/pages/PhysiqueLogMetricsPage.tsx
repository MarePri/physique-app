import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Camera, CheckCircle2, Loader2, Upload } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { saveBodyMetric } from '@/features/physique/services/physiqueService'
import { storage } from '@/lib/firebase'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'

/* ═══════════════════════════════════════════════
 *  MAIN PAGE
 *  ═══════════════════════════════════════════════ */

export function PhysiqueLogMetricsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [bodyweight, setBodyweight] = useState('')
  const [waistCm, setWaistCm] = useState('')
  const [bodyFatPct, setBodyFatPct] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handlePhotoSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      setPhotoFile(file)
      const reader = new FileReader()
      reader.onload = () => setPhotoPreview(reader.result as string)
      reader.readAsDataURL(file)
    },
    [],
  )

  const handleSave = useCallback(async () => {
    if (!user) return
    if (!bodyweight.trim() || !waistCm.trim()) {
      setError('Bodyweight and waist are required.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      let progressPhotoUrl: string | undefined

      if (photoFile && storage) {
        const storageRef = ref(
          storage,
          `users/${user.uid}/progress-photos/${Date.now()}-${photoFile.name}`,
        )
        const snapshot = await uploadBytes(storageRef, photoFile)
        progressPhotoUrl = await getDownloadURL(snapshot.ref)
      }

      await saveBodyMetric(user.uid, {
        date: new Date().toISOString(),
        bodyweight: parseFloat(bodyweight),
        waistCm: parseFloat(waistCm),
        bodyFatPct: bodyFatPct ? parseFloat(bodyFatPct) : undefined,
        progressPhotoUrl,
      })

      setSaved(true)
      setTimeout(() => navigate('/physique/phase'), 1500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }, [user, bodyweight, waistCm, bodyFatPct, photoFile, navigate])

  if (saved) {
    return (
      <div className="flex flex-col items-center gap-3 py-20">
        <CheckCircle2 className="h-10 w-10 text-xp" strokeWidth={2} />
        <p className="font-display text-lg font-semibold text-text-primary">
          Metrics logged
        </p>
        <p className="text-sm text-text-muted">
          Redirecting to phase tracker…
        </p>
      </div>
    )
  }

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
        <div>
          <p className="text-sm text-text-muted">Body Metrics</p>
          <h1 className="font-display text-2xl font-semibold text-text-primary">
            Log today
          </h1>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-card border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {/* Bodyweight */}
      <div className="flex flex-col gap-2">
        <label className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          Bodyweight (kg)
        </label>
        <Input
          type="number"
          inputMode="decimal"
          placeholder="e.g. 80.5"
          value={bodyweight}
          onChange={(e) => setBodyweight(e.target.value)}
          className="font-mono text-lg tabular-nums"
        />
      </div>

      {/* Waist */}
      <div className="flex flex-col gap-2">
        <label className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          Waist (cm)
        </label>
        <Input
          type="number"
          inputMode="decimal"
          placeholder="e.g. 82"
          value={waistCm}
          onChange={(e) => setWaistCm(e.target.value)}
          className="font-mono text-lg tabular-nums"
        />
      </div>

      {/* Body fat % (optional) */}
      <div className="flex flex-col gap-2">
        <label className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          Body fat %{' '}
          <span className="normal-case tracking-normal text-text-muted/60">
            (optional)
          </span>
        </label>
        <Input
          type="number"
          inputMode="decimal"
          placeholder="e.g. 15"
          value={bodyFatPct}
          onChange={(e) => setBodyFatPct(e.target.value)}
          className="font-mono text-lg tabular-nums"
        />
      </div>

      {/* Photo upload */}
      <div className="flex flex-col gap-2">
        <label className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          Progress photo{' '}
          <span className="normal-case tracking-normal text-text-muted/60">
            (optional)
          </span>
        </label>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handlePhotoSelect}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-3 rounded-card border border-dashed border-border bg-surface px-4 py-4 text-left transition-colors hover:border-primary/50"
        >
          {photoPreview ? (
            <img
              src={photoPreview}
              alt="Preview"
              className="h-16 w-16 rounded-lg object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-surface-elevated">
              <Camera className="h-6 w-6 text-text-muted" strokeWidth={1.5} />
            </div>
          )}
          <div>
            <p className="text-sm font-medium text-text-primary">
              {photoFile ? photoFile.name : 'Tap to upload'}
            </p>
            <p className="text-xs text-text-muted">JPG or PNG</p>
          </div>
        </button>
      </div>

      {/* Save */}
      <Button
        onClick={() => void handleSave()}
        disabled={saving || !bodyweight.trim() || !waistCm.trim()}
        className="mt-2"
      >
        {saving ? (
          <span className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
            Saving…
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <Upload className="h-4 w-4" strokeWidth={2} />
            Save metrics
          </span>
        )}
      </Button>
    </div>
  )
}
