import { BlockPropertyError, filled, items } from "../block-props.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { headingIcons, stageLayout } from "./stage-layout.js"
import type { ZonePart } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"

const pool = "Workers"

const parts = [
  {
    name: "invoice-jobs",
    layer: "Work queue",
    type: "Queue",
    technology: "Amazon SQS",
    does: "",
    icon: "aws/sqs",
  },
  ...[1, 2].map((at) => ({
    name: `Invoice worker ${String(at)}`,
    layer: pool,
    type: "Worker",
    technology: "AWS Lambda",
    does: "",
    icon: "aws/lambda",
  })),
  {
    name: "invoice-jobs-dlq",
    layer: "Dead letter",
    type: "Queue",
    technology: "Amazon SQS",
    does: "",
    icon: "aws/sqs",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "invoice-jobs", to: "Invoice worker 1", says: "One invoice job", over: "SQS" },
  { from: "invoice-jobs", to: "Invoice worker 2", says: "One invoice job", over: "SQS" },
  { from: pool, to: "invoice-jobs", says: "Failed job visible again after 30 s", over: "SQS" },
  { from: pool, to: "invoice-jobs-dlq", says: "Failed on 5th receive", over: "SQS" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `queue-workers: ${note}`)
}

const deadLetter = (part: ZonePart) => /dead[- ]?letter|\bdlq\b/i.test(`${part.type} ${part.name} ${part.layer}`)
const queue = (part: ZonePart) => /\bqueue\b/i.test(part.type) && !deadLetter(part)
const worker = (part: ZonePart) => /\b(worker|consumer)\b/i.test(part.type)
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

function roles(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  if (elements.some(({ type }) => /\b(topic|subscription)\b/i.test(type)))
    refuse("elements", "a topic fans out to different consumers: use event-driven")
  const queues = elements.filter(queue)
  if (queues.length !== 1)
    refuse(
      "elements",
      "name one work queue with type Queue, plus one Dead-letter queue. Split other job types by queue",
    )
  const work = queues[0]!
  const fed = flows.filter(({ from }) => same(from, work.name))
  const targets = fed.map(({ to }) => elements.find(({ name }) => same(name, to)))
  const workers = targets.filter((part): part is ZonePart => part !== undefined && worker(part))
  if (workers.length < 2 || workers.length !== targets.length)
    refuse("links", `link ${work.name} to two or more workers, one link per worker, with type Worker`)
  const [first] = workers
  if (workers.some((each) => !same(each.layer, first!.layer)))
    refuse("elements", "put every worker in one pool layer so the pool reads as one group")
  if (workers.some((each) => !same(each.technology, first!.technology) || !same(each.does, first!.does)))
    refuse("elements", "these consumers do different work. For fan-out to different consumers, use event-driven")
  const fromPool = (from: string) => same(from, first!.layer) || workers.some(({ name }) => same(name, from))
  const retry =
    flows.find(({ from, to }) => fromPool(from) && same(to, work.name)) ??
    refuse(
      "links",
      `add a retry link from ${first!.layer} back to ${work.name}, and say what makes the job visible again`,
    )
  if (!/\b(visible|visibility|timeout|delay|after|backoff)\b/i.test(retry.says ?? ""))
    refuse(
      "links",
      `say what makes a retried job visible again in ${work.name}, such as "Failed job visible again after 30 s"`,
    )
  const dead = elements.filter(deadLetter)
  const exit =
    (dead.length === 1
      ? flows.find(({ from, to }) => fromPool(from) && dead.some(({ name }) => same(name, to)))
      : undefined) ??
    refuse("links", `add one Dead-letter queue and a link to it from ${first!.layer} that states when a job goes there`)
  if (!/\b(after|receives?|attempts?|tries|times|count|exceeds?|fails?)\b/i.test(exit.says ?? ""))
    refuse("links", 'state when a job goes to the dead-letter queue, such as "Failed on 5th receive"')
  return { work, dead: dead[0]!, pool: first!.layer.trim() }
}

export const queueWorkers = defineBlock({
  name: "queue-workers",
  need: "explain",
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show one work queue feeding a worker pool, with its retry and dead-letter exit.",
  guidance:
    "Use for competing consumers: one work queue, a pool of identical workers, a retry back into the same queue and a dead-letter exit. List stages left to right through elements.layer, such as an optional producer, the work queue, the worker pool and the dead-letter queue. Give the queue type Queue, each worker type Worker with the same technology and does, and the dead-letter queue type Dead-letter queue. Link the queue to each worker. Link the pool by its layer name back to the queue, saying what makes the job visible again, such as after a 30 s visibility timeout, and to the dead-letter queue, saying when, such as after 5 receives. Use up to four workers. Use two words or more in says and how it travels in over. For a topic that fans out to different consumers, use event-driven. Write the finding the retry and exit show in title.",
  layout: "sequence",
  fitWidth: true,
  minimum: { w: "{sizing.queueWorkers.minimum.w}", h: "{sizing.queueWorkers.minimum.h}" },
  props: {
    title: filled("Visible again after 30 s, dead letter on 5th receive"),
    elements: items(["name", "layer", "type", "technology", "does"], parts, { min: 4, max: 8 }, ["icon"]),
    links: items(["from", "to", "says", "over"], links, { min: 4, max: 10 }),
  },
  variants: [],
  advice: "Shorten a link label, or split other job types over their own work queue.",
  build: ({ title, elements, links }, kit, _form, width) => {
    const stages = new Set(elements.map(({ layer }) => layer.trim()))
    const most = kit.number("{sizing.queueWorkers.stages}")
    if (stages.size > most) refuse("elements", `this format holds up to ${String(most)} stages. Split it across slides`)
    const { work, dead } = roles(elements, links)
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.queueWorkers.minimum.w}"), width ?? body))
    const headed = headingIcons(elements)
    const child = stageLayout(
      {
        parts: headed.parts,
        icons: headed.icons,
        gutterLimit: kit.number("{sizing.queueWorkers.gutter.max}"),
        labelLines: kit.number("{sizing.queueWorkers.labelLines}"),
        laneStep: kit.number("{sizing.queueWorkers.laneStep}"),
        endLabels: true,
        cardFloor: kit.number("{sizing.queueWorkers.card}"),
        links,
        width: w,
        limits: { most, across: kit.number("{sizing.queueWorkers.workers}") },
        cardStyle: (part) =>
          same(part.name, work.name) || same(part.name, dead.name)
            ? { tone: "light", emphasis: "emphasised" }
            : { tone: "quiet" },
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
          { part: "arrow", words: "Job moves [protocol]" },
        ],
      },
      aligned,
    )
    return {
      type: "frame",
      name: "Queue workers",
      props: {
        box: { x: 0, y: 0, w, h: kit.number("{layout.region.body.h}"), rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
      },
      children: [heading, child, legend],
    }
  },
})
