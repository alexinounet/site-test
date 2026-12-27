import type { Overrides, UserRules } from './merchant'
import type { Transaction } from './types'

/** Tout l'état persistant. Il ne quitte jamais le localStorage de ce navigateur. */
export interface AppData {
  transactions: Transaction[]
  currency: string
  demo: boolean
  rules: UserRules
  overrides: Overrides
  dismissed: string[]
  cancelled: string[]
  /** Solde saisi à la main quand le relevé n'en contient pas. */
  manualBalance: { date: string; balance: number } | null
}

export const EMPTY: AppData = {
  transactions: [],
  currency: 'EUR',
  demo: false,
  rules: {},
  overrides: {},
  dismissed: [],
  cancelled: [],
  manualBalance: null,
}

const KEY = 'ou-part-mon-argent/v1'

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY
    const saved = JSON.parse(raw) as Partial<AppData>
    return Array.isArray(saved.transactions) ? { ...EMPTY, ...saved } : EMPTY
  } catch {
    return EMPTY
  }
}

/** Renvoie false si le navigateur refuse l'écriture (quota, navigation privée). */
export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
