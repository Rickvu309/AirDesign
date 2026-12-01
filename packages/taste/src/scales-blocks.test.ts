import { describe, expect, it } from "vitest"

import { block, formats, styles } from "./index.js"
import { centre, drawn } from "./testing/drawn-chart.js"
import { refusal } from "./testing/refusal.js"

describe("peer strip", () => {
  it("puts tied names at one value and draws the benchmark separately", () => {
    const sample = drawn("peer-strip", {
      peers: [
        ["Our depot", 8],
        ["South depot", 8],
        ["West depot", 4],
        ["East depot", null],
      ],
      focus: "Our depot",
      benchmark: 6,
    })
    for (const name of ["Our depot", "South depot"]) {
      expect(centre(sample.at(`Peer: ${name}`))).toBeCloseTo(centre(sample.at("Value: 8")))
    }
    expect(sample.text("Missing peers").chars.replace(/\s/gu, " ")).toContain("East depot")
    expect(centre(sample.at("Benchmark rule"))).toBeLessThan(centre(sample.at("Value: 8")))
  })

  it("fits eight densely spaced peers and a benchmark in a 920 px box across styles and formats", () => {
    const peers = [
      ["Northern distribution partner", 90],
      ["Central dispatch", 90.1],
      ["Airfield intake", 90.2],
      ["Former partner", 90.3],
      ["North hub", 90.4],
      ["Western partner", 90.5],
      ["Local service centre", 97],
      ["Southern distribution partner", 100],
    ]
    for (const { theme } of styles)
      for (const { size } of formats)
        expect(() =>
          block("peer-strip", { peers, benchmark: 90.15 }, { theme, size, room: { w: 920, h: 310 } }),
        ).not.toThrow()
  })

  it("refuses a missing focal value and names the alternative for excess peers", () => {
    expect(
      refusal("peer-strip", {
        peers: [
          ["North hub", null],
          ["South hub", 4],
        ],
      }).field,
    ).toBe("focus")
    expect(refusal("peer-strip", { peers: Array.from({ length: 9 }, (_, at) => [String(at), at]) }).message).toContain(
      "dot plot",
    )
  })
})

describe("trade-off scale", () => {
  it("draws the selected point as a circle larger than the other points", () => {
    const sample = drawn("trade-off-scale", {})
    const mark = sample.at("Selected mark")
    expect(mark.w).toBe(mark.h)
    expect(mark.w).toBeGreaterThan(sample.at("Point: 1").w)
  })

  it("keeps the poles when the selection is pending", () => {
    const sample = drawn("trade-off-scale", { position: null })
    expect(sample.text("Left pole").chars).toBe("Centralized")
    expect(sample.text("Right pole").chars).toBe("Decentralized")
    expect(sample.has("Selected mark")).toBe(false)
    expect(sample.text("Choice").chars).toBe("Decision pending")
  })

  it("fits five named levels at the named scale minimum in editorial", () => {
    const theme = styles.find(({ id }) => id === "editorial")!.theme
    expect(() =>
      block(
        "trade-off-scale",
        {
          levels: ["Centralized", "Shared schedule", "Local exceptions", "Local schedules", "Decentralized"],
          position: 2,
        },
        { theme, size: formats[0]!.size, room: { w: 984, h: 330 } },
      ),
    ).not.toThrow()
  })

  it("names the alternative for excess named levels", () => {
    expect(refusal("trade-off-scale", { levels: ["A", "B", "C", "D", "E", "F"] }).message).toContain("options table")
  })
})

describe("maturity assessment", () => {
  it("identifies both statuses at a shared level and keeps a known counterpart", () => {
    const sample = drawn("maturity-assessment", {
      areas: [
        { name: "Intake", current: "2", target: "2" },
        { name: "Dispatch", current: "", target: "3" },
      ],
    })
    expect(sample.text("Both: Intake").chars).toBe("Both")
    expect(sample.text("Missing: Dispatch").chars).toBe("Not assessed")
    expect(sample.text("Target: Dispatch").chars).toBe("Target")
  })

  it("names the alternative for excess capabilities", () => {
    expect(
      refusal("maturity-assessment", {
        areas: Array.from({ length: 8 }, (_, at) => ({ name: String(at), current: "1", target: "1" })),
      }).message,
    ).toContain("maturity ladder")
  })
})
