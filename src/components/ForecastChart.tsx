import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { useWidth } from '../hooks/useWidth'
import { parts } from '../lib/dates'
import type { Forecast } from '../lib/forecast'
import { formatDay, formatMoney } from '../lib/format'
import { niceTicks } from './MonthlyChart'

const HEIGHT = 250
const PAD = { top: 16, bottom: 28, right: 14 }

export function ForecastChart({ forecast, currency }: { forecast: Forecast; currency: string }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [index, setIndex] = useState<number | null>(null)
  const reduced = useReducedMotion()
  const { points } = forecast

  const values = points.flatMap((p) => [p.low, p.high])
  const max = Math.max(...values)
  const min = Math.min(...values)
  // Une courbe peut ne pas partir de zéro ; il reste visible dès que le solde s'en approche.
  const floor = min > 0 && min < (max - min) * 0.5 ? 0 : min
  const step = (niceTicks(max - floor)[1] ?? 1) || 1
  const ticks: number[] = []
  for (let t = Math.floor(floor / step) * step; t < max + step; t += step) ticks.push(t)
  const [lo, hi] = [ticks[0]!, ticks[ticks.length - 1]!]

  const left = 18 + 8 * Math.max(...ticks.map((t) => formatMoney(t, currency, 0).length))
  const x = (i: number) => left + (i / Math.max(1, points.length - 1)) * (width - left - PAD.right)
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo || 1)) * (HEIGHT - PAD.top - PAD.bottom)
  const path = (list: { i: number; v: number }[]) => list.map(({ i, v }, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')

  const now = points.findLastIndex((p) => !p.projected)
  const past = points.slice(0, now + 1).map((p, i) => ({ i, v: p.balance }))
  const future = points.slice(now).map((p, k) => ({ i: now + k, v: p.balance }))
  const upper = points.slice(now).map((p, k) => ({ i: now + k, v: p.high }))
  const lower = points.slice(now).map((p, k) => ({ i: now + k, v: p.low }))
  const band = `${path(upper)}${path([...lower].reverse()).replace('M', 'L')}Z`
  const labels = [0, 7, 14, 21, points.length - 1]
  const active = index === null ? null : points[index]

  const locate = (e: React.PointerEvent) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    const i = Math.round(((px - left) / (width - left - PAD.right)) * (points.length - 1))
    setIndex(Math.max(0, Math.min(points.length - 1, i)))
  }
  const onKey = (e: React.KeyboardEvent) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!delta) return
    e.preventDefault()
    setIndex((i) => Math.max(0, Math.min(points.length - 1, (i ?? now) + delta)))
  }

  return (
    <div
      className="forecast-chart"
      ref={ref}
      tabIndex={0}
      role="group"
      aria-label="Solde jour par jour, réel puis prévu. Flèches gauche et droite pour parcourir."
      onPointerMove={locate}
      onPointerDown={locate}
      onPointerLeave={() => setIndex(null)}
      onBlur={() => setIndex(null)}
      onKeyDown={onKey}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className={t === 0 && lo <= 0 ? 'zero' : 'grid'} />
              <text x={left - 10} y={y(t) + 4} textAnchor="end" className="tick">
                {formatMoney(t, currency, 0)}
              </text>
            </g>
          ))}
          {labels.map((i, k) => (
            <text key={i} x={x(i)} y={HEIGHT - 6} textAnchor={k === labels.length - 1 ? 'end' : 'middle'} className="tick">
              {k === labels.length - 1 ? formatDay(points[i]!.date) : parts(points[i]!.date)[2]}
            </text>
          ))}
          <motion.path d={band} className="band-area" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7, duration: 0.5 }} />
          <motion.path d={path(past)} className="line" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: 'easeInOut' }} />
          <motion.path d={path(future)} className="line projected" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7, duration: 0.5 }} />
          <circle cx={x(now)} cy={y(points[now]!.balance)} r={5} className="dot" />
          {active && index !== null && (
            <>
              <line x1={x(index)} x2={x(index)} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="crosshair" />
              <circle cx={x(index)} cy={y(active.balance)} r={5} className="dot" />
            </>
          )}
        </svg>
      )}
      {active && index !== null && (
        <div className="tooltip" style={{ left: Math.max(78, Math.min(width - 78, x(index))) }} role="status">
          <strong>{formatMoney(active.balance, currency, 0)}</strong>
          <span>
            {formatDay(active.date)}
            {active.projected ? ' · prévu' : ''}
          </span>
          {active.projected && (
            <span>
              entre {formatMoney(active.low, currency, 0)} et {formatMoney(active.high, currency, 0)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
