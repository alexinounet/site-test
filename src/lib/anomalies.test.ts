import { describe, expect, it } from 'vitest'
import { detectDuplicates, detectPriceIncreases, detectUnusual } from './anomalies'
import { detectRecurring } from './recurring'
import { monthly, txs } from './testing'

const END = '2025-12-31'

describe('detectDuplicates', () => {
  it('même marchand, même montant, à trois jours au plus', () => {
    const [d, ...rest] = detectDuplicates(txs(['2025-03-01', 'DECATHLON LYON', -64.9], ['2025-03-02', 'CB DECATHLON LYON', -64.9]))
    expect(rest).toEqual([])
    expect(d).toMatchObject({ merchant: 'Decathlon', impact: 64.9, gap: 1 })
  })
  it('ignore montants différents et achats éloignés', () => {
    expect(detectDuplicates(txs(['2025-03-01', 'ZARA', -20], ['2025-03-01', 'ZARA', -21], ['2025-03-09', 'ZARA', -20]))).toEqual([])
  })
  it('ignore un achat déjà remboursé', () => {
    expect(detectDuplicates(txs(['2025-03-01', 'ZARA', -20], ['2025-03-01', 'ZARA', -20], ['2025-03-10', 'ZARA', 20]))).toEqual([])
  })
  it('ignore une habitude quotidienne au même prix', () => {
    const coffees = Array.from({ length: 8 }, (_, i): [string, string, number] => [`2025-03-0${i + 1}`, 'CAFE DU COIN', -2.5])
    expect(detectDuplicates(txs(...coffees))).toEqual([])
  })
})

describe('detectPriceIncreases', () => {
  const increases = (amount: (m: number) => number) => detectPriceIncreases(detectRecurring(txs(...monthly('SPOTIFY', amount)), END))
  it('chiffre la hausse et son surcoût annuel', () => {
    const [a] = increases((m) => (m < 9 ? -10 : -12))
    expect(a).toMatchObject({ date: '2025-09-05', from: 10, to: 12, impact: 24 })
    expect(a!.percent).toBeCloseTo(20)
  })
  it('signale une hausse dès le dernier prélèvement', () => expect(increases((m) => (m < 12 ? -10 : -12))).toHaveLength(1))
  it('ignore les baisses et les remises d’un seul mois', () => {
    expect(increases((m) => (m < 9 ? -12 : -10))).toEqual([])
    expect(increases((m) => (m === 5 ? -6 : -12))).toEqual([])
  })
})

describe('detectUnusual', () => {
  const groceries = monthly('MONOPRIX', (m) => -(30 + (m % 5) * 4))
  it('compare au marchand quand il a un historique', () => {
    const [a, ...rest] = detectUnusual(txs(...groceries, ['2025-11-20', 'MONOPRIX', -190]), [])
    expect(rest).toEqual([])
    expect(a).toMatchObject({ scope: 'merchant', impact: 190 })
  })
  it('compare à la catégorie pour un nouveau marchand', () => {
    const [a] = detectUnusual(txs(...groceries, ['2025-11-20', 'PICARD', -260]), [])
    expect(a).toMatchObject({ scope: 'category', merchant: 'Picard' })
  })
  it('laisse passer les variations ordinaires, l’épargne et les séries récurrentes', () => {
    const t = txs(...groceries, ['2025-11-20', 'MONOPRIX', -58], ['2025-11-21', 'VIR LIVRET A', -2000], ...monthly('VIR LOYER AGENCE', -900))
    expect(detectUnusual(t, detectRecurring(t, END))).toEqual([])
  })
})
