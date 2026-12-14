import type { ColorVar } from "@airdesign/doom"

import { type Emphasis, type TemplateNode, columnFrame, originBox, rowFrame } from "../../tree/index.js"
import { textLayer } from "../text-layer.js"

export const categories = ["execution", "entry", "state", "people"] as const
export const tileSizes = ["spacious", "hub", "compact", "row"] as const

type Category = (typeof categories)[number]
type TileSize = (typeof tileSizes)[number]
type Ref = `{${string}}`

const hues: Readonly<Record<Category, ColorVar>> = {
  entry: "accent2",
  execution: "accent3",
  state: "accent4",
  people: "text",
}

const states = { emphasised: "path", default: "ordinary", muted: "offline" } as const

type Paint = { readonly [field in "fill" | "fillOpacity" | "stroke" | "strokeOpacity" | "symbol"]: Ref }

type TileSettings = {
  readonly sides: Readonly<Record<TileSize, Ref>>
  readonly names: Readonly<Record<TileSize, Ref>>
  readonly gaps: { readonly spacious: Ref; readonly row: Ref }
  readonly weight: Ref
  readonly radius: Ref
  readonly hued: Ref
  readonly bare: Ref
  readonly symbol: Ref
  readonly pack: Ref
  readonly symbolWeight: Ref
  readonly states: { readonly [state in "path" | "ordinary" | "offline"]: Paint }
}

type Service = {
  readonly name: string
  readonly title: string
  readonly role: string
  readonly technology: string
  readonly icon: string
  readonly emphasis: Emphasis
  readonly category: Category
  readonly size: TileSize
}

type Numbers = { readonly number: (reference: Ref) => number }

const vendor = (icon: string) => icon.includes("/") && !icon.startsWith("lucide/")

function tileOf(
  { name, icon, emphasis, category, size }: Service,
  { sides, weight, radius, hued: huedRef, pack, symbol: symbolShare, symbolWeight, states: paints }: TileSettings,
  kit: Numbers,
): TemplateNode {
  const state = states[emphasis]
  const at = (field: keyof Paint): Ref => paints[state][field]
  const hued = kit.number(huedRef) > 0 && state !== "offline"
  const packed = vendor(icon)
  const color = (field: keyof Paint) => (hued ? { var: hues[category] } : at(field))
  const ringed = kit.number(at("strokeOpacity")) > 0
  const side = kit.number(sides[size])
  const share = kit.number(packed ? pack : symbolShare)
  const mark = Math.round(side * share)
  const symbol: TemplateNode[] =
    icon === ""
      ? []
      : [
          {
            type: "shape",
            name: `${name} icon`,
            props: {
              geometry: { kind: "icon", name: icon.includes("/") ? icon : `lucide/${icon}` },
              box: originBox(mark, mark),
              sizing: { w: "fixed", h: "fixed" },
              strokes: [{ kind: "solid", color: color("symbol") }],
              ...(packed
                ? {}
                : { stroke: { weight: mark * kit.number(symbolWeight), align: "center", dash: "solid" } }),
            },
          },
        ]
  return {
    type: "frame",
    name,
    props: {
      box: originBox(side, side),
      sizing: { w: "fixed", h: "fixed" },
      radius,
      fills: [{ kind: "solid", color: color("fill"), opacity: at("fillOpacity") }],
      strokes: ringed ? [{ kind: "solid", color: color("stroke"), opacity: at("strokeOpacity") }] : [],
      stroke: { weight, align: "inside", dash: "solid" },
      layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
    },
    children: symbol,
  }
}

function wordsOf({ name, title, role, technology, emphasis, size }: Service, { names }: TileSettings) {
  const offline = emphasis === "muted"
  const align = size === "row" ? "left" : "center"
  const roomy = size === "spacious" || size === "hub"
  const ink = offline ? ({ var: "text2" } as const) : ({ var: "text" } as const)
  const line = (suffix: string, text: string, look: Parameters<typeof textLayer>[1]) =>
    text.trim() === ""
      ? []
      : [
          textLayer(
            { name: `${name} ${suffix}`, text, emphasis: "default", align },
            { ...look, hug: true, color: look.color ?? ink },
          ),
        ]
  return [
    ...line("name", title, { style: "heading", size: names[size] }),
    ...line("role", role, { style: roomy ? "body2" : "caption" }),
    ...line("technology", technology, { style: "caption", color: { var: "text2" } }),
  ]
}

export function serviceTile(
  service: Service,
  settings: TileSettings,
  kit: Numbers,
  only: "all" | "tile" = "all",
): TemplateNode {
  if (only === "tile") return tileOf(service, settings, kit)
  const { name, size } = service
  const align = size === "row" ? "top-left" : "top-center"
  const words = wordsOf(service, settings)
  if (kit.number(settings.bare) > 0) return columnFrame(name, { sizing: { w: "hug", h: "hug" }, align }, words)
  const beside = size === "row" && words.length > 0
  const tile = tileOf(beside ? { ...service, name: `${name} tile` } : service, settings, kit)
  if (words.length === 0) return tile
  const gap = settings.gaps[size === "row" ? "row" : "spacious"]
  const stack = columnFrame(`${name} words`, { sizing: { w: "hug", h: "hug" }, align }, words)
  return size === "row"
    ? rowFrame(name, { sizing: { w: "hug", h: "hug" }, gap, align: "center-left" }, [tile, stack])
    : columnFrame(`${name} service`, { sizing: { w: "hug", h: "hug" }, gap, align: "top-center" }, [tile, stack])
}
