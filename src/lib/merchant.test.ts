import { describe, expect, it, test } from 'vitest'
import { cleanLabel, enrich, identify } from './merchant'

describe('identify', () => {
  test.each([
    ['PAIEMENT CB 03/11 NETFLIX.COM', 'Netflix', 'abonnements'],
    ['CARTE 12/11/25 UBER *EATS CB*4521', 'Uber Eats', 'restaurants'],
    ['UBER *TRIP', 'Uber', 'transport'],
    ['AMZN PRIME FR', 'Amazon Prime', 'abonnements'],
    ['AMAZON EU SARL', 'Amazon', 'shopping'],
    ['PRLV SEPA EDF CLIENTS PARTICULIERS', 'EDF', 'logement'],
    ['TOTAL ACCESS LYON', 'TotalEnergies station', 'transport'],
    ['VIR PERMANENT LIVRET A', 'Livret A', 'epargne'],
    ['MIGROS LAUSANNE GARE', 'Migros', 'courses'],
    ['RETRAIT DAB CAISSE D EPARGNE', 'Retrait Dab Caisse', 'retraits'],
  ])('%s → %s / %s', (label, merchant, category) => {
    expect(identify(label, false)).toMatchObject({ merchant, category })
  })
  it('un crédit inconnu est un revenu, un remboursement reste dans sa catégorie', () => {
    expect(identify('VIR SEPA RECU M DUPONT', true).category).toBe('revenus')
    expect(identify('REMBOURSEMENT ZARA', true).category).toBe('shopping')
  })
})

it('cleanLabel efface dates, références et numéros de carte', () => {
  const a = cleanLabel('PRLV SEPA GYM CLUB REF 8842A71 DU 03/11/2025')
  expect(a).toBe(cleanLabel('PRLV SEPA GYM CLUB REF 9917B02 DU 03/12/2025'))
  expect(a).toBe('gym club')
})

describe('enrich', () => {
  const t = [
    { id: 'a', date: '2025-01-01', label: 'CB LE PETIT COIN', amount: -10 },
    { id: 'b', date: '2025-02-01', label: 'CB LE PETIT COIN', amount: -12 },
  ]
  it('mémorise une règle par marchand, qu’une correction ponctuelle surclasse', () => {
    expect(enrich(t)[0]!.category).toBe('autres')
    const key = enrich(t)[0]!.merchantKey
    const r = enrich(t, { [key]: 'restaurants' }, { b: 'loisirs' })
    expect(r.map((x) => [x.category, x.source])).toEqual([
      ['restaurants', 'rule'],
      ['loisirs', 'manual'],
    ])
  })
  it('ignore une catégorie inconnue venue du stockage', () => {
    expect(enrich(t, {}, { a: 'zzz' as never })[0]!.category).toBe('autres')
  })
})
