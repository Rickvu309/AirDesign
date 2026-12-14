import { BlockPropertyError, choice, counts, filled, items, text, quote, names } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { joinLastWords } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { stageLayout, stageSlide, pathLights, stageFills } from "../../../families/pipelines/index.js"
import { stagePosterPage } from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"
import { type LayoutFrame, noPadding } from "../../../tree/index.js"
import { place } from "../../../families/zones/index.js"
import type { Rect } from "../../../families/zones/index.js"

const parts = [
  {
    name: "Vibration sensors",
    layer: "Devices",
    type: "Device group",
    technology: "",
    does: "On 12 pumps",
    icon: "lucide/activity",
  },
  {
    name: "Temperature sensors",
    layer: "Devices",
    type: "Device group",
    technology: "",
    does: "On 8 motors",
    icon: "lucide/thermometer",
  },
  {
    name: "Line 3 gateway",
    layer: "Plant edge",
    type: "Gateway",
    technology: "",
    does: "Buffers readings",
    icon: "lucide/router",
  },
  {
    name: "AWS IoT Core",
    layer: "AWS Cloud",
    type: "Ingestion",
    technology: "",
    does: "Routes to Timestream",
    icon: "lucide/cloud-upload",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "Vibration sensors", to: "Line 3 gateway", says: "Vibration readings", over: "Modbus" },
  { from: "Temperature sensors", to: "Line 3 gateway", says: "Temperature readings", over: "Modbus" },
  { from: "Line 3 gateway", to: "AWS IoT Core", says: "Reading batches", over: "MQTT" },
] satisfies readonly ZoneLink[]

const uplink = "Uplink: MQTT (a lightweight publish-and-subscribe protocol)"

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `iot-edge: ${note}`)
}

const slide = counts({ stages: 4, across: 3, elements: 10, links: 12 })
const poster = counts({ stages: 4, across: 3, elements: 12, links: 24, zones: 4 })
const sizes = ["auto", "slide", "poster"] as const
type Counts = {
  readonly size: (typeof sizes)[number]
  readonly elements: readonly ZonePart[]
  readonly links: readonly unknown[]
}

function fits({ elements, links }: Counts, limits: typeof slide | typeof poster) {
  const stages = elements.map(({ layer }) => layer.trim())
  return (
    elements.length <= limits.elements &&
    links.length <= limits.links &&
    new Set(stages).size <= limits.stages &&
    stages.every((stage) => stages.filter((name) => name === stage).length <= limits.across)
  )
}

function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fits(input, slide) ? "poster" : undefined
}

const split = (field: string, note: string): never =>
  refuse(
    field,
    `${note}. Split it by site, gateway or device group, and repeat the cloud ingestion endpoint in each view`,
  )

const role = (pattern: RegExp) => (part: ZonePart) => pattern.test(part.type.trim())
const device = role(/^device group$/i)
const gateway = role(/^gateway$/i)
const ingestion = role(/^ingestion$/i)

function fleet(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const gateways = elements.filter(gateway)
  if (gateways.length === 0)
    refuse(
      "elements",
      "add the edge gateway with type Gateway. For a device-to-cloud chain with no gateway, use streaming-pipeline; for on-premises to cloud circuits, use hybrid-connectivity",
    )
  const kind = new Map(elements.map((part) => [part.name.trim(), part]))
  const is = (name: string, check: (part: ZonePart) => boolean) => {
    const part = kind.get(name.trim())
    return part !== undefined && check(part)
  }
  const feeding = new Set(flows.filter(({ from, to }) => is(from, device) && is(to, gateway)).map(({ from }) => from))
  if (feeding.size < 2)
    refuse("links", "link at least two parts with type Device group to the gateway, with the device protocol in over")
  for (const part of gateways)
    if (part.does.trim() === "")
      refuse("elements", `name what ${quote(part.name)} buffers in does, such as Buffers 24 hours of readings`)
  if (!flows.some(({ from, to }) => is(from, gateway) && is(to, ingestion)))
    refuse("links", "link the gateway to the cloud part with type Ingestion, with the uplink in over")
}

const named = (elements: readonly ZonePart[], name: string) => elements.find((part) => part.name.trim() === name.trim())

const cardStyle = (part: ZonePart) =>
  gateway(part) ? ({ tone: "light", emphasis: "emphasised" } as const) : ({ tone: "quiet" } as const)

function cloudOf(elements: readonly ZonePart[]) {
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  const entry = elements.find(ingestion)
  if (entry === undefined) return undefined
  const stages = layers.slice(layers.indexOf(entry.layer.trim()))
  return stages.length === 1 ? { name: stages[0]!, stages } : undefined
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
  fleet(elements, flows)
  return stageLayout(
    {
      title,
      parts: elements,
      links: flows,
      width,
      limits: {
        most: kit.number("{sizing.iotEdge.stages}"),
        across: kit.number("{sizing.iotEdge.partsPerStage}"),
      },
      cardStyle,
      ...(cloudOf(elements) === undefined ? {} : { field: cloudOf(elements)! }),
      lights: pathLights(path, elements, ({ from, to }) => {
        const [source, target] = [named(elements, from), named(elements, to)]
        return source !== undefined && target !== undefined && gateway(source) && ingestion(target)
      }),
      gutterLimit: kit.number("{sizing.iotEdge.gutter.max}"),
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

function posterOf(title: string, elements: readonly ZonePart[], links: readonly ZoneLink[], kit: Kit) {
  fleet(elements, links)
  if (!fits({ size: "poster", elements, links }, poster))
    split(
      "size",
      `the poster fits up to ${String(poster.stages)} stages, ${String(poster.across)} parts in a stage and ${String(poster.elements)} parts`,
    )
  const zones =
    new Set(elements.map(({ layer }) => layer.trim())).size +
    new Set(elements.flatMap(({ lane }) => (lane?.trim() ? [lane.trim()] : []))).size
  if (zones > poster.zones) split("elements", `the poster fits up to ${String(poster.zones)} stages and lanes together`)
  return stagePosterPage(
    {
      name: "IoT edge",
      title,
      parts: elements,
      links: links.map((link) => ({ ...link, says: joinLastWords(link.says?.trim() ?? "") })),
      limits: { most: poster.stages, across: poster.across },
      cardStyle,
      look: { outline: false, focusWeight: "{stroke.heavy}" },
      inputOrder: true,
      firstLine: true,
      refuse,
      split,
      key: (at) => posterKey(kit, at),
    },
    kit,
  )
}

const posterEntries = [
  { part: "swatch", props: { mark: "highlighted-node" }, words: "Edge gateway, heavy outline" },
  { part: "swatch", props: { mark: "part" }, words: "Part" },
  { part: "swatch", props: { mark: "group" }, words: "Stage" },
  { part: "arrow", words: "Link step, numbered as in Steps" },
] as const

function posterKey(kit: Kit, at: Rect): LayoutFrame {
  const sample = kit.number("{part.legend.swatch}") + kit.number("{part.legend.near}")
  const entry = (words: string) => sample + kit.labelSize(words, "caption").w + kit.number("{part.legend.gap}")
  const w = Math.ceil(
    posterEntries.reduce((sum, { words }) => sum + entry(words), 0) * kit.number("{sizing.iotEdge.keySlack}"),
  )
  return {
    type: "frame",
    name: "Key row",
    props: { ...place(at), layout: { mode: "row", gap: 0, padding: noPadding, align: "center-right" } },
    children: [
      kit.part(
        "legend",
        { name: "Key", sampleSize: "diagram", entries: posterEntries },
        { box: { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false }, sizing: { w: "fixed", h: "hug" } },
      ),
    ],
  }
}

export const iotEdge = defineBlock({
  name: "iot-edge",
  evidence: ["Device fleets feeding an edge gateway before the cloud"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show device groups feeding a buffering edge gateway, then its uplink to cloud ingestion.",
  guidance:
    "Use for fleet telemetry that passes an edge gateway. List stages left to right through elements.layer: devices, then the edge, then the cloud, and name the edge and cloud stages so the boundary between them reads. Give each device group type Device group, the gateway type Gateway with what it buffers in does, and the cloud entry point type Ingestion. Link at least two device groups to the gateway with the device protocol in over, and the gateway to the ingestion part with the uplink in over. Use two words or more in says to name what moves. Use up to three stages on a 4:3 slide and four on a wide slide. Size auto turns a larger fleet, up to four stages and 12 parts, into a poster on a wide slide that numbers each link in the order listed and lists its says in Steps; write says there as a verb phrase. For a device-to-cloud chain with no gateway, use streaming-pipeline; for on-premises to cloud circuits, use hybrid-connectivity. Define the uplink protocol in subtitle on a slide, and in its says on a poster, such as Uploads batches over MQTT (publish and subscribe). Write the finding in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the gateway's uplink.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) => (formOf(props) === "poster" ? [] : stageFills(kit, props.elements, props.links, props)),
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.iotEdge.minimum.w}", h: "{sizing.iotEdge.minimum.h}" },
  partBindings: {
    "part.node.weight": "stroke.heavy",
    "part.swatch.highlight.weight": "stroke.heavy",
  },
  props: {
    size: choice(sizes, "auto"),
    title: filled("Line 3 gateway buffers 24 hours before AWS IoT Core"),
    path: names(["Line 3 gateway", "AWS IoT Core"], { min: 0, max: 6 }),
    subtitle: text(uplink),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 4, max: poster.elements, deferMax: true },
      ["icon", "lane"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 3, max: poster.links, deferMax: true }),
  },
  variants: [],
  advice: "Shorten a link label, or split it by site, gateway or device group.",
  build: (input, kit, _form, width) => {
    const { title, subtitle, elements, links } = input
    if (formOf(input) === "poster") return posterOf(title, elements, links, kit)
    if (!fits(input, slide)) refuse("size", "use auto or poster for a larger fleet")
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.iotEdge.minimum.w}"), width ?? body))
    const child = system(elements, links, w, kit, subtitle, input.path, title)
    const aligned = {
      box: { x: 0, y: 0, w: child.props.box.w, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
    } satisfies Parameters<Kit["part"]>[2]
    const note =
      subtitle.trim() === ""
        ? []
        : [kit.part("label", { name: "Protocol note", text: subtitle, size: "caption", emphasis: "muted" }, aligned)]
    return stageSlide(kit, { name: "IoT edge", title, child, w, below: note })
  },
})
