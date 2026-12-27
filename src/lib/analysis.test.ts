import { describe, expect, it, test } from 'vitest'
import { analyse } from './analysis'
import { extractTransactions, readStatement } from './csv'
import { demoEndDate, generateDemoCsv } from './demo'
import { EMPTY } from './storage'
import { computeFlow } from './summary'
import { txs } from './testing'

const demo = (today: string) => {
  const statement = readStatement(generateDemoCsv(today))
  return analyse({ ...EMPTY, transactions: extractTransactions(statement, statement.mapping).transactions })
}

describe('démo de bout en bout', () => {
  test.each(['2026-12-27', '2026-03-02', '2027-02-28', '2028-02-29'])('au %s', (today) => {
    const a = demo(today)
    expect(a.asOf <= demoEndDate(today)).toBe(true)
    expect(a.months).toHaveLength(12)
    expect(a.transactions.filter((t) => t.category === 'autres')).toEqual([])
    const subs = a.subscriptions.map((s) => s.merchant).sort()
    expect(subs).toEqual(['Adobe', 'Apple', 'Basic-Fit', 'Canal+', 'Disney+', 'Freebox', 'Le Monde', 'Netflix', 'Sosh', 'Spotify'])
    expect(a.subscriptions.filter((s) => !s.active).map((s) => s.merchant)).toEqual(['Disney+'])
    const of = (type: string) => a.alerts.filter((x) => x.type === type).map((x) => x.merchant)
    expect(of('duplicate')).toEqual(['Decathlon', 'Sushi Shop Lyon'])
    expect(of('price').sort()).toEqual(['Freebox', 'Le Monde', 'Netflix', 'Spotify'])
    expect(of('unusual')).toEqual(expect.arrayContaining(['Garage des Brotteaux', 'Darty', 'Monoprix']))
    expect(a.forecast!.upcoming.length).toBeGreaterThan(2)
  })
})

describe('computeFlow', () => {
  it('équilibre revenus, dépenses, épargne et reste', () => {
    const f = computeFlow(txs(['2025-01-01', 'SALAIRE', 2000], ['2025-01-02', 'ZARA', -100], ['2025-01-03', 'ZARA', 30], ['2025-01-04', 'VIR LIVRET A', -200]))
    expect(f).toEqual({ income: 2000, spending: 70, saved: 200, left: 1730, categories: [{ category: 'shopping', amount: 70 }] })
  })
})

it('un relevé vide ne casse rien', () => {
  const a = analyse(EMPTY)
  expect([a.months, a.alerts, a.forecast]).toEqual([[], [], null])
})
