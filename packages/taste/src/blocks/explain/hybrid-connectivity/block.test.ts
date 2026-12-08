import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, formats, lineProblems, problemRules, styles } from "../../../index.js"

const name = "hybrid-connectivity"
const measure = doom.measureWith({})
const elements = [
  { name: "Core router", layer: "On-premises", type: "Router", technology: "Fibre", does: "Sends private traffic" },
  { name: "VPN device", layer: "On-premises", type: "Gateway", technology: "IPsec", does: "Opens the backup" },
  { name: "Transit gateway", layer: "AWS Cloud", type: "Gateway", technology: "AWS", does: "Routes private traffic" },
  { name: "VPN gateway", layer: "AWS Cloud", type: "Gateway", technology: "AWS", does: "Routes backup traffic" },
]
const primary = { from: "Core router", to: "Transit gateway", over: "Direct Connect, 10 Gbps", says: "Normal traffic" }
const backup = { from: "VPN device", to: "VPN gateway", over: "VPN, 1 Gbps", says: "If the circuit fails" }
const smallest = {
  title: "Direct Connect carries cloud traffic",
  elements: elements.filter(({ name }) => name === primary.from || name === primary.to),
  links: [primary],
  path: [],
}
const nested = {
  elements: elements.map((element) => ({
    ...element,
    layer: element.layer === "On-premises" ? "Edge" : "Gateway subnet",
  })),
  zones: [
    { name: "On-premises", icon: "" },
    { name: "AWS Cloud", icon: "" },
    { name: "Edge", icon: "", within: "On-premises" },
    { name: "Gateway subnet", icon: "", within: "AWS Cloud" },
  ],
  links: [
    { ...primary, says: "Main link" },
    { ...backup, says: "If down" },
  ],
}

it.each(formats.flatMap(({ name, size }) => styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const)))(
  "fits two gateways at the smallest box and four inside nested zones on %s",
  (_, theme, size) => {
    for (const [props, room] of [
      [smallest, { w: 1104, h: 432 }],
      [nested, {}],
    ] as const) {
      const drawn = block(name, props, { theme, size, room })
      const root = typeof drawn.props === "object" ? drawn.props : {}
      const child = { ...drawn, props: { ...root, box: { ...root.box!, ...room } } }
      const grown = doom.doomFromTree({ theme, size, slides: [{ children: [child] }] })
      const slide = grown.slides[0]!
      const layers = doom.resolveSlide(grown.doom, slide, measure)
      expect(doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules)).toEqual([])
      expect(lineProblems(grown.doom, layers, "all")).toEqual([])
    }
  },
)

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

it("names the missing capacity and endpoint", () => {
  expect(() => block(name, { ...smallest, links: [{ ...primary, over: "Direct Connect" }] }, deck)).toThrow(
    /bandwidth in Mbps or Gbps.*hub-and-spoke-network.*architecture/,
  )
  expect(() => block(name, { ...smallest, path: [primary.from] }, deck)).toThrow(/both gateways on the normal route/)
  expect(() => block(name, { ...smallest, links: [{ ...primary, to: "Cloud workload" }] }, deck)).toThrow(
    /Cloud workload.*terminating gateway/,
  )
})

it("explains how to name the provider and when to split a slide", () => {
  const third = { name: "Equinix DC2", icon: "" }
  expect(() => block(name, { zones: [...nested.zones.slice(0, 2), third] }, deck)).toThrow(
    /two top-level estate zones.*provider location.*over/,
  )
  const extra = {
    name: "Core switch",
    layer: "On-premises",
    type: "Switch",
    technology: "Ethernet",
    does: "Feeds the router",
  }
  expect(() => block(name, { elements: [...elements, extra] }, deck)).toThrow(/more than 2 parts.*split it/)
  expect(() =>
    block(name, { size: "slide", links: [primary, backup, { ...backup, from: "Core router" }] }, deck),
  ).toThrow(/use auto or poster for a larger estate/)
})

it("asks for the normal link label and the backup condition", () => {
  expect(() => block(name, { links: [{ ...primary, says: "" }, backup] }, deck)).toThrow(
    /name the traffic on "Core router"/,
  )
  expect(() => block(name, { links: [primary, { ...backup, says: "" }] }, deck)).toThrow(
    /say when traffic uses "VPN device"/,
  )
})
