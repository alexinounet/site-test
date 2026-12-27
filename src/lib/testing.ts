import { enrich } from './merchant'
import type { EnrichedTransaction } from './types'

/** Fabrique d'opérations pour les tests : [date, libellé, montant]. */
export const txs = (...rows: [string, string, number][]): EnrichedTransaction[] =>
  enrich(
    rows
      .map(([date, label, amount], i) => ({ id: `t${i}`, date, label, amount }))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
  )

/** Une opération par mois de 2025, de `from` à `to`. */
export const monthly = (label: string, amount: number | ((m: number) => number), day = 5, from = 1, to = 12) =>
  Array.from({ length: to - from + 1 }, (_, i): [string, string, number] => {
    const m = from + i
    return [
      `2025-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      label,
      typeof amount === 'function' ? amount(m) : amount,
    ]
  })
