import {
  type Child,
  drawBlock,
  joinLastWords,
  type LayoutFrame,
  originBox,
  type TemplateNode,
} from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { badge, place, posterIcon, posterText } from "./poster-marks.js"
import type { Rect } from "./poster-segments.js"
import { textLayer } from "../../parts/index.js"
import { serviceCard, serviceHeight } from "./service-card.js"

type ServiceState = "path" | "plain" | "offline"
import { laneArrow } from "./zone-links.js"

type Ink = "text" | "text2" | "accent1"

export type PosterForm = "poster" | "compact"

type SheetTile = {
  readonly key: string
  readonly form?: PosterForm
  readonly name: string
  readonly role: string
  readonly technology: string
  readonly icon: string
  readonly state: ServiceState
  readonly x: number
  readonly y: number
  readonly side: number
  readonly width: number
  readonly beside?: { readonly at: "left" | "right" | "above"; readonly top: number }
}

export type SheetGroup = {
  readonly key: string
  readonly members: readonly string[]
  readonly box: Rect
  readonly look: "field" | "outline" | "lit"
  readonly label: string
  readonly mark?: "cross" | "check"
  readonly ink?: Ink
}

export type SheetRoute = {
  readonly from: string
  readonly to: string
  readonly look: "lit" | "plain" | "failed"
  readonly does: string
  readonly over: string
  readonly direction: "right" | "left" | "down" | "up" | "up-right" | "up-left" | "down-right" | "down-left"
  readonly along: readonly [number, number]
  readonly channel?: number
  readonly words: {
    readonly x: number
    readonly y: number
    readonly side: "center" | "left" | "right"
    readonly room?: number
  }
  readonly number?: number
  readonly ends?: readonly [string, string]
}

type SheetNote = {
  readonly key: string
  readonly text: string
  readonly box: Rect
  readonly size: number
  readonly bold?: boolean
  readonly ink?: Ink
  readonly align?: "left" | "center"
}

export type Sheet = {
  readonly kind: "sheet"
  readonly w: number
  readonly h: number
  readonly tiles: readonly SheetTile[]
  readonly groups?: readonly SheetGroup[]
  readonly routes: readonly SheetRoute[]
  readonly notes?: readonly SheetNote[]
  readonly rules?: readonly (Rect & { readonly lit?: boolean })[]
}

export const isSheet = (drawn: Child | Sheet): drawn is Sheet => "kind" in drawn && drawn.kind === "sheet"

const sided = (kit: Kit, side: number): Kit => ({
  ...kit,
  number: (reference) => (reference === "{sizing.zoneService.compactTile}" ? side : kit.number(reference)),
})

export const stackHeight = (
  kit: Kit,
  words: { readonly name: string; readonly role: string; readonly technology: string; readonly icon: string },
  side: number,
  width: number,
  form: PosterForm = "poster",
) =>
  serviceHeight(
    sided(kit, side),
    { name: words.name, does: words.role, technology: words.technology, icon: words.icon },
    form,
    width,
  )

export const wordsWidth = (kit: Kit, words: readonly string[], bold = false) =>
  Math.ceil(
    Math.max(0, ...words.map((each) => kit.labelSize(bold ? `**${each}**` : each, "caption").w)) *
      kit.number("{sizing.zoneService.slack}"),
  ) + kit.number("{space.025}")

export const lineHeight = (kit: Kit) => Math.ceil(kit.labelSize("**Hg**", "caption").h) + kit.number("{space.025}")

type Origin = { readonly x: number; readonly y: number }

function tileMarks(kit: Kit, tile: SheetTile, origin: Origin): readonly Child[] {
  const own = sided(kit, tile.side)
  const card = serviceCard(own, {
    key: tile.key,
    words: { name: tile.name, does: tile.role, technology: tile.technology, icon: tile.icon },
    state: tile.state,
    form: tile.form ?? "poster",
    place: { box: originBox(tile.width, tile.side), sizing: { w: "fixed", h: "fixed" }, absolute: true },
    attach: "tile",
  })
  const [mark, text] = (card.children ?? []) as readonly TemplateNode[]
  const gap = kit.number("{space.100}")
  const tileNode = drawBlock({
    ...mark!,
    props: {
      ...mark!.props,
      box: { ...originBox(tile.side, tile.side), x: tile.x - tile.side / 2 - origin.x, y: tile.y - origin.y },
      absolute: true,
    },
  })
  if (tile.beside !== undefined && tile.beside.at !== "above") {
    const align = tile.beside.at === "left" ? "right" : "left"
    const quiet = tile.state === "offline" ? "muted" : "default"
    const x =
      tile.beside.at === "left"
        ? tile.x - tile.side / 2 - kit.number("{space.200}") - tile.width
        : tile.x + tile.side / 2 + kit.number("{space.200}")
    const lines = [
      textLayer(
        { name: `${tile.key} name`, text: tile.name, emphasis: quiet, align },
        { style: tile.width < kit.number("{sizing.zoneService.narrow}") ? "body2" : "body", bold: true },
      ),
      ...(tile.role === ""
        ? []
        : [
            textLayer(
              { name: `${tile.key} role`, text: tile.role, emphasis: quiet, align },
              { style: tile.form === "compact" ? "caption" : "body2" },
            ),
          ]),
      ...(tile.technology === ""
        ? []
        : [
            textLayer(
              { name: `${tile.key} technology`, text: tile.technology, emphasis: "muted", align },
              { style: "caption" },
            ),
          ]),
    ]
    return [
      tileNode,
      drawBlock({
        type: "frame",
        name: `${tile.key} words`,
        props: {
          box: { ...originBox(tile.width, 0), x: x - origin.x, y: tile.beside.top - origin.y },
          sizing: { w: "fixed", h: "hug" },
          absolute: true,
          layout: {
            mode: "column",
            gap: 0,
            padding: { t: 0, r: 0, b: 0, l: 0 },
            align: tile.beside.at === "left" ? "top-right" : "top-left",
          },
        },
        children: lines,
      }),
    ]
  }
  return [
    tileNode,
    drawBlock({
      ...text!,
      props: {
        ...text!.props,
        box: {
          ...originBox(tile.width, 0),
          x: tile.x - tile.width / 2 - origin.x,
          y: (tile.beside?.top ?? tile.y + tile.side) - origin.y,
        },
        sizing: { w: "fixed", h: "hug" },
        absolute: true,
        layout: { mode: "column", gap: 0, padding: { t: gap, r: 0, b: 0, l: 0 }, align: "top-center" },
      },
    }),
  ]
}

function groupMarks(
  kit: Kit,
  { key, box, look, label, mark, ink = "text2" }: SheetGroup,
  origin: Origin,
  inner: readonly Child[],
): readonly Child[] {
  const tall = lineHeight(kit)
  const inset = kit.number("{space.300}")
  const symbol = kit.number("{size.28}")
  const markSpace = mark === undefined ? 0 : symbol + kit.number("{space.100}")
  const wide = wordsWidth(kit, [label], true)
  const at = { ...box, x: box.x - origin.x, y: box.y - origin.y }
  const lit = look === "lit"
  const field = look === "field"
  const named =
    label === ""
      ? []
      : field
        ? [
            posterText(
              `${key} heading`,
              `**${label}**`,
              { x: inset + markSpace, y: inset / 2, w: wide, h: tall },
              { color: { var: ink } },
            ),
          ]
        : [
            drawBlock({
              type: "shape",
              name: `${key} heading`,
              props: {
                ...posterText(
                  `${key} heading`,
                  `**${label}**`,
                  { x: inset, y: -tall / 2, w: wide + 2 * kit.number("{space.100}"), h: tall },
                  { color: { var: lit ? "accent1" : ink }, center: true },
                ).props,
                fills: [{ kind: "solid", color: { var: "background" } }],
              },
            }),
          ]
  const frame = drawBlock({
    type: "frame",
    name: key,
    props: {
      ...place(at),
      layout: { mode: "none" },
      ...(field
        ? { fills: [{ kind: "solid", color: { var: "background2" } }] }
        : {
            strokes: [
              {
                kind: "solid",
                color: { var: lit ? "accent1" : "text2" },
                ...(lit ? {} : { opacity: "{opacity.zoneService.boundary}" }),
              },
            ],
            stroke: { weight: lit ? "{stroke.regular}" : "{stroke.thin}", align: "inside", dash: "solid" },
          }),
    },
    children: [
      ...(mark === undefined
        ? []
        : [
            posterIcon(`${key} mark`, mark === "cross" ? "circle-x" : "circle-check", {
              x: inset,
              y: inset / 2 + (tall - symbol) / 2,
              w: symbol,
              h: symbol,
            }),
          ]),
      ...named,
      ...inner,
    ] as readonly TemplateNode[],
  })
  return [frame]
}

function routeMarks(kit: Kit, route: SheetRoute): readonly Child[] {
  const lit = route.look === "lit"
  const [from, to] = route.ends ?? [route.from, route.to]
  const arrow = kit.part("arrow", {
    name: `${route.from} to ${route.to}`,
    from,
    to,
    direction: route.direction,
    treatment: "route",
    emphasis: lit ? "emphasised" : route.look === "failed" ? "muted" : "default",
  })
  const upright = route.direction === "down" || route.direction === "up"
  const line = laneArrow(arrow, route.channel === undefined ? [] : [{ axis: upright ? "y" : "x", at: route.channel }], {
    from: route.along[0],
    to: route.along[1],
    labelAt: undefined,
  })
  const tall = lineHeight(kit)
  const disc = route.number === undefined ? 0 : kit.number("{sizing.zoneService.badge}")
  const { x, y, side, room = Number.POSITIVE_INFINITY } = route.words
  const sized = (said: string, bold: boolean) => {
    const full = wordsWidth(kit, [said], bold)
    const parts = said.split(" ")
    const pair = wordsWidth(kit, [parts.slice(-2).join(" ")], bold)
    const join = full > room && parts.length > 2
    const w = full <= room ? full : Math.max(room, wordsWidth(kit, parts, bold), join ? pair : 0)
    const words = join ? joinLastWords(said) : said
    const marked = bold ? `**${words}**` : words
    return { w, words, h: Math.max(tall, Math.ceil(kit.labelSize(marked, "caption", w).h) + kit.number("{space.025}")) }
  }
  const text = (name: string, said: string, bold: boolean, top: number, color: Ink): Child => {
    const { w, h, words } = sized(said, bold)
    const left = side === "center" ? x - w / 2 : side === "left" ? x - w : x
    return posterText(
      name,
      bold ? `**${words}**` : words,
      { x: left, y: top, w, h },
      {
        center: side === "center",
        color: { var: color },
        top: true,
      },
    )
  }
  const lift = side === "center" ? disc / 2 + kit.number("{space.150}") : 0
  const named = `${route.from} to ${route.to}`
  return [
    line,
    ...(route.number === undefined
      ? []
      : [
          badge(
            `Step ${String(route.number)}`,
            route.number,
            { x: x - disc / 2, y: y - disc / 2, w: disc, h: disc },
            { disc: "{color.zoneService.badge}", ink: { var: "background" } },
            "{part.marker-number.step.digits}",
          ),
        ]),
    ...(route.does === ""
      ? []
      : [
          text(
            `${named} action`,
            route.does,
            true,
            side === "center" ? y - lift - sized(route.does, true).h : y - sized(route.does, true).h,
            "text",
          ),
        ]),
    ...(route.over === ""
      ? []
      : [text(`${named} protocol`, route.over, false, side === "center" ? y + lift : y, "text2")]),
  ]
}

export function drawSheet(kit: Kit, name: string, sheet: Sheet): LayoutFrame {
  const groups = sheet.groups ?? []
  const sets = groups.map((group) => new Set(group.members))
  const within = (index: number) => {
    const own = sets[index]!
    if (own.size === 0) return undefined
    const parents = groups
      .map((_, at) => at)
      .filter((at) => at !== index && [...own].every((key) => sets[at]!.has(key)))
      .filter((at) => sets[at]!.size > own.size || at > index)
    return parents.toSorted((one, two) => sets[one]!.size - sets[two]!.size)[0]
  }
  const homeOf = (key: string) =>
    groups
      .map((_, at) => at)
      .filter((at) => sets[at]!.has(key))
      .toSorted((one, two) => sets[one]!.size - sets[two]!.size || two - one)[0]
  const parents = groups.map((_, at) => within(at))
  const draw = (index: number | undefined, origin: Origin): readonly Child[] => {
    const inner = groups.flatMap((group, at) =>
      parents[at] === index ? groupMarks(kit, group, origin, draw(at, { x: group.box.x, y: group.box.y })) : [],
    )
    const tiles = sheet.tiles.filter(({ key }) => homeOf(key) === index).flatMap((tile) => tileMarks(kit, tile, origin))
    return [...inner, ...tiles]
  }
  return {
    type: "frame",
    name,
    props: { ...place({ x: 0, y: 0, w: sheet.w, h: sheet.h }), layout: { mode: "none" } },
    children: [
      ...(sheet.rules ?? []).map((rule, at) =>
        drawBlock({
          type: "shape",
          name: `${name} rule ${String(at + 1)}`,
          props: {
            ...place({ x: rule.x, y: rule.y, w: rule.w, h: rule.h }),
            geometry: { kind: "path", d: "M0 0 H1" },
            strokes: [
              rule.lit === true
                ? { kind: "solid", color: { var: "accent1" } }
                : { kind: "solid", color: { var: "text2" }, opacity: "{opacity.zoneService.boundary}" },
            ],
            stroke: {
              weight: rule.lit === true ? "{stroke.regular}" : "{stroke.thin}",
              align: "center",
              dash: "solid",
            },
          },
        }),
      ),
      ...(sheet.notes ?? []).map(({ key, text, box, size, bold = false, ink = "text", align = "left" }) =>
        posterText(key, bold ? `**${text}**` : text, box, { size, color: { var: ink }, center: align === "center" }),
      ),
      ...draw(undefined, { x: 0, y: 0 }),
      ...sheet.routes.flatMap((route) => routeMarks(kit, route)),
    ],
  }
}
