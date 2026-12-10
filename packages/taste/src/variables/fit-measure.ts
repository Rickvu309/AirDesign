import { type FontFace, type FontWidths, type Measure, type Text, type Theme, measureWith } from "@airdesign/doom"
import served from "../../files/fonts/served-widths.json" with { type: "json" }

type Served = {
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

function widthsOf({ scale, chars, faces }: Served): FontWidths {
  const each = [...chars]
  return Object.fromEntries(
    Object.entries(faces).map(([key, { a, d, tc, tw, adv, p, k }]): [string, FontFace] => {
      const pairs = [...p]
      return [
        key,
        {
          ascent: a / scale,
          descent: d / scale,
          ...(tc === undefined || tw === undefined
            ? {}
            : { tabular: Object.fromEntries([...tc].map((char, at) => [char, tw[at]! / scale])) }),
          advances: Object.fromEntries(each.map((char, at) => [char, adv[at]! / scale])),
          kerning: Object.fromEntries(k.map((value, at) => [pairs[2 * at]! + pairs[2 * at + 1]!, value / scale])),
        },
      ]
    }),
  )
}

const table = measureWith(widthsOf(served as Served))
const estimate = measureWith({})
const known = new Set(served.chars)

export const fitServes = ({ fonts }: Theme) => Object.values(fonts).every((font) => font in served.faces)
const tabled = new WeakMap<Text, boolean>()

function inTable(text: Text): boolean {
  let found = tabled.get(text)
  if (found === undefined) tabled.set(text, (found = [...text.chars].every((char) => char < " " || known.has(char))))
  return found
}

export const fitMeasure: Measure = (text, theme, width, fit) =>
  (inTable(text) ? table : estimate)(text, theme, width, fit)

const numeric = (chars: string) => /\p{N}/u.test(chars) && (chars.match(/\p{L}/gu)?.length ?? 0) <= 2

export const labelMeasure: Measure = (text, theme, width, fit) => {
  const guessed = estimate(text, theme, width, fit)
  if (!numeric(text.chars)) return guessed
  const painted = fitMeasure(text, theme, width, fit)
  return painted.h > guessed.h || (painted.h === guessed.h && painted.w > guessed.w) ? painted : guessed
}
