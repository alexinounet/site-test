import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'
const KEY = 'ou-part-mon-argent/theme'
const query = () => window.matchMedia('(prefers-color-scheme: dark)')

function stored(): Theme | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

/** Avant le premier rendu, pour éviter un éclair clair en mode sombre. */
export function applyStoredTheme() {
  const theme = stored()
  if (theme) document.documentElement.dataset.theme = theme
}

const current = (): Theme => {
  const forced = document.documentElement.dataset.theme
  if (forced === 'light' || forced === 'dark') return forced
  return query().matches ? 'dark' : 'light'
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current)
  useEffect(() => {
    const update = () => setTheme(current())
    const media = query()
    media.addEventListener('change', update)
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      media.removeEventListener('change', update)
      observer.disconnect()
    }
  }, [])
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* préférence non mémorisée */
    }
  }
  return { theme, toggle }
}
