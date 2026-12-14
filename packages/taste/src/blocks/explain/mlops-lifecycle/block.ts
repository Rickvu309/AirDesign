import { BlockPropertyError, counts, filled, items, text, quote, names } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { stageLayout, stageSlide, pathLights, stageFills } from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const parts = [
  {
    name: "Churn data v12",
    layer: "Data",
    lane: "Development",
    type: "Dataset",
    technology: "Azure Blob Storage",
    does: "Frozen copy",
    icon: "lucide/database",
  },
  {
    name: "Training job",
    layer: "Train and watch",
    lane: "Development",
    type: "Training",
    technology: "",
    does: "Builds model v8",
    icon: "lucide/brain-circuit",
  },
  {
    name: "Drift monitor",
    layer: "Train and watch",
    lane: "Production",
    type: "Monitor",
    technology: "Azure Monitor",
    does: "Compares live inputs with v12",
    icon: "lucide/activity",
  },
  {
    name: "Model registry",
    layer: "Release",
    lane: "Development",
    type: "Registry",
    technology: "",
    does: "churn-prod",
    icon: "lucide/package-check",
  },
  {
    name: "Churn endpoint",
    layer: "Release",
    lane: "Production",
    type: "Endpoint",
    technology: "",
    does: "Serves v8",
    icon: "lucide/server",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "Churn data v12", to: "Training job", says: "Read data v12", over: "mount" },
  { from: "Training job", to: "Model registry", says: "Upload v8 files", over: "MLflow" },
  { from: "Model registry", to: "Churn endpoint", says: "Deploy v8", over: "managed endpoint" },
  { from: "Churn endpoint", to: "Drift monitor", says: "Send live inputs", over: "logs" },
  { from: "Drift monitor", to: "Training job", says: "Drift > 0.2 alert", over: "Event Grid" },
] satisfies readonly ZoneLink[]

const runtime = "Runs in one Azure Machine Learning workspace"

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `mlops-lifecycle: ${note}`)
}

const limits = counts({ stages: 4, across: 2, elements: 8, links: 12 })
const role = (pattern: RegExp) => (part: ZonePart) => pattern.test(part.type.trim())
const dataset = role(/^dataset$/i)
const training = role(/^training$/i)
const registry = role(/^registry$/i)
const endpoint = role(/^endpoint$/i)
const monitor = role(/^monitor$/i)
const version = /\bv\d+/i

function lifecycle(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  if (![dataset, registry, endpoint].every((is) => elements.some(is)))
    refuse(
      "elements",
      "give the parts types Dataset, Training, Registry, Endpoint and Monitor. For a loop of stages without system parts, use cycle",
    )
  if (!elements.some(training)) refuse("elements", "add the Training part that retraining returns to")
  for (const part of elements.filter(dataset))
    if (!version.test(`${part.name} ${part.does}`))
      refuse("elements", `name the version of ${quote(part.name)}, such as Churn data v12`)
  for (const part of elements.filter(registry))
    if (part.does.trim() === "")
      refuse("elements", `name where ${quote(part.name)} keeps the model in does, such as churn-prod workspace`)
  const lanes = [...new Set(elements.map(({ lane = "" }) => lane.trim()))]
  if (lanes.length !== 2 || lanes.includes(""))
    refuse("elements", "put every part in one of two lanes: development first, then production")
  const kind = new Map(elements.map((part) => [part.name.trim(), part]))
  const is = (name: string, check: (part: ZonePart) => boolean) => {
    const part = kind.get(name.trim())
    return part !== undefined && check(part)
  }
  if (!flows.some(({ from, to, says = "" }) => is(to, registry) && is(from, training) && version.test(says)))
    refuse("links", "link the Training part to the Registry with the model version in says, such as Model v8 files")
  const retrain = flows.filter(({ from, to }) => is(from, monitor) && is(to, training))
  if (retrain.length === 0)
    refuse(
      "links",
      "link the Monitor back to the Training part with the signal that triggers retraining. For a one-way build and release, use ci-cd-pipeline",
    )
  for (const { from, says = "" } of retrain)
    if (!/\d/.test(says)) refuse("links", `name the condition ${from} watches in says, such as Drift > 0.2 alert`)
}

function system(
  elements: readonly ZonePart[],
  flows: readonly ZoneLink[],
  width: number,
  kit: Kit,
  below = "",
  path?: readonly string[],
  title = "",
) {
  lifecycle(elements, flows)
  return stageLayout(
    {
      title,
      parts: elements,
      links: flows,
      width,
      limits: {
        most: kit.number("{sizing.mlopsLifecycle.stages}"),
        across: kit.number("{sizing.mlopsLifecycle.partsPerStage}"),
      },
      cardStyle: () => ({ tone: "quiet" }),
      lights: pathLights(path, elements, ({ from, to }) => {
        const typeOf = (name: string) => elements.find((part) => part.name.trim() === name.trim())?.type.trim() ?? ""
        return /^monitor$/i.test(typeOf(from)) || /^monitor$/i.test(typeOf(to))
      }),
      gutterLimit: kit.number("{sizing.mlopsLifecycle.gutter.max}"),
      cardFloor: kit.number("{sizing.mlopsLifecycle.card}"),
      turns: true,
      refuse,
      height:
        kit.number("{layout.region.body.h}") -
        Math.ceil(kit.labelSize(title || "Ag", "heading", width).h) -
        kit.number("{space.200}") -
        (below.trim() === "" ? 0 : Math.ceil(kit.labelSize(below, "caption", width).h) + kit.number("{space.200}")),
    },
    kit,
  ).child
}

export const mlopsLifecycle = defineBlock({
  name: "mlops-lifecycle",
  evidence: ["A model's versions from training data to serving and retraining"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Follow a versioned dataset and model through training, registry and serving to retraining.",
  guidance:
    "Use for keeping a production model fresh. Give the parts types Dataset, Training, Registry, Endpoint and Monitor. Put each part in one of two lanes through elements.lane: development first (dataset, training, registry from left to right), then production (endpoint under the registry, monitor under the training). Name the dataset version in its name, the model version on the link into the registry, and where the registry keeps the model in its does. Link the registry down to the endpoint, the endpoint back to the monitor, and the monitor up to the training with the condition that triggers retraining in says, such as Drift > 0.2 alert. A link may join the card directly above or below in its stage. Use two words or more in says to name what moves, and over for how it travels. Name the platform once in runtime instead of on every card. Use up to three stages on a 4:3 slide and four on a wide slide. For a one-way build and release, use ci-cd-pipeline; for a loop of stages without system parts, use cycle. Write the finding the loop shows in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the links into and out of the monitor.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) => stageFills(kit, props.elements, props.links, props),
  fitWidth: true,
  minimum: { w: "{sizing.mlopsLifecycle.minimum.w}", h: "{sizing.mlopsLifecycle.minimum.h}" },
  props: {
    title: filled("Served model v8 retrains when drift passes 0.2"),
    path: names(["Churn endpoint", "Drift monitor", "Training job"], { min: 0, max: 6 }),
    runtime: text(runtime),
    elements: items(["name", "layer", "lane", "type", "technology", "does"], parts, { min: 5, max: limits.elements }, [
      "icon",
    ]),
    links: items(["from", "to", "says", "over"], links, { min: 5, max: limits.links }),
  },
  variants: [],
  advice: "Shorten a link label, or split the views by model family or retraining trigger.",
  build: ({ title, path, runtime: note, elements, links }, kit, _form, width) => {
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.mlopsLifecycle.minimum.w}"), width ?? body))
    const child = system(elements, links, w, kit, note, path, title)
    const aligned = {
      box: { x: 0, y: 0, w: child.props.box.w, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
    } satisfies Parameters<Kit["part"]>[2]
    const subtitle =
      note.trim() === ""
        ? []
        : [kit.part("label", { name: "Runtime", text: note, size: "caption", emphasis: "muted" }, aligned)]
    return stageSlide(kit, { name: "MLOps lifecycle", title, child, w, below: subtitle })
  },
})
