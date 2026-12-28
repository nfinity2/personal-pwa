/** Random id. Unlike crypto.randomUUID, this also works on a plain-HTTP dev server. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
