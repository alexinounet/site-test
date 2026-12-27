import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DELIMITER_LABEL, extractTransactions, mappingIsUsable, type ExtractResult, type ParsedStatement, type Role } from '../lib/csv'
import { DATE_FORMAT_LABEL } from '../lib/parsers'
import { formatDate, formatMoney, plural } from '../lib/format'

const ROLES: [Role, string][] = [
  ['date', 'Date'],
  ['label', 'Libellé'],
  ['amount', 'Montant'],
  ['debit', 'Débit'],
  ['credit', 'Crédit'],
  ['balance', 'Solde'],
]

export interface PendingImport {
  name: string
  statement: ParsedStatement
}

export function ImportDialog({
  pending,
  canMerge,
  onImport,
  onClose,
}: {
  pending: PendingImport
  canMerge: boolean
  onImport: (result: ExtractResult, mode: 'merge' | 'replace') => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [mapping, setMapping] = useState(pending.statement.mapping)
  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => el?.close()
  }, [])

  const usable = mappingIsUsable(mapping)
  const result = useMemo(() => (usable ? extractTransactions(pending.statement, mapping) : null), [pending, mapping, usable])
  const list = result?.transactions ?? []
  const first = list[0]
  const last = list[list.length - 1]

  const assign = (role: Role, column: number) =>
    setMapping((m) => {
      const next = { ...m }
      // Une colonne n'a qu'un rôle.
      for (const key of Object.keys(next) as Role[]) if (column >= 0 && next[key] === column) next[key] = -1
      next[role] = column
      return next
    })

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="import-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <div>
            <h2 id="import-title">{list.length ? plural(list.length, 'opération trouvée', 'opérations trouvées') : 'Colonnes à préciser'}</h2>
            <p className="muted">
              {pending.name}
              {first && last && ` · du ${formatDate(first.date)} au ${formatDate(last.date)}`}
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fermer">
            <X size={20} />
          </button>
        </div>

        {result && list.length > 0 ? (
          <>
            <p className="facts">
              Séparateur {DELIMITER_LABEL[pending.statement.delimiter]}, dates {DATE_FORMAT_LABEL[result.dateFormat]}, décimales avec{' '}
              {result.decimal === ',' ? 'une virgule' : 'un point'}
              {result.skipped > 0 && `, ${plural(result.skipped, 'ligne ignorée', 'lignes ignorées')}`}.
            </p>
            {result.assumedExpenses && (
              <p className="note">Aucun montant n’a de signe dans ce fichier : tout est compté comme dépense.</p>
            )}
            <ul className="preview">
              {list
                .slice(-4)
                .reverse()
                .map((t) => (
                  <li key={t.id}>
                    <span className="muted">{formatDate(t.date)}</span>
                    <span className="ellipsis">{t.label}</span>
                    <span className="num">{formatMoney(t.amount, result.currency)}</span>
                  </li>
                ))}
            </ul>
          </>
        ) : (
          <p className="note" role="alert">
            {usable
              ? 'Ces colonnes ne donnent aucune opération lisible. Vérifiez la date et le montant ci-dessous.'
              : 'Certaines colonnes n’ont pas été reconnues. Indiquez au moins la date, le libellé et un montant.'}
          </p>
        )}

        <details className="mapping" open={!list.length || undefined}>
          <summary>Corriger les colonnes</summary>
          <div className="mapping-grid">
            {ROLES.map(([role, name]) => (
              <label key={role}>
                {name}
                <select value={mapping[role]} onChange={(e) => assign(role, Number(e.target.value))}>
                  <option value={-1}>Aucune</option>
                  {pending.statement.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </details>

        <div className="dialog-actions">
          {canMerge ? (
            <>
              <button type="button" className="button" disabled={!list.length} onClick={() => result && onImport(result, 'replace')}>
                Remplacer mes opérations
              </button>
              <button type="button" className="button primary" disabled={!list.length} onClick={() => result && onImport(result, 'merge')}>
                Ajouter à mes opérations
              </button>
            </>
          ) : (
            <button type="button" className="button primary" disabled={!list.length} onClick={() => result && onImport(result, 'replace')}>
              Importer
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}
