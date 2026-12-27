import { ArrowRight, ChevronLeft, ChevronRight, CopyCheck, Pencil, TrendingUp, Zap } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import type { Analysis } from '../lib/analysis'
import type { Alert } from '../lib/anomalies'
import { CATEGORY } from '../lib/categories'
import { endOfMonth, monthOf } from '../lib/dates'
import { capitalize, formatDay, formatLongDay, formatMoney, formatMonth, plural } from '../lib/format'
import { parseAmount } from '../lib/parsers'
import { computeFlow, topMerchants } from '../lib/summary'
import { mean } from '../lib/text'
import type { CategoryId } from '../lib/types'
import { alertText } from './alertText'
import { CountUp } from './CountUp'
import { FlowChart } from './FlowChart'
import { ForecastChart } from './ForecastChart'
import { MonthlyChart } from './MonthlyChart'

export const ALERT_ICON = { duplicate: CopyCheck, price: TrendingUp, unusual: Zap } as const

function BalanceForm({ date, onSave, onCancel }: { date: string; onSave: (n: number) => void; onCancel?: () => void }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState(false)
  return (
    <form
      className="balance-form"
      onSubmit={(e) => {
        e.preventDefault()
        const amount = parseAmount(value)
        if (amount === null) setError(true)
        else onSave(amount)
      }}
    >
      <label htmlFor="balance">Solde du compte au {formatLongDay(date)}</label>
      <div>
        <input
          id="balance"
          inputMode="decimal"
          placeholder="1 250,00"
          value={value}
          aria-invalid={error}
          onChange={(e) => {
            setValue(e.target.value)
            setError(false)
          }}
        />
        <button className="button primary" type="submit">
          Calculer
        </button>
        {onCancel && (
          <button className="button" type="button" onClick={onCancel}>
            Annuler
          </button>
        )}
      </div>
      {error && <p role="alert">Écrivez un montant, par exemple 1 250,00.</p>}
    </form>
  )
}

function ForecastPanel({ analysis, currency, actions }: { analysis: Analysis; currency: string; actions: Actions }) {
  const [editing, setEditing] = useState(false)
  const { forecast, asOf } = analysis
  const save = (n: number) => {
    actions.setBalance(asOf, n)
    setEditing(false)
  }
  if (!forecast || editing) {
    return (
      <section className="panel forecast">
        <h2>Combien restera-t-il fin {formatMonth(monthOf(asOf)).split(' ')[0]} ?</h2>
        <p className="muted">
          {editing ? 'Le solde saisi remplace celui du relevé.' : 'Ce relevé ne contient pas le solde du compte. Indiquez-le pour obtenir la prévision.'}
        </p>
        <BalanceForm date={asOf} onSave={save} {...(editing && { onCancel: () => setEditing(false) })} />
      </section>
    )
  }
  const done = forecast.asOf === endOfMonth(asOf)
  return (
    <section className="panel forecast">
      <div className="forecast-main">
        <h2>
          {done ? 'Solde au' : 'Solde prévu au'} {formatLongDay(forecast.monthEnd)}
        </h2>
        <p className={`big ${forecast.endBalance < 0 ? 'negative' : ''}`}>
          <CountUp value={forecast.endBalance} currency={currency} />
        </p>
        <p className="muted">
          {forecast.high - forecast.low >= 1 &&
            `Entre ${formatMoney(forecast.low, currency, 0)} et ${formatMoney(forecast.high, currency, 0)}, d’après vos mois précédents. `}
          Au {formatLongDay(forecast.asOf)}, vous aviez {formatMoney(forecast.startBalance, currency, 0)}.{' '}
          <button type="button" className="link" onClick={() => setEditing(true)}>
            <Pencil size={13} aria-hidden="true" /> Corriger
          </button>
        </p>
        {forecast.low < 0 && !done && <p className="note">Un découvert est possible avant la fin du mois.</p>}
        <ForecastChart key={`${forecast.asOf}${forecast.startBalance}`} forecast={forecast} currency={currency} />
      </div>
      {!done && (
        <div className="forecast-side">
          <h3>D’ici là</h3>
          <ul className="rows">
            {forecast.upcoming.map((u, i) => (
              <li key={i}>
                <span className="when">{formatDay(u.date)}</span>
                <span className="ellipsis">{u.merchant}</span>
                <span className="num">{formatMoney(u.amount, currency)}</span>
              </li>
            ))}
            <li>
              <span className="when">Estimé</span>
              <span className="ellipsis">Dépenses courantes</span>
              <span className="num">{formatMoney(-forecast.variableSpending, currency, 0)}</span>
            </li>
          </ul>
        </div>
      )}
    </section>
  )
}

export function Overview({
  analysis,
  alerts,
  currency,
  period,
  setPeriod,
  actions,
  onCategory,
}: {
  analysis: Analysis
  alerts: Alert[]
  currency: string
  /** Mois affiché, ou null pour toute la période. */
  period: string | null
  setPeriod: (p: string | null) => void
  actions: Actions
  onCategory: (c: CategoryId | null, search?: string) => void
}) {
  const { transactions, months, asOf } = analysis
  const visible = useMemo(() => (period ? transactions.filter((t) => monthOf(t.date) === period) : transactions), [transactions, period])
  const flow = useMemo(() => computeFlow(visible), [visible])
  const merchants = useMemo(() => topMerchants(visible), [visible])
  const index = months.findIndex((m) => m.month === period)
  const current = monthOf(asOf)
  const others = months.filter((m) => m.month !== period && m.month !== current)
  const average = mean(others.map((m) => m.spending))
  const inProgress = period === current && asOf !== endOfMonth(asOf)
  const top = merchants[0]?.amount ?? 1

  return (
    <>
      <section className="band">
        <div className="wrap">
          <div className="period">
            <button type="button" className="icon-button" aria-label="Mois précédent" disabled={!period || index <= 0} onClick={() => setPeriod(months[index - 1]!.month)}>
              <ChevronLeft size={20} />
            </button>
            <select aria-label="Période" value={period ?? ''} onChange={(e) => setPeriod(e.target.value || null)}>
              <option value="">Toute la période</option>
              {[...months].reverse().map((m) => (
                <option key={m.month} value={m.month}>
                  {capitalize(formatMonth(m.month))}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="icon-button"
              aria-label="Mois suivant"
              disabled={!period || index >= months.length - 1}
              onClick={() => setPeriod(months[index + 1]!.month)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
          <h1 className="hero">
            <CountUp value={flow.spending} currency={currency} />
            <small>
              {period
                ? inProgress
                  ? `dépensés au ${formatLongDay(asOf)}`
                  : `dépensés en ${formatMonth(period)}`
                : `dépensés en ${plural(months.length, 'mois', 'mois')}`}
            </small>
          </h1>
          <dl className="figures">
            <div>
              <dt>Revenus</dt>
              <dd>{formatMoney(flow.income, currency, 0)}</dd>
            </div>
            <div>
              <dt>Mis de côté</dt>
              <dd>{formatMoney(flow.saved, currency, 0)}</dd>
            </div>
            {period && !inProgress && others.length > 0 ? (
              <div>
                <dt>Par rapport à un mois moyen</dt>
                <dd>
                  {flow.spending >= average ? '+' : ''}
                  {formatMoney(flow.spending - average, currency, 0)}
                </dd>
              </div>
            ) : (
              <div>
                <dt>{period ? 'Un mois moyen' : 'Par mois en moyenne'}</dt>
                <dd>{formatMoney(average || flow.spending, currency, 0)}</dd>
              </div>
            )}
          </dl>
        </div>
      </section>

      <div className="wrap stack">
        <section className="panel">
          <h2>Où est-il parti ?</h2>
          <FlowChart flow={flow} currency={currency} onSelect={(c) => onCategory(c)} />
        </section>

        <AnimatePresence initial={false}>
          {alerts.length > 0 && (
            <motion.section className="panel" exit={{ opacity: 0, height: 0 }}>
              <div className="panel-head">
                <h2>À regarder</h2>
                <a className="link" href="#alertes">
                  {alerts.length > 3 ? `Voir les ${alerts.length} alertes` : 'Voir les alertes'} <ArrowRight size={16} aria-hidden="true" />
                </a>
              </div>
              <ul className="teasers">
                {alerts.slice(0, 3).map((a) => {
                  const text = alertText(a, currency)
                  const Icon = ALERT_ICON[a.type]
                  return (
                    <li key={a.id}>
                      <Icon size={20} aria-hidden="true" />
                      <strong>{text.title}</strong>
                      <span className="muted">{text.detail}</span>
                    </li>
                  )
                })}
              </ul>
            </motion.section>
          )}
        </AnimatePresence>

        <ForecastPanel analysis={analysis} currency={currency} actions={actions} />

        <div className="two">
          <section className="panel">
            <h2>Dépenses mois par mois</h2>
            <MonthlyChart
              months={months}
              selected={period}
              partial={current}
              currency={currency}
              onSelect={(m) => {
                setPeriod(m === period ? null : m)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          </section>
          <section className="panel">
            <h2>Où vous dépensez le plus</h2>
            <ul className="merchants">
              {merchants.map((m) => (
                <li key={m.merchantKey}>
                  <button type="button" onClick={() => onCategory(null, m.merchant)}>
                    <span className="merchant-name">
                      <i className="swatch" style={{ background: CATEGORY[m.category].color }} />
                      <span className="ellipsis">{m.merchant}</span>
                      <span className="muted">{plural(m.count, 'fois', 'fois')}</span>
                    </span>
                    <span className="num">{formatMoney(m.amount, currency, 0)}</span>
                    <i className="meter">
                      <i style={{ width: `${(m.amount / top) * 100}%` }} />
                    </i>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  )
}
