import { BlockPropertyError, counts, filled, items, text } from "../../../block-props.js"
import { drawBlock, noPadding } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { linkKey } from "../../../families/labels/card-labels.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { type IconEntry, iconKey } from "../../../families/labels/icon-key.js"
import { stageLayout } from "../../../families/pipelines/stage-layout.js"
import type { ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

const parts = [
  {
    name: "Churn data v12",
    layer: "Data",
    lane: "Development",
    type: "Dataset",
    technology: "",
    does: "Frozen copy",
    icon: "azure/blob-storage",
  },
  {
    name: "Training job",
    layer: "Train and watch",
    lane: "Development",
    type: "Training",
    technology: "",
    does: "Builds model v8",
    icon: "azure/machine-learning",
  },
  {
    name: "Drift monitor",
    layer: "Train and watch",
    lane: "Production",
    type: "Monitor",
    technology: "",
    does: "Compares v12",
    icon: "azure/monitor",
  },
  {
    name: "Model registry",
    layer: "Release",
    lane: "Development",
    type: "Registry",
    technology: "",
    does: "churn-prod",
    icon: "azure/machine-learning",
  },
  {
    name: "Churn endpoint",
    layer: "Release",
    lane: "Production",
    type: "Endpoint",
    technology: "",
    does: "Serves v8",
    icon: "azure/machine-learning",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "Churn data v12", to: "Training job", says: "Churn data v12", over: "mount" },
  { from: "Training job", to: "Model registry", says: "Model v8 files", over: "upload" },
  { from: "Model registry", to: "Churn endpoint", says: "Model v8", over: "deployment" },
  { from: "Churn endpoint", to: "Drift monitor", says: "Live inputs", over: "logs" },
  { from: "Drift monitor", to: "Training job", says: "Drift > 0.2 alert", over: "Event Grid" },
] satisfies readonly ZoneLink[]

const runtime = ""

const iconWords: Readonly<Record<string, string>> = {
  "azure/blob-storage": "Azure Blob Storage",
  "azure/machine-learning": "Azure Machine Learning workspace",
  "azure/monitor": "Azure Monitor",
}

function iconEntries(elements: readonly ZonePart[]): readonly IconEntry[] {
  const icons = elements.map(({ icon }) => icon?.trim() ?? "")
  return [...new Set(icons)].flatMap((icon) =>
    iconWords[icon] === undefined ? [] : [{ icon, words: iconWords[icon] }],
  )
}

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
      refuse("elements", `name the version of ${part.name}, such as Churn data v12`)
  for (const part of elements.filter(registry))
    if (part.does.trim() === "")
      refuse("elements", `name where ${part.name} keeps the model in does, such as churn-prod workspace`)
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

function system(elements: readonly ZonePart[], flows: readonly ZoneLink[], width: number, kit: Kit) {
  lifecycle(elements, flows)
  return stageLayout(
    {
      parts: elements,
      links: flows,
      width,
      limits: {
        most: kit.number("{sizing.mlopsLifecycle.stages}"),
        across: kit.number("{sizing.mlopsLifecycle.partsPerStage}"),
      },
      cardStyle: () => ({ tone: "quiet" }),
      gutterLimit: kit.number("{sizing.mlopsLifecycle.gutter.max}"),
      cardFloor: kit.number("{sizing.mlopsLifecycle.card}"),
      turns: true,
      refuse,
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
    "Use for keeping a production model fresh. Give the parts types Dataset, Training, Registry, Endpoint and Monitor. Put each part in one of two lanes through elements.lane: development first (dataset, training, registry from left to right), then production (endpoint under the registry, monitor under the training). Name the dataset version in its name, the model version on the link into the registry, and where the registry keeps the model in its does. Link the registry down to the endpoint, the endpoint back to the monitor, and the monitor up to the training with the condition that triggers retraining in says, such as Drift > 0.2 alert. A link may join the card directly above or below in its stage. Use two words or more in says to name what moves, and over for how it travels. Name the platform once in runtime instead of on every card. Use up to three stages on a 4:3 slide and four on a wide slide. For a one-way build and release, use ci-cd-pipeline; for a loop of stages without system parts, use cycle. Write the finding the loop shows in title.",
  layout: "graph",
  fitWidth: true,
  minimum: { w: "{sizing.mlopsLifecycle.minimum.w}", h: "{sizing.mlopsLifecycle.minimum.h}" },
  props: {
    title: filled("Served model v8 retrains when drift passes 0.2"),
    runtime: text(runtime),
    elements: items(["name", "layer", "lane", "type", "technology", "does"], parts, { min: 5, max: limits.elements }, [
      "icon",
    ]),
    links: items(["from", "to", "says", "over"], links, { min: 5, max: limits.links }),
  },
  variants: [],
  advice: "Shorten a link label, or split the views by model family or retraining trigger.",
  build: ({ title, runtime: note, elements, links }, kit, _form, width) => {
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.mlopsLifecycle.minimum.w}"), width ?? body))
    const child = system(elements, links, w, kit)
    const aligned = {
      box: { x: 0, y: 0, w: child.props.box.w, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
    } satisfies Parameters<Kit["part"]>[2]
    const heading = kit.part("label", { name: "Finding", text: title, size: "heading", align: "center" }, aligned)
    const subtitle =
      note.trim() === ""
        ? []
        : [kit.part("label", { name: "Runtime", text: note, size: "small", align: "center" }, aligned)]
    const key = kit.part(
      "legend",
      {
        name: "Key",
        sampleSize: "diagram",
        entries: [
          { part: "swatch", props: { mark: "part" }, words: "Part" },
          { part: "swatch", props: { mark: "group" }, words: "Stage" },
          { part: "arrow", words: linkKey("Link: what moves,", "protocol in bold") },
        ],
      },
      aligned,
    )
    const icons = iconEntries(elements)
    const iconRow =
      icons.length === 0
        ? []
        : [
            drawBlock({
              type: "frame" as const,
              name: "Icon key",
              props: {
                ...aligned,
                layout: {
                  mode: "row" as const,
                  gap: kit.number("{part.legend.gap}"),
                  padding: noPadding,
                  align: "center-left" as const,
                },
              },
              children: iconKey(kit, icons, kit.number("{part.legend.near}")),
            }),
          ]
    const keys =
      iconRow.length === 0
        ? [key]
        : [
            drawBlock({
              type: "frame" as const,
              name: "Keys",
              props: {
                ...aligned,
                layout: {
                  mode: "column" as const,
                  gap: kit.number("{part.legend.columnGap}"),
                  padding: noPadding,
                  align: "top-left" as const,
                },
              },
              children: [key, ...iconRow],
            }),
          ]
    return {
      type: "frame",
      name: "MLOps lifecycle",
      props: {
        box: { x: 0, y: 0, w, h: kit.number("{layout.region.body.h}"), rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{space.100}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
      },
      children: [heading, ...subtitle, child, ...keys],
    }
  },
})
