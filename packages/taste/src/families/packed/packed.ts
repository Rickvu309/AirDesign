import { BlockPropertyError, counts } from "../../tree/index.js"

export const packedFacts = counts({
  version: 1,
  leastBits: 8,
  mostBits: 16,
  bits: 12,
  mostVertices: 30_000,
  mostTriangles: 60_000,
  reach: 5000,
  flat: 1e-4,
  byte: 256,
  low: 127,
  more: 128,
  shift: 7,
  sixBits: 63,
  sextet: 6,
  quad: 4,
  trio: 3,
  floats: 6,
  floatBytes: 4,
  varintBytes: 5,
  byteBits: 8,
  twoBytes: 16,
  threeSextets: 18,
  twoSextets: 12,
  byteMask: 255,
  wordMask: 16_777_215,
})

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
const lookup = new Map([...alphabet].map((char, at) => [char.charCodeAt(0), at]))

const refuse = (note: string): never => {
  throw new BlockPropertyError("parts", `figure: a mesh's data ${note}`)
}

function toBase64(bytes: Uint8Array): string {
  let text = ""
  for (let at = 0; at < bytes.length; at += packedFacts.trio) {
    const a = bytes[at]!,
      b = bytes[at + 1],
      c = bytes[at + 2]
    const word = (a << packedFacts.twoBytes) | ((b ?? 0) << packedFacts.byteBits) | (c ?? 0)
    text +=
      alphabet[(word >> packedFacts.threeSextets) & packedFacts.sixBits]! +
      alphabet[(word >> packedFacts.twoSextets) & packedFacts.sixBits]!
    text += b === undefined ? "" : alphabet[(word >> packedFacts.sextet) & packedFacts.sixBits]!
    text += c === undefined ? "" : alphabet[word & packedFacts.sixBits]!
  }
  return text
}

export function fromBase64(text: string): Uint8Array {
  const trimmed = text.endsWith("==") ? text.slice(0, -2) : text.endsWith("=") ? text.slice(0, -1) : text
  if (trimmed.length % packedFacts.quad === 1) refuse("is cut short")
  const out = new Uint8Array(Math.floor((trimmed.length * packedFacts.trio) / packedFacts.quad))
  let word = 0,
    held = 0,
    at = 0
  for (let i = 0; i < trimmed.length; i++) {
    const value = lookup.get(trimmed.charCodeAt(i))
    if (value === undefined) return refuse("is base64 text")
    word = ((word << packedFacts.sextet) | value) & packedFacts.wordMask
    held += packedFacts.sextet
    if (held >= packedFacts.byteBits) {
      held -= packedFacts.byteBits
      out[at++] = (word >> held) & packedFacts.byteMask
    }
  }
  return out
}

class Writer {
  bytes = new Uint8Array(packedFacts.byte)
  used = 0
  push(value: number) {
    if (this.used === this.bytes.length) {
      const grown = new Uint8Array(this.bytes.length * 2)
      grown.set(this.bytes)
      this.bytes = grown
    }
    this.bytes[this.used++] = value
  }
  varint(value: number) {
    let rest = value
    while (rest >= packedFacts.more) {
      this.push((rest & packedFacts.low) | packedFacts.more)
      rest = Math.floor(rest / packedFacts.more)
    }
    this.push(rest)
  }
  float(value: number) {
    const view = new DataView(new ArrayBuffer(packedFacts.floatBytes))
    view.setFloat32(0, value, true)
    for (let i = 0; i < packedFacts.floatBytes; i++) this.push(view.getUint8(i))
  }
}

class Reader {
  at = 0
  readonly bytes: Uint8Array
  readonly view: DataView
  constructor(bytes: Uint8Array) {
    this.bytes = bytes
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }
  byte() {
    if (this.at >= this.bytes.length) refuse("is cut short")
    return this.bytes[this.at++]!
  }
  varint() {
    let value = 0,
      scale = 1
    for (let i = 0; i < packedFacts.varintBytes; i++) {
      const next = this.byte()
      value += (next & packedFacts.low) * scale
      if (next < packedFacts.more) return value
      scale *= packedFacts.more
    }
    return refuse("holds a number longer than five bytes")
  }
  float() {
    if (this.at + packedFacts.floatBytes > this.bytes.length) refuse("is cut short")
    const value = this.view.getFloat32(this.at, true)
    this.at += packedFacts.floatBytes
    return value
  }
}

const zigzag = (value: number) => (value < 0 ? -2 * value - 1 : 2 * value)
const unzig = (value: number) => (value % 2 ? -(value + 1) / 2 : value / 2)

type Unpacked = { readonly vertices: number[][]; readonly faces: number[][] }

const placeOf = (low: number, size: number, steps: number) => (q: number) => low + (q * size) / steps

const flat = (a: readonly number[], b: readonly number[], c: readonly number[]) => {
  const ux = b[0]! - a[0]!,
    uy = b[1]! - a[1]!,
    uz = b[2]! - a[2]!
  const vx = c[0]! - a[0]!,
    vy = c[1]! - a[1]!,
    vz = c[2]! - a[2]!
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < packedFacts.flat
}

export function unpack(data: unknown): Unpacked {
  if (typeof data !== "string") return refuse("is base64 text from importModel")
  return unpackBytes(fromBase64(data))
}

export function unpackBytes(bytes: Uint8Array): Unpacked {
  const read = new Reader(bytes)
  if (read.byte() !== packedFacts.version) refuse("is from a newer AirDesign")
  const bits = read.byte()
  if (bits < packedFacts.leastBits || bits > packedFacts.mostBits) refuse("gives 8 to 16 bits")
  const vertexCount = read.varint(),
    triangleCount = read.varint()
  if (vertexCount < packedFacts.trio || vertexCount > packedFacts.mostVertices) refuse("holds 3 to 30,000 vertices")
  if (triangleCount < 1 || triangleCount > packedFacts.mostTriangles) refuse("holds 1 to 60,000 triangles")
  if (vertexCount * packedFacts.trio + triangleCount * packedFacts.trio > read.bytes.length * packedFacts.varintBytes)
    refuse("is cut short")
  const box = Array.from({ length: packedFacts.floats }, () => read.float())
  if (box.some((v) => !Number.isFinite(v) || Math.abs(v) > packedFacts.reach)) refuse("places the model out of reach")
  if (box.slice(packedFacts.trio).some((v, axis) => v < 0 || Math.abs(box[axis]! + v) > packedFacts.reach))
    refuse("gives a size out of reach")
  const steps = 2 ** bits - 1
  const axes = [0, 1, 2].map((axis) => placeOf(box[axis]!, box[axis + packedFacts.trio]!, steps))
  const last = [0, 0, 0]
  const vertices: number[][] = []
  for (let i = 0; i < vertexCount; i++) {
    vertices.push(
      axes.map((axis, at) => {
        last[at]! += unzig(read.varint())
        if (last[at]! < 0 || last[at]! > steps) refuse("places a vertex outside its box")
        return axis(last[at]!)
      }),
    )
  }
  let next = 0
  const faces: number[][] = []
  for (let i = 0; i < triangleCount; i++) {
    const face = [0, 1, 2].map(() => {
      const back = read.varint()
      if (back === 0) {
        if (next >= vertexCount) refuse("uses more vertices than it holds")
        return next++
      }
      if (back > next) refuse("points before its first vertex")
      return next - back
    })
    faces.push(face)
  }
  if (next !== vertexCount) refuse("holds vertices no face uses")
  if (read.at !== read.bytes.length) refuse("has bytes after its last face")
  return { vertices, faces }
}

export function pack(positions: ArrayLike<number>, indices: ArrayLike<number>, bits: number = packedFacts.bits) {
  const count = positions.length / packedFacts.trio
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < count; i++)
    for (let axis = 0; axis < packedFacts.trio; axis++) {
      const v = positions[i * packedFacts.trio + axis]!
      low[axis] = Math.min(low[axis]!, v)
      high[axis] = Math.max(high[axis]!, v)
    }
  const steps = 2 ** bits - 1
  const box = [...low, ...high.map((h, axis) => h - low[axis]!)].map(Math.fround)
  const axes = [0, 1, 2].map((axis) => placeOf(box[axis]!, box[axis + packedFacts.trio]!, steps))
  const welded = new Map<number, number>()
  const cells: number[][] = []
  const slot = new Int32Array(count)
  const quantize = (v: number, axis: number) => {
    const size = box[axis + packedFacts.trio]!
    return size > 0 ? Math.min(steps, Math.max(0, Math.round(((v - box[axis]!) / size) * steps))) : 0
  }
  for (let i = 0; i < count; i++) {
    const qx = quantize(positions[i * packedFacts.trio]!, 0),
      qy = quantize(positions[i * packedFacts.trio + 1]!, 1),
      qz = quantize(positions[i * packedFacts.trio + 2]!, 2)
    const key = (qx * (steps + 1) + qy) * (steps + 1) + qz
    let found = welded.get(key)
    if (found === undefined) {
      found = cells.length
      welded.set(key, found)
      cells.push([qx, qy, qz])
    }
    slot[i] = found
  }
  const placed = cells.map((cell) => cell.map((q, axis) => axes[axis]!(q)))
  const kept: number[] = []
  for (let t = 0; t + 2 < indices.length; t += packedFacts.trio) {
    const a = slot[indices[t]!]!,
      b = slot[indices[t + 1]!]!,
      c = slot[indices[t + 2]!]!
    if (a === b || b === c || a === c || flat(placed[a]!, placed[b]!, placed[c]!)) continue
    kept.push(a, b, c)
  }
  const triangles = kept.length / packedFacts.trio
  if (triangles === 0) return undefined
  const order = new Int32Array(cells.length).fill(-1)
  const used: number[] = []
  for (const at of kept) {
    if (order[at] === -1) {
      order[at] = used.length
      used.push(at)
    }
  }
  const out = new Writer()
  out.push(packedFacts.version)
  out.push(bits)
  out.varint(used.length)
  out.varint(triangles)
  for (const v of box) out.float(v)
  const last = [0, 0, 0]
  for (const at of used)
    for (let axis = 0; axis < packedFacts.trio; axis++) {
      out.varint(zigzag(cells[at]![axis]! - last[axis]!))
      last[axis] = cells[at]![axis]!
    }
  let next = 0
  for (const at of kept) {
    const index = order[at]!
    if (index === next) {
      out.varint(0)
      next++
    } else out.varint(next - index)
  }
  return { data: toBase64(out.bytes.subarray(0, out.used)), triangles, vertices: used.length }
}
