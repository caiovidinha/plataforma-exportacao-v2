#!/usr/bin/env node
/**
 * Gera os ícones do app a partir do símbolo do site (apps/web/src/app/icon.svg: folha branca sobre verde),
 * sem dependências: rasterização própria com supersampling + PNG via zlib.
 *   node scripts/icons.mjs
 */
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { deflateSync } from 'node:zlib'

const out = (f) => path.resolve(import.meta.dirname, '..', 'assets', f)
const GREEN = [0x1b, 0x61, 0x45]
const WHITE = [0xff, 0xff, 0xff]

// ---- geometria (unidades do SVG 40×40) -------------------------------------------------------
const cubic = (p0, p1, p2, p3, n = 48) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const u = 1 - t
    return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]
  })
// M11 27 c0-9 6-15 18-16  -.5 11 -6.5 17 -16 16 z
const leaf = [...cubic([11, 27], [11, 18], [17, 12], [29, 11]), ...cubic([29, 11], [28.5, 22], [22.5, 28], [13, 27]).slice(1)]
// M12.5 28.5 C16 22 20.5 18 26 15.5 (traço 1.8)
const rib = cubic([12.5, 28.5], [16, 22], [20.5, 18], [26, 15.5])

function inside(poly, x, y) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
function distToPolyline(pts, x, y) {
  let best = Infinity
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]
    const [bx, by] = pts[i]
    const dx = bx - ax
    const dy = by - ay
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)))
  }
  return best
}
const inRoundRect = (x, y, size, r) => {
  const cx = Math.min(Math.max(x, r), size - r)
  const cy = Math.min(Math.max(y, r), size - r)
  return Math.hypot(x - cx, y - cy) <= r
}

/**
 * Pinta um ícone. `scale` amplia a folha em torno do centro dela; `bg`: 'square' | 'round' | null;
 * `ribCut`: a nervura vira transparente (monocromático) em vez de verde.
 */
function render(size, { bg = 'square', scale = 1, leafColor = WHITE, ribCut = false } = {}) {
  const px = new Uint8ClampedArray(size * size * 4)
  const S = 3 // supersampling 3×3
  const c = 20 // centro da folha (≈ x 11..29, y 11..28,5)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const fx = ((x + (sx + 0.5) / S) / size) * 40
          const fy = ((y + (sy + 0.5) / S) / size) * 40
          // coordenadas da arte (folha escalada em torno do centro)
          const ux = c + (fx - c) / scale
          const uy = 19.75 + (fy - 20) / scale
          let col = null
          let alpha = 0
          if (bg === 'square' || (bg === 'round' && inRoundRect(fx, fy, 40, 10))) {
            col = GREEN
            alpha = 1
          }
          if (inside(leaf, ux, uy)) {
            const onRib = distToPolyline(rib, ux, uy) <= 0.9
            if (onRib && ribCut) {
              if (!bg) {
                col = null
                alpha = 0
              } else col = GREEN
            } else {
              col = onRib ? GREEN : leafColor
              alpha = 1
            }
          }
          if (col) {
            r += col[0] * alpha
            g += col[1] * alpha
            b += col[2] * alpha
            a += alpha
          }
        }
      const i = (y * size + x) * 4
      px[i] = a ? r / a : 0
      px[i + 1] = a ? g / a : 0
      px[i + 2] = a ? b / a : 0
      px[i + 3] = (a / (S * S)) * 255
    }
  return png(size, px)
}

// ---- PNG RGBA ----------------------------------------------------------------------------------
const CRC = new Int32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
const crc32 = (buf) => {
  let c = -1
  for (const v of buf) c = CRC[(c ^ v) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    Buffer.from(px.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

const files = {
  'icon.png': render(1024, { bg: 'square', scale: 1.25 }),
  'android-icon-background.png': render(512, { bg: 'square', scale: 0.0001 }),
  'android-icon-foreground.png': render(1024, { bg: null, scale: 1.05 }),
  'android-icon-monochrome.png': render(1024, { bg: null, scale: 1.05, ribCut: true }),
  'splash-icon.png': render(1024, { bg: null, scale: 1.1 }),
  'favicon.png': render(48, { bg: 'round', scale: 1 }),
}
for (const [name, buf] of Object.entries(files)) {
  writeFileSync(out(name), buf)
  console.log(`[icons] ${name} (${(buf.length / 1024).toFixed(0)} KB)`)
}
