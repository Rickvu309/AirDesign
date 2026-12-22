import { pastMost, choice, items, text, quote } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import {
  retailElements,
  retailLinks,
  retailConsumers,
  retailProducts,
  retailSubtitle,
  retailTitle,
  retailZones,
} from "./sample.js"
import type { Kit } from "../../../parts/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { drawBand, drawWires, drawZone, sizesOf, type Wire } from "./data-mesh-draw.js"
import { type Plan, posterPlan, slidePlan } from "./data-mesh-forms.js"
import {
  drawsOnSlide,
  fitsSlide,
  hubAndSpoke,
  type Mesh,
  meshOf,
  partTypes,
  pipeline,
  poster,
  posterProblem,
  refuse,
  slide,
} from "./data-mesh-model.js"
import { rowBox } from "../../../families/services/index.js"

const sizes = ["auto", "slide", "poster"] as const
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (["hub", "spokes", "center", "centre"].some((field) => Object.hasOwn(raw, field))) refuse("elements", hubAndSpoke)
  if (["stages", "steps", "datasets"].some((field) => Object.hasOwn(raw, field))) refuse("elements", pipeline)
  if (Object.hasOwn(raw, "elements") && !Object.hasOwn(raw, "products"))
    refuse(
      "products",
      `give each data product its owner and port in products, such as { name, owner: "Order team", port: "Athena table: orders" }. Without owners and ports it is ${hubAndSpoke}`,
    )
  if (Object.hasOwn(raw, "elements") && !Object.hasOwn(raw, "consumers"))
    refuse("consumers", 'give each consumer its owner team in consumers, such as { name, owner: "Marketing team" }')
}

type Input = {
  readonly size: (typeof sizes)[number]
  readonly elements: Parameters<typeof meshOf>[0]
  readonly zones: Parameters<typeof meshOf>[1]
  readonly links: Parameters<typeof meshOf>[2]
  readonly products: Parameters<typeof meshOf>[3]
  readonly consumers: NonNullable<Parameters<typeof meshOf>[4]>
}

const meshSizes = (kit: Kit, poster = false) =>
  sizesOf(
    kit,
    {
      pad: kit.number("{sizing.dataMesh.pad}"),
      gutter: kit.number("{sizing.dataMesh.gutter}"),
      stack: kit.number("{sizing.dataMesh.stack}"),
      port: kit.number("{sizing.dataMesh.port}"),
      between: kit.number("{sizing.dataMesh.between}"),
      band: kit.number("{sizing.dataMesh.band}"),
      card: kit.number("{sizing.dataMesh.card}"),
      posterCard: kit.number("{sizing.dataMesh.posterCard}"),
      least: kit.number("{sizing.dataMesh.least}"),
      room: kit.number("{sizing.dataMesh.room}"),
      edge: kit.number("{sizing.dataMesh.edge}"),
      slack: kit.number("{sizing.dataMesh.slack}"),
      poster: kit.number("{sizing.zonePoster.w}"),
    },
    poster ? "label" : "body2",
  )

const meshFor = (input: Input) => meshOf(input.elements, input.zones, input.links, input.products, input.consumers)

function formOf(input: Input) {
  if (input.size === "poster") return "poster"
  if (input.size === "slide") return undefined
  try {
    return fitsSlide(meshFor(input)) ? undefined : "poster"
  } catch {
    return undefined
  }
}

function planOf(input: Input, kit: Kit): { readonly mesh: Mesh; readonly plan: Plan } {
  const mesh = meshFor(input)
  const form = formOf(input)
  const most = form === "poster" ? poster : slide
  const told =
    form === "poster"
      ? { reads: "a poster", fix: "Split the mesh by domain over two diagrams." }
      : { reads: "a slide", fix: "Use size auto or poster for a larger mesh." }
  pastMost("elements", mesh.platform.parts.length, most.platform, { things: "platform parts", ...told })
  for (const { name, parts } of mesh.consumers)
    pastMost("elements", parts.length, most.consumers, { things: `consumers in ${quote(name)}`, ...told })
  if (form === "poster") {
    pastMost("elements", input.elements.length, poster.parts, { things: "parts", ...told })
    const problem = posterProblem(mesh)
    if (problem !== undefined) refuse("elements", `${problem}. To fit it, split it into two diagrams`)
    return { mesh, plan: posterPlan(mesh, kit, meshSizes(kit, true)) }
  }
  if (!drawsOnSlide(mesh))
    refuse(
      "size",
      `a slide draws ${String(slide.domains)} domains, one each side of the catalogue, and consumers that read one side; use auto or poster`,
    )
  return { mesh, plan: slidePlan(mesh, kit, meshSizes(kit)) }
}

function drawing(mesh: Mesh, plan: Plan, kit: Kit, focus: string, poster: boolean): LayoutFrame {
  const sizes = meshSizes(kit, poster)
  const named = focus.trim().toLowerCase()
  const products = mesh.domains.map(({ product }) => product.name.trim())
  if (named !== "" && named !== "none" && !products.some((name) => name.toLowerCase() === named))
    refuse("focus", `light one product's reads by its name: ${products.map((name) => `"${name}"`).join(", ")}, or none`)
  const isLit = (wire: Wire) =>
    wire.reads && named !== "none" && (named === "" || wire.from.name.toLowerCase() === `${named} port`)
  const lit = new Set(plan.wires.filter(isLit).flatMap(({ from, to }) => [from.name, to.name]))
  const band = drawBand(kit, mesh.platform.name, mesh.platform.parts, plan.w, sizes, {
    y: plan.h + sizes.band,
    cardW: plan.cardW,
  })
  return {
    type: "frame",
    name: "Mesh",
    props: {
      box: rowBox(plan.w, plan.h + sizes.band + band.h),
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "none" },
    },
    children: [
      ...plan.zones.map((zone) => drawZone(kit, zone, sizes, lit)),
      band.child,
      ...drawWires(kit, plan.wires, plan.gutters, sizes, kit.number("{sizing.dataMesh.lit}"), isLit),
    ],
  }
}

const guidance = [
  "Use `hub-and-spoke` for a bare hub with spokes and `data-pipeline` for datasets moving through stages.",
  `Give each element a type: ${partTypes.join(", ")}, and set its layer to its zone. Each domain zone holds one source and the data product built from it; give at least two. One zone holds the catalogue and the governance part, one zone holds the platform parts, and a consuming domain holds consumers.`,
  'In products, give each data product its owner team and its port: the table, application programming interface (API) or topic it is read through. Link every product to the catalogue with over "registers", and link a product to each consumer that reads it with over set to its port. In consumers, give each consumer its owner team.',
  `A slide holds ${String(slide.domains)} domains, one each side of the catalogue, with consumers that read one side; size auto moves a larger mesh to the poster, which holds ${String(poster.domains)} domains, ${String(poster.parts)} parts and one consuming domain.`,
].join("\n\n")

export const dataMesh = defineBlock({
  name: "data-mesh",
  evidence: ["Data entities, how their records relate or how they are partitioned"],
  family: "architecture-diagrams",
  layout: "graph",
  purpose: "Show domains owning data products, read through ports and listed in one catalogue.",
  guidance,
  checkLines: true,
  checkInput,
  formOf,
  minimum: (input, _form, kit) =>
    formOf(input) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : { w: planOf(input, kit).plan.w },
  props: {
    size: choice(sizes, "auto"),
    title: text(retailTitle, titleMeaning),
    subtitle: text(retailSubtitle, subtitleMeaning),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      retailElements,
      { min: 0, max: 2 * poster.parts, deferMax: true },
      ["icon"],
    ),
    zones: items(["name", "icon"], retailZones, { min: 0, max: 2 * poster.zones, deferMax: true }, ["within"]),
    links: items(["from", "to", "over"], retailLinks, { min: 0, max: 2 * poster.parts, deferMax: true }, ["says"]),
    products: items(["name", "owner", "port"], retailProducts, { min: 0, max: 2 * poster.domains, deferMax: true }),
    consumers: items(["name", "owner"], retailConsumers, { min: 0, max: 2 * poster.consumers, deferMax: true }),
    focus: text(
      "",
      "the product whose reads to light, by name; empty lights every read through a port, none lights nothing",
    ),
  },
  variants: [],
  advice: "Split the mesh by domain over two slides.",
  build: (input, kit): LayoutFrame => {
    const { mesh, plan } = planOf(input, kit)
    const header = chartHeader({ title: input.title.trim(), subtitle: input.subtitle.trim() }, kit)
    const children = [header, drawing(mesh, plan, kit, input.focus, formOf(input) === "poster")]
    if (formOf(input) === "poster") {
      const w = kit.number("{sizing.zonePoster.w}")
      return {
        type: "frame",
        name: "Data mesh poster",
        props: {
          box: { ...rowBox(w, 0), h: "{sizing.zonePoster.h}" },
          sizing: { w: "fixed", h: "fixed", minW: w, minH: "{sizing.zonePoster.h}" },
          layout: { mode: "column", gap: "{space.200}", padding: flat, align: "center-center" },
        },
        children,
      }
    }
    return {
      type: "frame",
      name: "Data mesh",
      props: {
        box: { ...rowBox(0, 0), w: "{layout.region.body.w}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.150}", padding: flat, align: "top-center" },
      },
      children,
    }
  },
})
