import { describe, expect, it, test } from 'vitest'
import { detectDateFormat, detectDecimal, parseAmount, parseDate } from './parsers'

describe('parseAmount', () => {
  test.each([
    ['12,50', 12.5],
    ['-12,50', -12.5],
    ['−12,50 €', -12.5],
    ['1 234,56 €', 1234.56],
    ['1\u00a0234,56', 1234.56],
    ['1\u202f234,56', 1234.56],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ["1'234.50 CHF", 1234.5],
    ['12,50-', -12.5],
    ['(12,50)', -12.5],
    ['+2 480,00', 2480],
    ['45,00 D', -45],
    ['45,00 CR', 45],
    ['EUR 9,99', 9.99],
    ['1.234.567', 1234567],
    ['1.234', 1234],
    ['850', 850],
  ])('%s → %d', (raw, expected) => expect(parseAmount(raw)).toBe(expected))

  test.each(['', 'abc', '12/03/2025', '1,2,3.4.5', '-', '€'])('rejette « %s »', (raw) =>
    expect(parseAmount(raw)).toBeNull(),
  )
})

describe('detectDecimal', () => {
  it('tranche les valeurs ambiguës grâce au reste de la colonne', () => {
    expect(detectDecimal(['1.234', '12,50', '8,99'])).toBe(',')
    expect(detectDecimal(['1,234', '12.50', '8.99'])).toBe('.')
  })
  it('lit « 1,234 » isolé comme un millier', () => {
    expect(detectDecimal(['1,234', '2,500'])).toBe('.')
  })
})

describe('dates', () => {
  test.each([
    ['31/12/2025', 'DMY', '2025-12-31'],
    ['31.12.25', 'DMY', '2025-12-31'],
    ['1-2-2025', 'DMY', '2025-02-01'],
    ['2025-12-31', 'YMD', '2025-12-31'],
    ['2025-12-31 14:05:22', 'YMD', '2025-12-31'],
    ['2025-12-31T14:05:22Z', 'YMD', '2025-12-31'],
    ['20251231', 'COMPACT', '2025-12-31'],
    ['12 janv. 2025', 'TEXT', '2025-01-12'],
    ['1er août 2025', 'TEXT', '2025-08-01'],
    ['3 juin 2025', 'TEXT', '2025-06-03'],
    ['3 juil. 2025', 'TEXT', '2025-07-03'],
    ['5 Dez 2025', 'TEXT', '2025-12-05'],
  ] as const)('%s (%s)', (raw, format, expected) => expect(parseDate(raw, format)).toBe(expected))

  it('refuse les dates impossibles', () => {
    expect(parseDate('30/02/2025', 'DMY')).toBeNull()
    expect(parseDate('2025-13-01', 'YMD')).toBeNull()
  })
  it('préfère jour/mois quand les deux lectures sont possibles', () => {
    expect(detectDateFormat(['03/04/2025', '05/06/2025']).format).toBe('DMY')
  })
  it('bascule en mois/jour si une date l’impose', () => {
    expect(detectDateFormat(['03/14/2025', '05/06/2025']).format).toBe('MDY')
  })
})
