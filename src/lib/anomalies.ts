import { CATEGORY } from './categories'
import { daysBetween } from './dates'
import { FREQUENCY, type Recurring } from './recurring'
import { groupBy, median, quantile, round2 } from './text'
import type { EnrichedTransaction } from './types'

interface Base {
  id: string
  date: string
  merchant: string
  /** Somme en jeu : à récupérer, surcoût annuel ou montant dépensé. */
  impact: number
}
export interface DuplicateAlert extends Base {
  type: 'duplicate'
  transactions: [EnrichedTransaction, EnrichedTransaction]
  gap: number
}
export interface PriceAlert extends Base {
  type: 'price'
  from: number
  to: number
  percent: number
  recurring: Recurring
}
export interface UnusualAlert extends Base {
  type: 'unusual'
  transaction: EnrichedTransaction
  /** Dépense habituelle de référence. */
  usual: number
  scope: 'merchant' | 'category'
}
export type Alert = DuplicateAlert | PriceAlert | UnusualAlert

/** Même marchand, même montant, à `maxGap` jours au plus. */
export function detectDuplicates(transactions: EnrichedTransaction[], maxGap = 3): DuplicateAlert[] {
  const alerts: DuplicateAlert[] = []
  const debits = transactions.filter((t) => t.amount < 0 && t.category !== 'retraits' && t.category !== 'epargne')
  const credits = transactions.filter((t) => t.amount > 0)
  for (const group of groupBy(debits, (t) => `${t.merchantKey}|${t.amount.toFixed(2)}`).values()) {
    if (group.length < 2) continue
    const txs = [...group].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    const pairs: [EnrichedTransaction, EnrichedTransaction][] = []
    for (let i = 1; i < txs.length; i++) {
      if (daysBetween(txs[i - 1]!.date, txs[i]!.date) <= maxGap) pairs.push([txs[i - 1]!, txs[i]!])
    }
    // Un ticket de métro ou un café quotidien au même prix est une habitude, pas un doublon.
    if (pairs.length > 2 || (pairs.length > 1 && pairs.length / (txs.length - 1) > 0.3)) continue
    for (const [a, b] of pairs) {
      const refunded = credits.some((c) => {
        if (c.merchantKey !== b.merchantKey || Math.abs(c.amount + b.amount) > 0.005) return false
        const delay = daysBetween(b.date, c.date)
        return delay >= 0 && delay <= 45
      })
      if (refunded) continue
      alerts.push({
        id: `dup:${b.id}`,
        type: 'duplicate',
        date: b.date,
        merchant: b.merchant,
        impact: -b.amount,
        transactions: [a, b],
        gap: daysBetween(a.date, b.date),
      })
    }
  }
  return alerts
}

/** Hausses durables sur les séries à prix fixe (au moins 1 % et 10 centimes). */
export function detectPriceIncreases(recurring: Recurring[]): PriceAlert[] {
  return recurring
    .filter((r) => r.active)
    .flatMap((r) =>
      r.changes
        .filter((c) => c.to - c.from >= 0.1 && c.to / c.from >= 1.01)
        .map((c) => ({
          id: `price:${r.id}:${c.date}`,
          type: 'price' as const,
          date: c.date,
          merchant: r.merchant,
          impact: round2((c.to - c.from) * FREQUENCY[r.frequency].perYear),
          from: c.from,
          to: c.to,
          percent: (c.to / c.from - 1) * 100,
          recurring: r,
        })),
    )
}

/**
 * Dépenses inhabituelles, par rapport au marchand s'il a un historique, sinon à la catégorie.
 * Médiane et écarts robustes : une grosse dépense passée ne masque pas la suivante.
 */
export function detectUnusual(transactions: EnrichedTransaction[], recurring: Recurring[]): UnusualAlert[] {
  const inSeries = new Set(recurring.flatMap((r) => r.occurrences.map((t) => t.id)))
  const candidates = transactions.filter(
    (t) => t.amount < 0 && CATEGORY[t.category].spending && t.category !== 'retraits' && !inSeries.has(t.id),
  )
  const byMerchant = groupBy(candidates, (t) => t.merchantKey)
  const byCategory = groupBy(candidates, (t) => t.category)
  const alerts: UnusualAlert[] = []

  for (const t of candidates) {
    const amount = -t.amount
    if (amount < 25) continue
    const others = (list: EnrichedTransaction[] | undefined) => (list ?? []).filter((o) => o !== t).map((o) => -o.amount)
    const merchant = others(byMerchant.get(t.merchantKey))
    let usual = 0
    let scope: UnusualAlert['scope'] = 'merchant'
    let unusual = false
    if (merchant.length >= 5) {
      usual = median(merchant)
      const mad = median(merchant.map((a) => Math.abs(a - usual))) * 1.4826
      unusual = amount > usual + 5 * Math.max(mad, usual * 0.1) && amount >= 2 * usual && amount - usual >= 25
    } else {
      if (amount < 120) continue
      const category = others(byCategory.get(t.category))
      if (category.length < 8) continue
      scope = 'category'
      usual = median(category)
      const q1 = quantile(category, 0.25)
      const q3 = quantile(category, 0.75)
      unusual = amount > q3 + 3 * (q3 - q1) && amount >= 3 * usual
    }
    if (!unusual) continue
    alerts.push({
      id: `unusual:${t.id}`,
      type: 'unusual',
      date: t.date,
      merchant: t.merchant,
      impact: amount,
      transaction: t,
      usual,
      scope,
    })
  }
  return alerts
}

export function detectAlerts(transactions: EnrichedTransaction[], recurring: Recurring[]): Alert[] {
  return [
    ...detectDuplicates(transactions),
    ...detectPriceIncreases(recurring),
    ...detectUnusual(transactions, recurring),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.impact - a.impact))
}
