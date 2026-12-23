import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { edgeDevices } from "./sample.js"
import { deck, laidBlock } from "../../../testing/laid-block.js"
import { styles } from "../../../variables/index.js"
import { formats } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

describe("rack", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws the edge rack in ${id} at ${format.name} without a problem`, () => {
        const { problems, names, texts } = laidBlock("rack", {}, { theme, size: format.size })
        expect(problems).toEqual([])
        expect(names).toContain("Callout: Server 01")
        expect(Math.min(...texts.flat().map(({ size }) => size))).toBeGreaterThanOrEqual(24)
      })

  it("draws each device across its units at its start unit", () => {
    const { boxes } = laidBlock("rack", {})
    const pitch = (boxes.get("Unit 10")!.y - boxes.get("Unit 20")!.y) / 10
    const storage = boxes.get("Device: Storage shelf")!
    expect(pitch).toBeGreaterThanOrEqual(15)
    expect(storage.h).toBeGreaterThan(5 * pitch - 4)
    expect(storage.h).toBeLessThanOrEqual(5 * pitch)
    expect(boxes.get("Device: UPS 01")!.y - storage.y).toBeCloseTo((31 - 2) * pitch)
  })

  it("draws leaders as level runs that never cross", () => {
    const { boxes, names } = laidBlock("rack", {})
    const runs = names.filter((name) => name.startsWith("Leader")).map((name) => boxes.get(name)!)
    const crossing = runs
      .filter((a) => a.w > a.h)
      .flatMap((flat) =>
        runs.filter(
          (turn) =>
            turn.h > turn.w &&
            turn.x > flat.x + 1 &&
            turn.x + turn.w < flat.x + flat.w - 1 &&
            flat.y > turn.y + 1 &&
            flat.y + flat.h < turn.y + turn.h - 1,
        ),
      )
    expect(runs.length).toBeGreaterThan(0)
    expect(crossing).toEqual([])
  })

  it("labels reserved units in place and keys only the unlabelled filler panels", () => {
    const { names } = laidBlock("rack", {})
    expect(names).toContain("Reserved: Expansion")
    expect(names.some((name) => name.includes("Reserved units"))).toBe(false)
    expect(names.some((name) => name.includes("Installed device"))).toBe(false)
    expect(names.some((name) => name.includes("Filler panel"))).toBe(true)
  })

  it("numbers every fifth unit when 15 px cannot hold every number", () => {
    const { names } = laidBlock("rack", {})
    expect(names).toContain("Unit 5")
    expect(names).not.toContain("Unit 4")
  })

  it.each([
    [{ layers: ["Edge", "Core"] }, "use layers"],
    [{ nodes: ["Login", "Compute"] }, "cluster roles: draw them as a diagram"],
    [{ devices: edgeDevices.map(({ name, role, kind }) => ({ name, role, kind })) }, "its start unit"],
    [
      {
        devices: [
          ...edgeDevices,
          { name: "Dell PowerEdge R660", role: "Server 04", start: 34, units: 1, kind: "device" },
        ],
      },
      "both use unit 34",
    ],
    [{ height: 24 }, "past the top of a 24U rack"],
    [{ devices: [{ name: "Reserved", role: "", start: 20, units: 1, kind: "reserved" }] }, "label unit 20 in place"],
  ])("refuses %j", (props, note) => {
    expect(() => block("rack", props, deck)).toThrow(note)
  })

  it("draws a 24U face at a larger pitch", () => {
    const devices = edgeDevices.filter(({ start }) => start <= 16)
    const { problems, boxes } = laidBlock("rack", { height: 24, devices })
    expect(problems).toEqual([])
    expect((boxes.get("Unit 10")!.y - boxes.get("Unit 12")!.y) / 2).toBeGreaterThan(15)
  })
})

const servers = (height: number, count: number) => ({
  height,
  devices: Array.from({ length: count }, (_, at) => ({
    name: "Dell R660",
    role: `Server ${String(at + 1)}`,
    start: at + 1,
    units: 1,
    kind: "device",
  })),
})

it("notes a tall rack and a tenth callout, and refuses each when it cannot fit in px", () => {
  expect(notedDraw("rack", {}).notes).toEqual([])
  const tall = notedDraw("rack", servers(48, 2))
  expect(tall.notes).toEqual([{ field: "height", code: "block-count", note: expect.stringContaining("48 units") }])
  expect(tall.refused).toMatch(/^box: .*px of height/)
  const named = notedDraw("rack", servers(42, 12))
  expect(named.notes).toEqual([{ field: "devices", code: "block-count", note: expect.stringContaining("12 devices") }])
  expect(named.refused).toMatch(/^devices: .*px too close/)
})
