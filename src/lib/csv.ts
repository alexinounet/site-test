import {
  detectDateFormat,
  detectDecimal,
  parseAmount,
  parseDate,
  type DateFormat,
  type DecimalSeparator,
} from './parsers'
import { normalize, round2 } from './text'
import type { Transaction } from './types'

/** Décode un fichier : UTF-8, UTF-16 (BOM) ou Windows-1252, fréquent chez les banques françaises. */
export function decodeFile(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

/** Analyseur CSV : guillemets, guillemets doublés, retours à la ligne dans une cellule. */
export function parseCsv(text: string, delimiter: string, maxRows = Infinity): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const src = text.replace(/^\uFEFF/, '')
  const endRow = () => {
    row.push(cell.trim())
    if (row.some((c) => c)) rows.push(row)
    row = []
    cell = ''
  }
  for (let i = 0; i < src.length && rows.length < maxRows; i++) {
    const ch = src[i]!
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += ch
    } else if (ch === '"' && cell.trim() === '') {
      quoted = true
      cell = ''
    } else if (ch === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      endRow()
    } else cell += ch
  }
  if (rows.length < maxRows) endRow()
  return rows
}

export type Delimiter = ';' | ',' | '\t' | '|'
export const DELIMITER_LABEL: Record<Delimiter, string> = {
  ';': 'point-virgule',
  ',': 'virgule',
  '\t': 'tabulation',
  '|': 'barre verticale',
}

const looksLikeDate = (v: string) =>
  (['DMY', 'YMD', 'MDY', 'TEXT', 'COMPACT'] as const).some((f) => parseDate(v, f) !== null)

function modalLength(rows: string[][]): number {
  const counts = new Map<number, number>()
  for (const r of rows) counts.set(r.length, (counts.get(r.length) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0
}

export function detectDelimiter(text: string): Delimiter {
  let best: Delimiter = ';'
  let bestScore = 0
  for (const d of [';', '\t', ',', '|'] as const) {
    const rows = parseCsv(text, d, 80)
    const width = modalLength(rows)
    if (width < 2) continue
    const consistency = rows.filter((r) => r.length === width).length / rows.length
    // Un bon découpage isole des cellules qui sont exactement des dates.
    const dated = rows.filter((r) => r.some(looksLikeDate)).length / rows.length
    const score = consistency * Math.min(width, 12) * (1 + 4 * dated)
    if (score > bestScore) {
      best = d
      bestScore = score
    }
  }
  return best
}

/* ─────────────────────── Détection des colonnes ─────────────────────── */

export interface ColumnMapping {
  date: number
  label: number
  amount: number
  debit: number
  credit: number
  balance: number
  /** Colonne « sens » : débit / crédit en toutes lettres. */
  direction: number
  fee: number
  status: number
  currency: number
}

export type Role = keyof ColumnMapping

const NONE: ColumnMapping = {
  date: -1,
  label: -1,
  amount: -1,
  debit: -1,
  credit: -1,
  balance: -1,
  direction: -1,
  fee: -1,
  status: -1,
  currency: -1,
}

const HEADERS: [Role, RegExp, number][] = [
  ['date', /^(date|datum|fecha|data)$/, 10],
  ['date', /date.*(operation|comptable|transaction)|completed date|booking date|buchung(stag|sdatum)|date d.execution/, 11],
  ['date', /date|datum|fecha|buchungstag/, 6],
  ['date', /date.*valeur|value date|valuta|started date/, 4],
  ['label', /libelle|description|intitule|designation|texte de notification|avisierungstext/, 10],
  ['label', /detail|merchant|payee|marchand|tiers|beneficiaire|motif|concepto|descrizione|verwendungszweck|objet/, 8],
  ['label', /communication|nom|name|label|reference|type|informations?/, 4],
  ['direction', /^(sens|direction|debit ?\/ ?credit|credit ?\/ ?debit|d\/c)$/, 12],
  ['debit', /debit|depense|sortie|lastschrift|belastung|paid out|money out|addebit|cargo/, 10],
  ['credit', /credit|recette|entree|gutschrift|paid in|money in|accredit|abono/, 10],
  ['balance', /solde|balance|saldo|kontostand/, 11],
  ['amount', /montant|amount|betrag|importe|importo|valeur en|somme/, 9],
  ['fee', /^(fee|frais|commission)s?$/, 9],
  ['status', /^(state|status|statut|etat)$/, 9],
  ['currency', /devise|currency|wahrung|waehrung|divisa/, 12],
]

function headerScores(header: string): Map<Role, number> {
  const h = normalize(header).replace(/[_"]/g, ' ')
  const out = new Map<Role, number>()
  if (!h || h.length > 45) return out
  for (const [role, re, score] of HEADERS) {
    if (!re.test(h)) continue
    // La règle « date de valeur » abaisse volontairement le score de la règle générique.
    if (role === 'date' && score === 4) out.set(role, 4)
    else out.set(role, Math.max(out.get(role) ?? 0, score))
  }
  return out
}

interface Profile {
  filled: number
  dateRatio: number
  amountRatio: number
  /** Part des valeurs portant un signe ou des décimales. */
  money: number
  length: number
  letters: number
}

function profile(rows: string[][], col: number): Profile {
  const values = rows.map((r) => r[col] ?? '').filter(Boolean)
  const n = values.length || 1
  const decimal = detectDecimal(values)
  const amounts = values.filter((v) => {
    const a = parseAmount(v, decimal)
    return a !== null && Math.abs(a) < 1e8
  })
  return {
    filled: values.length / (rows.length || 1),
    dateRatio: values.length ? detectDateFormat(values).ratio : 0,
    amountRatio: amounts.length / n,
    money: values.filter((v) => /^[-+−(]|[.,]\d{1,2}\D*$|[-+]$/.test(v.trim())).length / n,
    length: values.reduce((a, v) => a + v.length, 0) / n,
    letters: values.filter((v) => /[a-zà-ÿ]{3}/i.test(v)).length / n,
  }
}

export function detectHeaderRow(rows: string[][]): number {
  let best = -1
  let bestScore = 1
  rows.slice(0, 40).forEach((row, i) => {
    // Une ligne d'en-tête ne contient ni date ni montant décimal.
    if (row.some((c) => looksLikeDate(c) || /^[-+]?\d[\d .]*[.,]\d{2}$/.test(c))) return
    const score = row.filter((c) => headerScores(c).size > 0).length
    if (score > bestScore) {
      best = i
      bestScore = score
    }
  })
  return best
}

export function detectColumns(headers: string[] | null, data: string[][]): ColumnMapping {
  const sample = data.slice(0, 200)
  const width = Math.max(headers?.length ?? 0, modalLength(sample))
  const profiles = Array.from({ length: width }, (_, i) => profile(sample, i))
  const mapping: ColumnMapping = { ...NONE }
  const taken = new Set<number>()

  const numeric = (p: Profile) => p.filled === 0 || p.amountRatio >= 0.8
  const fits: Record<Role, (p: Profile) => boolean> = {
    date: (p) => p.dateRatio >= 0.8 && p.filled > 0.5,
    label: (p) => p.letters >= 0.5 && p.filled > 0.5,
    amount: (p) => p.amountRatio >= 0.8 && p.filled > 0.5,
    debit: numeric,
    credit: numeric,
    balance: (p) => p.amountRatio >= 0.8 && p.filled > 0,
    direction: (p) => p.letters >= 0.5 || p.length <= 2,
    fee: (p) => p.amountRatio >= 0.8,
    status: (p) => p.letters >= 0.5,
    currency: (p) => p.amountRatio < 0.5,
  }

  if (headers) {
    const candidates = headers
      .flatMap((h, col) => [...headerScores(h)].map(([role, score]) => ({ col, role, score })))
      .filter(({ col, role }) => fits[role](profiles[col]!))
      .map((c) => (c.role === 'label' ? { ...c, score: c.score + Math.min(profiles[c.col]!.length, 60) / 30 } : c))
      .sort((a, b) => b.score - a.score || a.col - b.col)
    for (const { col, role } of candidates) {
      if (mapping[role] >= 0 || taken.has(col)) continue
      mapping[role] = col
      taken.add(col)
    }
  }

  const free = () => profiles.map((p, col) => ({ p, col })).filter(({ col }) => !taken.has(col))
  const take = (role: Role, col: number | undefined) => {
    if (col === undefined) return
    mapping[role] = col
    taken.add(col)
  }

  // Compléter par le contenu ce que les en-têtes n'ont pas donné.
  if (mapping.date < 0) take('date', free().find(({ p }) => fits.date(p))?.col)

  // Débit et crédit ne valent que par paire (une colonne seule est un montant).
  if (mapping.amount < 0 && mapping.debit >= 0 !== mapping.credit >= 0) {
    const only = Math.max(mapping.debit, mapping.credit)
    if (profiles[only]!.filled > 0.9) {
      mapping.amount = only
      mapping.debit = mapping.credit = -1
    }
  }
  if (mapping.amount < 0 && mapping.debit < 0 && mapping.credit < 0) {
    const money = free().filter(({ p }) => p.amountRatio >= 0.8 && p.money >= 0.5 && p.dateRatio < 0.5)
    const [a, b] = money
    const exclusive =
      a &&
      b &&
      a.p.filled < 1 &&
      b.p.filled < 1 &&
      sample.every((r) => !((r[a.col] ?? '') && (r[b.col] ?? '')))
    if (exclusive) {
      take('debit', a.col)
      take('credit', b.col)
      if (mapping.balance < 0) take('balance', money[2]?.col)
    } else {
      take('amount', a?.col)
      if (mapping.balance < 0) take('balance', b?.col)
    }
  }
  if (mapping.label < 0) {
    const text = free()
      .filter(({ p }) => p.letters >= 0.5 && p.dateRatio < 0.5)
      .sort((x, y) => y.p.length - x.p.length)
    take('label', text[0]?.col)
  }
  return mapping
}

/* ─────────────────────────── Import complet ─────────────────────────── */

export interface ParsedStatement {
  delimiter: Delimiter
  headers: string[]
  hasHeader: boolean
  data: string[][]
  mapping: ColumnMapping
}

export function readStatement(text: string): ParsedStatement {
  const delimiter = detectDelimiter(text)
  const rows = parseCsv(text, delimiter)
  const headerRow = detectHeaderRow(rows)
  const body = rows.slice(headerRow + 1)
  const width = headerRow >= 0 ? rows[headerRow]!.length : modalLength(body)
  // Écarte les lignes de préambule et de total, trop courtes pour être des opérations.
  const data = body.filter((r) => r.length >= Math.min(width, 3) && r.length >= width - 2)
  const headers =
    headerRow >= 0 ? rows[headerRow]!.map((h, i) => h || `Colonne ${i + 1}`) : Array.from({ length: width }, (_, i) => `Colonne ${i + 1}`)
  return {
    delimiter,
    headers,
    hasHeader: headerRow >= 0,
    data,
    mapping: detectColumns(headerRow >= 0 ? headers : null, data),
  }
}

export interface ExtractResult {
  transactions: Transaction[]
  dateFormat: DateFormat
  decimal: DecimalSeparator
  currency: string
  /** Lignes ignorées faute de date ou de montant lisible. */
  skipped: number
  /** Aucun signe dans le relevé : tout a été compté en dépense. */
  assumedExpenses: boolean
}

export const mappingIsUsable = (m: ColumnMapping) =>
  m.date >= 0 && m.label >= 0 && (m.amount >= 0 || m.debit >= 0 || m.credit >= 0)

/** Identifiant stable : une même ligne réimportée garde le même identifiant. */
function hash(s: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

export const transactionKey = (t: Pick<Transaction, 'date' | 'amount' | 'label'>) =>
  `${t.date}|${t.amount.toFixed(2)}|${t.label}`

export function extractTransactions(statement: Pick<ParsedStatement, 'data' | 'headers'>, m: ColumnMapping): ExtractResult {
  const { data, headers } = statement
  const column = (i: number) => (i < 0 ? [] : data.map((r) => r[i] ?? ''))
  const { format } = detectDateFormat(column(m.date))
  const money = [m.amount, m.debit, m.credit].flatMap(column)
  const decimal = detectDecimal(money)
  const balanceDecimal = m.balance >= 0 ? detectDecimal(column(m.balance)) : decimal
  const at = (r: string[], i: number, dec = decimal) => (i < 0 ? null : parseAmount(r[i] ?? '', dec))

  let skipped = 0
  const out: Omit<Transaction, 'id'>[] = []
  for (const row of data) {
    if (m.status >= 0 && /revert|declin|fail|pend|annul|refus|cancel|attente/.test(normalize(row[m.status] ?? ''))) {
      skipped++
      continue
    }
    const date = parseDate(row[m.date] ?? '', format)
    let amount = at(row, m.amount)
    if (amount === null && (m.debit >= 0 || m.credit >= 0)) {
      const debit = at(row, m.debit)
      const credit = at(row, m.credit)
      if (debit !== null || credit !== null) amount = Math.abs(credit ?? 0) - Math.abs(debit ?? 0)
    } else if (amount !== null && m.direction >= 0) {
      const side = normalize(row[m.direction] ?? '')
      if (/^(d|debit|out|s)/.test(side)) amount = -Math.abs(amount)
      else if (/^(c|credit|in|e)/.test(side)) amount = Math.abs(amount)
    }
    const fee = at(row, m.fee)
    if (amount !== null && fee) amount -= Math.abs(fee)
    if (!date || amount === null || amount === 0) {
      skipped++
      continue
    }
    const balance = at(row, m.balance, balanceDecimal)
    const label = (row[m.label] ?? '').replace(/\s+/g, ' ').trim() || 'Opération sans libellé'
    out.push({ date, label, amount: round2(amount), ...(balance === null ? {} : { balance: round2(balance) }) })
  }

  // Relevé de carte sans aucun signe : ce sont des achats.
  const signed = m.debit >= 0 || m.credit >= 0 || m.direction >= 0
  const assumedExpenses = !signed && out.length > 0 && out.every((t) => t.amount > 0)
  if (assumedExpenses) for (const t of out) t.amount = -t.amount

  // Ordre chronologique ; les relevés listent souvent le plus récent en premier.
  if (out.length > 1 && out[0]!.date > out[out.length - 1]!.date) out.reverse()
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))

  const seen = new Map<string, number>()
  const transactions = out.map((t) => {
    const key = transactionKey(t)
    const n = (seen.get(key) ?? 0) + 1
    seen.set(key, n)
    return { id: hash(`${key}#${n}`), ...t }
  })

  const currencyText = [...column(m.currency).slice(0, 50), ...headers, ...money.slice(0, 50)].join(' ')
  const currency = /\bCHF\b/i.test(currencyText) ? 'CHF' : /\bGBP\b|£/i.test(currencyText) ? 'GBP' : 'EUR'
  return { transactions, dateFormat: format, decimal, currency, skipped, assumedExpenses }
}

/**
 * Ajoute un relevé à l'historique. Les périodes qui se chevauchent ne sont pas comptées deux fois,
 * mais deux lignes identiques d'un même relevé (un vrai doublon) sont conservées : l'identifiant
 * inclut leur rang.
 */
export function mergeTransactions(existing: Transaction[], incoming: Transaction[]) {
  const byId = new Map(existing.map((t) => [t.id, t]))
  let added = 0
  for (const t of incoming) {
    if (!byId.has(t.id)) added++
    byId.set(t.id, t)
  }
  const transactions = [...byId.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return { transactions, added, already: incoming.length - added }
}
