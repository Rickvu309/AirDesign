import { pastMost, BlockPropertyError, filled, items, text, names, advise, counts } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { pathRead, stageLayout, stageSlide, pathLights, stageFills } from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const topic = "clickstream"
const group = "sessionizer"

const parts = [
  {
    name: "Click tracker",
    layer: "Producer",
    type: "Producer",
    technology: "Fargate",
    does: "",
    icon: "lucide/mouse-pointer-click",
  },
  ...[0, 1].map((at) => ({
    name: `clickstream-${String(at)}`,
    layer: topic,
    type: "Partition",
    technology: "Kafka",
    does: "",
    icon: "lucide/layers",
  })),
  ...[1, 2].map((at) => ({
    name: `sessionizer-${String(at)}`,
    layer: group,
    type: "Member",
    technology: "Fargate",
    does: "",
    icon: "lucide/cog",
  })),
] satisfies readonly ZonePart[]

const links = [
  { from: "Click tracker", to: topic, says: "Page clicks", over: "Kafka" },
  ...[0, 1].map((at) => ({
    from: `clickstream-${String(at)}`,
    to: `sessionizer-${String(at + 1)}`,
    says: "Read assigned partition",
    over: "Kafka",
  })),
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `streaming-pipeline: ${note}`)
}
const wish = (field: string, note: string) => advise(field, "block-form", note)

const signature =
  "a partition key, a retention policy, named partitions owned by members of a consumer group, and a window or checkpoint. For batch ingest or lakehouse tiers, use data-pipeline"

const partition = (part: ZonePart) => /\bpartition\b/i.test(part.type)
const limits = counts({ elements: 10, links: 10 })
const split = "Split the topic or the consumer group over two slides."
const times = /\b(event|ingestion|processing)[ -]time\b/i

function checkPolicy(key: string, window: string, checkpoint: string) {
  if (window === "" && checkpoint === "") wish("window", `no window or checkpoint is named. Name one: ${signature}.`)
  if (window !== "" && !window.toLowerCase().includes(key.toLowerCase()))
    wish(
      "window",
      `the window does not name the record key ${key} it groups by. Add it, such as "5-minute event-time windows by ${key}".`,
    )
  if (window !== "" && !times.test(window))
    wish("window", "the window does not say its time basis. Add event time, ingestion time or processing time.")
  if (checkpoint !== "" && !(/\bstate\b/i.test(checkpoint) && /\b(offsets?|positions?)\b/i.test(checkpoint)))
    wish(
      "checkpoint",
      'the checkpoint does not name the state and the offsets a restore brings back. Name both, such as "Window state and offsets to S3".',
    )
}

function mapping(elements: readonly ZonePart[], flows: readonly ZoneLink[], kit: Kit) {
  const partitions = elements.filter(partition)
  const topics = [...new Set(partitions.map(({ layer }) => layer.trim()))]
  if (topics.length !== 1)
    refuse("elements", `name the partitions of one topic, with type Partition and the topic as layer: ${signature}`)
  if (partitions.length < 2)
    wish("elements", "1 partition is fewer than the 2 this block reads well with. Name each partition of the topic.")
  const most = kit.number("{sizing.streamingPipeline.lanes}")
  pastMost("elements", partitions.length, most, {
    things: "partitions",
    reads: "a slide",
    fix: "Split the topic or the group over two slides.",
  })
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
    "Use for continuous processing of one keyed topic. List stages left to right through elements.layer: a producer, the topic, then the consumer group, and on a wide slide one more stage such as a sink. Give each partition type Partition and the topic name as its layer, and link each partition to the one group member that owns it. Link the producer to the topic by its layer name, or to each partition. Set key to the partition key and retention to how long records stay. Set window to the record key and time basis, such as 5-minute event-time windows by session_id, or set checkpoint to the state and offsets a restore brings back. Use up to four partitions. Use two words or more in says and how it travels in over. For batch ingest or lakehouse tiers, use data-pipeline. Write the finding the lanes show in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights each partition's link to its member.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) => stageFills(kit, props.elements, props.links, props),
  fitWidth: true,
  minimum: { w: "{sizing.streamingPipeline.minimum.w}", h: "{sizing.streamingPipeline.minimum.h}" },
  props: {
    title: filled("Each sessionizer member owns one clickstream partition"),
    path: names(["clickstream-0", "clickstream-1", "sessionizer-1", "sessionizer-2"], {
      min: 0,
      max: 6,
      deferMax: true,
    }),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 3, max: limits.elements, deferMax: true },
      ["icon"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 3, max: limits.links, deferMax: true, least: 1 }),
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
  build: ({ title, path, elements, links, key, retention, window, checkpoint }, kit, _form, width) => {
    pathRead(path)
    checkPolicy(key.trim(), window.trim(), checkpoint.trim())
    const most = kit.number("{sizing.streamingPipeline.stages}")
    pastMost("elements", elements.length, limits.elements, { things: "parts", reads: "one topic", fix: split })
    pastMost("links", links.length, limits.links, { things: "links", reads: "one topic", fix: split })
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
        title,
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
        lights: pathLights(path, elements, ({ from }) =>
          elements.some((part) => part.name.trim() === from.trim() && partition(part)),
        ),
        notes,
        refuse,
      },
      kit,
    ).child
    return stageSlide(kit, { name: "Streaming pipeline", title, child, w })
  },
})
