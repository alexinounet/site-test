import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { analyse } from '../lib/analysis'
import { extractTransactions, mergeTransactions, readStatement, type ExtractResult } from '../lib/csv'
import { today } from '../lib/dates'
import { generateDemoCsv } from '../lib/demo'
import { EMPTY, loadData, saveData, type AppData } from '../lib/storage'
import type { CategoryId, EnrichedTransaction } from '../lib/types'

export interface Toast {
  id: number
  text: string
  actions: { label: string; run: () => void }[]
}

const toggled = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

export function useAppData() {
  const [data, setData] = useState<AppData>(loadData)
  const [toast, setToast] = useState<Toast | null>(null)
  const warned = useRef(false)

  const notify = useCallback((text: string, actions: Toast['actions'] = []) => setToast({ id: Date.now(), text, actions }), [])

  useEffect(() => {
    if (!saveData(data) && !warned.current) {
      warned.current = true
      notify('Ce navigateur refuse la sauvegarde : vos données disparaîtront à la fermeture de la page.')
    }
  }, [data, notify])

  const { transactions, rules, overrides, manualBalance } = data
  const analysis = useMemo(
    () => analyse({ transactions, rules, overrides, manualBalance }),
    [transactions, rules, overrides, manualBalance],
  )

  const actions = useMemo(() => {
    const patch = (fn: (d: AppData) => Partial<AppData>) => setData((d) => ({ ...d, ...fn(d) }))
    return {
      loadDemo() {
        const statement = readStatement(generateDemoCsv(today()))
        const { transactions, currency } = extractTransactions(statement, statement.mapping)
        setData({ ...EMPTY, transactions, currency, demo: true })
      },
      importStatement(result: ExtractResult, mode: 'merge' | 'replace') {
        setData((d) => {
          // Les règles de catégories survivent à un remplacement ; la démo, elle, disparaît entièrement.
          const base: AppData = d.demo ? EMPTY : mode === 'replace' ? { ...EMPTY, rules: d.rules } : d
          const merged = mergeTransactions(base.transactions, result.transactions)
          return { ...base, transactions: merged.transactions, currency: result.currency, demo: false }
        })
      },
      /** Change la catégorie du marchand entier et le mémorise ; le message permet de limiter ou d'annuler. */
      categorize(t: EnrichedTransaction, category: CategoryId, count: number) {
        let before: AppData | null = null
        setData((d) => {
          before ??= d
          const { [t.id]: _, ...overrides } = d.overrides
          return { ...d, overrides, rules: { ...d.rules, [t.merchantKey]: category } }
        })
        const undo = { label: 'Annuler', run: () => before && setData(before) }
        const only = {
          label: 'Seulement celle-ci',
          run: () => before && setData({ ...before, overrides: { ...before.overrides, [t.id]: category } }),
        }
        notify(
          count > 1 ? `${t.merchant} : ${count} opérations reclassées, et les prochaines aussi.` : `${t.merchant} : catégorie mémorisée.`,
          count > 1 ? [only, undo] : [undo],
        )
      },
      removeRule: (key: string) =>
        patch((d) => {
          const { [key]: _, ...rules } = d.rules
          return { rules }
        }),
      toggleDismissed: (id: string) => patch((d) => ({ dismissed: toggled(d.dismissed, id) })),
      toggleCancelled: (id: string) => patch((d) => ({ cancelled: toggled(d.cancelled, id) })),
      setCancelled: (ids: string[]) => patch(() => ({ cancelled: ids })),
      setBalance: (date: string, balance: number) => patch(() => ({ manualBalance: { date, balance } })),
      reset() {
        let before: AppData | null = null
        setData((d) => {
          before ??= d
          return EMPTY
        })
        notify('Toutes les données ont été effacées de ce navigateur.', [
          { label: 'Annuler', run: () => before && setData(before) },
        ])
      },
    }
  }, [notify])

  return { data, analysis, actions, toast, notify, closeToast: useCallback(() => setToast(null), []) }
}

export type Actions = ReturnType<typeof useAppData>['actions']
