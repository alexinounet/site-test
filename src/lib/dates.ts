/** Calculs de dates en jours UTC : insensibles au fuseau et à l'heure d'été. */
const DAY = 86_400_000

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

export const iso = (y: number, m: number, d: number) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`

export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

export function parts(date: string): [number, number, number] {
  return [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))]
}

export function toDayNumber(date: string): number {
  const [y, m, d] = parts(date)
  return Math.round(Date.UTC(y, m - 1, d) / DAY)
}

export function fromDayNumber(n: number): string {
  const d = new Date(n * DAY)
  return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
}

export const addDays = (date: string, n: number) => fromDayNumber(toDayNumber(date) + n)

export const daysBetween = (a: string, b: string) => toDayNumber(b) - toDayNumber(a)

/** Ajoute des mois en bornant au dernier jour ; `anchor` évite la dérive du 31 vers le 28. */
export function addMonths(date: string, n: number, anchor?: number): string {
  const [y, m, d] = parts(date)
  const index = y * 12 + (m - 1) + n
  const ny = Math.floor(index / 12)
  const nm = (index % 12) + 1
  return iso(ny, nm, Math.min(anchor ?? d, daysInMonth(ny, nm)))
}

export const monthOf = (date: string) => date.slice(0, 7)

export function endOfMonth(date: string): string {
  const [y, m] = parts(date)
  return iso(y, m, daysInMonth(y, m))
}

export const shiftMonth = (month: string, n: number) => monthOf(addMonths(`${month}-01`, n))

/** Tous les mois de `from` à `to` inclus, y compris ceux sans opération. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = []
  for (let m = from; m <= to; m = shiftMonth(m, 1)) out.push(m)
  return out
}

export function isValidDate(y: number, m: number, d: number): boolean {
  return y >= 1970 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
}

/** Date du jour dans le fuseau de l'utilisateur. */
export function today(): string {
  const d = new Date()
  return iso(d.getFullYear(), d.getMonth() + 1, d.getDate())
}
