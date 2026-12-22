import { pastMost, BlockPropertyError, filled, items, names, advise, quote, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { pathRead, stageLayout, stageSlide, pathLights, stageFills } from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const pool = "Competing workers"

const parts = [
  {
    name: "invoice-jobs",
    layer: "Work queue",
    type: "Queue",
    technology: "Service Bus",
    does: "",
    icon: "lucide/inbox",
  },
  ...[1, 2].map((at) => ({
    name: `Worker ${String(at)}`,
    layer: pool,
    type: "Worker",
    technology: "App Service",
    does: "",
    icon: "lucide/cog",
  })),
  {
    name: "dead-invoices",
    layer: "Dead letter",
    type: "Queue",
    technology: "Service Bus",
    does: "",
    icon: "lucide/archive-x",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "invoice-jobs", to: "Worker 1", says: "One job", over: "HTTPS" },
  { from: "invoice-jobs", to: "Worker 2", says: "One job", over: "HTTPS" },
  { from: pool, to: "invoice-jobs", says: "Visible again after 30 s", over: "HTTPS" },
  { from: pool, to: "dead-invoices", says: "Failed on 5th receive", over: "HTTPS" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `queue-workers: ${note}`)
}
const wish = (field: string, note: string) => advise(field, "block-form", note)

const limits = counts({ elements: 8, links: 10 })
const split = "Split other job types over their own work queue."
const deadLetter = (part: ZonePart) => /dead[- ]?letter|\bdlq\b/i.test(`${part.type} ${part.name} ${part.layer}`)
const queue = (part: ZonePart) => /\bqueue\b/i.test(part.type) && !deadLetter(part)
const worker = (part: ZonePart) => /\b(worker|consumer)\b/i.test(part.type)
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

function roles(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  if (elements.some(({ type }) => /\b(topic|subscription)\b/i.test(type)))
    wish("elements", "a topic fans out to different consumers, which event-driven shows better.")
  const queues = elements.filter(queue)
  const [work] = queues
  if (work === undefined) {
    wish("elements", "no part has type Queue. Name the one work queue the workers share.")
    return
  }
  if (queues.length > 1)
    wish(
      "elements",
      `${String(queues.length)} work queues are more than the 1 this block reads well with. Split other job types by queue.`,
    )
  const fed = flows.filter(({ from }) => same(from, work.name))
  const targets = fed.map(({ to }) => elements.find(({ name }) => same(name, to)))
  const workers = targets.filter((part): part is ZonePart => part !== undefined && worker(part))
  if (workers.length < 2 || workers.length !== targets.length)
    wish(
      "links",
      `${quote(work.name)} feeds ${String(workers.length)} parts of type Worker. Link it to two or more workers, one link per worker.`,
    )
  const [first] = workers
  if (first === undefined) return
  if (workers.some((each) => !same(each.layer, first.layer)))
    wish(
      "elements",
      "the workers sit in different layers. Put every worker in one pool layer so the pool reads as one group.",
    )
  if (workers.some((each) => !same(each.technology, first.technology) || !same(each.does, first.does)))
    wish("elements", "these consumers do different work. For fan-out to different consumers, use event-driven.")
  const fromPool = (from: string) => same(from, first.layer) || workers.some(({ name }) => same(name, from))
  const retry = flows.find(({ from, to }) => fromPool(from) && same(to, work.name))
  if (retry === undefined)
    wish(
      "links",
      `no retry link runs from ${quote(first.layer)} back to ${quote(work.name)}. Add one, and say what makes the job visible again.`,
    )
  else if (!/\b(visible|visibility|timeout|delay|after|backoff)\b/i.test(retry.says ?? ""))
    wish(
      "links",
      `the retry link does not say what makes a job visible again in ${quote(work.name)}. Say it, such as "Failed job visible again after 30 s".`,
    )
  const dead = elements.filter(deadLetter)
  const exit = flows.find(({ from, to }) => fromPool(from) && dead.some(({ name }) => same(name, to)))
  if (dead.length !== 1 || exit === undefined)
    wish(
      "links",
      `the pool has no single dead-letter exit. Add one Dead-letter queue and a link to it from ${quote(first.layer)} that states when a job goes there.`,
    )
  else if (!/\b(after|receives?|attempts?|tries|times|count|exceeds?|fails?)\b/i.test(exit.says ?? ""))
    wish("links", 'the dead-letter link does not say when a job goes there. State it, such as "After 5 tries".')
}

export const queueWorkers = defineBlock({
  name: "queue-workers",
  evidence: ["Stream partitions or a work queue and the workers that read them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show one work queue feeding a worker pool, with its retry and dead-letter exit.",
  guidance:
    "Use for competing consumers: one work queue, a pool of identical workers, a retry back into the same queue and a dead-letter exit. List stages left to right through elements.layer, such as an optional producer, the work queue, the worker pool and the dead-letter queue. Give the queue type Queue, each worker type Worker with the same technology and does, and the dead-letter queue type Dead-letter queue. Link the queue to each worker. Link the pool by its layer name back to the queue, saying what makes the job visible again, such as after a 30 s visibility timeout, and to the dead-letter queue, saying when, such as after 5 receives. Use up to four workers. Use two words or more in says and how it travels in over. For a topic that fans out to different consumers, use event-driven. Write the finding the retry and exit show in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the pool's retry and dead-letter links.",
  layout: "sequence",
  leastWhenNarrow: true,
  fill: (props, kit) => stageFills(kit, props.elements, props.links, props),
  fitWidth: true,
  minimum: { w: "{sizing.queueWorkers.minimum.w}", h: "{sizing.queueWorkers.minimum.h}" },
  props: {
    title: filled("Visible again after 30 s, dead letter on 5th receive"),
    path: names(["Competing workers", "invoice-jobs", "dead-invoices"], { min: 0, max: 6, deferMax: true }),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 4, max: limits.elements, deferMax: true, least: 2 },
      ["icon"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 4, max: limits.links, deferMax: true, least: 1 }),
  },
  variants: [],
  advice: "Shorten a link label, or split other job types over their own work queue.",
  build: ({ title, path, elements, links }, kit, _form, width) => {
    pathRead(path)
    const most = kit.number("{sizing.queueWorkers.stages}")
    pastMost("elements", elements.length, limits.elements, { things: "parts", reads: "one queue", fix: split })
    pastMost("links", links.length, limits.links, { things: "links", reads: "one queue", fix: split })
    roles(elements, links)
    const body = kit.number("{layout.region.body.w}")
    const w = Math.min(body, Math.max(kit.number("{sizing.queueWorkers.minimum.w}"), width ?? body))
    const child = stageLayout(
      {
        title,
        parts: elements,
        gutterLimit: kit.number("{sizing.queueWorkers.gutter.max}"),
        labelLines: kit.number("{sizing.queueWorkers.labelLines}"),
        laneStep: kit.number("{sizing.queueWorkers.laneStep}"),
        endLabels: true,
        cardFloor: kit.number("{sizing.queueWorkers.card}"),
        links,
        width: w,
        limits: { most, across: kit.number("{sizing.queueWorkers.workers}") },
        cardStyle: () => ({ tone: "quiet" }),
        gutterReturns: false,
        lights: pathLights(path, elements, ({ from }) => !elements.some(({ name }) => name.trim() === from.trim())),
        refuse,
      },
      kit,
    ).child
    return stageSlide(kit, { name: "Queue workers", title, child, w })
  },
})
