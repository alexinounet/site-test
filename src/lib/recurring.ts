import { addDays, addMonths, daysBetween, parts } from './dates'
import { groupBy, median, round2 } from './text'
import type { CategoryId, EnrichedTransaction } from './types'

export type Frequency = 'weekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'yearly'

interface FrequencySpec {
  id: Frequency
  name: string
  short: string
  days: number
  /** Écart admis, en jours : week-ends et jours fériés décalent les prélèvements. */
  tolerance: number
  months: number
  perYear: number
  minCount: number
}

export const FREQUENCIES: FrequencySpec[] = [
  { id: 'weekly', name: 'Hebdomadaire', short: 'sem.', days: 7, tolerance: 1, months: 0, perYear: 52, minCount: 6 },
  { id: 'monthly', name: 'Mensuel', short: 'mois', days: 30.44, tolerance: 5, months: 1, perYear: 12, minCount: 3 },
  { id: 'bimonthly', name: 'Bimestriel', short: '2 mois', days: 60.9, tolerance: 6, months: 2, perYear: 6, minCount: 3 },
  { id: 'quarterly', name: 'Trimestriel', short: 'trim.', days: 91.3, tolerance: 8, months: 3, perYear: 4, minCount: 3 },
  { id: 'semiannual', name: 'Semestriel', short: 'sem.', days: 182.6, tolerance: 12, months: 6, perYear: 2, minCount: 2 },
  { id: 'yearly', name: 'Annuel', short: 'an', days: 365.25, tolerance: 16, months: 12, perYear: 1, minCount: 2 },
]
export const FREQUENCY = Object.fromEntries(FREQUENCIES.map((f) => [f.id, f])) as Record<Frequency, FrequencySpec>

export interface PriceChange {
  date: string
  from: number
  to: number
}

export interface Recurring {
  id: string
  merchant: string
  merchantKey: string
  category: CategoryId
  frequency: Frequency
  /** Montant d'une échéance, positif. */
  amount: number
  annualCost: number
  /** `abonnement` : résiliable. `charge` : loyer, impôts, énergie… */
  kind: 'abonnement' | 'charge'
  /** Montant qui varie d'une échéance à l'autre (énergie…). */
  variable: boolean
  active: boolean
  firstDate: string
  lastDate: string
  nextDate: string
  occurrences: EnrichedTransaction[]
  changes: PriceChange[]
}

const SAME = 0.02
const close = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= Math.max(a, b) * tolerance + 0.005
const abs = (t: EnrichedTransaction) => Math.abs(t.amount)

/** Écarte les débits répétés à quelques jours : doublons, pas échéances. */
function dropRepeats(txs: EnrichedTransaction[], within: number): EnrichedTransaction[] {
  const out: EnrichedTransaction[] = []
  for (const t of txs) {
    const last = out[out.length - 1]
    if (last && daysBetween(last.date, t.date) <= within && close(abs(last), abs(t), SAME)) continue
    out.push(t)
  }
  return out
}

/** Fréquence d'une suite de dates, en tolérant une échéance manquante ici ou là. */
export function detectFrequency(dates: string[]): Frequency | null {
  if (dates.length < 2) return null
  const gaps = dates.slice(1).map((d, i) => daysBetween(dates[i]!, d))
  const typical = median(gaps)
  const spec = FREQUENCIES.find((f) => Math.abs(typical - f.days) <= f.tolerance)
  if (!spec || dates.length < spec.minCount) return null
  let hits = 0
  let missed = 0
  for (const gap of gaps) {
    if (Math.abs(gap - spec.days) <= spec.tolerance) hits++
    else if (Math.abs(gap - 2 * spec.days) <= spec.tolerance) missed++
  }
  const regular = (hits + missed * 0.7) / gaps.length
  return regular >= (spec.id === 'weekly' ? 0.9 : 0.75) ? spec.id : null
}

/**
 * Regroupe par niveau de prix : deux abonnements chez un même marchand ont des montants distincts.
 * Tolérance serrée, sinon des achats de montants proches (un plein d'essence) formeraient une série.
 */
function priceLevels(txs: EnrichedTransaction[]): EnrichedTransaction[][] {
  const levels: EnrichedTransaction[][] = []
  for (const t of [...txs].sort((a, b) => abs(a) - abs(b))) {
    const level = levels[levels.length - 1]
    if (level && close(abs(level[0]!), abs(t), 0.005)) level.push(t)
    else levels.push([t])
  }
  return levels.map((l) => l.sort((a, b) => (a.date < b.date ? -1 : 1)))
}

/** Recolle les niveaux qui se succèdent dans le temps : c'est le même abonnement après une hausse. */
function chainLevels(levels: EnrichedTransaction[][]): EnrichedTransaction[][] {
  const chains: EnrichedTransaction[][] = []
  for (const level of levels.sort((a, b) => (a[0]!.date < b[0]!.date ? -1 : 1))) {
    const previous = chains.find((c) => {
      const last = c[c.length - 1]!
      const first = level[0]!
      if (last.date >= first.date || !close(abs(last), abs(first), 0.5)) return false
      const frequency = c.length >= 2 ? detectFrequency([...c, ...level].map((t) => t.date)) : null
      return frequency !== null
    })
    if (previous) previous.push(...level)
    else chains.push([...level])
  }
  return chains
}

function stability(txs: EnrichedTransaction[]) {
  const amounts = txs.map(abs)
  let same = 0
  for (let i = 1; i < amounts.length; i++) if (close(amounts[i - 1]!, amounts[i]!, SAME)) same++
  const mid = median(amounts)
  return {
    /** Part des échéances au même prix que la précédente. */
    fixed: same / (amounts.length - 1),
    spread: Math.max(...amounts.map((a) => Math.abs(a - mid) / mid)),
  }
}

/** Paliers de prix durables (ou dernier prélèvement), hors remises ponctuelles. */
function priceChanges(txs: EnrichedTransaction[]): PriceChange[] {
  const changes: PriceChange[] = []
  let level = abs(txs[0]!)
  for (let i = 1; i < txs.length; i++) {
    const amount = abs(txs[i]!)
    if (close(level, amount, 0.005)) continue
    const next = txs[i + 1]
    if (next && !close(amount, abs(next), 0.005)) continue
    changes.push({ date: txs[i]!.date, from: level, to: amount })
    level = amount
  }
  return changes
}

const CHARGE_CATEGORIES: CategoryId[] = ['logement', 'banque', 'epargne', 'retraits', 'sante']

function build(txs: EnrichedTransaction[], frequency: Frequency, variable: boolean, asOf: string): Recurring {
  const spec = FREQUENCY[frequency]
  const last = txs[txs.length - 1]!
  const amounts = txs.map(abs)
  const amount = round2(variable ? median(amounts.slice(-6)) : amounts[amounts.length - 1]!)
  const anchor = Math.round(median(txs.map((t) => parts(t.date)[2])))
  const next = spec.months ? addMonths(last.date, spec.months, anchor) : addDays(last.date, 7)
  return {
    id: `${last.amount < 0 ? 'out' : 'in'}:${last.merchantKey}:${frequency}:${txs[0]!.date}:${amounts[0]!.toFixed(2)}`,
    merchant: last.merchant,
    merchantKey: last.merchantKey,
    category: last.category,
    frequency,
    amount,
    annualCost: round2(amount * spec.perYear),
    kind: CHARGE_CATEGORIES.includes(last.category) || /loyer|\bpret\b|assurance/i.test(last.label) ? 'charge' : 'abonnement',
    variable,
    active: daysBetween(next, asOf) <= Math.max(spec.tolerance * 2, spec.days * 0.4),
    firstDate: txs[0]!.date,
    lastDate: last.date,
    nextDate: next,
    occurrences: txs,
    changes: variable ? [] : priceChanges(txs),
  }
}

/** Factures à montant variable : exigent un prélèvement ou une catégorie de facture. */
const isBill = (t: EnrichedTransaction) =>
  /\b(prlv|prelevement|facture|echeance)\b/i.test(t.label.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ||
  t.category === 'logement' ||
  t.category === 'abonnements'

function analyseSeries(raw: EnrichedTransaction[], asOf: string, income: boolean): Recurring | null {
  const txs = dropRepeats(raw, 4)
  if (txs.length < 2) return null
  const frequency = detectFrequency(txs.map((t) => t.date))
  if (!frequency) return null
  const { fixed, spread } = stability(txs)
  if (fixed >= 0.6 && (spread <= 0.6 || fixed >= 0.8)) return build(txs, frequency, false, asOf)
  // Deux prélèvements annuels : un seul écart, qui peut être une hausse.
  if (txs.length === 2 && spread <= 0.15) return build(txs, frequency, false, asOf)
  if (frequency === 'weekly') return null
  if (income ? spread <= 0.6 : spread <= 1 && isBill(txs[0]!)) return build(txs, frequency, true, asOf)
  return null
}

/**
 * Séries récurrentes : abonnements et charges (`income: false`) ou revenus réguliers (`income: true`).
 * `asOf` est la date du dernier relevé, qui sert à savoir si la série est toujours active.
 */
export function detectRecurring(transactions: EnrichedTransaction[], asOf: string, income = false): Recurring[] {
  const relevant = transactions.filter((t) => (income ? t.amount > 0 : t.amount < 0) && (income || t.category !== 'retraits'))
  const found: Recurring[] = []
  for (const group of groupBy(relevant, (t) => t.merchantKey).values()) {
    if (group.length < 2) continue
    const txs = [...group].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    const whole = analyseSeries(txs, asOf, income)
    if (whole) {
      found.push(whole)
      continue
    }
    for (const chain of chainLevels(priceLevels(txs))) {
      const series = chain.length >= 3 ? analyseSeries(chain, asOf, income) : null
      if (series) found.push(series)
    }
  }
  return found.sort((a, b) => b.annualCost - a.annualCost)
}

/** Économie annuelle si les séries cochées sont résiliées. */
export function simulateSavings(subscriptions: Recurring[], cancelled: ReadonlySet<string>) {
  let before = 0
  let saved = 0
  for (const s of subscriptions) {
    before += s.annualCost
    if (cancelled.has(s.id)) saved += s.annualCost
  }
  return { before: round2(before), saved: round2(saved), after: round2(before - saved), monthly: round2(saved / 12) }
}
