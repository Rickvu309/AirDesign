import type { Child } from "../../../tree/index.js"
import type { Context } from "./sample.js"
import type { Kit } from "../../../parts/index.js"
import { type Box, cellsFrame, gridCell, placed } from "../../../families/services/index.js"
import { type ContextMap, type Link, type Role, relations, roles } from "./context-map-model.js"

type Sizes = ReturnType<typeof sizesOf>

export type Given = Readonly<Record<"pad" | "tag" | "gap" | "gapMost" | "card" | "cardLeast" | "row", number>>

function sizesOf(kit: Kit, given: Given, room: number, map: ContextMap) {
  const { columns, rows } = map.grid
  const pad = given.pad
  const tag = given.tag
  const line = Math.ceil(kit.labelSize("Ag", "caption").h)
  const wide = (words: string) => Math.ceil(kit.labelSize(words, "caption").w)
  const across = map.links.filter((link) => rowOf(map, link) !== undefined)
  const need = Math.max(
    0,
    ...across.map((link) => {
      const [up, down] = tagsOf(link)
      const ends = link.symmetric ? 0 : wide(up) + wide(down) + 2 * (2 * tag + tag)
      return Math.max(wide(relations[link.relation].words) + 2 * tag + kit.number("{space.050}"), ends)
    }),
  )
  const least = given.gap
  const gapMost = given.gapMost
  const cardMost = given.card
  const cardLeast = given.cardLeast
  const minGap = Math.min(gapMost, Math.max(least, need))
  const cardW = Math.max(cardLeast, Math.min(cardMost, Math.floor((room - (columns - 1) * minGap) / columns)))
  const gap =
    columns === 1 ? 0 : Math.min(gapMost, Math.max(minGap, Math.floor((room - columns * cardW) / (columns - 1))))
  const style =
    room >= kit.number("{sizing.serviceTile.roomy}") && rows <= kit.number("{sizing.contextMap.roomyRows}")
      ? ("body2" as const)
      : ("caption" as const)
  const cardH = Math.max(...map.contexts.map((context) => heightOf(context, cardW, pad, kit, style)))
  const rowGap = rows === 1 ? 0 : given.row
  return {
    pad,
    tag,
    line,
    cardW,
    cardH,
    gap,
    rowGap,
    style,
    w: columns * cardW + (columns - 1) * gap,
    h: rows * cardH + (rows - 1) * rowGap,
  }
}

const cardWords = ({ name, does }: Context) => `**${name.trim()}**\n${does.trim()}`

function heightOf(context: Context, width: number, pad: number, kit: Kit, style: "body2" | "caption") {
  return Math.ceil(
    kit.labelSize(`**${context.name.trim()}**`, "body", width - 2 * pad).h +
      kit.labelSize(context.does.trim(), style, width - 2 * pad).h +
      2 * pad,
  )
}

const codes = (list: readonly Role[]) => list.map((role) => roles[role].code).join(", ")

function tagsOf(link: Link): readonly [string, string] {
  const tag = (mark: string, list: readonly Role[]) =>
    list.length === 0 ? `**${mark}**` : `**${mark}** ${codes(list)}`
  return [tag("U", link.up), tag("D", link.down)]
}

function rowOf(map: ContextMap, { ends: [a, b] }: Link) {
  const [one, two] = [map.grid.cell.get(a)!, map.grid.cell.get(b)!]
  return one.row === two.row ? one.row : undefined
}

function boxOf(map: ContextMap, name: string, sizes: Sizes): Box {
  const { column, row } = map.grid.cell.get(name)!
  return {
    x: column * (sizes.cardW + sizes.gap),
    y: row * (sizes.cardH + sizes.rowGap),
    w: sizes.cardW,
    h: sizes.cardH,
  }
}

function card(context: Context, box: Box, style: "body2" | "caption"): Child {
  return gridCell(context.name.trim(), cardWords(context), box, "plain", { style, lead: "{size.32}" })
}

const linkName = ({ ends: [a, b], symmetric }: Link) => (symmetric ? `${a} and ${b}` : `${a} to ${b}`)

function label(
  kit: Kit,
  name: string,
  words: string,
  box: Box,
  align: "left" | "right" | "center",
  lit = false,
): Child {
  return placed(
    kit,
    "label",
    { name, text: words, size: "caption", align, alignV: "center", ...(lit ? { emphasis: "emphasised" } : {}) },
    box,
  )
}

type Lit = ContextMap & { readonly lit?: Link | undefined }

const shields = (map: Lit, link: Link) => link === map.lit

function litOf(map: ContextMap, focus: string, refuse: (note: string) => never): Link | undefined {
  const named = focus.trim().toLowerCase()
  if (named === "") return map.links.find((each) => each.down.includes("anticorruption-layer"))
  if (named === "none") return undefined
  return (
    map.links.find((link) => linkName(link).toLowerCase() === named) ??
    refuse(
      `light one relationship by its ends, such as ${map.links.map((link) => `"${linkName(link)}"`).join(", ")}, or none`,
    )
  )
}

function linkMarks(kit: Kit, map: Lit, link: Link, sizes: Sizes): readonly Child[] {
  const [a, b] = link.ends
  const [first, second] = [boxOf(map, a, sizes), boxOf(map, b, sizes)]
  const sideways = first.y === second.y
  const [near, far] = (sideways ? first.x < second.x : first.y < second.y) ? [first, second] : [second, first]
  const nearIsA = near === first
  const name = linkName(link)
  const pattern = relations[link.relation].words
  const line = kit.part("arrow", {
    name,
    from: nearIsA ? a : b,
    to: nearIsA ? b : a,
    direction: sideways ? "right" : "down",
    heads: "none",
    route: "straight",
    ...(shields(map, link) ? { emphasis: "emphasised" } : {}),
    ...(sideways ? {} : { label: pattern }),
  })
  const { tag, line: lineH } = sizes
  const [upTag, downTag] = tagsOf(link)
  const [nearTag, farTag] = nearIsA ? [upTag, downTag] : [downTag, upTag]
  const tagH = (words: string) => Math.ceil(kit.labelSize(words, "caption").h)
  const tagW = (words: string) => Math.ceil(kit.labelSize(words, "caption").w) + 2 * tag
  const marks: Child[] = [line]
  if (sideways) {
    const mid = near.y + near.h / 2
    const left = near.x + near.w
    const right = far.x
    marks.push(
      label(kit, `Pattern: ${name}`, pattern, { x: left, y: mid - tag - lineH, w: right - left, h: lineH }, "center"),
    )
    if (!link.symmetric) {
      marks.push(
        label(
          kit,
          `Near tag: ${name}`,
          nearTag,
          { x: left + tag, y: mid + tag, w: tagW(nearTag), h: tagH(nearTag) },
          "left",
          shields(map, link),
        ),
        label(
          kit,
          `Far tag: ${name}`,
          farTag,
          { x: right - tag - tagW(farTag), y: mid + tag, w: tagW(farTag), h: tagH(farTag) },
          "right",
          shields(map, link),
        ),
      )
    }
    return marks
  }
  const mid = near.x + near.w / 2
  const top = near.y + near.h
  const bottom = far.y
  if (!link.symmetric) {
    const right = mid + tag + Math.max(tagW(nearTag), tagW(farTag)) <= sizes.w
    const x = (words: string) => (right ? mid + tag : mid - tag - tagW(words))
    const align = right ? "left" : "right"
    marks.push(
      label(
        kit,
        `Near tag: ${name}`,
        nearTag,
        { x: x(nearTag), y: top + tag, w: tagW(nearTag), h: tagH(nearTag) },
        align,
        shields(map, link),
      ),
      label(
        kit,
        `Far tag: ${name}`,
        farTag,
        { x: x(farTag), y: bottom - tag - tagH(farTag), w: tagW(farTag), h: tagH(farTag) },
        align,
        shields(map, link),
      ),
    )
  }
  return marks
}

function expansionOf(map: ContextMap) {
  const used = new Set(map.links.flatMap(({ up, down }) => [...up, ...down]))
  const asymmetric = map.links.some(({ symmetric }) => !symmetric)
  const words = [
    ...(asymmetric ? ["Upstream (U)", "Downstream (D)"] : []),
    ...(["upstream", "downstream"] as const).flatMap((side) =>
      (Object.keys(roles) as Role[])
        .filter((role) => used.has(role) && roles[role].side === side)
        .map((role) => roles[role].words),
    ),
  ]
  return words.map((each, at) => (at === 0 ? each : each.charAt(0).toLowerCase() + each.slice(1))).join(", ")
}

function expansion(kit: Kit, map: Lit, sizes: Sizes): { readonly mark: Child; readonly below: number } | undefined {
  const words = expansionOf(map)
  if (words === "") return undefined
  const sideways = (link: Link) => !link.symmetric && rowOf(map, link) !== undefined
  const first = map.lit !== undefined && sideways(map.lit) ? map.lit : map.links.find(sideways)
  const { tag, line } = sizes
  const place = (x: number, y: number, w: number) => {
    const h = Math.ceil(kit.labelSize(words, "caption", w).h)
    return { box: { x, y, w, h }, h }
  }
  const under = () => {
    const at = place(0, sizes.h + 2 * tag, sizes.w)
    return { at, below: at.h + 2 * tag }
  }
  const beside = () => {
    if (first === undefined) return undefined
    const [a, b] = first.ends
    const [one, two] = [boxOf(map, a, sizes), boxOf(map, b, sizes)]
    const [near, far] = one.x < two.x ? [one, two] : [two, one]
    const left = near.x + near.w + tag
    const at = place(left, near.y + near.h / 2 + tag + line + tag, far.x - tag - left)
    const floor = near.y + near.h + (near.y + near.h < sizes.h ? sizes.rowGap - tag : tag + at.h)
    if (at.box.y + at.h > floor || at.h > (line + 1) * kit.number("{sizing.contextMap.besideLines}")) return undefined
    return { at, below: Math.max(0, at.box.y + at.h - sizes.h) }
  }
  const { at, below } = beside() ?? under()
  return {
    mark: placed(kit, "label", { name: "Tag words", text: words, size: "caption", emphasis: "muted" }, at.box),
    below,
  }
}

export function drawMap(
  kit: Kit,
  given: Given,
  plain: ContextMap,
  room: number,
  focus: string,
  refuse: (note: string) => never,
) {
  const map: Lit = { ...plain, lit: litOf(plain, focus, refuse) }
  const sizes = sizesOf(kit, given, room, map)
  const words = expansion(kit, map, sizes)
  const children = [
    ...map.contexts.map((context) => card(context, boxOf(map, context.name.trim(), sizes), sizes.style)),
    ...map.links.flatMap((link) => linkMarks(kit, map, link, sizes)),
    ...(words === undefined ? [] : [words.mark]),
  ]
  return { frame: cellsFrame("Context map", sizes.w, sizes.h + (words?.below ?? 0), children), w: sizes.w }
}

export function widthOf(kit: Kit, given: Given, map: ContextMap) {
  return sizesOf(kit, given, 0, map).w
}
