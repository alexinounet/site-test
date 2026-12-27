import { FileUp, X } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Alerts } from './components/Alerts'
import { Header } from './components/Header'
import { ImportDialog, type PendingImport } from './components/ImportDialog'
import { Landing } from './components/Landing'
import { Overview } from './components/Overview'
import { Subscriptions } from './components/Subscriptions'
import { NO_FILTER, Transactions, type Filters } from './components/Transactions'
import { useAppData } from './hooks/useAppData'
import { useRoute } from './hooks/useRoute'
import { decodeFile, readStatement } from './lib/csv'
import { monthOf } from './lib/dates'

export function App() {
  const { data, analysis, actions, toast, notify, closeToast } = useAppData()
  const route = useRoute()
  const [pending, setPending] = useState<PendingImport | null>(null)
  const [dragging, setDragging] = useState(false)
  // undefined : pas encore choisi, on montre le dernier mois.
  const [chosen, setPeriod] = useState<string | null | undefined>(undefined)
  const [filters, setFilters] = useState<Filters>(NO_FILTER)
  const input = useRef<HTMLInputElement>(null)

  const hasData = data.transactions.length > 0
  const months = useMemo(() => analysis.months.map((m) => m.month), [analysis.months])
  const latest = analysis.asOf ? monthOf(analysis.asOf) : null
  const period = chosen === undefined || (chosen && !months.includes(chosen)) ? latest : chosen
  const openAlerts = useMemo(() => analysis.alerts.filter((a) => !data.dismissed.includes(a.id)), [analysis.alerts, data.dismissed])

  const readFile = async (file: File | undefined) => {
    if (!file) return
    if (/\.(xlsx?|pdf|ods|zip)$/i.test(file.name)) {
      notify(`« ${file.name} » n’est pas un CSV. Sur le site de votre banque, choisissez l’export CSV.`)
      return
    }
    try {
      const statement = readStatement(decodeFile(await file.arrayBuffer()))
      if (!statement.data.length) notify(`« ${file.name} » ne contient aucune opération lisible.`)
      else setPending({ name: file.name, statement })
    } catch {
      notify(`« ${file.name} » n’a pas pu être lu. Exportez-le de nouveau depuis votre banque.`)
    }
  }
  const latestRead = useRef(readFile)
  useEffect(() => {
    latestRead.current = readFile
  })

  // Le dépôt fonctionne n'importe où dans la page.
  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth++
      setDragging(true)
    }
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault()
    const leave = (e: DragEvent) => {
      if (hasFiles(e) && --depth <= 0) {
        depth = 0
        setDragging(false)
      }
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      void latestRead.current(e.dataTransfer?.files[0])
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(closeToast, toast.actions.length ? 9000 : 6000)
    return () => clearTimeout(timer)
  }, [toast, closeToast])

  const pick = () => input.current?.click()
  const start = () => {
    setPeriod(undefined)
    setFilters(NO_FILTER)
    location.hash = 'apercu'
    window.scrollTo(0, 0)
  }

  return (
    <MotionConfig reducedMotion="user">
      <Header
        route={route}
        hasData={hasData}
        alertCount={openAlerts.length}
        onImport={pick}
        onReset={() => {
          actions.reset()
          start()
        }}
      />
      <input
        ref={input}
        type="file"
        accept=".csv,.txt,.tsv,text/csv,text/plain"
        hidden
        onChange={(e) => {
          void readFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {hasData ? (
        <main className="app">
          {data.demo && (
            <p className="demo-bar">
              Ces opérations sont fictives.
              <button type="button" className="link" onClick={pick}>
                Importer mon relevé
              </button>
            </p>
          )}
          <motion.div key={route} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            {route === 'apercu' && (
              <Overview
                analysis={analysis}
                alerts={openAlerts}
                currency={data.currency}
                period={period}
                setPeriod={setPeriod}
                actions={actions}
                onCategory={(category, search = '') => {
                  setFilters({ category: category ?? '', search, month: period ?? '' })
                  location.hash = 'operations'
                }}
              />
            )}
            {route === 'abonnements' && (
              <Subscriptions analysis={analysis} cancelled={data.cancelled} currency={data.currency} actions={actions} />
            )}
            {route === 'alertes' && (
              <Alerts alerts={analysis.alerts} dismissed={data.dismissed} currency={data.currency} onToggle={actions.toggleDismissed} />
            )}
            {route === 'operations' && (
              <Transactions
                transactions={analysis.transactions}
                months={months}
                currency={data.currency}
                filters={filters}
                setFilters={setFilters}
                rules={data.rules}
                actions={actions}
              />
            )}
          </motion.div>
        </main>
      ) : (
        <Landing
          onPick={pick}
          onDemo={() => {
            actions.loadDemo()
            start()
          }}
        />
      )}

      {pending && (
        <ImportDialog
          pending={pending}
          canMerge={hasData && !data.demo}
          onClose={() => setPending(null)}
          onImport={(result, mode) => {
            actions.importStatement(result, mode)
            setPending(null)
            start()
          }}
        />
      )}

      <AnimatePresence>
        {dragging && (
          <motion.div className="drop-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
            <FileUp size={56} aria-hidden="true" />
            <strong>Déposez votre relevé</strong>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="toasts" role="status">
        <AnimatePresence mode="popLayout">
          {toast && (
            <motion.div
              key={toast.id}
              className="toast"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
            >
              <span>{toast.text}</span>
              {toast.actions.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={() => {
                    a.run()
                    closeToast()
                  }}
                >
                  {a.label}
                </button>
              ))}
              <button type="button" className="toast-close" onClick={closeToast} aria-label="Fermer">
                <X size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
