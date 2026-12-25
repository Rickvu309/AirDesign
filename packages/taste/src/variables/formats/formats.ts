import type { Product, ProductSize, VariableLayer } from "@airdesign/doom"

import compare from "../../../files/variables/by-need/compare.json" with { type: "json" }
import explain from "../../../files/variables/by-need/explain.json" with { type: "json" }
import plan from "../../../files/variables/by-need/plan.json" with { type: "json" }
import prove from "../../../files/variables/by-need/prove.json" with { type: "json" }
import show from "../../../files/variables/by-need/show.json" with { type: "json" }
import state from "../../../files/variables/by-need/state.json" with { type: "json" }
import core from "../../../files/variables/core.json" with { type: "json" }
import a4 from "../../../files/variables/formats/a4.json" with { type: "json" }
import banner from "../../../files/variables/formats/banner.json" with { type: "json" }
import portrait from "../../../files/variables/formats/portrait.json" with { type: "json" }
import poster from "../../../files/variables/formats/poster.json" with { type: "json" }
import square from "../../../files/variables/formats/square.json" with { type: "json" }
import standard from "../../../files/variables/formats/standard.json" with { type: "json" }
import story from "../../../files/variables/formats/story.json" with { type: "json" }
import wide from "../../../files/variables/formats/wide.json" with { type: "json" }
import type { Need } from "./needs.js"
import { partVariablesByName } from "./part-variables.js"

type Size = { readonly w: number; readonly h: number }

export type Format = {
  readonly name: string
  readonly size: ProductSize
  readonly variables: VariableLayer
  readonly paper?: Size
  readonly safe?: { readonly top: number; readonly bottom: number }
}

export type PageFormat = Format & {
  readonly text: { readonly smallest: number; readonly body: number }
  readonly blockScales: readonly number[]
}

type FormatName = "wide" | "standard"
type BlockVariables = Readonly<Record<"base" | FormatName, VariableLayer>>

export const blockVariablesByNeed = { compare, explain, plan, prove, show, state } satisfies Record<
  Need,
  BlockVariables
>
const blockVariables = Object.values(blockVariablesByNeed)

export const baseVariables: VariableLayer = Object.assign(
  {},
  core,
  ...Object.values(partVariablesByName),
  ...blockVariables.map(({ base }) => base),
)

const blockExtent = /^(?:layout\.region|sizing)\.\w+\.([wh])$/

export function heldInBody(variables: VariableLayer, body: Size): VariableLayer {
  const past = Object.entries({ ...baseVariables, ...variables }).flatMap(([name, value]) => {
    const most = body[blockExtent.exec(name)?.[1] as "w" | "h"]
    return typeof value === "number" && value > most ? [[name, most] as const] : []
  })
  return Object.fromEntries(past)
}

const blockFormats = { wide, standard } satisfies Record<FormatName, unknown>

const blockLayer = (name: FormatName): VariableLayer =>
  Object.assign({}, blockFormats[name], ...blockVariables.map((layers) => layers[name]))

const wideFormat = (name: FormatName, product: "deck" | "motion"): Format => ({
  name,
  size: { w: blockFormats[name]["layout.slide.w"], h: blockFormats[name]["layout.slide.h"], product },
  variables: blockLayer(name),
})

type PageFile = {
  readonly "text.smallest": number
  readonly "text.body": number
  readonly "block.scales"?: readonly number[]
  readonly "paper.w"?: number
  readonly "paper.h"?: number
  readonly "safe.top"?: number
  readonly "safe.bottom"?: number
  readonly variables: Readonly<
    Record<"layout.slide.w" | "layout.slide.h" | "layout.region.body.w" | "layout.region.body.h", number>
  >
}

function pageFormat(name: string, blocks: FormatName, file: PageFile): PageFormat {
  const { variables: own, "paper.w": w, "paper.h": h, "safe.top": top, "safe.bottom": bottom } = file
  const variables = { ...blockLayer(blocks), ...own }
  const body = { w: own["layout.region.body.w"], h: own["layout.region.body.h"] }
  return {
    name,
    text: { smallest: file["text.smallest"], body: file["text.body"] },
    blockScales: file["block.scales"] ?? [],
    size: { w: own["layout.slide.w"], h: own["layout.slide.h"], product: "page" },
    variables: { ...variables, ...heldInBody(variables, body) },
    ...(w === undefined || h === undefined ? {} : { paper: { w, h } }),
    ...(top === undefined || bottom === undefined ? {} : { safe: { top, bottom } }),
  }
}

export const formats: readonly Format[] = [wideFormat("wide", "deck"), wideFormat("standard", "deck")]

export const productFormats: {
  readonly deck: readonly Format[]
  readonly page: readonly PageFormat[]
  readonly motion: readonly Format[]
} = {
  deck: formats,
  page: [
    pageFormat("portrait", "standard", portrait),
    pageFormat("square", "standard", square),
    pageFormat("story", "standard", story),
    pageFormat("a4", "standard", a4),
    pageFormat("poster", "wide", poster),
  ],
  motion: [wideFormat("wide", "motion")],
} satisfies Record<Product, readonly Format[]>

export const paperOf = ({ w, h, product }: ProductSize): Size | undefined =>
  productFormats[product].find(({ size }) => size.w === w && size.h === h)?.paper

const short = ({ w, h }: Size) => Math.min(w, h)
const shapeOf = (size: Size) => Number((short(size) / Math.max(size.w, size.h)).toFixed(2))
const shapeGap = (one: Size, two: Size) => Math.abs(shapeOf(one) - shapeOf(two))
const sizeGap = (one: Size, two: Size) => Math.abs(Math.log(short(one) / short(two)))

export function nearestPage(asked: Size) {
  const format = productFormats.page.toSorted(
    (a, b) => shapeGap(asked, a.size) - shapeGap(asked, b.size) || sizeGap(asked, a.size) - sizeGap(asked, b.size),
  )[0]!
  return { format, grown: short(asked) / short(format.size), sameShape: shapeGap(asked, format.size) === 0 }
}

export function smallestWords(asked: Size): number {
  const { format, grown, sameShape } = nearestPage(asked)
  const smallest = format.text.smallest * grown
  return format.paper !== undefined && sameShape ? smallest : Math.max(smallest, banner["text.smallest"])
}
