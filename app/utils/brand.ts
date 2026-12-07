import type { Memory } from '#shared/types'

// Post visuals wear the customer's brand, not Post maker's. Derived from the colours and fonts read off their site.
// display: the face the product sets its big lines in (often a serif); the new layouts use it for headlines.
// logo: the product's own mark (its site icon, or one the team uploaded), shown on every post.
export type Brand = { ground: string; ink: string; accent: string; font: string; fontUrl?: string; display: string; displayUrl?: string; logo?: string; on: string; mark: string }

const rgb = (c: string) => c.startsWith('#') ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number) as number[]
const lum = (c: number[]) => {
  const [r, g, b] = c.map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05) }
const css = (c: number[]) => `rgb(${c.map(Math.round).join(', ')})`
// The accent as text on paper: moved toward the ground until large type reads (3:1).
function markOf(accent: number[], ground: number[], paper: number[]) {
  for (let t = 0; t <= 1; t += 0.1) {
    const c = accent.map((v, i) => v + (ground[i]! - v) * t)
    if (contrast(c, paper) >= 3) return css(c)
  }
  return css(ground)
}
const sat = (c: number[]) => Math.max(...c) - Math.min(...c)
const SYSTEM = /^(system-ui|-apple-system|sans-serif|serif|arial|helvetica|segoe ui|inter var)$/i
const SERIF = /serif|newsreader|garamond|playfair|lora|merriweather|fraunces|baskerville|crimson|literata|spectral|cormorant|georgia|tiempos|recoleta|source serif/i
const gf = (f: string) => `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f)}:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap`

export function brandOf(memory: Memory | undefined, productId?: string): Brand {
  const cols = (memory?.brand?.colours ?? []).map(c => ({ c, v: rgb(c) })).filter(x => x.v.length === 3)
  const dark = cols.filter(x => lum(x.v) < 0.06).sort((a, b) => lum(a.v) - lum(b.v))[0]
  const light = cols.filter(x => lum(x.v) > 0.7).sort((a, b) => lum(b.v) - lum(a.v))[0]
  const vivid = cols.filter(x => sat(x.v) > 90 && lum(x.v) > 0.08).sort((a, b) => sat(b.v) - sat(a.v))[0]
  const font = memory?.brand?.fonts?.find(f => f && !SYSTEM.test(f)) ?? 'Inter'
  const shown = memory?.brand?.display
  const display = (shown && !SYSTEM.test(shown) ? shown : undefined) ?? memory?.brand?.fonts?.find(f => f && SERIF.test(f) && !SYSTEM.test(f)) ?? font
  const ground = dark?.c ?? '#17181c', ink = light?.c ?? '#f4f2ee', accent = vivid?.c ?? '#00bde3'
  const [g, k, a] = [rgb(ground), rgb(ink), rgb(accent)]
  return {
    // on: text on the accent; mark: the accent when it is text on the paper.
    on: contrast(a, g) >= contrast(a, k) ? ground : ink,
    mark: markOf(a, g, k),
    logo: productId && memory?.brand?.logoKey ? `/api/products/${productId}/logo?v=${memory.brand.logoAt ?? 0}` : undefined,
    display,
    displayUrl: gf(display),
    ground,
    ink,
    accent,
    font,
    fontUrl: gf(font),
  }
}

// "Your team gets work from *six places.*" -> the starred phrase set in the accent.
export const accentHtml = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!)).replace(/\*([^*]+)\*/g, '<em>$1</em>')
