import { useEffect, useState } from 'react'

export const ROUTES = ['apercu', 'abonnements', 'alertes', 'operations'] as const
export type Route = (typeof ROUTES)[number]

const read = (): Route => ROUTES.find((r) => r === location.hash.slice(1)) ?? 'apercu'

export function useRoute() {
  const [route, setRoute] = useState<Route>(read)
  useEffect(() => {
    const update = () => {
      setRoute(read())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return route
}
