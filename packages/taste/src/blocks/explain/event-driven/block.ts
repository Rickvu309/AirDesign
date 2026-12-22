import { BlockPropertyError, counts, filled, items, names, advise, quote } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  pathRead,
  buildStageBlock,
  stageFormOf,
  stageSize,
  type StageBlock,
  type StageInput,
  stageFills,
  stagePosterFills,
} from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const parts = [
  {
    name: "Checkout",
    layer: "Publishers",
    type: "",
    technology: "Cloud Run",
    does: "Takes orders",
    icon: "shopping-cart",
  },
  {
    name: "Payments",
    layer: "Publishers",
    type: "",
    technology: "Cloud Run",
    does: "Charges cards",
    icon: "credit-card",
  },
  {
    name: "orders",
    layer: "Topic",
    type: "Topic",
    technology: "Pub/Sub",
    does: "Order placed, Order paid",
    icon: "share-2",
  },
  {
    name: "shipping-sub",
    layer: "Subscriptions",
    type: "Subscription",
    technology: "Pub/Sub",
    does: "Keeps 7 days",
    icon: "inbox",
  },
  {
    name: "email-sub",
    layer: "Subscriptions",
    type: "Subscription",
    technology: "Pub/Sub",
    does: "Retries 5 times",
    icon: "inbox",
  },
  {
    name: "Shipping",
    layer: "Consumers",
    type: "",
    technology: "Cloud Run",
    does: "Books couriers",
    icon: "truck",
  },
  {
    name: "Email",
    layer: "Consumers",
    type: "",
    technology: "Cloud Run",
    does: "Sends receipts",
    icon: "mail",
  },
] satisfies readonly ZonePart[]

const links = [
  { from: "Checkout", to: "orders", says: "Order placed", over: "Publish" },
  { from: "Payments", to: "orders", says: "Order paid", over: "Publish" },
  { from: "orders", to: "shipping-sub", says: "Order events", over: "Copy" },
  { from: "orders", to: "email-sub", says: "Order events", over: "Copy" },
  { from: "shipping-sub", to: "Shipping", says: "Order events", over: "Pull" },
  { from: "email-sub", to: "Email", says: "Order events", over: "Push" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `event-driven: ${note}`)
}
const wish = (field: string, note: string) => advise(field, "block-form", note)

const elsewhere =
  "For one queue with a competing worker pool, use queue-workers. For a generic hub with spokes, use hub-and-spoke"
const topic = (part: ZonePart) => /\btopic\b/i.test(part.type)
const subscription = (part: ZonePart) => /\bsubscription\b/i.test(part.type)

function eventFlow(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  const named = new Map(elements.map((part) => [part.name.trim(), part]))
  const into = (part: ZonePart) => flows.filter(({ to }) => to.trim() === part.name.trim())
  const out = (part: ZonePart) => flows.filter(({ from }) => from.trim() === part.name.trim())
  const topics = elements.filter(topic)
  const subscriptions = elements.filter(subscription)
  if (topics.length === 0 || subscriptions.length < 2)
    wish(
      "elements",
      `an event flow reads best with a part of type Topic and two or more of type Subscription. Name them. ${elsewhere}.`,
    )
  for (const each of topics) {
    const events = each.does.trim()
    if (events === "" || events.toLowerCase() === each.name.trim().toLowerCase())
      wish(
        "elements",
        `the does of ${quote(each.name)} does not list the event types it carries. List them, such as "OrderPlaced, OrderCancelled".`,
      )
    if (into(each).length === 0) wish("links", `nothing publishes to ${quote(each.name)}. Link a publisher to it.`)
  }
  for (const each of subscriptions) {
    const sources = into(each).filter(({ from }) => topic(named.get(from.trim()) ?? each))
    if (sources.length !== 1 || into(each).length !== 1)
      wish("links", `${quote(each.name)} is not fed by exactly one topic. Link it from the one topic it subscribes to.`)
    if (out(each).length === 0)
      wish("links", `${quote(each.name)} delivers to nothing. Link it to the consumer it delivers to.`)
  }
  for (const { from, to } of flows) {
    const source = named.get(from.trim())
    const target = named.get(to.trim())
    if (source !== undefined && target !== undefined && topic(source) && !subscription(target))
      wish(
        "links",
        `${quote(from)} reaches ${quote(to)} with no subscription. Give ${quote(to)} its own named subscription.`,
      )
  }
  const fans = topics.some((each) => {
    const consumers = new Set(
      out(each).flatMap(({ to }) => {
        const held = named.get(to.trim())
        return held === undefined ? [] : out(held).map(({ to: next }) => next.trim())
      }),
    )
    return consumers.size >= 2
  })
  if (topics.length > 0 && !fans)
    wish(
      "links",
      `no topic fans out through two subscriptions to two independent consumers. Add the second consumer. ${elsewhere}.`,
    )
}

const slide = counts({ stages: 4, across: 2, elements: 8, links: 12 })
const poster = counts({ stages: 5, across: 3, elements: 16, links: 24, zones: 7 })

const spec: StageBlock = {
  frame: "Event-driven system",
  refuse,
  slide,
  poster,
  splitBy: () => "To fit it, split it by event family or by target, repeating the topic and subscription names",
  cardStyle: (part) => (topic(part) ? { tone: "light", emphasis: "emphasised" } : { tone: "quiet" }),
  verbs: true,
  field: (elements) => {
    const held = elements.filter((part) => topic(part) || subscription(part))
    const names = [...new Set(held.map(({ technology }) => technology.trim()))]
    return names.length === 1 && names[0] !== ""
      ? { name: names[0]!, stages: [...new Set(held.map(({ layer }) => layer.trim()))] }
      : undefined
  },
  lit: (elements) => {
    const named = new Map(elements.map((part) => [part.name.trim(), part]))
    return ({ from, to }) => {
      const [source, target] = [named.get(from.trim()), named.get(to.trim())]
      return source !== undefined && target !== undefined && topic(source) && subscription(target)
    }
  },
  key: [],
  minimum: { w: "{sizing.eventDriven.minimum.w}", h: "{sizing.eventDriven.minimum.h}" },
  kinds: "{sizing.eventDriven.kinds}",
  sizes: (kit) => ({
    gutterLimit: kit.number("{sizing.eventDriven.gutter}"),
    inset: kit.number("{sizing.eventDriven.inset}"),
    cardFloor: kit.number("{sizing.eventDriven.card}"),
    rowGap: kit.number("{sizing.eventDriven.rowGap}"),
  }),
}

const formOf = stageFormOf(slide)

export const eventDriven = defineBlock({
  name: "event-driven",
  evidence: ["Event types on broker topics and the subscriptions that fan them out"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show event types on broker topics fanning out through named subscriptions.",
  guidance:
    "Use to show how a broker decouples publishers from independent consumers. Put the stages in hand-off order through elements.layer: publishers, topics, subscriptions, consumers. Set type to Topic for each broker topic and list the event types it carries in its does, apart from the topic name. Set type to Subscription for each subscription and give every independent consumer its own; workers that share one subscription are one consumer. Fan at least one topic out to two consumers. Use two words or more in says to name the events, and use over for how they are delivered. Links join neighbouring stages. Size auto turns a larger system, up to five stages and 16 parts, into a poster on a wide slide that draws the same tiles and routes on the whole page. Split a larger one by event family. For one queue with a competing worker pool, use queue-workers; for a generic hub with spokes, use hub-and-spoke. Write the finding the fan-out explains in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights each topic's copies to its subscriptions.",
  layout: "graph",
  leastWhenNarrow: true,
  fill: (props, kit) =>
    formOf(props) === "poster" ? stagePosterFills(kit) : stageFills(kit, props.elements, props.links, props),
  fitWidth: true,
  formOf,
  minimum: { w: "{sizing.eventDriven.minimum.w}", h: "{sizing.eventDriven.minimum.h}" },
  props: {
    size: stageSize,
    title: filled("Each subscription gets a copy of every order event"),
    path: names(["orders", "shipping-sub", "email-sub"], { min: 0, max: 6, deferMax: true }),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 4, max: poster.elements, deferMax: true, least: 2 },
      ["icon", "lane"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 3, max: poster.links, deferMax: true, least: 1 }),
  },
  variants: [],
  advice: "Shorten a link label or split the system by event family.",
  build: (input, kit, _form, width) => {
    pathRead(input.path)
    eventFlow(input.elements, input.links)
    return buildStageBlock(spec, input as StageInput, kit, width)
  },
})
