import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { useWidth } from '../hooks/useWidth'
import { CATEGORY } from '../lib/categories'
import { formatMoney, formatPercent } from '../lib/format'
import type { Flow } from '../lib/summary'
import type { CategoryId } from '../lib/types'

interface Node {
  id: string
  name: string
  value: number
  color: string
  category?: CategoryId
}

/** Échelle (px par euro) telle que tous les nœuds, étiquettes comprises, tiennent dans la hauteur. */
function fitScale(values: number[], height: number, slot: number, gap: number): number {
  let lo = 0
  let hi = height / Math.max(1, values.reduce((a, b) => a + b, 0))
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    const used = values.reduce((a, v) => a + Math.max(v * mid + gap, slot), 0)
    if (used > height) hi = mid
    else lo = mid
  }
  return lo
}

const BAR = 12

function ribbon(x0: number, y0: number, x1: number, y1: number, h: number): string {
  const m = (x0 + x1) / 2
  return `M${x0} ${y0} C${m} ${y0} ${m} ${y1} ${x1} ${y1} L${x1} ${y1 + h} C${m} ${y1 + h} ${m} ${y0 + h} ${x0} ${y0 + h} Z`
}

/** Le graphique central : les rentrées à gauche s'écoulent vers chaque poste de dépense. */
export function FlowChart({ flow, currency, onSelect }: { flow: Flow; currency: string; onSelect?: (c: CategoryId) => void }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hovered, setHovered] = useState<string | null>(null)
  const reduced = useReducedMotion()
  const compact = width < 560

  const layout = useMemo(() => {
    const targets: Node[] = flow.categories.map((c) => ({
      id: c.category,
      name: (compact && CATEGORY[c.category].short) || CATEGORY[c.category].name,
      value: c.amount,
      color: CATEGORY[c.category].color,
      category: c.category,
    }))
    if (flow.saved > 0) targets.push({ id: 'epargne', name: 'Épargne', value: flow.saved, color: 'var(--c-epargne)', category: 'epargne' })
    if (flow.left > 0) targets.push({ id: 'reste', name: 'Il reste', value: flow.left, color: 'var(--c-reste)' })
    const total = targets.reduce((a, t) => a + t.value, 0)
    const income = Math.min(flow.income, total)
    const sources = [
      { id: 'revenus', name: 'Revenus', value: income },
      { id: 'solde', name: compact ? 'Du solde' : 'Puisé sur le solde', value: total - income },
    ].filter((s) => s.value > 0.5)

    const slot = compact ? 40 : 34
    const height = Math.max(compact ? 380 : 400, targets.length * slot + 60)
    const scale = fitScale(targets.map((t) => t.value), height - 4, slot, 6)
    const sourceGap = sources.length > 1 ? 28 : 0
    const x0 = (compact ? 66 : 132) + BAR
    const x1 = width - (compact ? 104 : 218) - BAR

    let y = Math.max(0, (height - total * scale - sourceGap) / 2)
    const left = sources.map((s) => {
      const box = { ...s, y, h: Math.max(2, s.value * scale) }
      y += box.h + sourceGap
      return box
    })
    // Position verticale de sortie pour un cumul donné, en sautant l'espace entre les deux sources.
    const outAt = (cumulated: number) =>
      left[0] ? left[0].y + cumulated * scale + (left.length > 1 && cumulated >= income - 0.01 ? sourceGap : 0) : 0

    const slots = targets.map((t) => Math.max(t.value * scale + 6, slot))
    let top = (height - slots.reduce((a, b) => a + b, 0)) / 2
    let cumulated = 0
    const right = targets.map((t, i) => {
      const h = Math.max(1.5, t.value * scale)
      const ty = top + (slots[i]! - h) / 2
      top += slots[i]!
      // Un poste à cheval sur les deux sources donne deux rubans.
      const inFirst = left.length > 1 ? Math.min(t.value, Math.max(0, income - cumulated)) : t.value
      const pieces = [
        { from: cumulated, value: inFirst, offset: 0 },
        { from: Math.max(cumulated, income), value: t.value - inFirst, offset: inFirst * scale },
      ].filter((p) => p.value > 0.01)
      cumulated += t.value
      return {
        ...t,
        y: ty,
        h,
        paths: pieces.map((p) => ribbon(x0, outAt(p.from), x1, ty + p.offset, Math.max(1.5, p.value * scale))),
      }
    })
    return { left, right, height, total, x0, x1 }
  }, [flow, width, compact])

  if (!layout.right.length) return <p className="empty">Aucune dépense sur cette période.</p>

  const spring = reduced ? { duration: 0 } : { duration: 0.7, ease: [0.3, 0.7, 0.1, 1] as const }
  return (
    <div className="flow" ref={ref}>
      {width > 0 && (
        <svg width={width} height={layout.height} role="group" aria-label="Répartition des dépenses par catégorie">
          {layout.left.map((s) => (
            <g key={s.id}>
              <motion.rect
                className="flow-source"
                x={layout.x0 - BAR}
                width={BAR}
                rx={3}
                initial={false}
                animate={{ y: s.y, height: s.h }}
                transition={spring}
              />
              <motion.text className="flow-name" textAnchor="end" x={layout.x0 - BAR - 10} initial={false} animate={{ y: s.y + s.h / 2 - 4 }} transition={spring}>
                {s.name}
              </motion.text>
              <motion.text className="flow-value" textAnchor="end" x={layout.x0 - BAR - 10} initial={false} animate={{ y: s.y + s.h / 2 + 15 }} transition={spring}>
                {formatMoney(s.value, currency, 0)}
              </motion.text>
            </g>
          ))}
          <AnimatePresence>
            {layout.right.map((t, i) => {
              const select = t.category && onSelect ? () => onSelect(t.category!) : undefined
              const mid = t.y + t.h / 2
              const share = formatPercent((t.value / layout.total) * 100)
              return (
                <motion.g
                  key={t.id}
                  className="flow-item"
                  data-dim={hovered !== null && hovered !== t.id}
                  data-hover={hovered === t.id}
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4, delay: reduced ? 0 : i * 0.04 }}
                  onPointerEnter={() => setHovered(t.id)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setHovered(t.id)}
                  onBlur={() => setHovered(null)}
                  {...(select && {
                    onClick: select,
                    onKeyDown: (e: React.KeyboardEvent) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        select()
                      }
                    },
                    role: 'button',
                    tabIndex: 0,
                    'aria-label': `${t.name}, ${formatMoney(t.value, currency, 0)}, ${share}. Voir les opérations`,
                  })}
                >
                  {t.paths.map((d, k) => (
                    <motion.path key={k} className="flow-ribbon" fill={t.color} initial={false} animate={{ d }} transition={spring} />
                  ))}
                  <motion.rect x={layout.x1} width={BAR} rx={3} fill={t.color} initial={false} animate={{ y: t.y, height: t.h }} transition={spring} />
                  <rect x={layout.x1} y={mid - 17} width={width - layout.x1} height={34} fill="transparent" />
                  {compact ? (
                    <>
                      <motion.text className="flow-name" x={layout.x1 + BAR + 8} initial={false} animate={{ y: mid - 3 }} transition={spring}>
                        {t.name}
                      </motion.text>
                      <motion.text className="flow-value" x={layout.x1 + BAR + 8} initial={false} animate={{ y: mid + 14 }} transition={spring}>
                        {formatMoney(t.value, currency, 0)}
                      </motion.text>
                    </>
                  ) : (
                    <>
                      <motion.text className="flow-name" x={layout.x1 + BAR + 10} initial={false} animate={{ y: mid + 5 }} transition={spring}>
                        {t.name}
                      </motion.text>
                      <motion.text className="flow-value" textAnchor="end" x={width - 2} initial={false} animate={{ y: mid + 5 }} transition={spring}>
                        {hovered === t.id ? share : formatMoney(t.value, currency, 0)}
                      </motion.text>
                    </>
                  )}
                </motion.g>
              )
            })}
          </AnimatePresence>
        </svg>
      )}
    </div>
  )
}
