export type CategoryId =
  | 'logement'
  | 'courses'
  | 'restaurants'
  | 'transport'
  | 'abonnements'
  | 'sante'
  | 'loisirs'
  | 'shopping'
  | 'banque'
  | 'retraits'
  | 'autres'
  | 'epargne'
  | 'revenus'

/** Opération telle qu'importée et stockée. Les dépenses sont négatives. */
export interface Transaction {
  id: string
  /** AAAA-MM-JJ */
  date: string
  label: string
  amount: number
  /** Solde du compte après l'opération, si le relevé le fournit. */
  balance?: number
}

/** Opération enrichie du marchand et de la catégorie. */
export interface EnrichedTransaction extends Transaction {
  merchant: string
  merchantKey: string
  category: CategoryId
  /** Origine de la catégorie. */
  source: 'auto' | 'rule' | 'manual'
}
