import { FileUp, Play, ShieldCheck } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import type { Flow } from '../lib/summary'
import { FlowChart } from './FlowChart'

const SAMPLE: Flow = {
  income: 2460,
  spending: 1996,
  saved: 180,
  left: 284,
  categories: [
    { category: 'logement', amount: 822 },
    { category: 'courses', amount: 356 },
    { category: 'restaurants', amount: 214 },
    { category: 'transport', amount: 187 },
    { category: 'abonnements', amount: 172 },
    { category: 'shopping', amount: 131 },
    { category: 'loisirs', amount: 114 },
  ],
}

export function Landing({ onPick, onDemo }: { onPick: () => void; onDemo: () => void }) {
  const reduced = useReducedMotion()
  return (
    <main className="landing">
      <div className="landing-intro">
        <h1>Où part mon argent ?</h1>
        <p className="lead">
          Déposez le relevé CSV de votre banque. Vous verrez vos dépenses par poste, vos abonnements, les prélèvements suspects et le solde
          qui vous attend en fin de mois.
        </p>
        <button type="button" className="dropzone" onClick={onPick}>
          <FileUp size={28} aria-hidden="true" />
          <span>
            <strong className="if-mouse">Glissez votre relevé ici</strong>
            <span className="if-mouse">ou cliquez pour choisir un fichier CSV</span>
            <strong className="if-touch">Choisir mon relevé</strong>
            <span className="if-touch">au format CSV</span>
          </span>
        </button>
        <div className="landing-actions">
          <button type="button" className="button primary" onClick={onDemo}>
            <Play size={18} aria-hidden="true" /> Démo
          </button>
          <span>12 mois d’opérations fictives, pour essayer</span>
        </div>
        <p className="privacy">
          <ShieldCheck size={20} aria-hidden="true" />
          <span>Votre relevé ne quitte pas cet appareil. Tout est lu, calculé et gardé dans ce navigateur, sans compte ni serveur.</span>
        </p>
      </div>
      <motion.figure
        className="landing-figure"
        initial={reduced ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <FlowChart flow={SAMPLE} currency="EUR" />
        <figcaption>Exemple d’un mois, avec des montants fictifs</figcaption>
      </motion.figure>
    </main>
  )
}
