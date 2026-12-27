import { Search, X } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { CATEGORIES, CATEGORY } from '../lib/categories'
import { monthOf } from '../lib/dates'
import { capitalize, formatDate, formatMoney, formatMonth, plural } from '../lib/format'
import type { UserRules } from '../lib/merchant'
import { groupBy, normalize, sum } from '../lib/text'
import type { CategoryId, EnrichedTransaction } from '../lib/types'

export interface Filters {
  search: string
  category: CategoryId | ''
  month: string
}
export const NO_FILTER: Filters = { search: '', category: '', month: '' }

const PAGE = 80

export function Transactions({
  transactions,
  months,
  currency,
  filters,
  setFilters,
  rules,
  actions,
}: {
  transactions: EnrichedTransaction[]
  months: string[]
  currency: string
  filters: Filters
  setFilters: (f: Filters) => void
  rules: UserRules
  actions: Actions
}) {
  const [shown, setShown] = useState(PAGE)
  const search = useDeferredValue(filters.search)
  const filtered = useMemo(() => {
    const q = normalize(search)
    return transactions
      .filter(
        (t) =>
          (!filters.category || t.category === filters.category) &&
          (!filters.month || monthOf(t.date) === filters.month) &&
          (!q || normalize(`${t.merchant} ${t.label}`).includes(q)),
      )
      .reverse()
  }, [transactions, search, filters.category, filters.month])
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const t of transactions) map.set(t.merchantKey, (map.get(t.merchantKey) ?? 0) + 1)
    return map
  }, [transactions])
  const names = useMemo(() => new Map(transactions.map((t) => [t.merchantKey, t.merchant])), [transactions])
  const update = (patch: Partial<Filters>) => {
    setFilters({ ...filters, ...patch })
    setShown(PAGE)
  }
  const active = filters.search || filters.category || filters.month
  const days = [...groupBy(filtered.slice(0, shown), (t) => t.date)]
  const saved = Object.entries(rules)

  return (
    <>
      <section className="band">
        <div className="wrap">
          <h1 className="hero text">{plural(filtered.length, 'opération')}</h1>
          <div className="filters">
            <label className="search">
              <Search size={18} aria-hidden="true" />
              <input type="search" placeholder="Marchand ou libellé" aria-label="Rechercher" value={filters.search} onChange={(e) => update({ search: e.target.value })} />
            </label>
            <select aria-label="Catégorie" value={filters.category} onChange={(e) => update({ category: e.target.value as CategoryId | '' })}>
              <option value="">Toutes les catégories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select aria-label="Mois" value={filters.month} onChange={(e) => update({ month: e.target.value })}>
              <option value="">Tous les mois</option>
              {[...months].reverse().map((m) => (
                <option key={m} value={m}>
                  {capitalize(formatMonth(m))}
                </option>
              ))}
            </select>
            {active && (
              <button type="button" className="link" onClick={() => update(NO_FILTER)}>
                <X size={16} aria-hidden="true" /> Effacer les filtres
              </button>
            )}
          </div>
        </div>
      </section>
      <div className="wrap stack">
        {saved.length > 0 && (
          <details className="panel fold">
            <summary>
              <h2>Vos règles mémorisées</h2>
              <span className="muted">{saved.length}</span>
            </summary>
            <ul className="rows">
              {saved.map(([key, category]) => (
                <li key={key}>
                  <span className="ellipsis">
                    {names.get(key) ?? key} <span className="muted">toujours en « {CATEGORY[category]?.name} »</span>
                  </span>
                  <button type="button" className="link" onClick={() => actions.removeRule(key)}>
                    Oublier
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <section className="panel">
          <p className="muted total">
            Total affiché : <strong className="num">{formatMoney(sum(filtered.map((t) => t.amount)), currency)}</strong>. Changer une catégorie s’applique à
            tout le marchand et reste mémorisé.
          </p>
          {filtered.length === 0 && <p className="empty">Aucune opération ne correspond à ces filtres.</p>}
          {days.map(([date, list]) => (
            <section key={date} className="day">
              <h3>{formatDate(date)}</h3>
              <ul>
                {list.map((t) => (
                  <li key={t.id}>
                    <span className="tx-name">
                      <strong className="ellipsis">{t.merchant}</strong>
                      <span className="muted ellipsis" title={t.label}>
                        {t.label}
                      </span>
                    </span>
                    <span className="category-pill">
                      <i className="swatch" style={{ background: CATEGORY[t.category].color }} />
                      <select
                        aria-label={`Catégorie de ${t.merchant}`}
                        value={t.category}
                        onChange={(e) => actions.categorize(t, e.target.value as CategoryId, counts.get(t.merchantKey) ?? 1)}
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </span>
                    <span className={`num amount ${t.amount > 0 ? 'positive' : ''}`}>
                      {t.amount > 0 ? '+' : ''}
                      {formatMoney(t.amount, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {filtered.length > shown && (
            <button type="button" className="button more" onClick={() => setShown((n) => n + PAGE * 2)}>
              Afficher la suite ({(filtered.length - shown).toLocaleString('fr-FR')})
            </button>
          )}
        </section>
      </div>
    </>
  )
}
