import { clamp } from "../../pose/numbers.js"
import type { Typeface } from "../type-pieces.js"
import type { Letter, Written } from "./letters.js"
import { respaced } from "./respaced.js"
import { saidAs } from "./said.js"

const numbers = /\d(?:[\d.,'’\u00a0\u202f ]*\d)?/u
const parted = /^\d{1,3}(?:([.,'’\u00a0\u202f ])\d{3})+$/u
const ending = 5
const digits = "0123456789"

type Form = {
  readonly at: number
  readonly text: string
  readonly places: number
  readonly point: string
  readonly comma: string
}

export function formOf(text: string): Form | undefined {
  const found = numbers.exec(text)
  if (found === null) return undefined
  const [number] = found
  const whole = parted.exec(number)
  const point = whole === null ? (/[.,](?=\d+$)/u.exec(number)?.[0] ?? "") : ""
  const places = point === "" ? 0 : number.length - number.lastIndexOf(point) - 1
  const comma =
    whole?.[1] ??
    /[.,'’\u00a0\u202f ](?=\d{3}(?:\D|$))/u.exec(point === "" ? "" : number.slice(0, -places - 1))?.[0] ??
    ""
  return { at: found.index, text: number, places, point, comma }
}

export const valueOf = ({ text, places }: Form): number => Number(text.replace(/\D/gu, "")) / 10 ** places

const inThrees = (whole: string) =>
  Array.from({ length: Math.ceil(whole.length / 3) }, (_, at) =>
    whole.slice(Math.max(0, whole.length - 3 * (at + 1)), whole.length - 3 * at),
  ).toReversed()

export function written(value: number, { places, point, comma }: Form): string {
  const [whole, part] = Math.abs(value).toFixed(places).split(".") as [string, string?]
  const grouped = comma === "" ? whole : inThrees(whole).join(comma)
  const sign = Number(Math.abs(value).toFixed(places)) !== 0 && value < 0 ? "−" : ""
  return sign + grouped + (part === undefined ? "" : point + part)
}

export function counted(design: Written, value: number, typeface: Typeface): Written {
  const form = formOf(design.text)
  if (form === undefined) return design
  const shown = written(value, form)
  if (shown === form.text) return design
  const said = saidAs(
    design,
    design.text.slice(0, form.at) + shown + design.text.slice(form.at + form.text.length),
    typeface,
  )
  const loose = clamp((Math.abs(value - valueOf(form)) * 10 ** form.places) / ending)
  const inside = ({ at, text }: Letter) => at >= form.at && at < form.at + shown.length && digits.includes(text)
  const slots = new Map<Letter["run"], number>()
  const slotOf = ({ run }: Letter) => {
    const { face, size, tracking } = run
    if (face === undefined) return 0
    const wideOf = (digit: string) => typeface.shaped(face, size, digit, tracking, "tabular").wide
    const slot = slots.get(run) ?? Math.max(...Array.from(digits, wideOf))
    slots.set(run, slot)
    return slot
  }
  const even = said.letters.map((letter) => {
    const { face, size, tracking } = letter.run
    if (!inside(letter) || face === undefined) return letter
    const { glyphs, wide } = typeface.shaped(face, size, letter.text, tracking, "tabular")
    const [glyph] = glyphs
    if (glyph === undefined || letter.glyphs.length !== 1) return letter
    const by = (letter.wide - wide) / 2
    return { ...letter, glyphs: [{ id: glyph.id, x: letter.x + by + glyph.x, y: letter.glyphs[0]!.y }] }
  })
  const letters = respaced(even, said.rows, (letter) => {
    const room = inside(letter) ? ((slotOf(letter) - letter.wide) * loose) / 2 : 0
    return { before: room, wide: letter.wide, after: room }
  })
  return { ...said, letters }
}
