import { type Child, counts, drawBlock, type LayoutFrame, quote } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { functionalSymbol, serviceFootprint, serviceMark, serviceSizes } from "../../../families/flows/index.js"
import { keysFor, type Zone, type ZoneLink, type ZonePart } from "../../../families/zones/index.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Step = { readonly from: string; readonly to: string; readonly does: string; readonly label: string }
type Refuse = (field: string, note: string) => never

const ink = counts({ lifeline: 0.35 })
const weights = counts({ lit: 5, context: 3 })
const box = ({ x, y, w, h }: Rect) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const

function rule(name: string, from: { x: number; y: number }, to: { x: number; y: number }, opacity: number) {
  return drawBlock({
    type: "shape",
    name,
    props: {
      box: box({
        x: Math.min(from.x, to.x),
        y: Math.min(from.y, to.y),
        w: Math.abs(to.x - from.x),
        h: Math.abs(to.y - from.y),
      }),
      sizing: fixed,
      geometry: { kind: "line", start: from, end: to, route: "straight", arrows: ["none", "none"] },
      fills: [],
      strokes: [{ kind: "solid", color: { var: "text2" }, opacity }],
      stroke: { weight: "{stroke.thin}", align: "center", dash: "solid" },
    },
  })
}

export function tokenRoute(
  {
    parts,
    zones,
    links,
    steps,
    lit: evidence,
    title,
    caption,
    refuse,
  }: {
    readonly parts: readonly ZonePart[]
    readonly zones: readonly Zone[]
    readonly links: readonly ZoneLink[]
    readonly steps: readonly Step[]
    readonly lit: ReadonlySet<number>
    readonly title: string
    readonly caption: string
    readonly refuse: Refuse
  },
  kit: Kit,
): LayoutFrame {
  const width = kit.number("{layout.region.body.w}")
  const height = kit.number("{layout.region.body.h}")
  const key = keysFor(parts, [], zones)
  const order = zones.map(({ name }) => name.trim())
  const ranked = parts.toSorted((a, b) => order.indexOf(a.layer.trim()) - order.indexOf(b.layer.trim()))
  const tile = serviceSizes(kit).tile
  const shown = (part: ZonePart) => ({
    name: part.name,
    role: [part.does.trim(), part.technology.trim()].filter(Boolean).join(", "),
    technology: "",
  })
  const last = serviceFootprint(shown(ranked.at(-1)!), kit).w + kit.number("{space.200}")
  const column = (width - last) / Math.max(1, ranked.length - 1)
  const centre = new Map(ranked.map(({ name }, at) => [name.trim(), tile / 2 + column * at]))
  const gap = kit.number("{space.300}")
  const titleH = kit.labelSize(`**${title}**`, "body", width).h
  const captionH = kit.labelSize(caption, "caption", width).h
  const label = kit.labelSize("Ag", "label").h
  const fenceTop = titleH + captionH + kit.number("{space.200}")
  const top = fenceTop + label
  const pad = kit.number("{space.300}")
  const marks = ranked.map((part) => {
    const said = shown(part)
    const size = serviceFootprint(said, kit, column - tile - 2 * pad)
    const w = Math.min(serviceFootprint(said, kit).w + kit.number("{space.100}"), column - pad)
    return { part, said, rect: { x: centre.get(part.name.trim())! - tile / 2, y: top + gap / 2, w, h: size.h } }
  })
  const headH = Math.max(...marks.map(({ rect }) => rect.h))
  const lane = top + gap / 2 + headH + gap
  const bottom = height - kit.number("{space.100}")
  const pitch = (bottom - lane) / Math.max(1, steps.length)
  const circle = kit.number("{part.marker-number.size}")
  const lineH = kit.labelSize("Ag", "caption").h
  const near = kit.number("{space.050}")
  if (pitch < 2 * (lineH + near))
    refuse("steps", `use up to ${String(Math.floor((bottom - lane) / (2 * (lineH + near))))} steps on one slide`)
  const routes: Child[] = []
  const said = (
    name: string,
    text: string,
    rect: Rect,
    color: "accent1" | "text" | "text2",
    alignV: "top" | "bottom",
    align: "left" | "right",
  ) =>
    drawBlock({
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        box: box(rect),
        sizing: fixed,
        text: {
          chars: text,
          spans: [{ end: text.length, color: { var: color }, ...(color === "text2" ? {} : { bold: true }) }],
          paras: [align === "left" ? {} : { align }],
          style: "caption",
          resize: "fixed",
          alignV,
          wrap: "words",
        },
      },
    })
  for (const [at, { from, to, does, label: action }] of steps.entries()) {
    const number = at + 1
    const y = lane + pitch * (at + 1 / 2)
    const start = centre.get(from.trim())!
    const end = centre.get(to.trim())!
    const name = `Step ${String(number)}`
    const self = from.trim() === to.trim()
    const sign = Math.sign(end - start) || 1
    const ringX = self ? start : start + sign * (pad + circle / 2)
    const head = kit.number("{space.150}") + kit.number("{space.300}")
    const leftward = self && start + column > width
    const left = self
      ? leftward
        ? Math.max(0, start - column + pad)
        : start + circle / 2 + pad
      : Math.min(start, end) + pad + (sign > 0 ? circle + pad : head)
    const right = self
      ? leftward
        ? start - circle / 2 - pad
        : Math.min(width, start + column) - pad
      : Math.max(start, end) - pad - (sign < 0 ? circle + pad : head)
    const room = right - left
    const below = pitch - 2 * near - lineH
    const detailH = kit.labelSize(does.trim(), "caption", room).h
    if (kit.labelSize(`**${action.trim()}**`, "caption").w > room || detailH > below)
      refuse("steps", `shorten step ${String(number)} so ${quote(does.trim())} fits beside its arrow`)
    if (!self)
      routes.push(
        drawBlock({
          type: "shape",
          name: `${name} route`,
          props: {
            box: box({ x: Math.min(start, end), y, w: Math.abs(end - start), h: 0 }),
            sizing: fixed,
            geometry: {
              kind: "line",
              start: { x: start, y },
              end: { x: end - sign * kit.number("{space.150}"), y },
              route: "straight",
              arrows: ["none", "triangle"],
            },
            fills: [],
            strokes: [{ kind: "solid", color: { var: evidence.has(at) ? "accent1" : "text2" } }],
            stroke: { weight: evidence.has(at) ? weights.lit : weights.context, align: "center", dash: "solid" },
          },
        }),
      )
    const align = leftward ? "right" : "left"
    routes.push(
      said(
        `${name} action`,
        action.trim(),
        { x: left, y: y - near - lineH, w: room, h: lineH },
        evidence.has(at) ? "accent1" : "text",
        "bottom",
        align,
      ),
    )
    if (does.trim() !== "")
      routes.push(
        said(`${name} detail`, does.trim(), { x: left, y: y + near, w: room, h: detailH }, "text2", "top", align),
      )
    routes.push(
      kit.part(
        "marker-number",
        { name: `${name} number`, number, emphasis: evidence.has(at) ? "emphasised" : "default" },
        { box: box({ x: ringX - circle / 2, y: y - circle / 2, w: circle, h: circle }), sizing: fixed },
      ),
    )
  }
  const lit = new Set(steps.flatMap(({ from, to }) => [from.trim(), to.trim()]))
  const heads = marks.map(({ part, said, rect }) =>
    serviceMark(
      {
        name: key(part.name),
        words: said,
        icon: functionalSymbol(part.icon ?? "", part.type, part.name, part.technology, part.does),
        look: lit.has(part.name.trim()) ? "path" : "plain",
        rect,
      },
      kit,
    ),
  )
  const lifelines = ranked.map(({ name }) =>
    rule(
      `${key(name)} lifeline`,
      { x: centre.get(name.trim())!, y: top + gap / 2 + tile },
      { x: centre.get(name.trim())!, y: bottom },
      ink.lifeline,
    ),
  )
  const fences = zones.flatMap((zone) => {
    const members = ranked.filter(({ layer }) => layer.trim() === zone.name.trim())
    if (members.length === 0) return []
    const left = Math.min(...members.map(({ name }) => centre.get(name.trim())!)) - tile / 2
    const right = Math.min(width, Math.max(...members.map(({ name }) => centre.get(name.trim())!)) + column - pad)
    return [
      kit.part(
        "label",
        { name: key(zone.name), text: zone.name.trim(), size: "small", align: "left", emphasis: "muted" },
        { box: box({ x: left, y: fenceTop, w: right - left, h: label }), sizing: fixed },
      ),
    ]
  })
  if (links.length === 0) refuse("links", "link the participants that exchange tokens")
  return {
    type: "frame",
    name: "Token route",
    props: { box: box({ x: 0, y: 0, w: width, h: height }), sizing: fixed, layout: { mode: "none" } },
    children: [
      kit.part(
        "header",
        { name: "Finding", text: title, size: "small" },
        { box: box({ x: 0, y: 0, w: width, h: titleH }), sizing: fixed },
      ),
      kit.part(
        "label",
        { name: "Scope", text: caption, size: "caption", emphasis: "muted" },
        { box: box({ x: 0, y: titleH, w: width, h: captionH }), sizing: fixed },
      ),
      ...fences,
      ...lifelines,
      ...heads,
      ...routes,
    ],
  }
}
