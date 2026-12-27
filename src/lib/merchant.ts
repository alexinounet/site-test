import { CATEGORY, INCOME, RULES, SAVINGS } from './categories'
import { normalize } from './text'
import type { CategoryId, EnrichedTransaction, Transaction } from './types'

const MONTH_WORDS =
  /\b(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|janv|fevr|avr|juil|sept|oct|nov|dec)\b/g

/** Retire du libellé bancaire tout ce qui change d'une opération à l'autre. */
export function cleanLabel(label: string): string {
  return normalize(label)
    .replace(/\b(paiement|achat|facture|operation|transaction)s?( par)?( carte| cb| psc| sans contact| internet| en ligne)+/g, ' ')
    .replace(/\b(prelevement|prlv)( europeen)?( sepa)?( recu)?( de)?\b/g, ' ')
    .replace(/\b(virement|vir)\b( (sepa|instantane|inst|recu|emis|permanent|en votre faveur|faveur))*( (de|pour|vers|a|m|mme))?\b/g, ' ')
    .replace(/(?<!cotisation )\b(carte|cb)\b\s*[x*]*\s*\d*/g, ' ')
    .replace(/\b(ref|reference|mandat|rum|ics|id|num|numero|no|n°|motif|date|le|du|au)\b[ :.]*(?=[\w-]*\d)[\w/.-]+/g, ' ')
    .replace(/\b\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?\b/g, ' ')
    .replace(/\b\d{1,2} ?h ?\d{2}\b/g, ' ')
    .replace(/\b\d+[.,]\d{2} ?(eur|chf|usd|€)?\b/g, ' ')
    .replace(MONTH_WORDS, ' ')
    .replace(/\b(?=\w*\d{3})\w+\b/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/\b(www|com|fr|sas|sarl|sasu|gmbh|ltd|eur|fra|sepa)\b/g, ' ')
    .replace(/[^a-z&+' -]/g, ' ')
    .replace(/(^|\s)[-'&+]+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const titleCase = (s: string) =>
  s.replace(/(^|[\s-])([a-z]+)/g, (_, gap: string, w: string) =>
    gap && /^(de|du|des|la|le|les|et|au|aux|d|l|en)$/.test(w) ? gap + w : gap + w.charAt(0).toUpperCase() + w.slice(1),
  )

export interface Identity {
  merchant: string
  merchantKey: string
  category: CategoryId
}

/** Marchand et catégorie par défaut d'un libellé. `positive` : rentrée d'argent. */
export function identify(label: string, positive: boolean): Identity {
  const text = normalize(label)
  const words = cleanLabel(label)
    .split(' ')
    .slice(0, 4)
    .join(' ')
    .replace(/( (de|du|des|la|le|les|et|au|aux|d|l))+$/, '')
  const generic = (category: CategoryId): Identity => {
    const key = words || text.slice(0, 40)
    return { merchant: titleCase(key), merchantKey: key, category }
  }

  // La Caisse d'Épargne est une banque, pas un placement.
  if (SAVINGS.test(text.replace(/caisse d.? ?epargne/g, ''))) return generic('epargne')
  if (positive && INCOME.test(text)) return generic('revenus')

  const rule = RULES.find((r) => r.re.test(text))
  if (rule) {
    if (rule.name) return { merchant: rule.name, merchantKey: normalize(rule.name), category: rule.category }
    return generic(rule.category)
  }
  return generic(positive ? 'revenus' : 'autres')
}

/** marchand → catégorie, choisi à la main par l'utilisateur. */
export type UserRules = Record<string, CategoryId>
/** identifiant d'opération → catégorie. */
export type Overrides = Record<string, CategoryId>

export function enrich(transactions: Transaction[], rules: UserRules = {}, overrides: Overrides = {}): EnrichedTransaction[] {
  const cache = new Map<string, Identity>()
  return transactions.map((t) => {
    const key = `${t.amount > 0 ? '+' : '-'}${t.label}`
    let identity = cache.get(key)
    if (!identity) {
      identity = identify(t.label, t.amount > 0)
      cache.set(key, identity)
    }
    const manual = overrides[t.id]
    if (manual && CATEGORY[manual]) return { ...t, ...identity, category: manual, source: 'manual' }
    const rule = Object.hasOwn(rules, identity.merchantKey) ? rules[identity.merchantKey] : undefined
    if (rule && CATEGORY[rule]) return { ...t, ...identity, category: rule, source: 'rule' }
    return { ...t, ...identity, source: 'auto' }
  })
}
