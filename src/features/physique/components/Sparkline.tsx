import { cn } from '@/lib/utils'

interface SparklineProps {
  /** Data points (oldest → newest). Empty array renders a flat line. */
  data: number[]
  /** SVG width. */
  width?: number
  /** SVG height. */
  height?: number
  /** Stroke colour class. */
  color?: string
  /** Fill area under the line. */
  fill?: boolean
  className?: string
}

/**
 * Minimal SVG sparkline — no axes, no labels, just the trend.
 * Used in the Phase Tracker for bodyweight / waist history.
 */
export function Sparkline({
  data,
  width = 160,
  height = 40,
  color = 'stroke-primary',
  fill = true,
  className,
}: SparklineProps) {
  const padded = 2 // px padding so the line doesn't touch edges
  const w = width - padded * 2
  const h = height - padded * 2

  if (data.length < 2) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={cn('shrink-0', className)}
      >
        <line
          x1={padded}
          y1={padded + h / 2}
          x2={padded + w}
          y2={padded + h / 2}
          className={cn(color)}
          strokeWidth={1.5}
          strokeLinecap="round"
          fill="none"
          opacity={0.4}
        />
      </svg>
    )
  }

  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1

  const points = data.map((v, i) => {
    const x = padded + (i / (data.length - 1)) * w
    const y = padded + h - ((v - min) / range) * h
    return `${x},${y}`
  })

  const polyline = points.join(' ')
  const firstX = padded
  const lastX = padded + w

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('shrink-0', className)}
      preserveAspectRatio="none"
    >
      {fill && (
        <polygon
          points={`${firstX},${padded + h} ${polyline} ${lastX},${padded + h}`}
          className="fill-primary"
          opacity={0.08}
        />
      )}
      <polyline
        points={polyline}
        className={cn(color)}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  )
}
