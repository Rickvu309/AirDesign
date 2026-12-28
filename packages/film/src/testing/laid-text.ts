import type { Resolved, ResolvedRun } from "@airdesign/doom"
import { openTypeface } from "../flat/typeface.js"
import type { Typeface } from "../flat/type-pieces.js"
import { hexOf } from "../flat/hex.js"

declare const process: {
  getBuiltinModule: (name: "node:fs") => { readFileSync: (file: URL) => Uint8Array }
}

const geist = new URL("../../../../apps/api/fonts/Geist[wght].ttf", import.meta.url)
const emoji = new URL("../../../../tests/fixtures/fonts/NotoColorEmoji-sample.ttf", import.meta.url)

const bytesOf = (file: URL) => new Uint8Array(process.getBuiltinModule("node:fs").readFileSync(file))

export const geistFace = (): Promise<Typeface> => openTypeface(new Map([["Geist", bytesOf(geist)]]))

export const emojiFace = (): Promise<Typeface> =>
  openTypeface(
    new Map([
      ["Geist", bytesOf(geist)],
      ["Emoji", bytesOf(emoji)],
    ]),
  )

type Look = Partial<Pick<ResolvedRun, "size" | "color" | "underline" | "strike">> & {
  readonly weight?: number
  readonly family?: string
}
type Said = string | (Look & { readonly text: string })
type Laid = Look & {
  readonly align?: "left" | "center" | "right"
  readonly wide?: number
  readonly high?: number
  readonly id?: string
}

export function laidText(
  typeface: Typeface,
  lines: readonly (readonly Said[])[],
  { align = "left", wide = 1200, family = "Geist", id = "title", high, ...usual }: Laid = {},
): Resolved {
  let start = 0
  let top = 0
  const laid = lines.map((said) => {
    let across = 0
    let chars = 0
    const runs = said.map((each): ResolvedRun => {
      const {
        text,
        weight = 600,
        size = 100,
        color = hexOf([17, 17, 17]),
        family: own = family,
        ...more
      } = {
        ...usual,
        ...(typeof each === "string" ? { text: each } : each),
      }
      const face = { family: own, weight, style: "normal", variations: `"opsz" 32, "wght" ${String(weight)}` } as const
      const { glyphs, wide: long } = typeface.shaped(face, size, text)
      const from = across
      across += long
      chars += text.length
      return {
        text,
        size,
        font: own,
        bold: false,
        italic: false,
        underline: false,
        strike: false,
        color,
        tracking: 0,
        ...more,
        face,
        glyphs: glyphs.map(({ id: glyph, cluster, x, y, advance }) => ({
          id: glyph,
          cluster,
          x: from + x,
          advance,
          dx: 0,
          dy: -y,
        })),
      }
    })
    const size = Math.max(...runs.map((run) => run.size))
    const h = high ?? size * 1.1
    const line = {
      start,
      end: start + chars,
      x: 0,
      y: top,
      w: wide,
      h,
      baseline: h / 2 + size * 0.36,
      ink: across,
      align,
      runs,
    }
    start = line.end + 1
    top += h
    return line
  })
  return {
    id,
    type: "shape",
    box: { x: 0, y: 0, w: wide, h: top } as Resolved["box"],
    opacity: 1,
    fills: [],
    strokes: [],
    stroke: null,
    radius: [0, 0, 0, 0],
    effects: [],
    geometry: null,
    text: { lines: laid },
    clip: false,
    mask: false,
    children: [],
  }
}
