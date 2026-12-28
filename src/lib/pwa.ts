import { writable } from 'svelte/store'
import { registerSW } from 'virtual:pwa-register'

/** Set to a function when a new version is downloaded and ready to apply. */
export const applyUpdate = writable<(() => void) | null>(null)

export function startServiceWorker(): void {
  const update = registerSW({
    onNeedRefresh: () => applyUpdate.set(() => void update(true)),
    onRegisteredSW: (_url, registration) => {
      // An installed iOS app resumes without navigating, so check on resume.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine)
          registration?.update().catch(() => {})
      })
    },
    onRegisterError: (err) => console.error('Service worker registration failed', err),
  })
}
