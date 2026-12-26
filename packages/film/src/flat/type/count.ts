import { clamp } from "../../pose/numbers.js"
import type { Typeface } from "../type-pieces.js"
import type { Letter, Written } from "./letters.js"
import { respaced } from "./respaced.js"
import { saidAs } from "./said.js"

const start = /(?:(?<![\p{L}\d])[-−])?\d+/u
const three = /^([.,'’\u00a0\u202f ])\d{3}(?!\d)/u
const decimals = /^([.,])\d+/u
const ending = 5
const digits = "0123456789"

type Form = {
  readonly at: number
  readonly text: string
  readonly places: number
  readonly point: string
  readonly comma: string
  readonly minus?: string
  readonly clock?: true
}

const time = /^\d{1,2}(?::\d{2}){1,2}(?!\d)/u
const pointed = /[đ₫]|\bVND\b/u

const usualComma = (text: string, point: string) => (point === "," || pointed.test(text) ? "." : ",")

function threesAfter(text: string, first: string): { readonly comma: string; readonly long: number } {
  const [group, comma = ""] = /^[1-9]\d{0,2}$/u.test(first) ? (three.exec(text) ?? []) : []
  if (group === undefined) return { comma: "", long: 0 }
  let long = 0
  while (text[long] === comma && three.test(text.slice(long, long + group.length + 1))) long += group.length
  return { comma, long }
}

export function formOf(text: string): Form | undefined {
  const found = start.exec(text)
  if (found === null) return undefined
  const { index: at } = found
  const [clock] = time.exec(text.slice(at)) ?? []
  if (clock !== undefined) return { at, text: clock, places: 0, point: "", comma: "", clock: true }
  const [first] = found
  const whole = first.replace(/^\D/u, "")
  const after = text.slice(at + first.length)
  const { comma, long } = threesAfter(after, whole)
  const [part = "", point = ""] = decimals.exec(after.slice(long)) ?? []
  const parts = point !== "" && point !== comma ? part : ""
  return {
    at,
    text: first + after.slice(0, long) + parts,
    places: Math.max(0, parts.length - 1),
    point: parts === "" ? "" : point,
    comma: comma !== "" ? comma : whole.length <= 3 ? usualComma(text, parts === "" ? "" : point) : "",
    ...(first === whole ? {} : { minus: first.slice(0, 1) }),
  }
}

export const valueOf = ({ text, places, minus, clock }: Form): number =>
  clock === true
    ? text.split(":").reduce((all, part) => all * 60 + Number(part), 0)
    : ((minus === undefined ? 1 : -1) * Number(text.replace(/\D/gu, ""))) / 10 ** places

function timed(value: number, like: string): string {
  const parts = like.split(":")
  let left = Math.max(0, Math.floor(value))
  const shown = parts.map((part, at) => {
    const unit = 60 ** (parts.length - 1 - at)
    const own = Math.floor(left / unit)
    left -= own * unit
    return String(own).padStart(at === 0 ? part.length : 2, "0")
  })
  return shown.join(":")
}

const inThrees = (whole: string) =>
  Array.from({ length: Math.ceil(whole.length / 3) }, (_, at) =>
    whole.slice(Math.max(0, whole.length - 3 * (at + 1)), whole.length - 3 * at),
  ).toReversed()

export function written(value: number, { text, places, point, comma, minus = "−", clock }: Form): string {
  if (clock === true) return timed(value, text)
  const [whole, part] = Math.abs(value).toFixed(places).split(".") as [string, string?]
  const grouped = comma === "" ? whole : inThrees(whole).join(comma)
  const sign = Number(Math.abs(value).toFixed(places)) !== 0 && value < 0 ? minus : ""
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
