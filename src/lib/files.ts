/**
 * Hands a text file to the user. The share sheet is the reliable route to Files
 * and iCloud in an installed iOS app; elsewhere fall back to a download.
 * Returns false when the user cancelled.
 */
export async function saveTextFile(name: string, text: string): Promise<boolean> {
  const file = new File([text], name, { type: 'application/json' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return false
      console.warn('Share failed, downloading instead', err)
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Safari reads the blob after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}
