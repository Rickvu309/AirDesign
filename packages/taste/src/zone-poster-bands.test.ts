import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import type { ZonePart } from "./blocks/zone-layout.js"
import { styles } from "./styles.js"
import { posterDrawing as drawing, type PosterInput as Input } from "./testing/zone-poster-drawing.js"

const part = (name: string, layer: string, zone: string, does = "Runs the service"): ZonePart => ({
  name,
  layer,
  zone,
  type: "Deployment",
  technology: "",
  does,
})

const twoBands: Input = {
  parts: [
    part("checkout", "Services", "shop namespace", "Selects app=checkout"),
    part("payments", "Services", "payments namespace", "Selects app=payments"),
    part("checkout Pods", "General nodes", "shop namespace", "3 replicas"),
    part("payments Pods", "General nodes", "payments namespace", "2 replicas"),
    part("cart cache Pods", "Memory nodes", "shop namespace", "3 replicas"),
    part("ledger Pods", "Memory nodes", "payments namespace", "3 replicas"),
  ],
  zones: [
    { name: "General nodes", icon: "" },
    { name: "Memory nodes", icon: "" },
    { name: "shop namespace", icon: "" },
    { name: "payments namespace", icon: "" },
  ],
  links: [
    { from: "checkout", to: "checkout Pods", over: "HTTP" },
    { from: "payments", to: "payments Pods", over: "gRPC" },
    { from: "checkout Pods", to: "cart cache Pods", over: "Redis" },
    { from: "payments Pods", to: "ledger Pods", over: "SQL" },
  ],
}

const threeBands: Input = {
  parts: [
    ...twoBands.parts,
    part("search", "Services", "search namespace", "Selects app=search"),
    part("search Pods", "General nodes", "search namespace", "4 replicas"),
    part("index Pods", "Memory nodes", "search namespace", "2 replicas"),
  ],
  zones: [...twoBands.zones, { name: "search namespace", icon: "" }],
  links: [
    ...twoBands.links,
    { from: "search", to: "search Pods", over: "HTTP" },
    { from: "search Pods", to: "index Pods", over: "gRPC" },
    { from: "checkout Pods", to: "payments", over: "gRPC" },
  ],
}

const right = ({ x, w }: doom.Box) => x + w
const bottom = ({ y, h }: doom.Box) => y + h

describe.each([
  ["two bands across two column zones", twoBands, ["shop namespace", "payments namespace"]],
  ["three bands", threeBands, ["shop namespace", "payments namespace", "search namespace"]],
] as const)("a poster with %s", (_, input, bands) => {
  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "draws with no layout or line problem, text at 24 px or more and crossings in the cap in %s",
    (_, theme) => {
      const { problems, sizes, crossings } = drawing(theme, input)
      expect(problems).toEqual([])
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24)
      expect(crossings).toBeLessThanOrEqual(9)
    },
  )

  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "gives each band heading room to paint wider than its measured words in %s",
    (_, theme) => {
      const { boxes, textWidths } = drawing(theme, input)
      for (const band of bands) {
        const heading = `${band} heading`
        expect(boxes.get(heading)!.w, band).toBeGreaterThanOrEqual(1.15 * textWidths.get(heading)!)
      }
    },
  )

  it("lines each band's rows up across the columns and frames its cards", () => {
    const { boxes } = drawing(styles[0]!.theme, input)
    for (const band of bands) {
      const cards = input.parts.filter(({ zone }) => zone === band).map(({ name }) => boxes.get(name)!)
      expect(new Set(cards.map(({ y }) => y)).size, band).toBe(1)
      const frame = boxes.get(band)!
      for (const card of cards) {
        expect(card.x).toBeGreaterThanOrEqual(frame.x)
        expect(right(card)).toBeLessThanOrEqual(right(frame))
        expect(card.y).toBeGreaterThan(bottom(boxes.get(`${band} heading`)!))
        expect(bottom(card)).toBeLessThanOrEqual(bottom(frame))
      }
    }
  })
})

describe("a labelled poster's protocol labels", () => {
  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "leave room to paint wider than their measured words in %s",
    (_, theme) => {
      const { boxes, textWidths } = drawing(theme, { ...twoBands, cards: "labelled" })
      const labels = [...textWidths].filter(([name]) => name.endsWith(" protocol"))
      expect(labels.length).toBe(twoBands.links.length)
      for (const [name, ink] of labels) expect(boxes.get(name)!.w, name).toBeGreaterThanOrEqual(ink + 24)
    },
  )
})
