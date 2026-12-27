import { addDays, addMonths, daysInMonth, iso, parts, shiftMonth, monthOf } from './dates'
import { round2 } from './text'

/** Générateur pseudo-aléatoire à graine : la démo est identique à chaque chargement. */
function rng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Le relevé fictif s'arrête un 18, pour qu'il reste une fin de mois à prévoir. */
export function demoEndDate(today: string): string {
  const [y, m, d] = parts(today)
  return d >= 18 ? iso(y, m, 18) : addMonths(iso(y, m, 18), -1)
}

/**
 * Douze mois d'un compte courant fictif, au format d'un vrai export bancaire
 * (point-virgule, virgule décimale, débit / crédit séparés). Il passe par le même import qu'un fichier.
 */
export function generateDemoCsv(today: string): string {
  const end = demoEndDate(today)
  const random = rng(20240611)
  const between = (min: number, max: number) => min + random() * (max - min)
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
  const rows: { date: string; label: string; amount: number }[] = []
  const add = (date: string, label: string, amount: number) => {
    if (date <= end) rows.push({ date, label, amount: round2(amount) })
  }
  const fr = (date: string) => date.split('-').reverse().join('/')
  const card = (date: string, shop: string, amount: number) =>
    add(date, `PAIEMENT CB ${fr(addDays(date, -1)).slice(0, 5)} ${shop}`, -amount)
  const debit = (date: string, who: string, amount: number) => add(date, `PRLV SEPA ${who}`, -amount)

  const groceries = ['CARREFOUR CITY LYON 3', 'MONOPRIX LYON PART DIEU', 'LIDL 1482 LYON', 'BIOCOOP LYON'] as const
  const restaurants = [
    ['BOULANGERIE DU PARC', 3, 9],
    ['UBER *EATS', 17, 34],
    ['BRASSERIE GEORGES', 24, 46],
    ['SUSHI SHOP LYON', 18, 36],
    ['CAFE DES NEGOCIANTS', 4, 14],
    ['PIZZERIA NAPOLI', 14, 31],
  ] as const
  const shops = [
    ['AMAZON EU SARL', 12, 58],
    ['FNAC LYON', 14, 62],
    ['ZARA LYON', 25, 75],
    ['DECATHLON LYON', 15, 60],
    ['VINTED', 8, 30],
  ] as const
  const outings = [
    ['PATHE BELLECOUR', 11, 26],
    ['LIBRAIRIE PASSAGES', 9, 32],
    ['STEAM GAMES', 8, 30],
    ['UBER *TRIP', 9, 22],
  ] as const

  const firstMonth = shiftMonth(monthOf(end), -11)
  for (let i = 0; i < 12; i++) {
    const month = shiftMonth(firstMonth, i)
    const [y, m] = parts(`${month}-01`)
    const on = (d: number) => iso(y, m, Math.min(d, daysInMonth(y, m)))
    const any = () => on(1 + Math.floor(random() * daysInMonth(y, m)))
    const winter = [1, 2, 3, 11, 12].includes(m)

    // Rentrées et virements
    add(on(2), 'VIR SEPA RECU ATELIER NOVA SALAIRE', 2460 + (i >= 6 ? 60 : 0) + (m === 12 ? 640 : 0))
    add(on(5), 'VIR PERMANENT LIVRET A', -250)

    // Charges fixes
    add(on(3), 'VIR SEPA LOYER REGIE DU RHONE', -810)
    debit(on(8), 'EDF CLIENTS PARTICULIERS', between(winter ? 78 : 41, winter ? 104 : 57))
    debit(on(12), 'ASSURANCE AUTO MAIF', 38.4)
    debit(on(2), 'COTISATION CARTE BANCAIRE', 4.1)

    // Abonnements, avec des hausses en cours d'année
    debit(on(26), 'FREE TELECOM FREEBOX', i >= 7 ? 34.99 : 29.99)
    debit(on(14), 'SOSH MOBILE', 15.99)
    card(on(9), 'NETFLIX.COM', i >= 5 ? 14.99 : 13.49)
    card(on(16), 'SPOTIFY P2F4A', i >= 8 ? 12.14 : 11.12)
    debit(on(28), 'BASIC FIT FRANCE', 22.99)
    debit(on(24), 'CANAL+ FRANCE', 27.99)
    card(on(11), 'APPLE.COM/BILL', 2.99)
    card(on(22), 'ADOBE CREATIVE CLOUD', 26.43)
    card(on(15), 'LE MONDE ABONNEMENT', i >= 4 ? 11.99 : 7.99)
    if (i < 6) card(on(7), 'DISNEY PLUS', 9.99)
    if (i % 3 === 1) debit(on(13), 'HARMONIE MUTUELLE', 86.7)

    // Courses : deux fois par semaine
    for (let d = 2 + Math.floor(random() * 2); d <= daysInMonth(y, m); d += 3 + Math.floor(random() * 3)) {
      card(on(d), pick(groceries), between(14, 66))
    }
    // Restaurants, sorties, achats
    for (let k = 0; k < 8; k++) {
      const [shop, lo, hi] = pick(restaurants)
      card(any(), shop, between(lo, hi))
    }
    for (let k = 0; k < 3; k++) {
      const [shop, lo, hi] = pick(outings)
      card(any(), shop, between(lo, hi))
    }
    for (let k = 0; k < 2; k++) {
      const [shop, lo, hi] = pick(shops)
      card(any(), shop, between(lo, hi))
    }
    card(on(20), 'TOTAL ACCESS LYON', between(42, 61))
    if (random() < 0.6) card(any(), 'SNCF INTERNET', between(19, 62))
    if (random() < 0.7) card(any(), 'PHARMACIE BELLECOUR', between(6, 28))
    if (i === 1 || i === 5 || i === 10) {
      card(on(18), 'DOCTEUR MARTIN GENERALISTE', 30)
      add(on(24), 'VIR SEPA RECU CPAM RHONE', 19)
    }
    if (random() < 0.7) add(any(), 'RETRAIT DAB LYON PART DIEU', -pick([20, 40, 50, 60]))

    // Vacances d'été
    if (m === 8) {
      card(on(3), 'SNCF INTERNET', 118)
      card(on(5), 'AIRBNB * HMX4', 412)
      card(on(11), 'CAMPING LES PINS', 96)
    }
  }

  // Événements datés par rapport à la fin, pour rester visibles quel que soit le mois
  const ago = (days: number) => addDays(end, -days)
  card(ago(6), 'DECATHLON LYON', 64.9)
  card(ago(6), 'DECATHLON LYON', 64.9)
  card(ago(41), 'SUSHI SHOP LYON', 38.6)
  card(ago(40), 'SUSHI SHOP LYON', 38.6)
  card(ago(23), 'GARAGE DES BROTTEAUX', 486.2)
  card(ago(96), 'DARTY LYON', 329)
  card(ago(12), 'MONOPRIX LYON PART DIEU', 187.45)

  const sorted = rows.map((r, i) => ({ ...r, i })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.i - b.i))
  let balance = 1180
  const money = (n: number) => n.toFixed(2).replace('.', ',')
  const lines = sorted.map((r) => {
    balance = round2(balance + r.amount)
    const [out, inn] = r.amount < 0 ? [money(-r.amount), ''] : ['', money(r.amount)]
    return [fr(r.date), r.label, out, inn, money(balance)].join(';')
  })
  // Comme la plupart des banques : le plus récent en premier.
  return ['Date;Libellé;Débit euros;Crédit euros;Solde', ...lines.reverse()].join('\n')
}
