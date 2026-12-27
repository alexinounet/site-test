import { AnimatePresence, motion } from 'motion/react'
import type { Alert } from '../lib/anomalies'
import { formatMoney, plural } from '../lib/format'
import { sum } from '../lib/text'
import { alertText } from './alertText'
import { ALERT_ICON } from './Overview'

const GROUPS = [
  { type: 'duplicate', name: 'Doublons possibles', empty: 'Aucun paiement en double.' },
  { type: 'price', name: 'Hausses de prix', empty: 'Aucun abonnement n’a augmenté.' },
  { type: 'unusual', name: 'Dépenses inhabituelles', empty: 'Aucune dépense ne sort de l’ordinaire.' },
] as const

export function Alerts({
  alerts,
  dismissed,
  currency,
  onToggle,
}: {
  alerts: Alert[]
  dismissed: string[]
  currency: string
  onToggle: (id: string) => void
}) {
  const open = alerts.filter((a) => !dismissed.includes(a.id))
  const hidden = alerts.filter((a) => dismissed.includes(a.id))
  const duplicates = sum(open.filter((a) => a.type === 'duplicate').map((a) => a.impact))
  const rises = sum(open.filter((a) => a.type === 'price').map((a) => a.impact))
  return (
    <>
      <section className="band">
        <div className="wrap">
          <h1 className="hero text">{open.length ? plural(open.length, 'point à vérifier', 'points à vérifier') : 'Rien à signaler'}</h1>
          <dl className="figures">
            <div>
              <dt>Payé peut-être deux fois</dt>
              <dd>{formatMoney(duplicates, currency)}</dd>
            </div>
            <div>
              <dt>Coût annuel des hausses</dt>
              <dd>{formatMoney(rises, currency)}</dd>
            </div>
          </dl>
        </div>
      </section>
      <div className="wrap stack">
        {GROUPS.map((g) => {
          const items = open.filter((a) => a.type === g.type)
          const Icon = ALERT_ICON[g.type]
          return (
            <section className="panel" key={g.type}>
              <h2 className="with-icon">
                <Icon size={22} aria-hidden="true" /> {g.name}
              </h2>
              {items.length === 0 && <p className="empty">{g.empty}</p>}
              <ul className="alerts">
                <AnimatePresence initial={false}>
                  {items.map((a) => {
                    const text = alertText(a, currency)
                    return (
                      <motion.li key={a.id} exit={{ opacity: 0, height: 0, x: 24 }} transition={{ duration: 0.25 }}>
                        <div>
                          <strong>{text.title}</strong>
                          <span className="muted">{text.detail}</span>
                        </div>
                        <div className="alert-impact">
                          <strong className="num">{text.impact}</strong>
                          <span className="muted">{text.impactLabel}</span>
                        </div>
                        <button type="button" className="button small" onClick={() => onToggle(a.id)} aria-label={`Ignorer : ${text.title}`}>
                          Ignorer
                        </button>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
            </section>
          )
        })}
        {hidden.length > 0 && (
          <details className="panel fold">
            <summary>
              <h2>Alertes ignorées</h2>
              <span className="muted">{hidden.length}</span>
            </summary>
            <ul className="rows">
              {hidden.map((a) => (
                <li key={a.id}>
                  <span className="ellipsis">{alertText(a, currency).title}</span>
                  <button type="button" className="link" onClick={() => onToggle(a.id)}>
                    Rétablir
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </>
  )
}
