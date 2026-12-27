import { detectAlerts } from './anomalies'
import { forecastEndOfMonth, latestBalance } from './forecast'
import { enrich } from './merchant'
import { detectRecurring } from './recurring'
import type { AppData } from './storage'
import { monthlyTotals } from './summary'

/** Chaîne complète : opérations brutes → tout ce qu'affiche l'interface. */
export function analyse(data: Pick<AppData, 'transactions' | 'rules' | 'overrides' | 'manualBalance'>) {
  const transactions = enrich(data.transactions, data.rules, data.overrides)
  const asOf = transactions[transactions.length - 1]?.date ?? ''
  const recurring = detectRecurring(transactions, asOf)
  const incomes = detectRecurring(transactions, asOf, true)
  const known = latestBalance(data.transactions)
  const manual = data.manualBalance && data.manualBalance.date === asOf ? data.manualBalance : null
  const balance = manual ?? known
  return {
    transactions,
    asOf,
    recurring,
    subscriptions: recurring.filter((r) => r.kind === 'abonnement'),
    charges: recurring.filter((r) => r.kind === 'charge' && r.category !== 'epargne'),
    alerts: detectAlerts(transactions, recurring),
    months: monthlyTotals(transactions),
    balance,
    forecast: balance && transactions.length ? forecastEndOfMonth(transactions, recurring, incomes, balance) : null,
  }
}

export type Analysis = ReturnType<typeof analyse>
