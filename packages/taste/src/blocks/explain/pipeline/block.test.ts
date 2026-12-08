import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { pipeline } from "./testing/measure.js"

const theme = styles[0]!.theme
const wide = { theme, size: formats[0]!.size }
const standard = { theme, size: formats[1]!.size }
const stages = ["Forms", "Collect forms", "Check records", "Classify records", "Index records", "Archive"].map(
  (name) => ({ name }),
)

it("draws two named routes through shared endpoints", () => {
  const layers = layersOf("pipeline", theme, formats[0]!)
  expect(layers.find(({ name }) => name === "Heading")?.chars).toBe("One ledger records routine and flagged claims")
  expect(pipeline["pipeline-stages"](layers)).toEqual([5])
  expect(pipeline["pipeline-routes"](layers)).toEqual([2])
  expect(pipeline["pipeline-forward-handoffs"](layers)).toEqual([100])
  expect(layers.find(({ name }) => name === "Stage: Claims portal")?.chars).toContain("Source")
  expect(layers.find(({ name }) => name === "Stage: Claims ledger")?.chars).toContain("Destination")
})

it("draws six stages on wide and gives 4:3 route-splitting advice", () => {
  const props = { stages, focus: "", split: [], from: "", to: "", workload: "", parallelWorkload: "" }
  expect(() => block("pipeline", props, wide)).not.toThrow()
  expect(() => block("pipeline", props, { ...standard, room: { w: 1248, h: 480 } })).toThrow(/split the route/i)
})

it("requires a named transfer for two endpoints", () => {
  const props = {
    stages: [{ name: "" }, { name: "Archive" }],
    focus: "",
    split: [],
    from: "",
    to: "",
    workload: "",
    parallelWorkload: "",
  }
  expect(() => block("pipeline", props, wide)).toThrow(/name the transfer/i)
  expect(() => block("pipeline", { ...props, transfer: "Send signed forms" }, wide)).not.toThrow()
})

it("fits two six-stage routes with shared endpoints and a long stage name", () => {
  const props = {
    stages: stages.map((stage) => (stage.name === "Check records" ? { name: "Check signed records" } : stage)),
    split: [
      { name: "Read next batch" },
      { name: "Verify signature" },
      { name: "Apply transformation" },
      { name: "Publish index" },
    ],
    from: "Forms",
    to: "Archive",
    workload: "Digital forms",
    parallelWorkload: "Scanned forms",
    focus: "",
  }
  expect(() => block("pipeline", props, { ...wide, room: { w: 1496, h: 480 } })).not.toThrow()
  expect(() => block("pipeline", props, standard)).toThrow(/split the route/i)
})

it("refuses an unknown rejoin and an emphasized stage without a note", () => {
  expect(() => block("pipeline", { to: "Unknown" }, wide)).toThrow(/rejoin/)
  expect(() => block("pipeline", { focus: "Sort claims" }, wide)).toThrow(/brief note/)
})
