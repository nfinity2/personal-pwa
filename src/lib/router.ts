import { derived, readable } from 'svelte/store'

export const ROUTES = ['tana', 'trenn', 'toit', 'pood', 'seaded'] as const
export type Route = (typeof ROUTES)[number]

/** Hash split on "/": "#/toit/hinnad" gives ["toit", "hinnad"]. */
const segments = () => location.hash.replace(/^#\//, '').split('/').filter(Boolean)

const path = readable<string[]>(segments(), (set) => {
  const update = () => {
    set(segments())
    window.scrollTo(0, 0)
  }
  window.addEventListener('hashchange', update)
  return () => window.removeEventListener('hashchange', update)
})

export const route = derived(path, ([name]): Route => ROUTES.find((r) => r === name) ?? 'tana')

/** Segments after the tab name, for pages inside a tab. */
export const subpath = derived(path, (p) => p.slice(1))
