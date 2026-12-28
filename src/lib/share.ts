/** Hands text to another app. Call right from a tap: iOS allows it only then. */
export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed'

export async function copyText(text: string): Promise<ShareResult> {
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch (err) {
    console.warn(err)
    return 'failed'
  }
}

export async function shareText(text: string): Promise<ShareResult> {
  if (typeof navigator.share !== 'function') return copyText(text)
  try {
    await navigator.share({ text })
    return 'shared'
  } catch (err) {
    return err instanceof DOMException && err.name === 'AbortError' ? 'cancelled' : copyText(text)
  }
}
