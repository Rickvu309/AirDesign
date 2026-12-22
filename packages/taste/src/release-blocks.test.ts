import { describe, expect, it } from "vitest"
import { block } from "./catalog/index.js"
import { styles } from "./variables/index.js"
import { notedDraw } from "./testing/noted-draw.js"
import { formats } from "./variables/index.js"

const { theme } = styles[0]!
const deck = { theme, size: formats[0]!.size }
const part = (name: string, layer: string, lane: string, type: string, does = "Runs") => ({
  name,
  layer,
  lane,
  type,
  technology: "GitLab CI",
  does,
})
const link = (from: string, to: string, says: string) => ({ from, to, says, over: "ECR" })

const textOf = (name: string, props: object) => {
  const drawn = notedDraw(name, props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  return drawn.notes.map(({ note }) => note).join("\n")
}

describe("ci-cd-pipeline", () => {
  const release = [
    part("Image build", "Build", "Staging", "Build"),
    part("Unit tests", "Test gates", "Staging", "Test gate"),
    part("Staging", "Deploy", "Staging", ""),
    part("Production", "Deploy", "Production", ""),
  ]
  const steps = [
    link("Image build", "Unit tests", "Pushes api:1.8"),
    link("Unit tests", "Staging", "Deploys api:1.8"),
    link("Staging", "Production", "Promotes api:1.8"),
  ]

  it("draws one artifact promoted down its environment lanes", () => {
    expect(() => block("ci-cd-pipeline", { elements: release, links: steps }, deck)).not.toThrow()
  })

  it("names pipeline for stages with no versioned artifact", () => {
    const generic = steps.map((step) => ({ ...step, says: step.says.replace(" api:1.8", " code") }))
    const plain = release.map((each) => ({ ...each, type: each.type === "Test gate" ? "" : each.type }))
    expect(textOf("ci-cd-pipeline", { elements: plain, links: generic })).toContain("use pipeline")
  })

  it("names stage-gate for gates with no versioned artifact", () => {
    const generic = steps.map((step) => ({ ...step, says: step.says.replace(" api:1.8", " code") }))
    expect(textOf("ci-cd-pipeline", { elements: release, links: generic })).toContain("use stage-gate")
  })

  it("names mlops-lifecycle for a model release", () => {
    const model = release.map((each, index) => (index === 0 ? { ...each, name: "Model training" } : each))
    const renamed = steps.map((step) => ({ ...step, from: step.from === "Image build" ? "Model training" : step.from }))
    expect(textOf("ci-cd-pipeline", { elements: model, links: renamed })).toContain("mlops-lifecycle shows better")
  })

  it("notes a promotion that loses the artifact", () => {
    const lost = steps.map((step) => (step.to === "Production" ? { ...step, says: "Promotes release" } : step))
    expect(textOf("ci-cd-pipeline", { elements: release, links: lost })).toContain(
      'Staging to Production does not say which release it moves. Name it, such as "Promotes api:1.8"',
    )
  })
})

describe("migration-flow", () => {
  const move = [
    part("orders", "On premises", "Before cutover", "Source"),
    part("AWS DMS", "Migration tool", "Before cutover", "Migration tool", "Full load, then sync"),
    part("orders replica", "Cloud target", "Before cutover", "Target"),
    part("orders primary", "Cloud target", "After cutover", "Live"),
  ]
  const steps = [
    link("orders", "AWS DMS", "Reads redo logs"),
    link("AWS DMS", "orders replica", "Applies changes"),
    link("orders replica", "orders primary", "Cutover: repoint app"),
  ]

  it("draws the move with its cutover straight down to the live destination", () => {
    expect(() => block("migration-flow", { elements: move, links: steps }, deck)).not.toThrow()
  })

  it("names data-pipeline and migration-current-target without the three roles", () => {
    const direct = [
      ...move.filter(({ layer }) => layer !== "Migration tool"),
      part("customers", "On premises", "Before cutover", "Source"),
    ]
    const copied = [
      link("orders", "orders replica", "Copies rows"),
      link("customers", "orders replica", "Copies rows"),
      steps[2]!,
    ]
    expect(textOf("migration-flow", { elements: direct, links: copied })).toContain(
      "For general data movement, use data-pipeline. To compare current and target architectures, use migration-current-target",
    )
  })

  it("notes a tool with no transfer mode", () => {
    const silent = move.map((each) => (each.name === "AWS DMS" ? { ...each, does: "" } : each))
    expect(textOf("migration-flow", { elements: silent, links: steps })).toContain(
      '"AWS DMS" does not name its transfer mode. Put it in does, such as "Full load, then sync".',
    )
  })

  it("notes a move with no cutover", () => {
    expect(textOf("migration-flow", { elements: move, links: steps.slice(0, 2) })).toContain(
      "no link shows the replicated target becoming the live destination",
    )
  })
})
