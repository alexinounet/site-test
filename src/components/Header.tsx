import { ArrowLeftRight, BellRing, FileUp, Moon, Repeat, Sun, Trash2, Waves } from 'lucide-react'
import { motion } from 'motion/react'
import type { Route } from '../hooks/useRoute'
import { useTheme } from '../hooks/useTheme'

const TABS = [
  { route: 'apercu', name: 'Aperçu', icon: Waves },
  { route: 'abonnements', name: 'Abonnements', icon: Repeat },
  { route: 'alertes', name: 'Alertes', icon: BellRing },
  { route: 'operations', name: 'Opérations', icon: ArrowLeftRight },
] as const

export function Header({
  route,
  hasData,
  alertCount,
  onImport,
  onReset,
}: {
  route: Route
  hasData: boolean
  alertCount: number
  onImport: () => void
  onReset: () => void
}) {
  const { theme, toggle } = useTheme()
  return (
    <header className="header">
      <div className="wrap">
        <a className="wordmark" href="#apercu">
          <img src="./favicon.svg" alt="" width={30} height={30} />
          <span>Où part mon argent ?</span>
        </a>
        {hasData && (
          <nav className="tabs" aria-label="Sections">
            {TABS.map(({ route: r, name, icon: Icon }) => (
              <a key={r} href={`#${r}`} aria-current={route === r ? 'page' : undefined}>
                {route === r && <motion.i className="tab-pill" layoutId="tab" transition={{ type: 'spring', bounce: 0.15, duration: 0.45 }} />}
                <Icon size={18} aria-hidden="true" />
                <span>{name}</span>
                {r === 'alertes' && alertCount > 0 && (
                  <b className="badge" aria-label={`${alertCount} à examiner`}>
                    {alertCount}
                  </b>
                )}
              </a>
            ))}
          </nav>
        )}
        <div className="header-actions">
          {hasData && (
            <>
              <button type="button" className="button small" onClick={onImport}>
                <FileUp size={17} aria-hidden="true" /> <span>Importer</span>
              </button>
              <button type="button" className="icon-button" onClick={onReset} aria-label="Effacer toutes les données" title="Effacer toutes les données">
                <Trash2 size={18} />
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
          >
            {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </div>
      </div>
    </header>
  )
}
