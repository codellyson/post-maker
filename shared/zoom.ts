import type { Box } from "./types.ts"

// A crop the model gave in percent, made safe: inside the screen, at least 15% wide, never taller than wide (so it reads in a 4:5 post),
// and a ring only when it sits inside the crop. Returns fractions plus the crop's width/height ratio for the renderer.
export function zoomOf(size: { w: number; h: number } | undefined, crop: number[], ring: number[]): { crop?: Box; ring?: Box; aspect?: number } {
  if (!size || crop.length !== 4) return {}
  const f = (n: number) => Math.min(1, Math.max(0, n / 100))
  let [x, y, w, h] = crop.map(f) as Box
  w = Math.max(0.15, Math.min(w, 1 - x)); h = Math.max(0.05, Math.min(h, 1 - y))
  // A wide crop shrinks the text until it can't be read in a feed: zoom in to at most 40% of the screen, around the ring if there is one.
  const MAX_W = 0.4
  if (w > MAX_W) {
    const r = ring.length === 4 ? ring.map(f) : null
    const cx = r ? r[0]! + r[2]! / 2 : x + w / 2
    x = Math.min(Math.max(0, cx - MAX_W / 2), 1 - MAX_W); w = MAX_W
    if (r) { const cy = r[1]! + r[3]! / 2; h = Math.min(h, 0.3); y = Math.min(Math.max(0, cy - h / 2), 1 - h) }
  }
  // Widen a tall crop until it is at least square in pixels, keeping its centre where possible.
  const px = (ww: number, hh: number) => (ww * size.w) / (hh * size.h)
  if (px(w, h) < 1) { const nw = Math.min(1, (h * size.h) / size.w); x = Math.min(Math.max(0, x - (nw - w) / 2), 1 - nw); w = nw }
  if (px(w, h) < 1) { const nh = (w * size.w) / size.h; y = Math.min(Math.max(0, y + (h - nh) / 2), 1 - nh); h = nh }
  const out: { crop: Box; ring?: Box; aspect: number } = { crop: [x, y, w, h], aspect: px(w, h) }
  if (ring.length === 4) {
    const [rx, ry, rw, rh] = ring.map(f) as Box
    if (rw > 0 && rh > 0 && rx >= x && ry >= y && rx + rw <= x + w + 0.01 && ry + rh <= y + h + 0.01) out.ring = [rx, ry, rw, rh]
  }
  return out
}
