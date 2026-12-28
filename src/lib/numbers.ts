/** Parses "12,5" or "12.5"; null when the text is not a plain non-negative number. */
export function parseDecimal(text: string): number | null {
  const t = text.replace(/\s/g, '').replace(',', '.')
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null
}

/** Formats for an input field: decimal comma, no grouping, no trailing zeros. */
export function formatDecimal(value: number, maxDecimals = 2): string {
  return String(Number(value.toFixed(maxDecimals))).replace('.', ',')
}

/** Formats euros with two decimals: 25.5 gives "25,50". */
export const formatMoney = (euros: number): string => euros.toFixed(2).replace('.', ',')

/** Formats integer cents: 1050 gives "10,50 €". */
export const formatCents = (cents: number): string => `${formatMoney(cents / 100)}\u00a0€`
