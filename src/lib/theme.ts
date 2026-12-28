/** User colours. Whatever is picked, text stays readable. */
export const DEFAULT_ACCENT = '#f0c239'
export const DEFAULT_BACKGROUND = '#121518'
const TEXT = '#eceeea'

type Rgb = [number, number, number]

export const isHexColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const toHex = (rgb: Rgb): string => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`

function mix(a: string, b: string, share: number): string {
  const to = parse(b)
  return toHex(parse(a).map((c, i) => c + (to[i]! - c) * share) as Rgb)
}

function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Moves the colour towards the target only as far as the condition needs. */
function until(color: string, target: string, fine: (c: string) => boolean): string {
  for (let share = 0; share < 1; share += 0.04) {
    const c = mix(color, target, share)
    if (fine(c)) return c
  }
  return target
}

/** CSS custom properties for the chosen colours. */
export function themeTokens(accent: string, background: string): Record<string, string> {
  const raise = (bg: string, share: number) => mix(bg, '#ffffff', share)
  const bg = until(background, '#000000', (c) => contrast(TEXT, raise(c, 0.09)) >= 10)
  const raised = raise(bg, 0.09)
  const main = until(accent, '#ffffff', (c) => contrast(c, raised) >= 4.5)
  return {
    '--bg': bg,
    '--surface': raise(bg, 0.045),
    '--raised': raised,
    '--line': raise(bg, 0.13),
    '--accent': main,
    '--on-accent': mix(main, '#000000', 0.9),
  }
}

const MAX_SIDE = 1600

/** Shrinks a photo to a JPEG data URL, which also drops its location data. */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL('image/jpeg', 0.8)
    if (!data.startsWith('data:image/jpeg')) throw new Error('Photo could not be converted')
    return data
  } finally {
    URL.revokeObjectURL(url)
  }
}
