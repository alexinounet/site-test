import { CATEGORY } from '../lib/categories'
import type { Alert } from '../lib/anomalies'
import { formatDate, formatDay, formatMoney, formatPercent } from '../lib/format'

export function alertText(a: Alert, currency: string): { title: string; detail: string; impact: string; impactLabel: string } {
  const money = (n: number) => formatMoney(n, currency)
  switch (a.type) {
    case 'duplicate':
      return {
        title: `${a.merchant} débité deux fois`,
        detail:
          a.gap === 0
            ? `Deux paiements de ${money(a.impact)} le ${formatDate(a.date)}.`
            : `Deux paiements de ${money(a.impact)}, les ${formatDay(a.transactions[0].date)} et ${formatDate(a.date)}.`,
        impact: money(a.impact),
        impactLabel: 'à vérifier',
      }
    case 'price':
      return {
        title: `${a.merchant} a augmenté de ${formatPercent(a.percent)}`,
        detail: `De ${money(a.from)} à ${money(a.to)} depuis le ${formatDate(a.date)}.`,
        impact: `+${money(a.impact)}`,
        impactLabel: 'par an',
      }
    case 'unusual':
      return {
        title: `${a.merchant}, une dépense hors norme`,
        detail: `Le ${formatDate(a.date)}. ${
          a.scope === 'merchant' ? 'Chez ce marchand, vous dépensez' : `En « ${CATEGORY[a.transaction.category].name} », vous dépensez`
        } d’habitude autour de ${formatMoney(a.usual, currency, 0)}.`,
        impact: money(a.impact),
        impactLabel: 'dépensés',
      }
  }
}
