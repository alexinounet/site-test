import type { CategoryId } from './types'

export interface Category {
  id: CategoryId
  name: string
  /** Version courte pour les petits écrans. */
  short?: string
  /** Variable CSS de la couleur (index.css). */
  color: string
  /** Compte dans les dépenses. */
  spending: boolean
}

export const CATEGORIES: Category[] = [
  { id: 'logement', name: 'Logement & énergie', short: 'Logement', color: 'var(--c-logement)', spending: true },
  { id: 'courses', name: 'Courses', color: 'var(--c-courses)', spending: true },
  { id: 'restaurants', name: 'Restaurants', color: 'var(--c-restaurants)', spending: true },
  { id: 'transport', name: 'Transport', color: 'var(--c-transport)', spending: true },
  { id: 'abonnements', name: 'Abonnements', color: 'var(--c-abonnements)', spending: true },
  { id: 'sante', name: 'Santé', color: 'var(--c-sante)', spending: true },
  { id: 'loisirs', name: 'Loisirs & voyages', short: 'Loisirs', color: 'var(--c-loisirs)', spending: true },
  { id: 'shopping', name: 'Shopping', color: 'var(--c-shopping)', spending: true },
  { id: 'banque', name: 'Banque & impôts', short: 'Banque', color: 'var(--c-gris)', spending: true },
  { id: 'retraits', name: 'Retraits', color: 'var(--c-gris)', spending: true },
  { id: 'autres', name: 'Autres', color: 'var(--c-gris)', spending: true },
  { id: 'epargne', name: 'Épargne', color: 'var(--c-epargne)', spending: false },
  { id: 'revenus', name: 'Revenus', color: 'var(--c-revenus)', spending: false },
]

export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, Category>

export interface Rule {
  re: RegExp
  category: CategoryId
  /** Nom affiché. Absent pour les règles génériques (« pharmacie »…). */
  name?: string
}

const brand = (re: RegExp, name: string, category: CategoryId): Rule => ({ re, name, category })
const word = (re: RegExp, category: CategoryId): Rule => ({ re, category })

/** Appliquées dans l'ordre sur le libellé en minuscules sans accents : du plus précis au plus général. */
export const RULES: Rule[] = [
  // ── Abonnements numériques, télécoms, presse, sport
  brand(/netflix/, 'Netflix', 'abonnements'),
  brand(/spotify/, 'Spotify', 'abonnements'),
  brand(/deezer/, 'Deezer', 'abonnements'),
  brand(/disney ?(\+|plus)/, 'Disney+', 'abonnements'),
  brand(/amazon prime|prime video|amzn prime/, 'Amazon Prime', 'abonnements'),
  brand(/canal ?(\+|plus)|\bcanalplus/, 'Canal+', 'abonnements'),
  brand(/youtube|google \*?youtube/, 'YouTube Premium', 'abonnements'),
  brand(/google (one|storage)|google \*google one/, 'Google One', 'abonnements'),
  brand(/icloud|apple\.com\/bill|itunes/, 'Apple', 'abonnements'),
  brand(/adobe/, 'Adobe', 'abonnements'),
  brand(/microsoft|office ?365/, 'Microsoft', 'abonnements'),
  brand(/openai|chatgpt/, 'ChatGPT', 'abonnements'),
  brand(/claude\.ai|anthropic/, 'Claude', 'abonnements'),
  brand(/dropbox/, 'Dropbox', 'abonnements'),
  brand(/nordvpn/, 'NordVPN', 'abonnements'),
  brand(/audible/, 'Audible', 'abonnements'),
  brand(/playstation|\bpsn\b/, 'PlayStation', 'abonnements'),
  brand(/nintendo/, 'Nintendo', 'abonnements'),
  brand(/xbox/, 'Xbox', 'abonnements'),
  brand(/crunchyroll/, 'Crunchyroll', 'abonnements'),
  brand(/basic[ -]?fit/, 'Basic-Fit', 'abonnements'),
  brand(/fitness park/, 'Fitness Park', 'abonnements'),
  brand(/le monde\b|lemonde/, 'Le Monde', 'abonnements'),
  brand(/mediapart/, 'Mediapart', 'abonnements'),
  brand(/free mobile/, 'Free Mobile', 'abonnements'),
  brand(/free (telecom|hautdebit|haut debit|sas)|freebox/, 'Freebox', 'abonnements'),
  brand(/\bsosh\b/, 'Sosh', 'abonnements'),
  brand(/\borange\b/, 'Orange', 'abonnements'),
  brand(/\bsfr\b/, 'SFR', 'abonnements'),
  brand(/red by sfr/, 'RED by SFR', 'abonnements'),
  brand(/bouygues tel|\bb ?and ?you\b/, 'Bouygues Telecom', 'abonnements'),
  brand(/swisscom/, 'Swisscom', 'abonnements'),
  brand(/sunrise/, 'Sunrise', 'abonnements'),
  brand(/salt mobile/, 'Salt', 'abonnements'),
  brand(/proximus/, 'Proximus', 'abonnements'),

  // ── Livraison de repas avant Uber
  brand(/uber ?\*? ?eats/, 'Uber Eats', 'restaurants'),
  brand(/deliveroo/, 'Deliveroo', 'restaurants'),
  brand(/just ?eat/, 'Just Eat', 'restaurants'),

  // ── Transport
  brand(/\buber\b/, 'Uber', 'transport'),
  brand(/\bbolt\b/, 'Bolt', 'transport'),
  brand(/blablacar/, 'BlaBlaCar', 'transport'),
  brand(/navigo|ratp|ile de france mobilites/, 'Navigo', 'transport'),
  brand(/sncf|ouigo|\btgv\b/, 'SNCF', 'transport'),
  brand(/\b(cff|sbb)\b/, 'CFF', 'transport'),
  brand(/velib/, 'Vélib’', 'transport'),
  brand(/\blime\b/, 'Lime', 'transport'),
  brand(/total ?energies? ?(access|relais|station)|\btotal (access|relais)/, 'TotalEnergies station', 'transport'),
  word(/\b(esso|shell|station|carburant|essence|autoroute|peage|vinci auto|parking|indigo|garage|norauto|midas|speedy|feu vert|controle technique|taxi)\b/, 'transport'),
  word(/assurance auto/, 'transport'),

  // ── Logement et énergie
  brand(/\bedf\b/, 'EDF', 'logement'),
  brand(/engie/, 'Engie', 'logement'),
  brand(/total ?energies?|direct energie/, 'TotalEnergies', 'logement'),
  brand(/veolia/, 'Veolia', 'logement'),
  brand(/\bsuez\b/, 'Suez', 'logement'),
  brand(/ikea/, 'Ikea', 'shopping'),
  word(/\bloyer\b|foncia|nexity|syndic|copropriete|charges locatives|agence immo|assurance habitation|\bmiete\b|\brent\b/, 'logement'),

  // ── Courses
  brand(/carrefour|\bcrf\b/, 'Carrefour', 'courses'),
  brand(/monoprix|monop\b/, 'Monoprix', 'courses'),
  brand(/franprix/, 'Franprix', 'courses'),
  brand(/leclerc/, 'E.Leclerc', 'courses'),
  brand(/intermarche/, 'Intermarché', 'courses'),
  brand(/auchan/, 'Auchan', 'courses'),
  brand(/\blidl\b/, 'Lidl', 'courses'),
  brand(/\baldi\b/, 'Aldi', 'courses'),
  brand(/picard/, 'Picard', 'courses'),
  brand(/biocoop/, 'Biocoop', 'courses'),
  brand(/naturalia/, 'Naturalia', 'courses'),
  brand(/migros/, 'Migros', 'courses'),
  brand(/\bcoop\b/, 'Coop', 'courses'),
  brand(/denner/, 'Denner', 'courses'),
  brand(/delhaize/, 'Delhaize', 'courses'),
  brand(/colruyt/, 'Colruyt', 'courses'),
  word(/super ?u\b|hyper ?u\b|\bu express\b|\bcasino\b|\bspar\b|supermarche|epicerie|primeur|boucherie|fromagerie|marche\b/, 'courses'),

  // ── Restaurants et cafés
  brand(/mc ?donald/, 'McDonald’s', 'restaurants'),
  brand(/burger king/, 'Burger King', 'restaurants'),
  brand(/\bkfc\b/, 'KFC', 'restaurants'),
  brand(/starbucks/, 'Starbucks', 'restaurants'),
  brand(/\bpaul\b/, 'Paul', 'restaurants'),
  word(/restaurant|\bresto\b|brasserie|bistrot?|pizz|sushi|burger|kebab|cafe\b|coffee|boulangerie|\bbar\b|creperie|traiteur|cantine|trattoria|ramen|tacos/, 'restaurants'),

  // ── Santé
  brand(/doctolib/, 'Doctolib', 'sante'),
  brand(/cpam|ameli\b/, 'Assurance maladie', 'sante'),
  brand(/\balan\b/, 'Alan', 'sante'),
  word(/pharmacie|\bphie\b|docteur|\bdr\b|medecin|dentiste|dentaire|opticien|optic|laboratoire|\blabo\b|hopital|clinique|kine|mutuelle|harmonie|\bmgen\b/, 'sante'),

  // ── Loisirs et voyages
  brand(/airbnb/, 'Airbnb', 'loisirs'),
  brand(/booking/, 'Booking.com', 'loisirs'),
  brand(/\bugc\b/, 'UGC', 'loisirs'),
  brand(/\bpathe\b|gaumont/, 'Pathé', 'loisirs'),
  brand(/\bsteam\b|steamgames/, 'Steam', 'loisirs'),
  brand(/ticketmaster/, 'Ticketmaster', 'loisirs'),
  brand(/air france/, 'Air France', 'loisirs'),
  brand(/easyjet/, 'easyJet', 'loisirs'),
  brand(/ryanair/, 'Ryanair', 'loisirs'),
  word(/cinema|theatre|musee|concert|hotel|camping|festival|billet|piscine|escalade|librairie|voyage/, 'loisirs'),

  // ── Shopping
  brand(/amazon|amzn/, 'Amazon', 'shopping'),
  brand(/\bfnac\b/, 'Fnac', 'shopping'),
  brand(/darty/, 'Darty', 'shopping'),
  brand(/boulanger\b/, 'Boulanger', 'shopping'),
  brand(/zalando/, 'Zalando', 'shopping'),
  brand(/\bzara\b/, 'Zara', 'shopping'),
  brand(/\bh ?& ?m\b|\bh et m\b/, 'H&M', 'shopping'),
  brand(/uniqlo/, 'Uniqlo', 'shopping'),
  brand(/decathlon/, 'Decathlon', 'shopping'),
  brand(/leroy merlin/, 'Leroy Merlin', 'shopping'),
  brand(/castorama/, 'Castorama', 'shopping'),
  brand(/sephora/, 'Sephora', 'shopping'),
  brand(/vinted/, 'Vinted', 'shopping'),
  brand(/leboncoin/, 'leboncoin', 'shopping'),
  brand(/cdiscount/, 'Cdiscount', 'shopping'),
  brand(/\bshein\b/, 'Shein', 'shopping'),
  brand(/\btemu\b/, 'Temu', 'shopping'),
  brand(/galaxus|digitec/, 'Galaxus', 'shopping'),
  brand(/\baction\b/, 'Action', 'shopping'),
  word(/coiffeur|coiffure|fleuriste|vetement|chaussure|bijou/, 'shopping'),

  // ── Banque, impôts, retraits
  word(/\bretrait\b|\bdab\b|\batm\b|bancomat/, 'retraits'),
  word(/impot|dgfip|tresor public|urssaf|taxe|cotisation (carte|compte|bancaire|mensuelle)|frais (bancaire|tenue|de|carte)|commission|\bagios\b|interets debiteurs|echeance pret|credit immo|amende/, 'banque'),
]

/** Épargne : prioritaire sur tout le reste, dans les deux sens. */
export const SAVINGS = /\blivret\b|epargne|\bldds?\b|\bpel\b|\bpea\b|assurance vie|trade republic|boursorama invest|\byomoni\b|sparkonto/

/** Rentrées d'argent reconnues. */
export const INCOME = /salaire|\bpaie\b|\bpaye\b|traitement mensuel|\bcaf\b|france travail|pole emploi|\bbourse\b|crous|\bretraite\b|\bpension\b|allocation|\blohn\b|\bgehalt\b|dividende|prime d.activite/
