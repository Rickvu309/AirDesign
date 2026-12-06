export type Sfnt = { readonly view: DataView; readonly tables: ReadonlyMap<string, number> }

export type FontMetrics = {
  readonly unitsPerEm: number
  readonly box: readonly [number, number, number, number]
  readonly ascent: number
  readonly descent: number
  readonly capHeight: number
  readonly italicAngle: number
  readonly underline: { readonly position: number; readonly thickness: number }
  readonly strike: { readonly position: number; readonly thickness: number }
  readonly advances: readonly number[]
}

export function readSfnt(bytes: Uint8Array): Sfnt {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tables = new Map<string, number>()
  for (let at = 0; at < view.getUint16(4); at += 1) {
    const record = 12 + 16 * at
    tables.set(String.fromCharCode(...bytes.subarray(record, record + 4)), view.getUint32(record + 8))
  }
  return { view, tables }
}

const table = ({ tables }: Sfnt, tag: string): number => {
  const offset = tables.get(tag)
  if (offset === undefined) throw new Error(`The font has no ${tag} table`)
  return offset
}

export function compositeClosure(font: Sfnt, wanted: Iterable<number>): readonly number[] {
  const { view } = font
  const head = table(font, "head")
  const loca = table(font, "loca")
  const glyf = table(font, "glyf")
  const long = view.getInt16(head + 50) === 1
  const start = (gid: number) => (long ? view.getUint32(loca + gid * 4) : view.getUint16(loca + gid * 2) * 2)
  const kept = new Set<number>()
  const queue = [0, ...wanted]
  while (queue.length > 0) {
    const gid = queue.pop()!
    if (kept.has(gid)) continue
    kept.add(gid)
    const at = glyf + start(gid)
    if (start(gid + 1) === start(gid) || view.getInt16(at) >= 0) continue
    let cursor = at + 10
    for (let more = true; more;) {
      const flags = view.getUint16(cursor)
      queue.push(view.getUint16(cursor + 2))
      cursor += 4 + (flags & 0x1 ? 4 : 2) + (flags & 0x8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0)
      more = (flags & 0x20) !== 0
    }
  }
  return [...kept].sort((a, b) => a - b)
}

export function fontMetrics(font: Sfnt): FontMetrics {
  const { view, tables } = font
  const head = table(font, "head")
  const hhea = table(font, "hhea")
  const hmtx = table(font, "hmtx")
  const post = table(font, "post")
  const os2 = tables.get("OS/2")
  const glyphs = view.getUint16(table(font, "maxp") + 4)
  const longMetrics = view.getUint16(hhea + 34)
  const advances = Array.from({ length: glyphs }, (_, gid) => view.getUint16(hmtx + 4 * Math.min(gid, longMetrics - 1)))
  const ascent = view.getInt16(hhea + 4)
  const unitsPerEm = view.getUint16(head + 18)
  return {
    unitsPerEm,
    box: [view.getInt16(head + 36), view.getInt16(head + 38), view.getInt16(head + 40), view.getInt16(head + 42)],
    ascent,
    descent: view.getInt16(hhea + 6),
    capHeight: os2 !== undefined && view.getUint16(os2) >= 2 ? view.getInt16(os2 + 88) : ascent,
    italicAngle: view.getInt32(post + 4) / 65536,
    underline: { position: view.getInt16(post + 8), thickness: view.getInt16(post + 10) },
    strike:
      os2 === undefined
        ? { position: Math.round(unitsPerEm * 0.3), thickness: Math.round(unitsPerEm * 0.05) }
        : { position: view.getInt16(os2 + 28), thickness: view.getInt16(os2 + 26) },
    advances,
  }
}

export function postScriptName(font: Sfnt): string | undefined {
  const { view } = font
  const name = font.tables.get("name")
  if (name === undefined) return undefined
  const strings = name + view.getUint16(name + 4)
  for (let at = 0; at < view.getUint16(name + 2); at += 1) {
    const record = name + 6 + 12 * at
    if (view.getUint16(record + 6) !== 6) continue
    const platform = view.getUint16(record)
    const length = view.getUint16(record + 8)
    const offset = strings + view.getUint16(record + 10)
    const wide = platform === 0 || platform === 3
    let text = ""
    for (let char = 0; char < length; char += wide ? 2 : 1)
      text += String.fromCharCode(wide ? view.getUint16(offset + char) : view.getUint8(offset + char))
    return text
  }
  return undefined
}
