import type * as doom from "@airdesign/doom"
import { num } from "./content.js"
import { type PdfObjects, type Ref, refText } from "./objects.js"
import { type FontMetrics, postScriptName, readSfnt } from "./sfnt.js"
import type { Axes, Subsetter } from "./subset.js"

export type EmbeddedFont = {
  readonly ref: Ref
  readonly cid: (gid: number) => number
  readonly width: (cid: number) => number
  readonly text: (gid: number) => string | undefined
  readonly metrics: FontMetrics
}

type Use = { readonly face: doom.ResolvedFace; readonly texts: Map<number, string | undefined> }

export const faceKey = (face: doom.ResolvedFace): string => `${face.family}\n${face.variations}`

export const axesOf = (variations: string): Axes =>
  [...variations.matchAll(/"(.{4})"\s+(-?[\d.]+)/g)].map(([, axis, value]) => [axis!, Number(value)] as const)

const hex4 = (value: number) => value.toString(16).padStart(4, "0")

const utf16 = (text: string) => Array.from({ length: text.length }, (_, at) => hex4(text.charCodeAt(at))).join("")

const subsetTag = (index: number) =>
  Array.from({ length: 6 }, (_, at) => String.fromCharCode(65 + (Math.floor(index / 26 ** (5 - at)) % 26))).join("")

function toUnicode(entries: readonly (readonly [number, string])[]): string {
  const blocks: string[] = []
  for (let at = 0; at < entries.length; at += 100) {
    const block = entries.slice(at, at + 100)
    blocks.push(
      `${String(block.length)} beginbfchar\n${block.map(([cid, text]) => `<${hex4(cid)}> <${utf16(text)}>`).join("\n")}\nendbfchar`,
    )
  }
  return [
    "/CIDInit /ProcSet findresource begin",
    "12 dict begin",
    "begincmap",
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
    "/CMapName /Adobe-Identity-UCS def",
    "/CMapType 2 def",
    "1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange",
    ...blocks,
    "endcmap",
    "CMapName currentdict /CMap defineresource pop",
    "end",
    "end",
  ].join("\n")
}

export class FontBook {
  private readonly uses = new Map<string, Use>()

  use(face: doom.ResolvedFace, gid: number, text: string | undefined): void {
    const key = faceKey(face)
    let use = this.uses.get(key)
    if (use === undefined) this.uses.set(key, (use = { face, texts: new Map() }))
    if (use.texts.get(gid) === undefined) use.texts.set(gid, text)
  }

  async embed(
    objects: PdfObjects,
    load: (face: doom.ResolvedFace) => Promise<Uint8Array>,
    subsetter: Subsetter,
  ): Promise<ReadonlyMap<string, EmbeddedFont>> {
    const uses = [...this.uses]
    const files = await Promise.all(uses.map(([, { face }]) => load(face)))
    return new Map(
      uses.map(([key, { face, texts }], index) => {
        const file = files[index]!
        const { bytes, glyphs, metrics } = subsetter(file, texts.keys(), axesOf(face.variations))
        const scale = 1000 / metrics.unitsPerEm
        const widths = metrics.advances.map((advance) => Number(num(advance * scale)))
        const pinned = axesOf(face.variations).map(([axis, value]) => `_${axis}${num(value)}`)
        const named = postScriptName(readSfnt(file)) ?? "Font"
        const base = pinned.length === 0 ? named : named.split("-")[0]!
        const name = `/${subsetTag(index)}+${[base, ...pinned].join("").replace(/[^\w.-]/g, "")}`
        const ref = objects.ref()
        const descendant = objects.ref()
        const descriptor = objects.ref()
        const program = objects.ref()
        const cmap = objects.ref()
        const box = metrics.box.map((value) => num(value * scale)).join(" ")
        objects.stream(program, `/Length1 ${String(bytes.length)}`, bytes)
        objects.put(
          descriptor,
          `<< /Type /FontDescriptor /FontName ${name} /Flags 4 /FontBBox [${box}] /ItalicAngle ${num(metrics.italicAngle)} /Ascent ${num(metrics.ascent * scale)} /Descent ${num(metrics.descent * scale)} /CapHeight ${num(metrics.capHeight * scale)} /StemV 80 /FontFile2 ${refText(program)} >>`,
        )
        objects.put(
          descendant,
          `<< /Type /Font /Subtype /CIDFontType2 /BaseFont ${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${refText(descriptor)} /CIDToGIDMap /Identity /W [0 [${widths.map(num).join(" ")}]] >>`,
        )
        const mapped = [...texts].flatMap(([gid, text]) =>
          text === undefined || text === "" ? [] : [[glyphs.get(gid)!, text] as const],
        )
        objects.stream(cmap, "", toUnicode(mapped.sort(([a], [b]) => a - b)))
        objects.put(
          ref,
          `<< /Type /Font /Subtype /Type0 /BaseFont ${name} /Encoding /Identity-H /DescendantFonts [${refText(descendant)}] /ToUnicode ${refText(cmap)} >>`,
        )
        const embedded: EmbeddedFont = {
          ref,
          cid: (gid) => glyphs.get(gid) ?? 0,
          width: (cid) => widths[cid] ?? 0,
          text: (gid) => texts.get(gid),
          metrics,
        }
        return [key, embedded]
      }),
    )
  }
}
