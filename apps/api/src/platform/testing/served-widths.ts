import * as doom from "@airdesign/doom"
import { formats, offeredStyles, variablesOf } from "@airdesign/taste"
import { loadMeasure } from "../bake-measure.js"
import { FontMetrics } from "../font-metrics.js"
import type { FontSource } from "../font-source.js"

type Fonts = Pick<FontSource, "family" | "file">

export type ServedWidths = {
  readonly scale: number
  readonly chars: string
  readonly faces: Readonly<
    Record<
      string,
      {
        readonly a: number
        readonly d: number
        readonly tc?: string
        readonly tw?: readonly number[]
        readonly adv: readonly number[]
        readonly p: string
        readonly k: readonly number[]
      }
    >
  >
}

const scale = 10_000
const kerningAtLeast = 0.0005

const ranges: readonly (readonly [number, number])[] = [
  [0x20, 0x7e],
  [0xa0, 0x17f],
  [0x1a0, 0x1a1],
  [0x1af, 0x1b0],
  [0x2010, 0x2027],
  [0x2030, 0x203a],
  [0x20ac, 0x20ac],
  [0x2122, 0x2122],
  [0x2190, 0x2195],
  [0x2212, 0x2212],
  [0x1ea0, 0x1ef9],
]

const charsOf = () =>
  ranges.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, at) => String.fromCodePoint(from + at)))

const themes = () => offeredStyles.flatMap((style) => [style.theme, ...style.variants.map(({ theme }) => theme)])

function facesOf(theme: doom.Theme): readonly doom.Face[] {
  const size = formats[0]!.size
  const { faces } = doom.doomFaces(doom.doomFromTree({ theme, size, slides: [{ children: [] }] }).doom)
  const mono = String(variablesOf(theme, size)["font.mono"])
  const weights = Object.values(theme.textStyles).map(({ weight }) => doom.paintedFace(mono, weight, undefined).font)
  const monoFaces = [...new Set([mono, ...weights])].flatMap((font) => [
    { font, bold: false, italic: false },
    { font, bold: true, italic: false },
  ])
  return [...faces, ...monoFaces].filter(({ italic }) => !italic)
}

const tabularChars = [
  ...Array.from({ length: 95 }, (_, at) => String.fromCharCode(32 + at)),
  ...Array.from({ length: 32 }, (_, at) => String.fromCharCode(0xa0 + at)),
  "−",
  "–",
  "—",
  "‰",
]

async function tabularOf(fonts: Fonts, theme: doom.Theme, faces: ReadonlySet<string>) {
  const fold = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [] }] }).doom
  const textOf = (key: string, chars: string, tabular: boolean): doom.Text => {
    const [font, ...rest] = key.split("|")
    return {
      chars,
      spans: [
        {
          end: chars.length,
          font: font!,
          bold: rest.includes("bold"),
          ...(tabular ? { figures: "tabular" as const } : {}),
        },
      ],
      paras: [{}],
      style: "body",
      resize: "height",
      alignV: "top",
    }
  }
  const runs = [...faces].flatMap((key) =>
    [false, true].flatMap((tabular) => [
      { key, tabular, char: "", text: textOf(key, "HH", tabular) },
      ...tabularChars.map((char) => ({ key, tabular, char, text: textOf(key, `H${char.repeat(10)}H`, tabular) })),
    ]),
  )
  const real = await loadMeasure(
    fonts,
    fold,
    (measure) => {
      for (const { text } of runs) measure(text, theme, null)
    },
    () => false,
    { requireFonts: true },
  )
  if (real === "fonts") throw new Error("served fonts did not load")
  const size = theme.textStyles.body.size
  const width = new Map(
    runs.map(({ key, tabular, char, text }) => [
      `${key}\u0000${String(tabular)}\u0000${char}`,
      real(text, theme, null).w,
    ]),
  )
  const per = (key: string, tabular: boolean, char: string) =>
    (width.get(`${key}\u0000${String(tabular)}\u0000${char}`)! - width.get(`${key}\u0000${String(tabular)}\u0000`)!) /
    10 /
    size
  return new Map(
    [...faces].map((key) => [
      key,
      tabularChars.flatMap((char) => {
        const tabular = per(key, true, char)
        return Math.abs(tabular - per(key, false, char)) > 1e-4 ? [[char, tabular] as const] : []
      }),
    ]),
  )
}

export async function servedWidths(fonts: Fonts): Promise<ServedWidths> {
  const chars = charsOf()
  const ascii = chars.filter((char) => char < "\u007f")
  const pairs = ascii.flatMap((left) => ascii.map((right) => left + right))
  const byKey = new Map<string, { face: doom.Face; theme: doom.Theme }>()
  for (const theme of themes())
    for (const face of facesOf(theme)) {
      const key = doom.fontFace(face.font, face.bold, face.italic)
      if (!byKey.has(key)) byKey.set(key, { face, theme })
    }
  const metrics = new FontMetrics(fonts)
  const read = await metrics.widths(
    { faces: [...byKey.values()].map(({ face }) => face), texts: [chars.join(""), ...pairs] },
    new Map(),
    Number.POSITIVE_INFINITY,
  )
  if (typeof read === "string") throw new Error(`served widths: ${read}`)
  const tabular = new Map<string, readonly (readonly [string, number])[]>()
  for (const theme of themes()) {
    const wanted = new Set([...byKey].filter(([, owner]) => owner.theme === theme).map(([key]) => key))
    if (wanted.size > 0) for (const [key, width] of await tabularOf(fonts, theme, wanted)) tabular.set(key, width)
  }
  const whole = (value: number) => Math.round(value * scale)
  const faces = Object.fromEntries(
    [...byKey.keys()].sort().map((key) => {
      const face = read.widths[key]
      if (face === undefined) throw new Error(`served widths: no widths for ${key}`)
      const kept = Object.entries(face.kerning ?? {})
        .filter(([, value]) => Math.abs(value) >= kerningAtLeast)
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      const t = tabular.get(key) ?? []
      return [
        key,
        {
          a: whole(face.ascent),
          d: whole(face.descent),
          ...(t.length === 0 ? {} : { tc: t.map(([char]) => char).join(""), tw: t.map(([, width]) => whole(width)) }),
          adv: chars.map((char) => whole(face.advances[char] ?? 0)),
          p: kept.map(([pair]) => pair).join(""),
          k: kept.map(([, value]) => whole(value)),
        },
      ]
    }),
  )
  return { scale, chars: chars.join(""), faces }
}
