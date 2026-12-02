/**
 * Generates the app icon with zero dependencies.
 *
 * The artwork is drawn procedurally from signed-distance fields at every
 * target size (so each size is sharp rather than a downscale), encoded as PNG
 * with Node's own zlib, and packed into a PNG-in-ICO container.
 *
 *   node scripts/make-icon.cjs    ->  resources/icon.png + build/icon.ico
 */
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const root = path.resolve(__dirname, '..')
const SIZES = [16, 24, 32, 48, 64, 128, 256]

// ---------- tiny SDF rasteriser ----------

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const mix = (a, b, t) => a + (b - a) * t

function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r)
  const qy = Math.abs(py - cy) - (hh - r)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

function sdSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  const t = lenSq === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1)
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Coverage for a distance, with one pixel of anti-aliasing. */
function cover(d) {
  return clamp(0.5 - d, 0, 1)
}

function over(dst, i, r, g, b, a) {
  if (a <= 0) return
  const inv = 1 - a
  dst[i] = r * a + dst[i] * inv
  dst[i + 1] = g * a + dst[i + 1] * inv
  dst[i + 2] = b * a + dst[i + 2] * inv
  dst[i + 3] = a * 255 + dst[i + 3] * inv
}

function render(size) {
  const s = size / 256 // artwork is designed on a 256 grid
  const rgba = new Float64Array(size * size * 4)

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4
      const px = (x + 0.5) / s
      const py = (y + 0.5) / s

      // Rounded-square plate with a vertical blue gradient.
      const plate = sdRoundRect(px, py, 128, 128, 116, 116, 34)
      const t = clamp(py / 256, 0, 1)
      over(rgba, i, mix(38, 86, t), mix(104, 66, t), mix(212, 200, t), cover(plate * s) * 1)

      // Red annotation rectangle (outline), the "edit" motif.
      const box = Math.abs(sdRoundRect(px, py, 112, 118, 62, 48, 8)) - 7
      over(rgba, i, 255, 86, 76, cover(box * s))

      // White marker stroke running across the plate.
      const pen = sdSegment(px, py, 74, 196, 196, 66) - 14
      over(rgba, i, 255, 255, 255, cover(pen * s))

      // Marker nib.
      const nib = sdSegment(px, py, 186, 76, 200, 62) - 16
      over(rgba, i, 255, 204, 0, cover(nib * s))
    }
  }

  const out = Buffer.alloc(size * size * 4)
  for (let i = 0; i < out.length; i += 1) out[i] = Math.round(clamp(rgba[i], 0, 255))
  return out
}

// ---------- PNG encoder ----------

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([length, body, crc])
}

function encodePng(size, rgba) {
  const stride = size * 4
  const raw = Buffer.alloc((stride + 1) * size)
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0 // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // colour type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

// ---------- ICO container ----------

function buildIco(entries) {
  const headerSize = 6
  const entrySize = 16
  const dirSize = headerSize + entrySize * entries.length
  let offset = dirSize

  const dir = Buffer.alloc(dirSize)
  dir.writeUInt16LE(0, 0)
  dir.writeUInt16LE(1, 2) // type: icon
  dir.writeUInt16LE(entries.length, 4)

  entries.forEach((entry, i) => {
    const at = headerSize + i * entrySize
    dir.writeUInt8(entry.size === 256 ? 0 : entry.size, at) // 0 means 256
    dir.writeUInt8(entry.size === 256 ? 0 : entry.size, at + 1)
    dir.writeUInt16LE(1, at + 4) // colour planes
    dir.writeUInt16LE(32, at + 6) // bits per pixel
    dir.writeUInt32LE(entry.data.length, at + 8)
    dir.writeUInt32LE(offset, at + 12)
    offset += entry.data.length
  })

  return Buffer.concat([dir, ...entries.map((e) => e.data)])
}

// ---------- main ----------

const entries = SIZES.map((size) => ({ size, data: encodePng(size, render(size)) }))

fs.mkdirSync(path.join(root, 'resources'), { recursive: true })
fs.mkdirSync(path.join(root, 'build'), { recursive: true })

const png256 = entries.find((e) => e.size === 256).data
fs.writeFileSync(path.join(root, 'resources', 'icon.png'), png256)
fs.writeFileSync(path.join(root, 'build', 'icon.png'), png256)

const ico = buildIco(entries)
fs.writeFileSync(path.join(root, 'build', 'icon.ico'), ico)

console.log(
  `wrote resources/icon.png (${(png256.length / 1024).toFixed(1)} KB) and build/icon.ico (${(ico.length / 1024).toFixed(1)} KB, ${entries.length} sizes)`
)
