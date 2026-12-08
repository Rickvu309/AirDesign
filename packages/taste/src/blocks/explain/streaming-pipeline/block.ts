import { BlockPropertyError, filled, items, text } from "../../../block-props.js"
import type { Kit } from "../../../parts/define-part.js"
import { linkKey } from "../../../families/labels/card-labels.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { stageLayout } from "../../../families/pipelines/stage-layout.js"
import type { ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

const topic = "clickstream"
const group = "sessionizer"

const parts = [
  {
    name: "Click tracker",
    layer: "Producer",
    type: "Producer",
    technology: "Fargate",
    does: "",
    icon: "aws/fargate",
  },
  ...[0, 1].map((at) => ({
    name: `clickstream-${String(at)}`,
    layer: topic,
    type: "Partition",
    technology: "Kafka",
    does: "",
    icon: "aws/msk",
  })),
  ...[1, 2].map((at) => ({
    name: `sessionizer-${String(at)}`,
    layer: group,
    type: "Member",
    technology: "Fargate",
    does: "",
    icon: "aws/fargate",
  })),
] satisfies readonly ZonePart[]

const links = [
  { from: "Click tracker", to: topic, says: "Page clicks", over: "Kafka" },
  ...[0, 1].map((at) => ({
    from: `clickstream-${String(at)}`,
    to: `sessionizer-${String(at + 1)}`,
    says: "Owned clicks",
    over: "Kafka",
  })),
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `streaming-pipeline: ${note}`)
}

const signature =
  "a partition key, a retention policy, named partitions owned by members of a consumer group, and a window or checkpoint. For batch ingest or lakehouse tiers, use data-pipeline"

const partition = (part: ZonePart) => /\bpartition\b/i.test(part.type)
const times = /\b(event|ingestion|processing)[ -]time\b/i

function checkPolicy(key: string, window: string, checkpoint: string) {
  if (window === "" && checkpoint === "") refuse("window", `name a window or a checkpoint: ${signature}`)
  if (window !== "" && !window.toLowerCase().includes(key.toLowerCase()))
    refuse("window", `name the record key ${key} the windows group by, such as "5-minute event-time windows by ${key}"`)
  if (window !== "" && !times.test(window))
    refuse("window", "say whether the window runs on event time, ingestion time or processing time")
  if (checkpoint !== "" && !(/\bstate\b/i.test(checkpoint) && /\b(offsets?|positions?)\b/i.test(checkpoint)))
    refuse(
      "checkpoint",
      'name the state and the offsets a restore brings back, such as "Window state and offsets to S3"',
    )
}

function mapping(elements: readonly ZonePart[], flows: readonly ZoneLink[], kit: Kit) {
  const partitions = elements.filter(partition)
  const topics = [...new Set(partitions.map(({ layer }) => layer.trim()))]
  if (partitions.length < 2 || topics.length !== 1)
    refuse(
      "elements",
      `name two or more partitions of one topic, with type Partition and the topic as layer: ${signature}`,
    )
  const most = kit.number("{sizing.streamingPipeline.lanes}")
  if (partitions.length > most)
    refuse(
      "elements",
      `a slide holds up to ${String(most)} partition lanes: split the topic or the group over two slides`,
    )
  const owners = partitions.map(({ name }) => {
    const out = flows.filter(({ from }) => from.trim() === name.trim())
    const target = elements.find((part) => out.length === 1 && part.name.trim() === out[0]!.to.trim())
    if (target === undefined || partition(target) || target.layer.trim() === topics[0])
      return refuse("links", `link ${name} to the one consumer-group member that owns it`)
    return target
  })
  const groups = [...new Set(owners.map(({ layer }) => layer.trim()))]
  if (groups.length !== 1)
    refuse("links", "draw one consumer group: move the members of a second group to a companion slide")
  const fed = flows.some(
    ({ from, to }) =>
      !partitions.some(({ name }) => name.trim() === from.trim()) &&
      (to.trim() === topics[0] || partitions.some(({ name }) => name.trim() === to.trim())),
  )
  if (!fed) refuse("links", `link the producer to ${topics[0]!} or to its partitions`)
  return { topic: topics[0]!, group: groups[0]! }
}

export const streamingPipeline = defineBlock({
  name: "streaming-pipeline",
  evidence: ["Stream partitions or a work queue and the workers that read them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Map a keyed topic's partitions to the consumer-group members that own them.",
  guidance:
    "Use for continuous processing of one keyed topic. List stages left to right through elements.layer: a producer, the topic, then the consumer group, and on a wide slide one more stage such as a sink. Give each partition type Partition and the topic name as its layer, and link each partition to the one group member that owns it. Link the producer to the topic by its layer name, or to each partition. Set key to the partition key and retention to how long records stay. Set window to the record key and time basis, such as 5-minute event-time windows by session_id, or set checkpoint to the state and offsets a restore brings back. Use up to four partitions. Use two words or more in says and how it travels in over. For batch ingest or lakehouse tiers, use data-pipeline. Write the finding the lanes show in title.",
  layout: "graph",
  fitWidth: true,
  minimum: { w: "{sizing.streamingPipeline.minimum.w}", h: "{sizing.streamingPipeline.minimum.h}" },
  props: {
    title: filled("Each sessionizer member owns one clickstream partition"),
    elements: items(["name", "layer", "type", "technology", "does"], parts, { min: 3, max: 10 }, ["icon"]),
    links: items(["from", "to", "says", "over"], links, { min: 3, max: 10 }),
    key: filled("session_id"),
    retention: filled("7 days"),
    window: text("5-minute event time by session_id"),
    checkpoint: text(""),
  },
  checkInput: (raw) => {
    if (typeof raw !== "object" || raw === null || !("elements" in raw)) return
    const given: Readonly<Record<string, unknown>> = raw
    for (const field of ["key", "retention"] as const)
      if (typeof given[field] !== "string" || given[field].trim() === "")
        refuse(field, `name the ${field === "key" ? "partition key" : "retention policy"}: ${signature}`)
    if (!("window" in raw) && !("checkpoint" in raw)) refuse("window", `name a window or a checkpoint: ${signature}`)
  },
  variants: [],
  advice: "Shorten a link label, or split the topic or consumer group over two slides.",
  build: ({ title, elements, links, key, retention, window, checkpoint }, kit, _form, width) => {
    checkPolicy(key.trim(), window.trim(), checkpoint.trim())
    const stages = new Set(elements.map(({ layer }) => layer.trim()))
    const most = kit.number("{sizing.streamingPipeline.stages}")
    if (stages.size > most) refuse("elements", `this format holds up to ${String(most)} stages. Split it across slides`)
    const roles = mapping(elements, links, kit)
    const notes = new Map([
      [roles.topic, `Topic keyed by ${key.trim()}\nRetention: ${retention.trim()}`],
      [
        roles.group,
        [
          window.trim() === "" ? "" : `Window: ${window.trim()}`,
          checkpoint.trim() === "" ? "" : `Checkpoint: ${checkpoint.trim()}`,
        ]
          .filter(Boolean)
          .join("\n"),
      ],
    ])
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.streamingPipeline.minimum.w}"), width ?? body))
    const child = stageLayout(
      {
        parts: elements,
        gutterLimit: kit.number("{sizing.streamingPipeline.gutter.max}"),
        labelLines: kit.number("{sizing.streamingPipeline.labelLines}"),
        laneStep: kit.number("{sizing.streamingPipeline.laneStep}"),
        endLabels: true,
        inset: kit.number("{sizing.streamingPipeline.inset}"),
        cardFloor: kit.number("{sizing.streamingPipeline.card}"),
        links,
        width: w,
        limits: { most, across: kit.number("{sizing.streamingPipeline.lanes}") },
        cardStyle: () => ({ tone: "quiet" }),
        notes,
        refuse,
      },
      kit,
    ).child
    const aligned = {
      box: { x: 0, y: 0, w: child.props.box.w, h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
    } satisfies Parameters<Kit["part"]>[2]
    const heading = kit.part("label", { name: "Finding", text: title, size: "heading", align: "center" }, aligned)
    const legend = kit.part(
      "legend",
      {
        name: "Key",
        sampleSize: "diagram",
        entries: [
          { part: "swatch", props: { mark: "group" }, words: "Stage" },
          { part: "arrow", words: linkKey("Records", "protocol") },
        ],
      },
      aligned,
    )
    return {
      type: "frame",
      name: "Streaming pipeline",
      props: {
        box: { x: 0, y: 0, w, h: kit.number("{layout.region.body.h}"), rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
      },
      children: [heading, child, legend],
    }
  },
})
