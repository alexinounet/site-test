import { Check, TrendingUp } from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo } from 'react'
import type { Actions } from '../hooks/useAppData'
import type { Analysis } from '../lib/analysis'
import { formatDate, formatDay, formatMoney, plural } from '../lib/format'
import { FREQUENCY, simulateSavings, type Recurring } from '../lib/recurring'
import { sum } from '../lib/text'
import { CountUp } from './CountUp'

const price = (r: Recurring, currency: string) => `${r.variable ? '≈ ' : ''}${formatMoney(r.amount, currency)} / ${FREQUENCY[r.frequency].short}`

export function Subscriptions({
  analysis,
  cancelled,
  currency,
  actions,
}: {
  analysis: Analysis
  cancelled: string[]
  currency: string
  actions: Actions
}) {
  const active = useMemo(() => analysis.subscriptions.filter((s) => s.active), [analysis])
  const ended = analysis.subscriptions.filter((s) => !s.active)
  const charges = analysis.charges.filter((s) => s.active)
  const selected = useMemo(() => new Set(cancelled), [cancelled])
  const result = simulateSavings(active, selected)
  const count = active.filter((s) => selected.has(s.id)).length
  const all = active.length > 0 && count === active.length

  return (
    <>
      <section className="band">
        <div className="wrap">
          <h1 className="hero">
            <CountUp value={result.after} currency={currency} />
            <small>
              {count ? 'par an après résiliation' : `par an pour ${plural(active.length, 'abonnement')}`}
            </small>
          </h1>
        </div>
      </section>
      <div className="wrap simulator">
        <section className="panel">
          <div className="panel-head">
            <h2>Lesquels supprimer ?</h2>
            {active.length > 0 && (
              <button type="button" className="link" onClick={() => actions.setCancelled(all ? [] : active.map((s) => s.id))}>
                {all ? 'Tout décocher' : 'Tout cocher'}
              </button>
            )}
          </div>
          {active.length === 0 && (
            <p className="empty">Aucun abonnement repéré. Il faut au moins trois prélèvements réguliers : importez quelques mois de plus.</p>
          )}
          <ul className="subs">
            {active.map((s) => {
              const checked = selected.has(s.id)
              const rise = s.changes.findLast((c) => c.to > c.from)
              return (
                <li key={s.id}>
                  <label data-checked={checked}>
                    <input type="checkbox" checked={checked} onChange={() => actions.toggleCancelled(s.id)} />
                    <span className="checkbox" aria-hidden="true">
                      {checked && (
                        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.4, duration: 0.35 }}>
                          <Check size={16} strokeWidth={3} />
                        </motion.span>
                      )}
                    </span>
                    <span className="sub-name">
                      <strong>{s.merchant}</strong>
                      <span className="muted">
                        {price(s, currency)} · prochain le {formatDay(s.nextDate)}
                      </span>
                      {rise && (
                        <span className="rise">
                          <TrendingUp size={14} aria-hidden="true" /> {formatMoney(rise.from, currency)} jusqu’au {formatDate(rise.date)}
                        </span>
                      )}
                    </span>
                    <span className="sub-cost">
                      <strong>{formatMoney(s.annualCost, currency, 0)}</strong>
                      <span className="muted">par an</span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </section>

        <aside className="savings" aria-live="polite">
          <p>{count ? `Économie avec ${plural(count, 'abonnement')} en moins` : 'Cochez un abonnement pour voir l’économie'}</p>
          <p className="big">
            <CountUp value={result.saved} currency={currency} />
            <small>par an</small>
          </p>
          <div className="savings-meter" aria-hidden="true">
            <i style={{ width: `${result.before ? (result.saved / result.before) * 100 : 0}%` }} />
          </div>
          <p className="savings-detail">
            Soit {formatMoney(result.monthly, currency)} par mois, sur {formatMoney(result.before / 12, currency)} d’abonnements.
          </p>
        </aside>

        <div className="simulator-rest">
          {charges.length > 0 && (
            <details className="panel fold">
              <summary>
                <h2>Charges fixes</h2>
                <span className="muted">{formatMoney(sum(charges.map((c) => c.annualCost)), currency, 0)} par an, hors simulation</span>
              </summary>
              <SeriesList items={charges} currency={currency} detail={(s) => `prochaine le ${formatDay(s.nextDate)}`} />
            </details>
          )}
          {ended.length > 0 && (
            <details className="panel fold">
              <summary>
                <h2>Abonnements terminés</h2>
                <span className="muted">{plural(ended.length, 'abonnement')} sans prélèvement récent</span>
              </summary>
              <SeriesList items={ended} currency={currency} detail={(s) => `dernier le ${formatDate(s.lastDate)}`} />
            </details>
          )}
        </div>
      </div>
    </>
  )
}

function SeriesList({ items, currency, detail }: { items: Recurring[]; currency: string; detail: (r: Recurring) => string }) {
  return (
    <ul className="rows">
      {items.map((s) => (
        <li key={s.id}>
          <span className="ellipsis">
            {s.merchant} <span className="muted">{detail(s)}</span>
          </span>
          <span className="num">{price(s, currency)}</span>
        </li>
      ))}
    </ul>
  )
}
