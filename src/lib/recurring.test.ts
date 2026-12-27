import { describe, expect, it } from 'vitest'
import { detectFrequency, detectRecurring, simulateSavings } from './recurring'
import { monthly, txs } from './testing'

const END = '2025-12-31'

describe('detectFrequency', () => {
  it('tolère les décalages de week-end et une échéance manquante', () => {
    expect(detectFrequency(['2025-01-05', '2025-02-07', '2025-03-05', '2025-05-05', '2025-06-06'])).toBe('monthly')
  })
  it('reconnaît hebdomadaire, trimestriel et annuel', () => {
    expect(detectFrequency(['2025-01-01', '2025-01-08', '2025-01-15', '2025-01-22', '2025-01-29', '2025-02-05'])).toBe('weekly')
    expect(detectFrequency(['2025-01-13', '2025-04-13', '2025-07-13'])).toBe('quarterly')
    expect(detectFrequency(['2024-03-02', '2025-03-01'])).toBe('yearly')
  })
  it('refuse les dates irrégulières ou trop rares', () => {
    expect(detectFrequency(['2025-01-01', '2025-02-01'])).toBeNull()
    expect(detectFrequency(['2025-01-01', '2025-01-20', '2025-03-15', '2025-03-18'])).toBeNull()
  })
})

describe('detectRecurring', () => {
  it('abonnement mensuel : coût annuel et prochaine échéance', () => {
    const [r] = detectRecurring(txs(...monthly('NETFLIX.COM', -13.49)), END)
    expect(r).toMatchObject({ merchant: 'Netflix', frequency: 'monthly', amount: 13.49, annualCost: 161.88, kind: 'abonnement', active: true, nextDate: '2026-01-05' })
  })

  it('après une hausse, le coût annuel suit le nouveau prix', () => {
    const [r] = detectRecurring(txs(...monthly('NETFLIX.COM', (m) => (m < 7 ? -13.49 : -14.99))), END)
    expect(r!.annualCost).toBe(179.88)
    expect(r!.changes).toEqual([{ date: '2025-07-05', from: 13.49, to: 14.99 }])
  })

  it('sépare deux abonnements chez le même marchand', () => {
    const found = detectRecurring(txs(...monthly('APPLE.COM/BILL', -2.99, 3), ...monthly('APPLE.COM/BILL', -10.99, 19)), END)
    expect(found.map((r) => r.amount)).toEqual([10.99, 2.99])
  })

  it('retrouve un abonnement noyé dans des achats', () => {
    const found = detectRecurring(
      txs(...monthly('GOOGLE PLAY', -4.99, 12), ['2025-02-20', 'GOOGLE PLAY', -31], ['2025-05-02', 'GOOGLE PLAY', -12.5], ['2025-09-28', 'GOOGLE PLAY', -7.2]),
      END,
    )
    expect(found.map((r) => [r.amount, r.frequency])).toEqual([[4.99, 'monthly']])
  })

  it('n’est pas trompé par un double prélèvement', () => {
    const [r] = detectRecurring(txs(...monthly('SPOTIFY', -11.12), ['2025-06-06', 'SPOTIFY', -11.12]), END)
    expect(r).toMatchObject({ frequency: 'monthly', annualCost: 133.44 })
  })

  it('marque comme terminé ce qui a cessé', () => {
    const [r] = detectRecurring(txs(...monthly('DISNEY PLUS', -9.99, 7, 1, 6)), END)
    expect(r!.active).toBe(false)
  })

  it('classe loyer et énergie en charges, même à montant variable', () => {
    const found = detectRecurring(
      txs(...monthly('VIR LOYER AGENCE', -745), ...monthly('PRLV SEPA EDF', (m) => -(50 + ((m * 17) % 40)))),
      END,
    )
    expect(found.map((r) => [r.merchant, r.kind, r.variable])).toEqual([
      ['Loyer Agence', 'charge', false],
      ['EDF', 'charge', true],
    ])
  })

  it('ne prend pas les courses ni l’essence pour des abonnements', () => {
    const amounts = [-32.1, -48.63, -21.9, -61.2, -48.11, -37.4, -55.8, -29.3, -44.7, -51.6, -45.58, -39.9]
    const found = detectRecurring(
      txs(...monthly('CARREFOUR CITY', (m) => amounts[m - 1]!, 4), ...monthly('TOTAL ACCESS', (m) => amounts[12 - m]!, 20)),
      END,
    )
    expect(found).toEqual([])
  })

  it('détecte un salaire comme revenu régulier', () => {
    const [r] = detectRecurring(txs(...monthly('VIR SALAIRE ACME', (m) => (m === 12 ? 3100 : 2460), 28)), END, true)
    expect(r).toMatchObject({ frequency: 'monthly' })
  })
})

describe('simulateSavings', () => {
  const subs = detectRecurring(txs(...monthly('NETFLIX.COM', -10), ...monthly('SPOTIFY', -5)), END)
  it('additionne uniquement les abonnements cochés', () => {
    const netflix = subs.find((s) => s.merchant === 'Netflix')!
    expect(simulateSavings(subs, new Set([netflix.id, 'inconnu']))).toEqual({ before: 180, saved: 120, after: 60, monthly: 10 })
    expect(simulateSavings(subs, new Set()).saved).toBe(0)
  })
})
