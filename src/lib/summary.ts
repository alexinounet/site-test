import { CATEGORIES, CATEGORY } from './categories'
import { monthOf, monthRange } from './dates'
import { groupBy, round2 } from './text'
import type { CategoryId, EnrichedTransaction } from './types'

export interface CategoryTotal {
  category: CategoryId
  amount: number
}

export interface Flow {
  income: number
  spending: number
  saved: number
  /** Revenus − dépenses − épargne ; négatif si le mois puise dans le solde. */
  left: number
  categories: CategoryTotal[]
}

/** Répartition d'une période. Un remboursement réduit la dépense de sa catégorie. */
export function computeFlow(transactions: EnrichedTransaction[]): Flow {
  const totals = new Map<CategoryId, number>()
  for (const t of transactions) totals.set(t.category, (totals.get(t.category) ?? 0) + t.amount)
  const categories: CategoryTotal[] = []
  // Une catégorie de dépense globalement positive (gros remboursement) devient une rentrée.
  let income = Math.max(0, totals.get('revenus') ?? 0)
  for (const c of CATEGORIES) {
    const total = totals.get(c.id) ?? 0
    if (!c.spending) continue
    if (total < 0) categories.push({ category: c.id, amount: round2(-total) })
    else income += total
  }
  // Une opération négative classée « Revenus » (reprise de salaire) reste une sortie.
  const clawback = Math.max(0, -(totals.get('revenus') ?? 0))
  categories.sort((a, b) => b.amount - a.amount)
  const spending = categories.reduce((a, c) => a + c.amount, 0)
  const saved = -(totals.get('epargne') ?? 0)
  return {
    income: round2(income),
    spending: round2(spending),
    saved: round2(saved),
    left: round2(income - spending - saved - clawback),
    categories,
  }
}

export interface MonthTotal {
  month: string
  spending: number
  income: number
}

export function monthlyTotals(transactions: EnrichedTransaction[]): MonthTotal[] {
  const first = transactions[0]
  const last = transactions[transactions.length - 1]
  if (!first || !last) return []
  const groups = groupBy(transactions, (t) => monthOf(t.date))
  return monthRange(monthOf(first.date), monthOf(last.date)).map((month) => {
    const { spending, income } = computeFlow(groups.get(month) ?? [])
    return { month, spending, income }
  })
}

export interface MerchantTotal {
  merchant: string
  merchantKey: string
  category: CategoryId
  amount: number
  count: number
}

export function topMerchants(transactions: EnrichedTransaction[], limit = 6): MerchantTotal[] {
  const spending = transactions.filter((t) => CATEGORY[t.category].spending)
  return [...groupBy(spending, (t) => t.merchantKey).values()]
    .map((list) => ({
      merchant: list[0]!.merchant,
      merchantKey: list[0]!.merchantKey,
      category: list[0]!.category,
      amount: round2(-list.reduce((a, t) => a + t.amount, 0)),
      count: list.filter((t) => t.amount < 0).length,
    }))
    .filter((m) => m.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit)
}
