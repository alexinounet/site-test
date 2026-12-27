import { parts } from './dates'

const cache = new Map<string, Intl.NumberFormat>()

export function formatMoney(value: number, currency = 'EUR', decimals: 0 | 2 = 2): string {
  const key = `${currency}${decimals}`
  let f = cache.get(key)
  if (!f) {
    f = new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
    cache.set(key, f)
  }
  // Évite « -0 € » et remplace l'espace fine, absente de nombreuses polices.
  return f.format(Math.abs(value) < 0.5 / 10 ** decimals ? 0 : value).replace(/\u202f/g, '\u00a0').replace(/^-/, '−')
}

const utc = (date: string) => {
  const [y, m, d] = parts(date)
  return new Date(Date.UTC(y, m - 1, d || 1))
}
const dateFormat = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options })
  // Le jour ne se sépare pas de son mois en fin de ligne.
  return (date: string) => f.format(utc(date)).replace(' ', '\u00a0')
}

export const formatDay = dateFormat({ day: 'numeric', month: 'short' })
export const formatDate = dateFormat({ day: 'numeric', month: 'short', year: 'numeric' })
export const formatLongDay = dateFormat({ day: 'numeric', month: 'long' })
const monthLong = dateFormat({ month: 'long', year: 'numeric' })
const monthShort = dateFormat({ month: 'short' })
export const formatMonth = (month: string) => monthLong(`${month}-01`)
export const formatMonthShort = (month: string) => monthShort(`${month}-01`)

export const formatPercent = (value: number) => `${value.toLocaleString('fr-FR', { maximumFractionDigits: value < 10 ? 1 : 0 })} %`
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
