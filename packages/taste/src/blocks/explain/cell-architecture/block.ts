import { pastMost, BlockPropertyError, choice, counts, items, text, names } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { type Cell, cellParts, type Role, type Router } from "./cell-parts.js"
import { defineBlock } from "../../../families/kit/index.js"
import { bodyFrame } from "../../../families/services/index.js"
import { zonePosterPage } from "../../../families/zones/index.js"
import { zoneLayout, zoneFills } from "../../../families/zones/index.js"

const slide = counts({ router: 2, roles: 3, cells: 2, parts: 8 })
const poster = counts({ router: 3, roles: 4, cells: 3, parts: 15 })
const sizes = ["auto", "slide", "poster"] as const

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `cell-architecture: ${note}`)
}

const split = (field: string, note: string): never =>
  refuse(field, `${note}. To fit it, split it into two diagrams, one per section of the key space`)

const role = (name: string, type: string, technology: string, does: string, over: string, icon: string): Role => ({
  name,
  type,
  technology,
  does,
  over,
  icon,
})

const router: readonly Router[] = [
  {
    name: "Route 53",
    type: "Cell router",
    technology: "",
    does: "Routes by customer name",
    icon: "aws/route-53",
  },
]

const roles: readonly Role[] = [
  role("Orders API", "Service", "AWS Fargate", "Takes orders", "HTTPS", "aws/fargate"),
  role("Orders table", "Database", "Amazon Aurora", "Stores orders", "SQL", "aws/aurora"),
]

const cells: readonly Cell[] = [
  { name: "Cell 1", keys: "Names A–M" },
  { name: "Cell 2", keys: "Names N–Z" },
]

type Input = {
  readonly size: (typeof sizes)[number]
  readonly router: readonly Router[]
  readonly roles: readonly Role[]
  readonly cells: readonly Cell[]
}

const fits = ({ router, roles, cells }: Input, limits: typeof slide | typeof poster) =>
  router.length <= limits.router &&
  roles.length <= limits.roles &&
  cells.length <= limits.cells &&
  router.length + roles.length * cells.length <= limits.parts

function formOf(input: Input) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fits(input, slide) ? "poster" : undefined
}

const sampleRoute: readonly string[] = ["Route 53", "Orders API in Cell 1", "Orders table in Cell 1"]

export const cellArchitecture = defineBlock({
  name: "cell-architecture",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show a router sending keys to identical cells, and one failed cell.",
  guidance: [
    "Use `high-availability` for mirrored zones with no router or blast radius.",
    `List the shared routing parts in \`router\`; the last one sends each key to a cell, so say the partition key in its \`does\`, such as Routes by customer name. List the roles every cell runs in \`roles\`, in calling order, with how traffic reaches each in \`over\`. Give each cell its keys, such as Names A–M. Name the failed cell in \`failed\` and say in \`failure\` what failed and whom it reaches, such as database down: 50% of orders. That cell's parts are shaded. A slide takes ${String(slide.cells)} cells of ${String(slide.roles)} roles, ${String(slide.parts)} parts in all. Size auto moves more to the poster: up to ${String(poster.cells)} cells of ${String(poster.roles)} roles and ${String(poster.router)} routing parts. Name the parts of a route to light in \`path\`, in calling order, such as Route 53, Orders API in Cell 1 and Orders table in Cell 1; by default the longest route through a healthy cell is lit, and an empty path lights nothing.`,
  ].join("\n\n"),
  layout: "graph",
  fill: (props, kit) => (formOf(props) === "poster" ? [] : zoneFills(kit, props)),
  formOf,
  minimum: { w: "{sizing.cellArchitecture.minimum.w}", h: "{sizing.cellArchitecture.minimum.h}" },
  props: {
    path: names(sampleRoute, { min: 0, max: 8, deferMax: true }),
    size: choice(sizes, "auto"),
    title: text("Cell 2's database failure stops half the orders", titleMeaning),
    router: items(["name", "type", "technology", "does"], router, { min: 1, max: poster.router, deferMax: true }, [
      "icon",
      "over",
    ]),
    roles: items(["name", "type", "technology", "does", "over"], roles, { min: 1, max: poster.roles, deferMax: true }, [
      "icon",
    ]),
    cells: items(["name", "keys"], cells, { min: 2, max: poster.cells, deferMax: true }),
    failed: text("Cell 2"),
    failure: text("database down: 50% of orders"),
  },
  variants: [],
  advice: "Use shorter names, fewer roles, or split the key space across two diagrams.",
  build: (input, kit) => {
    const { title, router, roles, cells, failed, failure } = input
    const onPoster = formOf(input) === "poster"
    const most = onPoster ? poster : slide
    const told = onPoster
      ? { reads: "a poster", fix: "Split the key space over two diagrams." }
      : { reads: "a slide", fix: "Use size auto or poster for a larger system." }
    pastMost("router", router.length, most.router, { things: "routing parts", ...told })
    pastMost("roles", roles.length, most.roles, { things: "roles", ...told })
    pastMost("cells", cells.length, most.cells, { things: "cells", ...told })
    pastMost("cells", router.length + roles.length * cells.length, most.parts, { things: "parts", ...told })
    const drawn = cellParts({ router, roles, cells, failed, failure }, onPoster ? split : refuse, onPoster)
    const lay = (page: Kit, form: "slide" | "poster") =>
      zoneLayout(
        {
          ...(form === "poster" ? {} : { fields: true, route: { given: input.path, sample: sampleRoute } }),
          parts: drawn.parts,
          zones: drawn.zones,
          links: drawn.links,
          limits: { most: roles.length + 1, across: Math.max(router.length, cells.length), advised: true },
          growth: form === "poster" ? 1 : kit.number("{sizing.cellArchitecture.growth}"),
          neighboursOnly: form === "slide",
          ...(form === "poster"
            ? { form, shaded: drawn.failed, poster: { working: true, sheet: true } }
            : { routing: "lanes" as const, offline: drawn.failed }),
          refuse: form === "poster" ? split : refuse,
        },
        page,
      ).child
    if (onPoster)
      return zonePosterPage(kit, "Cell poster", [{ text: title, size: "heading" }], [], split, (page) =>
        lay(page, "poster"),
      )
    return bodyFrame("Cell architecture", [
      ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
      lay(kit, "slide"),
    ])
  },
})
