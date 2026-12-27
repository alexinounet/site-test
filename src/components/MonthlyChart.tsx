import { useEffect, useRef } from 'react'
import { capitalize, formatMoney, formatMonth, formatMonthShort } from '../lib/format'
import type { MonthTotal } from '../lib/summary'
import { mean } from '../lib/text'

/** Graduations rondes (1, 2, 2,5 ou 5 × 10ⁿ). */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0]
  const raw = max / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!
  const ticks = [0]
  while (ticks[ticks.length - 1]! < max) ticks.push(ticks[ticks.length - 1]! + step)
  return ticks
}

/** Hauteur réservée aux noms de mois sous les colonnes (index.css). */
const LABEL = 30

export function MonthlyChart({
  months,
  selected,
  partial,
  currency,
  onSelect,
}: {
  months: MonthTotal[]
  selected: string | null
  /** Mois en cours, incomplet : exclu de la moyenne. */
  partial: string
  currency: string
  onSelect: (month: string) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth
  }, [months.length])

  const complete = months.filter((m) => m.month !== partial)
  const average = mean((complete.length ? complete : months).map((m) => m.spending))
  const ticks = niceTicks(Math.max(...months.map((m) => m.spending)))
  const top = ticks[ticks.length - 1] || 1
  const current = months.find((m) => m.month === selected)
  const above = (v: number) => `calc(${LABEL}px + (100% - ${LABEL}px) * ${v / top})`
  return (
    <>
      <div className="columns">
        <div className="columns-axis" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} style={{ bottom: `${(t / top) * 100}%` }}>
              {formatMoney(t, currency, 0)}
            </span>
          ))}
        </div>
        <div className="columns-scroll" ref={scroller}>
          <div className="columns-plot" style={{ minWidth: months.length * 34 }}>
            {ticks.map((t) => (
              <i key={t} className="gridline" style={{ bottom: above(t) }} />
            ))}
            {months.map((m) => (
              <button
                key={m.month}
                type="button"
                className="column"
                aria-pressed={selected === m.month}
                aria-label={`${formatMonth(m.month)} : ${formatMoney(m.spending, currency, 0)} dépensés`}
                onClick={() => onSelect(m.month)}
              >
                <span className="column-bar" style={{ height: `calc((100% - ${LABEL}px) * ${m.spending / top})` }}>
                  <b>{formatMoney(m.spending, currency, 0)}</b>
                </span>
                <span className="column-label">{formatMonthShort(m.month)}</span>
              </button>
            ))}
            <i className="reference" style={{ bottom: above(average) }} />
          </div>
        </div>
      </div>
      <p className="legend-line">
        {current && (
          <span className="legend-current">
            {capitalize(formatMonth(current.month))} : <strong>{formatMoney(current.spending, currency, 0)}</strong>
          </span>
        )}
        <i className="reference-key" /> Moyenne des mois complets : <strong>{formatMoney(average, currency, 0)}</strong>
      </p>
    </>
  )
}
