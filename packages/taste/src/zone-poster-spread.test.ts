import { describe, expect, it } from "vitest"

import type { ZonePart } from "./families/zones/index.js"
import { styles } from "./variables/index.js"
import { posterDrawing, type PosterInput } from "./testing/zone-poster-drawing.js"

const part = (name: string, layer: string, does: string): ZonePart => ({
  name,
  layer,
  type: "Container",
  technology: "",
  does,
})

const threeZones: PosterInput = {
  parts: [
    part("Web application", "Web EC2", "×2 instances, one per host"),
    part("API application", "API task", "×3 tasks"),
    part("Database primary", "Aurora primary", "Reads and writes"),
    part("Database replica", "Aurora replica", "Read only"),
  ],
  zones: [
    { name: "VPC", icon: "" },
    { name: "Web servers ×2", icon: "", within: "VPC" },
    { name: "Web EC2", icon: "", within: "Web servers ×2" },
    { name: "API service ×3", icon: "", within: "VPC" },
    { name: "API task", icon: "", within: "API service ×3" },
    { name: "Aurora", icon: "", within: "VPC" },
    { name: "Aurora primary", icon: "", within: "Aurora" },
    { name: "Aurora replica", icon: "", within: "Aurora" },
  ],
  links: [
    { from: "Web application", to: "API application", over: "HTTPS" },
    { from: "API application", to: "Database primary", over: "SQL" },
    { from: "Database primary", to: "Database replica", over: "Aurora storage" },
  ],
  spread: true,
}

describe("an unbanded poster with three column zones and spread on", () => {
  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "draws with no layout or line problem, text at 24 px or more and crossings in the cap in %s",
    (_, theme) => {
      const { problems, sizes, crossings } = posterDrawing(theme, threeZones)
      expect(problems).toEqual([])
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24)
      expect(crossings).toBeLessThanOrEqual(9)
    },
  )

  it("spreads linked cards a card width or an even share of the free width apart", () => {
    const { boxes, cardWidth, room } = posterDrawing(styles[0]!.theme, threeZones)
    const cards = threeZones.parts.map(({ name }) => boxes.get(name)!)
    const used = cards.reduce((sum, { w }) => sum + w, 0)
    const share = (room - used) / (cards.length - 1)
    for (const { from, to } of threeZones.links) {
      const left = boxes.get(from)!
      const right = boxes.get(to)!
      expect(right.x - (left.x + left.w), `${from} to ${to}`).toBeGreaterThanOrEqual(Math.min(cardWidth, share))
    }
  })

  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "keeps each protocol on one line and on its lane inside the frames in %s",
    (_, theme) => {
      const { lines, boxes } = posterDrawing(theme, threeZones)
      const frame = boxes.get("VPC")!
      for (const { from, to, over } of threeZones.links) {
        expect(
          lines.some((line) => line.includes(over)),
          over,
        ).toBe(true)
        const label = boxes.get(`${from} to ${to} protocol`)!
        expect(label.y + label.h, over).toBeLessThanOrEqual(frame.y + frame.h)
        expect(label.x + label.w, over).toBeLessThanOrEqual(frame.x + frame.w)
      }
    },
  )
})
