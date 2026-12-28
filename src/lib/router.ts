import { readable } from 'svelte/store'

export const ROUTES = ['tana', 'trenn', 'toit', 'pood', 'seaded'] as const
export type Route = (typeof ROUTES)[number]

function currentRoute(): Route {
  const name = location.hash.replace(/^#\//, '')
  return ROUTES.find((r) => r === name) ?? 'tana'
}

export const route = readable<Route>(currentRoute(), (set) => {
  const update = () => {
    set(currentRoute())
    window.scrollTo(0, 0)
  }
  window.addEventListener('hashchange', update)
  return () => window.removeEventListener('hashchange', update)
})
