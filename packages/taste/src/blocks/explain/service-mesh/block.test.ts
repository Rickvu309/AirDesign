import { expect, it } from "vitest"

import { blockDefinitions } from "../../../catalog/index.js"
import { block, blockOf, formats, styles } from "../../../index.js"
import { kitFor } from "../../../parts/index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const name = "service-mesh"
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const defaults = Object.fromEntries(
  Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]),
)
type Part = { readonly name: string; readonly layer: string; readonly zone?: string; readonly type: string }
type Link = { readonly from: string; readonly to: string; readonly over: string }
const elements = defaults.elements as readonly Part[]
const links = defaults.links as readonly Link[]
const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const),
)
const namedCall = {
  links: links.map((link) => (link.over === "mTLS" ? { ...link, says: "Charge card" } : link)),
  security: "",
}

it.each(looks)("draws at the minimum box and in the full body on %s", (_, theme, size) => {
  const variables = variablesOf(theme, size)
  const smallest = {
    w: Number(variables["sizing.serviceMesh.minimum.w"]),
    h: Number(variables["sizing.serviceMesh.minimum.h"]),
  }
  for (const props of [{}, namedCall])
    for (const room of [smallest, {}]) expect(drawn(name, props, theme, size, room).problems).toEqual([])
})

it("pairs each workload with its own proxy in its pod and traces the call proxy to proxy", () => {
  const { named } = drawn(name, {}, deck.theme, deck.size)
  const [service, sidecar, other, otherService] = [
    "Checkout service",
    "Checkout sidecar",
    "Payments sidecar",
    "Payments service",
  ].map(named)
  expect(sidecar!.y).toBe(service!.y)
  expect(service!.x).toBeLessThan(sidecar!.x)
  expect(other!.x).toBe(sidecar!.x)
  expect(other!.y).toBeGreaterThan(sidecar!.y)
  expect(otherService!.y).toBe(other!.y)
  expect(named("Istiod").x).toBeGreaterThan(sidecar!.x)
})

it("draws the configuration links and the traffic solid, since a dash means unavailable", () => {
  type Node = { readonly name?: string; readonly props?: unknown; readonly children?: readonly Node[] }
  const dashes = new Map<string, unknown>()
  const walk = (node: Node) => {
    const stroke = (node.props as { stroke?: { dash?: unknown } } | undefined)?.stroke
    if (node.name !== undefined && stroke !== undefined) dashes.set(node.name, stroke.dash)
    for (const child of node.children ?? []) walk(child)
  }
  const definition = blockDefinitions.get(name)!
  const kit = kitFor(definition, { theme: deck.theme, variables: variablesOf(deck.theme, deck.size) })
  walk(definition.build({}, kit, definition.forms[0]!).frame as Node)
  expect([dashes.get("Istiod to Checkout sidecar"), dashes.get("Istiod to Payments sidecar")]).toEqual([
    "solid",
    "solid",
  ])
  expect(dashes.get("Checkout service to Checkout sidecar")).toBe("solid")
  expect(dashes.get("Checkout sidecar to Payments sidecar")).toBe("solid")
})

it("asks for a sidecar proxy per workload and sends a two-plane split to control-data-plane", () => {
  const bare = elements.filter(({ name }) => name !== "Payments sidecar")
  const kept = links.filter(({ from, to }) => from !== "Payments sidecar" && to !== "Payments sidecar")
  expect(() => block(name, { elements: bare, links: kept }, deck)).toThrow(
    /Payments service its own sidecar proxy.*control-data-plane/,
  )
})

it("runs calls between pods proxy to proxy only", () => {
  const direct = [...links, { from: "Checkout service", to: "Payments service", over: "HTTP" }]
  expect(() => block(name, { links: direct }, deck)).toThrow(/run proxy to proxy/)
  const reach = [...links, { from: "Checkout service", to: "Payments sidecar", over: "HTTP" }]
  expect(() => block(name, { links: reach }, deck)).toThrow(/run proxy to proxy/)
})

it("asks for a configuration link from the control plane to every proxy", () => {
  const missing = links.filter(({ to, from }) => !(from === "Istiod" && to === "Payments sidecar"))
  expect(() => block(name, { links: missing }, deck)).toThrow(/configuration link to Payments sidecar/)
  const toWorkload = [...links, { from: "Istiod", to: "Checkout service", over: "Configuration" }]
  expect(() => block(name, { links: toWorkload }, deck)).toThrow(/configures the sidecar proxies only/)
})

it("marks mTLS on the proxy-to-proxy hop only", () => {
  const local = links.map((link) => (link.over === "localhost" ? { ...link, over: "mTLS" } : link))
  expect(() => block(name, { links: local }, deck)).toThrow(/proxy-to-proxy hop/)
})

it("notes a third pod and a link with no protocol, and refuses a single pod", () => {
  const third = [
    ...elements,
    { name: "Cart service", layer: "Workloads", zone: "Cart pod", type: "Workload", technology: "", does: "" },
    { name: "Cart sidecar", layer: "Sidecar proxies", zone: "Cart pod", type: "Proxy", technology: "", does: "" },
  ]
  const cart = [
    ...links,
    { from: "Payments sidecar", to: "Cart sidecar", over: "mTLS" },
    { from: "Cart sidecar", to: "Cart service", over: "HTTP" },
    { from: "Istiod", to: "Cart sidecar", over: "xDS" },
  ]
  expect(notedDraw(name, {}).notes).toEqual([])
  const three = notedDraw(name, { elements: third, links: cart })
  expect(three.notes[0]).toMatchObject({
    field: "elements",
    note: expect.stringContaining("3 pods are more than the 2"),
  })
  expect(three.refused).toMatch(/^box: .*px of height/)
  const silent = links.map((link) => (link.from === "Istiod" ? { ...link, over: "" } : link))
  const quiet = notedDraw(name, { links: silent })
  expect(quiet).toMatchObject({ refused: undefined, problems: [] })
  expect(new Set(quiet.notes.map(({ code }) => code))).toEqual(new Set(["block-form"]))
  const one = elements.filter(({ zone }) => zone !== "Payments pod")
  const own = links.filter(({ from, to }) => !`${from} ${to}`.includes("Payments"))
  const path = ["Checkout service", "Checkout sidecar", "Istiod", "Payments service"]
  expect(() => block(name, { elements: one, links: own, path }, deck)).toThrow(/at least two pods/)
})

it("asks for the traced call from a workload through both proxies to the other workload", () => {
  expect(() =>
    block(name, { path: ["Checkout service", "Payments sidecar", "Checkout sidecar", "Payments service"] }, deck),
  ).toThrow(/traced call/)
})
