import type { TextStyleName } from "@airdesign/doom"
import type { Cell } from "./stage-wires.js"
import type { Kit } from "../../parts/index.js"
import { textFromMarkdown } from "@airdesign/doom"
import { drawBlock, type Child, noPadding, type Place } from "../../tree/index.js"
import { marked } from "../labels/index.js"
import type { ZonePart } from "../zones/index.js"

export type CardStyle = {
  readonly tone?: "quiet" | "plain" | "light"
  readonly outline?: "solid" | "dashed"
  readonly emphasis?: "default" | "emphasised"
}

type ServiceForm = "stacked" | "beside"

type TileSize = "spacious" | "hub" | "compact" | "row"

export type ServiceLook = {
  readonly form: ServiceForm
  readonly size: TileSize
  readonly tile: number
  readonly name: number
  readonly nameSize: `{${string}}`
  readonly role: "body2" | "caption"
  readonly gap: number
  readonly below: number
}

type Words = { readonly name: string; readonly role: string; readonly technology: string }

const fixed = { w: "fixed", h: "fixed" } satisfies Place["sizing"]
const vendors = /^(amazon|aws|azure|google cloud|google|gcp|microsoft|apache)\s+/iu

function place(x: number, y: number, w: number, h: number) {
  return { box: { x, y, w, h, rotation: 0, flipH: false, flipV: false }, sizing: fixed, absolute: true }
}

const sideOf = (kit: Kit, size: TileSize) => kit.number(`{part.node.tile.${size}}`)

export function serviceLook(
  kit: Kit,
  form: ServiceForm,
  { columns, rows }: { readonly columns: number; readonly rows: number },
): ServiceLook {
  const roomy = kit.number("{sizing.stageService.roomy}") > 0
  const compact =
    !roomy &&
    (columns >= kit.number("{sizing.stageService.compactColumns}") ||
      rows >= kit.number("{sizing.stageService.compactRows}"))
  const asked = kit.number(compact ? "{sizing.stageService.tile.compact}" : "{sizing.stageService.tile}")
  const stacked = (["hub", "spacious", "compact"] as const).find((size) => sideOf(kit, size) <= asked) ?? "compact"
  const dense = rows >= kit.number("{sizing.stageService.denseRows}")
  const size = form === "beside" || dense ? "row" : compact ? "compact" : stacked
  const small = size === "compact" || size === "row"
  const nameSize =
    dense && form === "stacked"
      ? kit.number("{sizing.stageService.small}") > 0
        ? "{size.24}"
        : "{size.28}"
      : small
        ? kit.number("{sizing.stageService.middle}") > 0
          ? "{size.28}"
          : "{part.node.tile.name.compact}"
        : "{part.node.tile.name}"
  return {
    form,
    size,
    tile: sideOf(kit, size),
    name: kit.number(nameSize),
    nameSize,
    role: small ? "caption" : "body2",
    gap: kit.number("{part.node.tile.gap.row}"),
    below: kit.number("{part.node.tile.gap}"),
  }
}

const singular = (word: string) => word.toLowerCase().replace(/s$/u, "")

export function wordsOf(part: ZonePart, stage: string, prefix: string, untold = false): Words {
  const said = new Set(
    `${stage} ${part.name}`
      .split(/[^a-z0-9]+/iu)
      .filter(Boolean)
      .map(singular),
  )
  const type = part.type.trim()
  const kind = type !== "" && type.split(/\s+/u).some((word) => said.has(singular(word))) ? "" : type
  const own = new Set(part.name.toLowerCase().split(/[^a-z0-9]+/u))
  const technology = part.technology.trim()
  const told =
    technology !== "" &&
    technology
      .split(/\s+/u)
      .filter((word) => word.length > 1 && !vendors.test(`${word} `))
      .every((word) => own.has(word.toLowerCase()))
  const product =
    told || untold ? "" : prefix !== "" && technology.startsWith(prefix) ? technology.slice(prefix.length) : technology
  return {
    name: part.name.trim(),
    role: part.does.trim(),
    technology: [kind, product].filter(Boolean).join(", "),
  }
}

export function sharedVendor(parts: readonly ZonePart[]) {
  const prefixes = parts.map(({ technology }) => vendors.exec(technology.trim())?.[0] ?? "")
  const first = prefixes.find((each) => each !== "") ?? ""
  return first !== "" && prefixes.filter((each) => each === first).length >= 2 ? first : ""
}

function fitted(words: Words, width: number, kit: Kit): Words {
  const single = kit.labelSize("n", "caption", width).h
  return kit.labelSize(words.technology, "caption", width).h > single
    ? { ...words, technology: words.technology.replace(/,[\s\u00a0]+/u, "\n") }
    : words
}

function measure(given: Words, width: number, look: ServiceLook, kit: Kit) {
  const words = fitted(given, width, kit)
  const name = Math.ceil(kit.labelSize(words.name, "heading", width, look.name).h)
  const role = words.role === "" ? 0 : Math.ceil(kit.labelSize(words.role, look.role, width).h)
  const technology = words.technology === "" ? 0 : Math.ceil(kit.labelSize(words.technology, "caption", width).h)
  return { name, role, technology, h: name + role + technology }
}

function naturalWidth(words: Words, look: ServiceLook, kit: Kit) {
  return (
    kit.number("{space.100}") +
    Math.ceil(
      Math.max(
        kit.labelSize(words.name, "heading", undefined, look.name).w,
        words.role === "" ? 0 : kit.labelSize(words.role, look.role).w,
        words.technology === "" ? 0 : kit.labelSize(words.technology, "caption").w,
      ),
    )
  )
}

function fitOf(text: string, cap: number, measure: (width?: number) => { readonly w: number; readonly h: number }) {
  if (text === "") return 0
  const whole = measure().w
  if (whole <= cap || !text.trim().includes(" ")) return whole
  const lines = measure(cap).h
  let low = 0
  let high = cap
  while (high - low > 1) {
    const middle = (low + high) / 2
    if (measure(middle).h <= lines) high = middle
    else low = middle
  }
  return high
}

const fits = new Map<string, number>()

function fitWidth(text: string, style: TextStyleName, size: number | undefined, cap: number, kit: Kit) {
  if (text === "") return 0
  const face = kit.labelSize("Mg", style, undefined, size).w
  const key = [text, style, String(size), String(cap), String(face)].join("\u0000")
  const known = fits.get(key)
  if (known !== undefined) return known
  if (fits.size > kit.number("{sizing.stageLayout.memo}")) fits.clear()
  const found = fitOf(text, cap, (width) => kit.labelSize(text, style, width, size))
  fits.set(key, found)
  return found
}

export function inkWidthOf(words: Words, cap: number, look: ServiceLook, kit: Kit) {
  return Math.ceil(
    Math.max(
      fitWidth(words.name, "heading", look.name, cap, kit),
      fitWidth(words.role, look.role, undefined, cap, kit),
      fitWidth(words.technology, "caption", undefined, cap, kit),
    ),
  )
}

export function textWidthOf(
  words: readonly Words[],
  headings: readonly string[],
  width: number,
  look: ServiceLook,
  kit: Kit,
) {
  const crowd = Math.max(0, headings.length - kit.number("{sizing.stageService.compactColumns}"))
  const share =
    (width / headings.length) *
    (kit.number("{sizing.stageService.share}") - crowd * kit.number("{sizing.stageService.shareStep}"))
  const base = look.form === "stacked" ? Math.max(look.tile, kit.number("{sizing.stageService.textTile}")) : look.tile
  const most = Math.max(look.tile, Math.min(base * kit.number("{sizing.stageService.spread}"), share))
  const natural = Math.max(
    look.tile,
    ...words.map((each) => naturalWidth(each, look, kit)),
    ...headings.map((heading) => Math.ceil(kit.labelSize(heading, "label").w)),
  )
  const unbroken = words.flatMap(({ name }) =>
    name
      .split(/\s+/u)
      .map(
        (word) =>
          Math.ceil(kit.labelSize(word, "heading", undefined, look.name).w) +
          kit.number("{sizing.stageService.wordSlack}"),
      ),
  )
  return Math.max(
    Math.min(Math.floor(most), natural),
    ...unbroken,
    ...headings.map((heading) => Math.ceil(kit.labelSize(heading, "label").w)),
  )
}

export function textHeightOf(words: readonly Words[], width: number, look: ServiceLook, kit: Kit) {
  return Math.max(0, ...words.map((each) => measure(each, width, look, kit).h))
}

export function cardHeightOf(words: readonly Words[], cardWidth: number, least: number, look: ServiceLook, kit: Kit) {
  const room = cardWidth - look.tile - look.gap
  return Math.ceil(Math.max(least, look.tile, textHeightOf(words, room, look, kit)))
}

const kinds = [
  {
    category: "state",
    words: /store|database|queue|topic|bucket|cache|index|memory|ledger|table|lake|warehouse|subscription|registry/iu,
  },
  { category: "people", words: /user|person|people|on-call|customer|team/iu },
  { category: "entry", words: /client|app|gateway|device|sensor|webhook|repo|source|publisher/iu },
] as const

const categoryOf = ({ type }: ZonePart) => kinds.find(({ words }) => words.test(type))?.category ?? "execution"

function line(
  name: string,
  text: string,
  style: "heading" | "body2" | "caption",
  {
    size,
    muted,
    align,
  }: { readonly size?: `{${string}}`; readonly muted?: boolean; readonly align: "left" | "center" },
): Child {
  const value = textFromMarkdown(text, style)
  const spans = value.spans.length === 0 ? [{ end: value.chars.length }] : value.spans
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: { w: "fill", h: "hug" },
      text: {
        ...value,
        padding: noPadding,
        resize: "height",
        alignV: "top",
        spans: spans.map((span) => ({
          ...span,
          ...(size === undefined ? {} : { size }),
          ...(muted === true ? { color: { var: "text2" } } : {}),
        })),
        paras: value.paras.map((para) => ({ ...para, align, wrap: "pretty" as const })),
      },
    },
  })
}

function wordLayers(
  key: string,
  words: Words,
  { x, y, w, h }: { readonly x: number; readonly y: number; readonly w: number; readonly h?: number },
  look: ServiceLook,
  kit: Kit,
  name = `${key} words`,
  align: "left" | "center" = "center",
): Child {
  return drawBlock({
    type: "frame",
    name,
    props: {
      ...place(x, y, w, h ?? measure(words, w, look, kit).h),
      sizing: { w: "fixed", h: h === undefined ? "hug" : "fixed" },
      layout: { mode: "column", gap: 0, padding: noPadding, align: align === "center" ? "top-center" : "top-left" },
    },
    children: [
      line(`${key} name`, words.name, "heading", { size: look.nameSize, align }),
      ...(words.role === "" ? [] : [line(`${key} role`, words.role, look.role, { align })]),
      ...(words.technology === ""
        ? []
        : [line(`${key} technology`, words.technology, "caption", { muted: true, align })]),
    ],
  })
}

function tile(
  part: ZonePart,
  key: string,
  words: Words,
  lit: boolean,
  look: ServiceLook,
  kit: Kit,
  { x, y }: { readonly x: number; readonly y: number },
): Child {
  const own = part.icon?.trim() ?? ""
  return kit.part(
    "node",
    {
      name: key,
      text: words.name,
      icon: marked(own) ? own : "",
      emphasis: lit ? "emphasised" : "default",
      treatment: "service",
      tile: look.size,
      category: categoryOf(part),
      only: "tile",
    },
    place(x, y, look.tile, look.tile),
  )
}

export function stageCard(
  { part }: Cell,
  key: string,
  given: Words,
  lit: boolean,
  {
    x,
    y,
    w,
    h,
    text,
  }: { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly text: number },
  look: ServiceLook,
  kit: Kit,
): readonly Child[] {
  if (look.form === "stacked") {
    const spread = Math.max(w, text)
    const words = fitted(given, spread, kit)
    const side = look.tile
    const at = { x: x + (w - side) / 2, y: y + (h - side) / 2 }
    return [
      tile(part, key, words, lit, look, kit, at),
      wordLayers(key, words, { x: x + (w - spread) / 2, y: y + h + look.below, w: spread }, look, kit),
    ]
  }
  const side = look.tile
  const room = w - side - look.gap
  const words = fitted(given, room, kit)
  const tall = measure(words, room, look, kit).h
  return [
    drawBlock({
      type: "frame",
      name: key,
      props: { ...place(x, y, w, h), layout: { mode: "none" } },
      children: [
        tile(part, `${key} tile`, words, lit, look, kit, { x: 0, y: (h - side) / 2 }),
        wordLayers(key, words, { x: side + look.gap, y: (h - tall) / 2, w: room }, look, kit, `${key} words`, "left"),
      ],
    }),
  ]
}
