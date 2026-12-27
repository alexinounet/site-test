import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { formatMoney } from '../lib/format'

/** Montant qui glisse vers sa nouvelle valeur. Le texte rendu est toujours la valeur exacte. */
export function CountUp({ value, currency, decimals = 0 }: { value: number; currency: string; decimals?: 0 | 2 }) {
  const ref = useRef<HTMLSpanElement>(null)
  const from = useRef(value)
  const reduced = useReducedMotion()
  useEffect(() => {
    const start = from.current
    from.current = value
    if (reduced || start === value) return
    const controls = animate(start, value, {
      duration: 0.6,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = formatMoney(v, currency, decimals)
      },
      onComplete: () => {
        if (ref.current) ref.current.textContent = formatMoney(value, currency, decimals)
      },
    })
    return () => controls.stop()
  }, [value, currency, decimals, reduced])
  return (
    <span className="money" aria-label={formatMoney(value, currency, decimals)}>
      <span ref={ref} aria-hidden="true">
        {formatMoney(value, currency, decimals)}
      </span>
    </span>
  )
}
