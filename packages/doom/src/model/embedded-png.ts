export const embeddedPngLimits = { chars: 650_000, side: 1600 } as const

const prefix = "data:image/png;base64,"
const letters = /^[A-Za-z0-9+/]*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
const values = new Uint8Array(128)
for (let at = 0; at < alphabet.length; at += 1) values[alphabet.charCodeAt(at)] = at
const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

let crcTable: Uint32Array | undefined

function crc(bytes: Uint8Array, from: number, to: number): number {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  let c = 0xffffffff
  for (let at = from; at < to; at += 1) c = crcTable[(c ^ bytes[at]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function decoded(text: string): Uint8Array | null {
  if (text.length % 4 !== 0 || !letters.test(text)) return null
  const padding = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0
  const bytes = new Uint8Array((text.length / 4) * 3 - padding)
  let held = 0
  let at = 0
  for (let index = 0; index < text.length - padding; index += 1) {
    held = (held << 6) | values[text.charCodeAt(index)]!
    if (index % 4 === 0) continue
    const shift = 6 - (index % 4) * 2
    bytes[at++] = (held >> shift) & 0xff
    held &= (1 << shift) - 1
  }
  return held === 0 ? bytes : null
}

const chunkKind = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))

function validPng(bytes: Uint8Array): boolean {
  if (!signature.every((byte, at) => bytes[at] === byte)) return false
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const kinds: string[] = []
  let at = 8
  while (at + 12 <= bytes.length) {
    const length = view.getUint32(at)
    const end = at + 8 + length
    if (end + 4 > bytes.length || crc(bytes, at + 4, end) !== view.getUint32(end)) return false
    kinds.push(chunkKind(bytes, at + 4))
    at = end + 4
  }
  if (at !== bytes.length || kinds[0] !== "IHDR" || kinds.at(-1) !== "IEND" || view.getUint32(8) !== 13) return false
  if (kinds.length < 3 || !kinds.slice(1, -1).every((kind) => kind === "IDAT")) return false
  if (view.getUint32(bytes.length - 12) !== 0) return false
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  const side = (size: number) => size >= 1 && size <= embeddedPngLimits.side
  return side(width) && side(height) && [8, 6, 0, 0, 0].every((value, index) => bytes[24 + index] === value)
}

const known = new Map<string, Uint8Array | null>()
const knownKept = 16

export function embeddedPng(asset: string): Uint8Array | null {
  if (!asset.startsWith(prefix) || asset.length > embeddedPngLimits.chars) return null
  const held = known.get(asset)
  if (held !== undefined) return held
  const bytes = decoded(asset.slice(prefix.length))
  const found = bytes !== null && validPng(bytes) ? bytes : null
  if (known.size >= knownKept) known.delete(known.keys().next().value!)
  known.set(asset, found)
  return found
}
