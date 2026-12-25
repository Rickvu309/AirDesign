import { compositeClosure, type FontMetrics, fontMetrics, readSfnt } from "./sfnt.js"

type Exports = {
  readonly memory: WebAssembly.Memory
  readonly malloc: (size: number) => number
  readonly free: (pointer: number) => void
  readonly hb_blob_create: (data: number, length: number, mode: number, user: number, destroy: number) => number
  readonly hb_blob_destroy: (blob: number) => void
  readonly hb_blob_get_length: (blob: number) => number
  readonly hb_blob_get_data: (blob: number, length: number) => number
  readonly hb_face_create: (blob: number, index: number) => number
  readonly hb_face_destroy: (face: number) => void
  readonly hb_face_reference_blob: (face: number) => number
  readonly hb_set_add: (set: number, value: number) => void
  readonly hb_set_clear: (set: number) => void
  readonly hb_subset_input_create_or_fail: () => number
  readonly hb_subset_input_destroy: (input: number) => void
  readonly hb_subset_input_glyph_set: (input: number) => number
  readonly hb_subset_input_unicode_set: (input: number) => number
  readonly hb_subset_input_set: (input: number, kind: number) => number
  readonly hb_subset_input_pin_all_axes_to_default: (input: number, face: number) => number
  readonly hb_subset_input_pin_axis_location: (input: number, face: number, axis: number, value: number) => number
  readonly hb_subset_or_fail: (face: number, input: number) => number
  readonly _initialize?: () => void
}

export type Axes = readonly (readonly [string, number])[]

type Subset = {
  readonly bytes: Uint8Array
  readonly metrics: FontMetrics
  readonly glyphs: ReadonlyMap<number, number>
}

export type Subsetter = (font: Uint8Array, glyphs: Iterable<number>, axes: Axes) => Subset

const dropTableSet = 3
const colorTables = ["COLR", "CPAL", "SVG ", "CBDT", "CBLC", "sbix"]
const unused = ["GSUB", "GPOS", "GDEF", "BASE", "JSTF", "MATH", "kern", "STAT", "DSIG", ...colorTables]

const tagOf = (tag: string) => [...tag].reduce((value, char) => ((value << 8) | char.charCodeAt(0)) >>> 0, 0)

export function losesColor(font: Uint8Array): boolean {
  const { tables } = readSfnt(font)
  return colorTables.some((tag) => tables.has(tag))
}

export async function loadSubsetter(wasm: BufferSource | WebAssembly.Module): Promise<Subsetter> {
  const instance =
    wasm instanceof WebAssembly.Module
      ? await WebAssembly.instantiate(wasm, {})
      : (await WebAssembly.instantiate(wasm, {})).instance
  const hb = instance.exports as unknown as Exports
  hb._initialize?.()
  return (font, glyphs, axes) => {
    const kept = compositeClosure(readSfnt(font), glyphs)
    const data = hb.malloc(font.byteLength)
    new Uint8Array(hb.memory.buffer).set(font, data)
    const blob = hb.hb_blob_create(data, font.byteLength, 2, 0, 0)
    const face = hb.hb_face_create(blob, 0)
    const input = hb.hb_subset_input_create_or_fail()
    try {
      const set = hb.hb_subset_input_glyph_set(input)
      for (const gid of kept) hb.hb_set_add(set, gid)
      hb.hb_set_clear(hb.hb_subset_input_unicode_set(input))
      const drop = hb.hb_subset_input_set(input, dropTableSet)
      for (const tag of unused) hb.hb_set_add(drop, tagOf(tag))
      hb.hb_subset_input_pin_all_axes_to_default(input, face)
      for (const [axis, value] of axes) hb.hb_subset_input_pin_axis_location(input, face, tagOf(axis), value)
      const made = hb.hb_subset_or_fail(face, input)
      if (made === 0) throw new Error("The font could not be subset")
      const out = hb.hb_face_reference_blob(made)
      const pointer = hb.hb_blob_get_data(out, 0)
      const bytes = new Uint8Array(hb.memory.buffer).slice(pointer, pointer + hb.hb_blob_get_length(out))
      hb.hb_blob_destroy(out)
      hb.hb_face_destroy(made)
      const metrics = fontMetrics(readSfnt(bytes))
      if (metrics.advances.length !== kept.length)
        throw new Error(
          `The font subset holds ${String(metrics.advances.length)} glyphs, not the ${String(kept.length)} it was asked for`,
        )
      return { bytes, metrics, glyphs: new Map(kept.map((gid, at) => [gid, at])) }
    } finally {
      hb.hb_subset_input_destroy(input)
      hb.hb_face_destroy(face)
      hb.hb_blob_destroy(blob)
      hb.free(data)
    }
  }
}
