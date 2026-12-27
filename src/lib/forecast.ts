import { addDays, addMonths, daysBetween, endOfMonth, monthOf, parts, shiftMonth } from './dates'
import { FREQUENCY, type Recurring } from './recurring'
import { mean, round2 } from './text'
import type { EnrichedTransaction, Transaction } from './types'

export interface UpcomingItem {
  date: string
  merchant: string
  amount: number
}

export interface ForecastPoint {
  date: string
  balance: number
  low: number
  high: number
  projected: boolean
}

export interface Forecast {
  asOf: string
  monthEnd: string
  startBalance: number
  endBalance: number
  low: number
  high: number
  upcoming: UpcomingItem[]
  /** Dépenses courantes estimées jusqu'à la fin du mois (positif). */
  variableSpending: number
  points: ForecastPoint[]
}

/** Solde connu le plus récent, d'après la colonne « solde » du relevé. */
export function latestBalance(transactions: Transaction[]): { date: string; balance: number } | null {
  let balance: number | null = null
  let date = ''
  let since = 0
  for (const t of transactions) {
    if (t.balance !== undefined) {
      balance = t.balance
      date = t.date
      since = 0
    } else since += t.amount
  }
  if (balance === null) return null
  // Opérations plus récentes sans solde (relevés fusionnés) : on les ajoute.
  const last = transactions[transactions.length - 1]
  return { date: last && last.date > date ? last.date : date, balance: round2(balance + since) }
}

/** Échéances attendues entre `asOf` (exclu) et `until` (inclus). */
export function upcomingItems(recurring: Recurring[], sign: 1 | -1, asOf: string, until: string): UpcomingItem[] {
  const items: UpcomingItem[] = []
  for (const r of recurring) {
    if (!r.active) continue
    const { months } = FREQUENCY[r.frequency]
    const anchor = parts(r.nextDate)[2]
    let date = r.nextDate
    for (let guard = 0; date <= until && guard < 10; guard++) {
      // Échéance en retard de quelques jours : attendue demain.
      const due = date <= asOf ? addDays(asOf, 1) : date
      if (due <= until) items.push({ date: due, merchant: r.merchant, amount: sign * r.amount })
      date = months ? addMonths(date, months, anchor) : addDays(date, 7)
      if (date <= asOf) break
    }
  }
  return items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.amount - b.amount))
}

/**
 * Solde de fin de mois = solde actuel + échéances récurrentes à venir − dépenses courantes estimées.
 * L'estimation se fonde sur la même fin de mois des (jusqu'à) six mois précédents.
 * La fourchette va du plus dépensier au plus économe de ces mois.
 */
export function forecastEndOfMonth(
  transactions: EnrichedTransaction[],
  expenses: Recurring[],
  incomes: Recurring[],
  current: { date: string; balance: number },
): Forecast {
  const asOf = current.date
  const monthEnd = endOfMonth(asOf)
  const remaining = daysBetween(asOf, monthEnd)
  const day = parts(asOf)[2]
  const upcoming = remaining
    ? [...upcomingItems(expenses, -1, asOf, monthEnd), ...upcomingItems(incomes, 1, asOf, monthEnd)].sort((a, b) =>
        a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
      )
    : []

  const inSeries = new Set([...expenses, ...incomes].flatMap((r) => r.occurrences.map((t) => t.id)))
  const variable = transactions.filter((t) => !inSeries.has(t.id) && t.category !== 'epargne' && t.category !== 'revenus')

  // Dépenses courantes par mois passé, sur la même fin de mois.
  const first = transactions[0]?.date ?? asOf
  const totals: number[] = []
  for (let i = 1; i <= 6; i++) {
    const month = shiftMonth(monthOf(asOf), -i)
    if (first > `${month}-${String(Math.min(day + 1, 28)).padStart(2, '0')}`) break
    totals.push(
      -variable.filter((t) => monthOf(t.date) === month && parts(t.date)[2] > day).reduce((a, t) => a + t.amount, 0),
    )
  }
  let variableSpending = 0
  let worse = 0
  let better = 0
  if (remaining > 0) {
    if (totals.length >= 2) {
      // Écrête les mois exceptionnels (vacances, grosse réparation).
      const sorted = [...totals].sort((a, b) => a - b)
      const kept = sorted.length >= 4 ? sorted.slice(0, -1) : sorted
      variableSpending = Math.max(0, mean(kept))
      worse = Math.max(...totals) - variableSpending
      better = variableSpending - Math.min(...totals)
    } else {
      const span = Math.max(1, daysBetween(first, asOf) + 1)
      const daily = Math.max(0, -variable.reduce((a, t) => a + t.amount, 0) / span)
      variableSpending = daily * remaining
      worse = better = variableSpending * 0.35
    }
    worse = Math.max(worse, variableSpending * 0.1)
    better = Math.max(better, variableSpending * 0.1)
  }

  // Trajectoire : passé reconstitué à rebours depuis le solde, puis projection jour par jour.
  const byDay = new Map<string, number>()
  for (const t of transactions) if (monthOf(t.date) === monthOf(asOf)) byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.amount)
  const points: ForecastPoint[] = []
  let balance = current.balance
  for (let d = asOf; monthOf(d) === monthOf(asOf); d = addDays(d, -1)) {
    const value = round2(balance)
    points.unshift({ date: d, balance: value, low: value, high: value, projected: false })
    balance -= byDay.get(d) ?? 0
  }
  balance = current.balance
  for (let i = 1; i <= remaining; i++) {
    const date = addDays(asOf, i)
    balance += upcoming.filter((u) => u.date === date).reduce((a, u) => a + u.amount, 0) - variableSpending / remaining
    const progress = i / remaining
    points.push({
      date,
      balance: round2(balance),
      low: round2(balance - worse * progress),
      high: round2(balance + better * progress),
      projected: true,
    })
  }
  const end = points[points.length - 1]!
  return {
    asOf,
    monthEnd,
    startBalance: current.balance,
    endBalance: end.balance,
    low: end.low,
    high: end.high,
    upcoming,
    variableSpending: round2(variableSpending),
    points,
  }
}
