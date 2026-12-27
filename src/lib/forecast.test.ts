import { describe, expect, it } from 'vitest'
import { forecastEndOfMonth, latestBalance, upcomingItems } from './forecast'
import { detectRecurring } from './recurring'
import { monthly, txs } from './testing'

describe('latestBalance', () => {
  it('ajoute les opérations postérieures au dernier solde connu', () => {
    const base = { label: 'x' }
    expect(
      latestBalance([
        { ...base, id: '1', date: '2025-01-01', amount: -5, balance: 100 },
        { ...base, id: '2', date: '2025-01-03', amount: -20 },
      ]),
    ).toEqual({ date: '2025-01-03', balance: 80 })
  })
  it('renvoie null sans colonne solde', () => expect(latestBalance(txs(['2025-01-01', 'x', -5]))).toBeNull())
})

describe('prévision', () => {
  // Loyer le 3, Netflix le 20, salaire le 28, 2 × 20 € de courses ; arrêt au 18 décembre.
  const history = txs(
    ...monthly('VIR LOYER AGENCE', -700, 3),
    ...monthly('NETFLIX.COM', -15, 20, 1, 11),
    ...monthly('VIR SALAIRE ACME', 2000, 28, 1, 11),
    ...monthly('MARCHE', -20, 21, 1, 11),
    ...monthly('MARCHE', -20, 27, 1, 11),
    ['2025-12-18', 'BOULANGERIE', -3],
  )
  const asOf = '2025-12-18'
  const expenses = detectRecurring(history, asOf)
  const incomes = detectRecurring(history, asOf, true)

  it('liste seulement les échéances restantes du mois', () => {
    expect(upcomingItems(expenses, -1, asOf, '2025-12-31').map((u) => [u.date, u.merchant, u.amount])).toEqual([['2025-12-20', 'Netflix', -15]])
  })

  it('additionne échéances, salaire et dépenses courantes', () => {
    const f = forecastEndOfMonth(history, expenses, incomes, { date: asOf, balance: 500 })
    expect(f.monthEnd).toBe('2025-12-31')
    expect(f.variableSpending).toBeCloseTo(40)
    expect(f.endBalance).toBeCloseTo(500 - 15 + 2000 - 40, 1)
    expect(f.low).toBeLessThanOrEqual(f.endBalance)
    expect(f.high).toBeGreaterThanOrEqual(f.endBalance)
  })

  it('reconstitue le passé du mois et projette la suite', () => {
    const f = forecastEndOfMonth(history, expenses, incomes, { date: asOf, balance: 500 })
    expect(f.points).toHaveLength(31)
    expect(f.points[0]).toMatchObject({ date: '2025-12-01', balance: 1203, projected: false })
    expect(f.points.filter((p) => p.projected)).toHaveLength(13)
  })

  it('compte une échéance en retard de quelques jours', () => {
    const late = upcomingItems(expenses, -1, '2025-12-22', '2025-12-31')
    expect(late).toEqual([expect.objectContaining({ date: '2025-12-23', merchant: 'Netflix' })])
  })

  it('la fourchette va du mois le plus dépensier au plus économe', () => {
    const t = txs(
      ...[60, 20, 40].flatMap((amount, i): [string, string, number][] => [
        [`2025-0${i + 1}-01`, 'MONOPRIX', -1],
        [`2025-0${i + 1}-20`, 'MONOPRIX', -amount],
      ]),
      ['2025-04-10', 'MONOPRIX', -1],
    )
    const f = forecastEndOfMonth(t, [], [], { date: '2025-04-10', balance: 100 })
    expect([f.low, f.endBalance, f.high]).toEqual([40, 60, 80])
  })

  it('le dernier jour du mois, la prévision est le solde', () => {
    const t = txs(['2025-11-10', 'MONOPRIX', -30], ['2025-12-31', 'MONOPRIX', -30])
    const f = forecastEndOfMonth(t, [], [], { date: '2025-12-31', balance: 321 })
    expect([f.endBalance, f.low, f.high]).toEqual([321, 321, 321])
  })
})
