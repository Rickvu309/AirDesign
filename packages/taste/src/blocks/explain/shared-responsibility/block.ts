import { counts, filled, keysOf, names, text, type Point, type Property } from "../../../block-props.js"
import type { Child, LayoutFrame } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { azureLayers, azureModels, azureProvider, azureSubtitle, azureTitle, type Layer, type Owner } from "./sample.js"
import {
  type Box,
  boxOf,
  cellsFrame,
  distinct,
  end,
  isRecord,
  roomOf,
  isWords,
  placed,
  refuser,
  spans,
} from "../../../families/services/axis-cells.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { fixedFacts } from "../../../fixed-facts.js"
import { rowBox } from "../../../families/services/service-row.js"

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
        `give ${String(layer.name)} one owner for each of the ${String(models)} models: customer, shared or provider`,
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
  if (list.length < 2) refuse("layers", "give at least two layers")
  if (list.length > most.layers)
    refuse("layers", `a slide holds ${String(most.layers)} layers: split the stack at a layer boundary`)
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
const ownerFill = { customer: "empty", shared: "sequential 2", provider: "sequential 4" } as const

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
    if (Math.round(h / line) > most.lines) refuse("layers", `shorten ${name.trim()} to fit two lines`)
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
      placed(kit, "line", { ...props, emphasis: "emphasised" }, box)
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

function drawing(
  list: readonly Layer[],
  models: readonly string[],
  provider: string,
  room: number,
  kit: Kit,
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
        "node",
        { name: `Layer: ${layerKeys[row]!}`, text: layer.name.trim(), tone: "quiet", size: "small", inset: "compact" },
        boxOf(plan.columns[0]!, plan.rows[row]!),
      ),
      ...models.map((_, at) =>
        placed(
          kit,
          "heat-cell",
          {
            name: `Owner: ${layerKeys[row]!} in ${modelKeys[at]!}`,
            value: ownerWords(layer.owners[at]!, provider.trim()),
            fill: ownerFill[layer.owners[at]!],
          },
          boxOf(plan.columns[at + 1]!, plan.rows[row]!),
        ),
      ),
    ]),
    ...boundary(list, plan, kit),
    placed(kit, "legend", keyProps(provider), boxOf(plan.columns[0]!, top)),
  ]
  return cellsFrame("Responsibility stacks", plan.w, plan.h, children)
}

function keyProps(provider: string) {
  return {
    name: "Key",
    entries: [
      {
        part: "line",
        words: `Below the line: ${provider.trim()} only`,
        props: {
          emphasis: "emphasised",
          points: [
            [0, fixedFacts.half],
            [1, fixedFacts.half],
          ],
        },
      },
    ],
    sampleSize: "diagram",
  }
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
    models: names(azureModels, { min: 2, max: most.models }, "service models from left to right"),
    layers,
  },
  variants: [],
  advice: "Split the stack at a layer boundary over two slides.",
  fitWidth: true,
  build: ({ title, subtitle, provider, models, layers: list }, kit, _form, width): LayoutFrame => {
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
        drawing(list, models, provider, w, kit),
      ],
    }
  },
})
