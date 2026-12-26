import { Color } from "three"
import { beatsIn, type Film, framesIn, type Shot } from "../film.js"
import { clamp } from "../pose/numbers.js"

const materials = ["pieces", "fabric", "strands"] as const
const arrivals = ["swirl", "fall", "burst"] as const
const landings = ["piece", "product", "none"] as const
const furtherLooks = ["look2", "look3", "look4", "look5"] as const
const mostLetters = 14
const mostThrown = 7
const mostPieces = 6000
const wordsLong = { name: 60, line: 80 }
const cloth = "rgb(216, 48, 28)"
const laces = ["rgb(255, 74, 28)", "rgb(255, 138, 26)", "rgb(255, 192, 46)"]

type Throws = (typeof materials)[number]
export type Arrival = (typeof arrivals)[number] | "cover"
export type Landing = (typeof landings)[number]

export type Look = {
  readonly wall: string
  readonly letters: string
  readonly small: string
  readonly thrown: readonly string[]
}

export type Plan = {
  readonly word: string
  readonly letter: number | null
  readonly size: number | null
  readonly lean: number | null
  readonly throws: Throws
  readonly arrives: Arrival
  readonly lands: Landing
  readonly thin: boolean
  readonly piece: number
  readonly many: number
  readonly seed: number
  readonly looks: readonly [Look, ...Look[]]
  readonly small: readonly string[]
}

type Props = NonNullable<Shot["set"]>["props"]
export type Beats = {
  readonly clear: number
  readonly come: number
  readonly stop: number
  readonly go: number
  readonly back: number
  readonly land: number
}

const usualStop = 5
const usualEnd = 6

export function beatsOf({ beats, freeze, thaw }: Pick<Shot, "beats" | "freeze" | "thaw">): Beats {
  const stop = clamp(freeze ?? usualStop, 3, beats - 5)
  const go = clamp(thaw ?? beats - usualEnd, stop + 1.5, beats - 3)
  const clear = Math.min(2, stop - 1.5)
  return { clear, come: clear - 0.35, stop, go, back: go + 1.5, land: go + 2.5 }
}

const written = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b|rgb\([^)]*\)|[a-z]+/g

function colorOf(text: string): string[] {
  if (text.startsWith("rgb(")) {
    const parts = text.match(/\d+(?:\.\d+)?%?/g) ?? []
    return parts.length === 3 ? [`rgb(${parts.join(", ")})`] : []
  }
  return text.startsWith("#") || Object.hasOwn(Color.NAMES, text) ? [text] : []
}

const colorsIn = (value: unknown): string[] =>
  typeof value === "string" ? (value.toLowerCase().match(written) ?? []).flatMap(colorOf) : []

function wordOf(text: string): string[] {
  const word = [...text.trim().toLocaleUpperCase().normalize("NFC").replaceAll(/\s+/g, " ")]
  if (word.length <= mostLetters) return word
  const end = word.lastIndexOf(" ", mostLetters)
  return word.slice(0, end > 0 ? end : mostLetters)
}

const oneOf = <const Name extends string>(value: unknown, names: readonly Name[]): Name | undefined =>
  names.find((name) => name === value)

const numberIn = (props: Props, name: string, least: number, most: number): number | null => {
  const value = props[name]
  return typeof value === "number" && Number.isFinite(value) ? clamp(value, least, most) : null
}

const textIn = (props: Props, name: keyof typeof wordsLong): string[] => {
  const value = props[name]
  const text = typeof value === "string" ? [...value.trim()].slice(0, wordsLong[name]).join("") : ""
  return text === "" ? [] : [text]
}

function furtherLook(value: unknown, first: Look): Look[] {
  if (typeof value !== "string") return []
  const parts = new Map<string, string[]>()
  let part = "wall"
  for (const written of value.toLowerCase().match(/rgb\([^)]*\)|[^\s,;:]+/g) ?? []) {
    const [color] = colorsIn(written)
    if (color !== undefined) parts.set(part, [...(parts.get(part) ?? []), color])
    else part = written
  }
  const [wall] = parts.get("wall") ?? []
  if (wall === undefined) return []
  const letters = parts.get("letters")?.[0] ?? first.letters
  return [{ wall, letters, small: parts.get("small")?.[0] ?? letters, thrown: parts.get("throws") ?? first.thrown }]
}

const usualAmount = (throws: Throws, thin: boolean): { readonly piece: number; readonly many: number } => {
  if (throws === "fabric") return { piece: 0.6, many: 1 }
  if (throws === "strands") return { piece: 0.105, many: 9 }
  return thin ? { piece: 0.18, many: 135 } : { piece: 0.084, many: 700 }
}

export const thrownIn = ({ actors }: Pick<Shot, "actors">) => actors.slice(1, 1 + mostThrown)

export function planOf(
  shot: Pick<Shot, "actors" | "ground" | "word" | "set">,
  photos = thrownIn(shot).length > 0,
): Plan {
  const { set, word } = shot
  const props = set?.props ?? {}
  const asked = oneOf(props.throws, materials)
  const throws = asked === undefined || (asked === "pieces" && !photos) ? (photos ? "pieces" : "fabric") : asked
  const thin = props.thin === true
  const amount = usualAmount(throws, thin)
  const colors = colorsIn(props.colors)
  const usual = { pieces: [], fabric: [cloth], strands: laces }[throws]
  const first: Look = {
    wall: shot.ground,
    letters: word.ink,
    small: colorsIn(props.small)[0] ?? word.ink,
    thrown: colors.length > 0 ? colors : usual,
  }
  const arrives = oneOf(props.arrives, arrivals)
  const lands = oneOf(props.lands, landings) ?? "piece"
  const written = wordOf(word.text)
  return {
    word: written.join(""),
    letter: numberIn(props, "letter", -1, written.length - 1),
    size: numberIn(props, "size", 0.3, 1.6),
    lean: numberIn(props, "lean", -180, 180),
    throws,
    arrives: throws === "fabric" ? (arrives === "swirl" ? "swirl" : "cover") : (arrives ?? "swirl"),
    lands: lands === "piece" && throws !== "pieces" ? "product" : lands,
    thin,
    piece: numberIn(props, "piece", 0.02, 1.2) ?? amount.piece,
    many: Math.round(numberIn(props, "many", 1, mostPieces) ?? amount.many),
    seed: Math.round(numberIn(props, "seed", 0, 9999) ?? 3),
    looks: [first, ...furtherLooks.flatMap((name) => furtherLook(props[name], first))],
    small: [...textIn(props, "name"), ...textIn(props, "line")],
  }
}

export const posterFaces = { word: "anton", small: "archivo" } as const

export function posterWords(
  shot: Pick<Shot, "actors" | "ground" | "word" | "set">,
): readonly (readonly [string, string])[] {
  const { word, small } = planOf(shot)
  return [
    [posterFaces.word, word],
    [posterFaces.small, small.join(" ")],
  ]
}

const spoken = 1

export function cutsOf(
  { looks }: Pick<Plan, "looks">,
  { stop, go }: Beats,
  tempo: Pick<Film, "bpm" | "fps">,
): number[] {
  const further = looks.length - 1
  if (further === 0) return []
  const from = stop + spoken
  return Array.from({ length: further + 1 }, (_, at) =>
    beatsIn(tempo, Math.round(framesIn(tempo, from + (at * (go - from)) / further))),
  )
}

export function lookAt(cuts: readonly number[], beat: number): number {
  const shown = cuts.filter((cut) => beat >= cut - 1e-6).length
  return shown === cuts.length ? 0 : shown
}
