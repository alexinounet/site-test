import { isValidDate, iso } from './dates'
import { normalize } from './text'

/* ───────────────────────────── Montants ───────────────────────────── */

export type DecimalSeparator = ',' | '.'

const CURRENCY = /€|\$|£|\b(?:eur|euros?|chf|usd|gbp)\b|(?<=\d)(?:eur|chf|usd|gbp)|fr\.(?=\s*\d)/gi

/** Retire devise, espaces (y compris insécables) et apostrophes suisses. */
const strip = (raw: string) =>
  raw
    .replace(CURRENCY, '')
    .replace(/[\s'’`]/g, '')
    .replace(/[−–—]/g, '-')

/**
 * Déduit le séparateur décimal d'une colonne entière. « 1.234 » seul est ambigu ;
 * les autres valeurs de la colonne permettent de trancher.
 */
export function detectDecimal(values: string[]): DecimalSeparator {
  let comma = 0
  let dot = 0
  let weakComma = 0
  let weakDot = 0
  for (const raw of values) {
    const v = strip(raw).replace(/[^\d.,]/g, '')
    const lastComma = v.lastIndexOf(',')
    const lastDot = v.lastIndexOf('.')
    if (lastComma < 0 && lastDot < 0) continue
    if (lastComma >= 0 && lastDot >= 0) {
      if (lastComma > lastDot) comma += 2
      else dot += 2
      continue
    }
    const sep = lastComma >= 0 ? ',' : '.'
    const pieces = v.split(sep)
    const tail = pieces[pieces.length - 1]!.length
    if (pieces.length > 2) {
      // Séparateur répété : ce sont des milliers.
      if (sep === ',') dot++
      else comma++
    } else if (tail === 3) {
      if (sep === ',') weakComma++
      else weakDot++
    } else if (sep === ',') comma++
    else dot++
  }
  if (comma !== dot) return comma > dot ? ',' : '.'
  // Uniquement des groupes de 3 chiffres : aucune banque n'exporte 3 décimales.
  if (weakComma !== weakDot) return weakComma > weakDot ? '.' : ','
  return ','
}

/** Convertit « 1 234,56 € », « 1.234,56- », « (12,50) », « 1'234.50 »… ou renvoie null. */
export function parseAmount(raw: string, decimal: DecimalSeparator = detectDecimal([raw])): number | null {
  let v = strip(raw)
  if (!v) return null
  let sign = 1
  const paren = v.match(/^\((.+)\)$/)
  if (paren) {
    sign = -1
    v = paren[1]!
  }
  const side = v.match(/^(.*\d)(DB?|DR|CR?)$/i)
  if (side) {
    if (/^D/i.test(side[2]!)) sign = -1
    v = side[1]!
  }
  if (/^-/.test(v)) {
    sign *= -1
    v = v.slice(1)
  } else if (/^\+/.test(v)) v = v.slice(1)
  if (/-$/.test(v)) {
    sign *= -1
    v = v.slice(0, -1)
  } else if (/\+$/.test(v)) v = v.slice(0, -1)
  if (!/^(?:\d[\d.,]*|[.,]\d+)$/.test(v)) return null
  const thousands = decimal === ',' ? '.' : ','
  v = v.split(thousands).join('')
  if (v.split(decimal).length > 2) return null
  const n = Number(v.replace(decimal, '.'))
  if (!Number.isFinite(n)) return null
  return n === 0 ? 0 : sign * n
}

/* ────────────────────────────── Dates ─────────────────────────────── */

export type DateFormat = 'DMY' | 'YMD' | 'MDY' | 'COMPACT' | 'TEXT'

export const DATE_FORMAT_LABEL: Record<DateFormat, string> = {
  DMY: 'JJ/MM/AAAA',
  YMD: 'AAAA-MM-JJ',
  MDY: 'MM/JJ/AAAA',
  COMPACT: 'AAAAMMJJ',
  TEXT: '12 janv. 2025',
}

/** Préfixes de mois (français, anglais, allemand, espagnol, italien), sans accents. */
const MONTHS: [RegExp, number][] = [
  [/^(jan|ene|gen)/, 1],
  [/^(fe[bv])/, 2],
  [/^(mar|maer)/, 3],
  [/^(av|apr|abr)/, 4],
  [/^(mai|may|mag)/, 5],
  [/^(juin|jun|giu)/, 6],
  [/^(juil|jul|lug)/, 7],
  [/^(ao|aug|ago)/, 8],
  [/^(se[pt])/, 9],
  [/^(o[ck]t|ott)/, 10],
  [/^(nov)/, 11],
  [/^(de[cz]|dic)/, 12],
]

const year = (s: string) => (s.length === 2 ? (Number(s) < 70 ? 2000 : 1900) + Number(s) : Number(s))

export function parseDate(raw: string, format: DateFormat): string | null {
  const v = raw.trim().replace(/[T ]\d{1,2}[:h]\d{2}.*$/i, '')
  let y: number, m: number, d: number
  if (format === 'TEXT') {
    const t = normalize(v).match(/^(?:[a-z]+\.?,? )?(\d{1,2})(?:er)?[ .-]*([a-z]{3,})[ .,-]*(\d{4}|\d{2})$/)
    if (!t) return null
    d = Number(t[1])
    m = MONTHS.find(([re]) => re.test(t[2]!))?.[1] ?? 0
    y = year(t[3]!)
  } else if (format === 'COMPACT') {
    const t = v.match(/^(\d{4})(\d{2})(\d{2})$/)
    if (!t) return null
    ;[y, m, d] = [Number(t[1]), Number(t[2]), Number(t[3])]
  } else if (format === 'YMD') {
    const t = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)
    if (!t) return null
    ;[y, m, d] = [Number(t[1]), Number(t[2]), Number(t[3])]
  } else {
    const t = v.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/)
    if (!t) return null
    const [a, b] = [Number(t[1]), Number(t[2])]
    ;[d, m] = format === 'DMY' ? [a, b] : [b, a]
    y = year(t[3]!)
  }
  return isValidDate(y, m, d) ? iso(y, m, d) : null
}

/** Meilleur format pour une colonne ; à égalité, le jour d'abord (convention européenne). */
export function detectDateFormat(values: string[]): { format: DateFormat; ratio: number } {
  const filled = values.filter((v) => v.trim())
  let best: { format: DateFormat; ratio: number } = { format: 'DMY', ratio: 0 }
  if (!filled.length) return best
  for (const format of ['DMY', 'YMD', 'COMPACT', 'TEXT', 'MDY'] as const) {
    const ratio = filled.filter((v) => parseDate(v, format)).length / filled.length
    if (ratio > best.ratio) best = { format, ratio }
  }
  return best
}
