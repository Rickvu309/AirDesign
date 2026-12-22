import {
  pastMost,
  counts,
  filled,
  keysOf,
  names,
  text,
  type Point,
  type Property,
  quote,
  advise,
} from "../../../tree/index.js"
import type { Child, LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { azureLayers, azureModels, azureProvider, azureSubtitle, azureTitle, type Layer, type Owner } from "./sample.js"
import {
  type Box,
  boxOf,
  cellsFrame,
  distinct,
  end,
  gridCell,
  isRecord,
  roomOf,
  isWords,
  placed,
  refuser,
  spans,
} from "../../../families/services/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { rowBox } from "../../../families/services/index.js"

const most = counts({ layers: 8, models: 4, lines: 2 })
const owners: readonly Owner[] = ["customer", "shared", "provider"]
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const refuse = refuser("shared-responsibility")

const isLayer = (value: unknown): value is Layer =>
  isRecord(value) &&
  isWords(value.name) &&
  Array.isArray(value.owners) &&
  value.owners.every((owner: unknown) => owners.some((each) => each === owner)) &&
  Object.keys(value).every((field) => ["name", "owners"].includes(field))

const layers: Property<readonly Layer[]> = {
  type: `up to ${String(most.layers)} layers from the top of the stack down, each { name, owners: [customer, shared or provider for each model, in model order] }`,
  default: azureLayers,
  accepts: (value): value is readonly Layer[] => Array.isArray(value) && value.every(isLayer),
}

const featureMatrix = "a ticked grid: use feature-matrix"
const ownersTable = "a plain owners list: use owners-table"
const tenancy = "tenants sharing resources: use tenancy-model"

function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (["tenants", "tenancy", "pools", "silos"].some((field) => Object.hasOwn(raw, field))) refuse("layers", tenancy)
  if (["features", "options", "ticks", "rows", "columns"].some((field) => Object.hasOwn(raw, field)))
    refuse("layers", featureMatrix)
  if (["owners", "duties", "people", "tasks"].some((field) => Object.hasOwn(raw, field))) refuse("layers", ownersTable)
  if (!Array.isArray(raw.layers)) return
  const models = Array.isArray(raw.models) ? raw.models.length : azureModels.length
  for (const layer of raw.layers) {
    if (isWords(layer)) refuse("layers", `give ${layer} an owner in every model, or use owners-table for a plain list`)
    if (!isRecord(layer)) continue
    const given = layer.owners
    if (Array.isArray(given) && given.some((owner) => typeof owner === "boolean")) refuse("layers", featureMatrix)
    if (!Array.isArray(given) || given.length !== models)
      refuse(
        "layers",
        `give ${quote(String(layer.name))} one owner for each of the ${String(models)} models: customer, shared or provider`,
      )
  }
}

function boundaryAt(list: readonly Layer[], model: number) {
  let last = -1
  list.forEach(({ owners: given }, at) => {
    if (given[model] !== "provider") last = at
  })
  return last
}

function checked(list: readonly Layer[], models: readonly string[], provider: string) {
  if (provider.trim() === "") refuse("provider", "name the provider whose duties these are")
  if (list.length < 2) refuse("layers", "give at least two layers, since the boundary runs between them")
  if (models.length < 2)
    advise("models", "block-count", "one service model shows no shift in duties. Compare it with another.")
  pastMost("layers", list.length, most.layers, {
    things: "layers",
    reads: "a slide",
    fix: "Split the stack at a layer boundary.",
  })
  pastMost("models", models.length, most.models, {
    things: "service models",
    reads: "a slide",
    fix: "Keep the models the point compares.",
  })
  distinct(
    list.map(({ name }) => name),
    "layer",
    (note) => refuse("layers", note),
  )
  distinct(models, "model", (note) => refuse("models", note))
  const short = list.find(({ owners: given }) => given.length !== models.length)
  if (short !== undefined)
    refuse(
      "layers",
      `give ${short.name} one owner for each of the ${String(models.length)} models: customer, shared or provider`,
    )
  models.forEach((model, at) => {
    const cut = boundaryAt(list, at)
    const stray = list.findIndex(({ owners: given }, row) => row < cut && given[at] === "provider")
    if (stray !== -1)
      refuse(
        "layers",
        `in ${model}, ${list[stray]!.name} is the provider's but sits above customer layers: list layers from the data at the top to the physical layers at the bottom`,
      )
  })
}

const ownerWords = (owner: Owner, provider: string) =>
  owner === "provider" ? provider : owner === "customer" ? "Customer" : "Shared"
const ownerLook = { customer: "bare", shared: "plain", provider: "quiet" } as const

type Plan = {
  readonly columns: ReturnType<typeof spans>
  readonly rows: ReturnType<typeof spans>
  readonly head: number
  readonly w: number
  readonly h: number
}

function planOf(list: readonly Layer[], models: readonly string[], room: number, kit: Kit): Plan {
  const gapX = kit.number("{sizing.sharedResponsibility.gap.x}")
  const gapY = kit.number("{sizing.sharedResponsibility.gap.y}")
  const inset = kit.number("{sizing.sharedResponsibility.pad}")
  const nameW = kit.number("{sizing.sharedResponsibility.layer}")
  const modelW = Math.min(
    kit.number("{sizing.sharedResponsibility.model.most}"),
    Math.floor((room - nameW - models.length * gapX) / models.length),
  )
  const line = kit.labelSize("Ag", "body2").h
  const heights = list.map(({ name }) => {
    const { h } = kit.labelSize(`**${name.trim()}**`, "body2", nameW - 2 * inset)
    const lines = Math.round(h / line)
    if (lines > most.lines)
      advise(
        "layers",
        "block-words",
        `${quote(name.trim())} takes ${String(lines)} lines, and a layer reads best in ${String(most.lines)}. Shorten it.`,
      )
    return Math.max(kit.number("{sizing.sharedResponsibility.row}"), Math.ceil(h + 2 * inset))
  })
  const head = Math.ceil(kit.labelSize("**Ag**", "body").h + 2 * kit.number("{space.050}"))
  const wide = models.find((model) => kit.labelSize(`**${model.trim()}**`, "body").w > modelW)
  if (wide !== undefined) refuse("models", `shorten ${wide.trim()} to fit its column on one line`)
  const columns = spans([nameW, ...models.map(() => modelW)], gapX)
  const rows = spans(heights, gapY, head + gapY)
  return { columns, rows, head, w: end(columns), h: end(rows) }
}

function boundary(list: readonly Layer[], plan: Plan, kit: Kit): readonly Child[] {
  const gapX = kit.number("{sizing.sharedResponsibility.gap.x}")
  const gapY = kit.number("{sizing.sharedResponsibility.gap.y}")
  const weight = kit.number("{stroke.heavy}")
  const models = plan.columns.slice(1)
  const yOf = (model: number) => {
    const cut = boundaryAt(list, model)
    return cut === -1 ? plan.rows[0]!.at - gapY / 2 : plan.rows[cut]!.at + plan.rows[cut]!.size + gapY / 2
  }
  const across: Point[] = [
    [0, fixedFacts.half],
    [1, fixedFacts.half],
  ]
  const down: Point[] = [
    [fixedFacts.half, 0],
    [fixedFacts.half, 1],
  ]
  return models.flatMap((column, at) => {
    const y = yOf(at)
    const x = column.at + column.size + gapX / 2
    const step = (props: { readonly name: string; readonly points: readonly Point[] }, box: Box) =>
      placed(kit, "line", { ...props, emphasis: "muted", on: "comparison" }, box)
    const left = at === 0 ? column.at : column.at - gapX / 2
    const right = at === models.length - 1 ? column.at + column.size : x
    const flat = step(
      { name: `Boundary: ${String(at + 1)}`, points: across },
      { x: left, y: y - weight / 2, w: right - left, h: weight },
    )
    if (at === models.length - 1 || yOf(at + 1) === y) return [flat]
    const next = yOf(at + 1)
    return [
      flat,
      step(
        { name: `Boundary step: ${String(at + 1)}`, points: down },
        { x: x - weight / 2, y: Math.min(y, next) - weight / 2, w: weight, h: Math.abs(next - y) + weight },
      ),
    ]
  })
}

const inset = (box: Box, kit: Kit): Box => {
  const pad = kit.number("{space.300}")
  return { ...box, x: box.x + pad, w: box.w - pad }
}

function kept(list: readonly Layer[], plan: Plan, kit: Kit, focus: string, provider: string): readonly Child[] {
  const named = focus.trim().toLowerCase()
  if (named === "none") return []
  const owner = (named === "" ? "customer" : named) as Owner
  if (!owners.includes(owner))
    refuse("focus", "light the rows one owner keeps in every model: customer, shared, provider or none")
  const every = list.map(({ owners: given }) => given.every((each) => each === owner))
  const from = every.indexOf(true)
  if (from === -1) return []
  const count = every.indexOf(false, from)
  const rows = (count === -1 ? list.length : count) - from
  const gapY = kit.number("{sizing.sharedResponsibility.gap.y}")
  const first = plan.rows[from]!
  const last = plan.rows[from + rows - 1]!
  const weight = kit.number("{stroke.regular}")
  const top = first.at - gapY / 2 - weight / 2
  const bottom = last.at + last.size + gapY / 2 - weight / 2
  const edge = (name: string, points: readonly Point[], box: Box) =>
    placed(kit, "line", { name, points, emphasis: "emphasised" }, box)
  const across: Point[] = [
    [0, fixedFacts.half],
    [1, fixedFacts.half],
  ]
  const down: Point[] = [
    [fixedFacts.half, 0],
    [fixedFacts.half, 1],
  ]
  return [
    edge("Customer range top", across, { x: 0, y: top, w: plan.w, h: weight }),
    edge("Customer range bottom", across, { x: 0, y: bottom, w: plan.w, h: weight }),
    edge("Customer range left", down, { x: 0, y: top, w: weight, h: bottom - top + weight }),
    edge("Customer range right", down, { x: plan.w - weight, y: top, w: weight, h: bottom - top + weight }),
    placed(
      kit,
      "label",
      {
        name: "Customer range label",
        text: `${ownerWords(owner, provider)} in every model`,
        size: "small",
        emphasis: "emphasised",
        alignV: "center",
      },
      boxOf(plan.columns[0]!, { at: 0, size: plan.head }),
    ),
  ]
}

function drawing(
  list: readonly Layer[],
  models: readonly string[],
  provider: string,
  room: number,
  kit: Kit,
  focus: string,
): LayoutFrame {
  checked(list, models, provider)
  const plan = planOf(list, models, room, kit)
  const layerKeys = keysOf(list.map(({ name }) => name))
  const modelKeys = keysOf(models)
  const top = { at: 0, size: plan.head }
  const children: Child[] = [
    ...models.map((model, at) =>
      placed(
        kit,
        "header",
        { name: `Model: ${modelKeys[at]!}`, text: model.trim(), size: "small", align: "center" },
        boxOf(plan.columns[at + 1]!, top),
      ),
    ),
    ...list.flatMap((layer, row) => [
      placed(
        kit,
        "label",
        { name: `Layer: ${layerKeys[row]!}`, text: layer.name.trim(), size: "subheading", alignV: "center" },
        inset(boxOf(plan.columns[0]!, plan.rows[row]!), kit),
      ),
      ...models.map((_, at) =>
        gridCell(
          `Owner: ${layerKeys[row]!} in ${modelKeys[at]!}`,
          layer.owners[at] === "customer"
            ? ownerWords(layer.owners[at]!, provider.trim())
            : `**${ownerWords(layer.owners[at]!, provider.trim())}**`,
          boxOf(plan.columns[at + 1]!, plan.rows[row]!),
          ownerLook[layer.owners[at]!],
          { style: "body2" },
        ),
      ),
    ]),
    ...boundary(list, plan, kit),
    ...kept(list, plan, kit, focus, provider.trim()),
  ]
  return cellsFrame("Responsibility stacks", plan.w, plan.h, children)
}

const guidance = [
  "Use `feature-matrix` for a ticked grid, `owners-table` for a plain list of owners and `tenancy-model` for tenants sharing resources.",
  `Name the provider, then list two to ${String(most.models)} service models as columns, such as On-premises, IaaS, PaaS and SaaS, written out in the subtitle. List up to ${String(most.layers)} layers from the data at the top to the physical layers at the bottom, each with one owner per model in model order: customer, shared or provider. The boundary line steps under the lowest layer the customer still shares in each model, so a provider layer never sits above a customer one.`,
  "Merge layers with the same owners in every model, such as the physical hosts, network and datacenter, to stay inside the slide.",
].join("\n\n")

export const sharedResponsibility = defineBlock({
  name: "shared-responsibility",
  evidence: ["Reporting lines, owners or handoffs"],
  family: "architecture-diagrams",
  layout: "grid",
  purpose: "Show provider, customer or shared duties in each cloud service model.",
  guidance,
  checkLines: true,
  checkInput,
  minimum: { w: "{sizing.sharedResponsibility.minimum.w}" },
  props: {
    title: text(azureTitle, titleMeaning),
    subtitle: text(azureSubtitle, subtitleMeaning),
    provider: filled(azureProvider, "the provider's short name, written in its cells and the key"),
    models: names(
      azureModels,
      { min: 2, max: most.models, deferMax: true, least: 1 },
      "service models from left to right",
    ),
    layers,
    focus: text(
      "",
      "the owner whose rows to outline where it keeps them in every model: customer, shared or provider; empty outlines the customer's, none outlines nothing",
    ),
  },
  variants: [],
  advice: "Split the stack at a layer boundary over two slides.",
  fitWidth: true,
  build: ({ title, subtitle, provider, models, layers: list, focus }, kit, _form, width): LayoutFrame => {
    const w = roomOf(kit, width, "{sizing.sharedResponsibility.minimum.w}")
    return {
      type: "frame",
      name: "Shared responsibility",
      props: {
        box: rowBox(w, 0),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.200}", padding: flat, align: "top-center" },
      },
      children: [
        chartHeader({ title: title.trim(), subtitle: subtitle.trim() }, kit),
        drawing(list, models, provider, w, kit, focus),
      ],
    }
  },
})
