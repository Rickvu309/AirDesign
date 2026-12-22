import type { ZoneLink } from "../../../families/zones/index.js"
import { counts, list, type Property, text } from "../../../tree/index.js"

export type Time = { readonly name: string; readonly ms: number }

const timeName = text("")

export function isTime(value: unknown): value is Time {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    "ms" in value &&
    timeName.accepts(value.name) &&
    value.name.trim() !== "" &&
    typeof value.ms === "number" &&
    Number.isSafeInteger(value.ms) &&
    value.ms >= 0
  )
}

export const hop: Property<Time> = {
  default: { name: "Edge", ms: 20 },
  type: "{ name, ms }, with a hop name and a non-negative whole millisecond allocation",
  accepts: (value): value is Time => isTime(value) && Object.keys(value).length === 2,
}

export const pathSizes = counts({ least: 2, sample: 3, most: 4, drawn: 12 })

const edge = {
  name: "Edge",
  layer: "Entry",
  type: "Edge",
  technology: "CloudFront",
  does: "Receives checkout",
  icon: "globe",
}
const parts = [
  {
    name: "Load balancer",
    layer: "Ingress",
    type: "Ingress",
    technology: "Elastic Load Balancing",
    does: "Routes checkout",
    icon: "split",
  },
  {
    name: "Checkout API",
    layer: "Compute",
    type: "Service",
    technology: "Fargate",
    does: "Prices the cart",
    icon: "server",
  },
  {
    name: "Orders store",
    layer: "Data",
    type: "Database",
    technology: "Aurora",
    does: "Reads order data",
    icon: "database",
  },
]
const links: readonly ZoneLink[] = [
  { from: "Load balancer", to: "Checkout API", over: "HTTPS" },
  { from: "Checkout API", to: "Orders store", over: "SQL" },
]
export const checkoutBudget = {
  name: "Checkout budget (99th percentile)",
  ms: 300,
  allowance: { name: "Network transit", ms: 30 },
}
export const checkoutHops = list(
  hop,
  [hop.default, { name: "Load balancer", ms: 20 }, { name: "Checkout API", ms: 80 }, { name: "Orders store", ms: 150 }],
  pathSizes.drawn,
  `a list of up to ${String(pathSizes.most)} items, each ${hop.type}`,
)
const [edgeTime, ingressTime, ...serviceTimes] = checkoutHops.default

export const checkoutSample = {
  standard: {
    elements: parts,
    links,
    hops: [{ name: ingressTime!.name, ms: edgeTime!.ms + ingressTime!.ms }, ...serviceTimes],
  },
  wide: {
    elements: [edge, ...parts],
    links: [{ from: edge.name, to: parts[0]!.name, over: "HTTPS" }, ...links],
    hops: checkoutHops.default,
  },
}
