import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "./catalog/index.js"
import { formats, styles } from "./variables/index.js"

const { theme } = styles.find(({ id }) => id === "house")!
const { size } = formats.find(({ name }) => name === "wide")!

type Layer = { readonly name: string; readonly x: number; readonly y: number; readonly layer: doom.Resolved }

function layersOf(name: string) {
  const tree = block(name, {}, { theme, size })
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const flat: Layer[] = []
  const walk = (layers: readonly doom.Resolved[], x: number, y: number) => {
    for (const layer of layers) {
      const own = { x: x + layer.box.x, y: y + layer.box.y }
      flat.push({ name: doom.propOf(fold.nodes.get(doom.readNodeId(layer.id)!), "name") ?? "", ...own, layer })
      walk(layer.children, own.x, own.y)
    }
  }
  walk(doom.resolveSlide(fold, slides[0]!, doom.measureWith({})), 0, 0)
  const named = (wanted: string) => {
    const found = flat.find(({ name: each }) => each === wanted)
    if (found === undefined) throw new Error(`${name} draws no layer ${wanted}`)
    return found
  }
  return { flat, named }
}

const sizesOf = ({ layer }: Layer) => (layer.text?.lines ?? []).flatMap((line) => line.runs.map((run) => run.size))
const linesOf = ({ layer }: Layer) =>
  (layer.text?.lines ?? []).filter((line) => line.runs.some((run) => run.text.trim() !== "")).length

describe("stage blocks", () => {
  it.each(["iot-edge", "agent-architecture", "mlops-lifecycle", "streaming-pipeline", "data-pipeline"])(
    "names the parts of %s above caption size when a smaller tile fits the body",
    (name) => {
      const { flat } = layersOf(name)
      const words = new Set(flat.map((each) => each.name).filter((each) => each.endsWith(" words")))
      const names = flat.filter((each) => words.has(each.name.replace(/ name$/u, " words")))
      expect(names.length).toBeGreaterThan(3)
      for (const each of names) expect(Math.min(...sizesOf(each)), each.name).toBeGreaterThan(24)
    },
  )

  it.each([
    ["queue-workers", "invoice-jobs to Worker 1", "invoice-jobs to Worker 2"],
    ["event-driven", "orders to shipping-sub", "orders to email-sub"],
    ["data-pipeline", "tax_raw to Order schema", "tax_raw to Duplicate removal"],
  ])("labels every link of a fan in %s the same way", (name, first, second) => {
    const { named } = layersOf(name)
    expect(linesOf(named(first))).toBe(linesOf(named(second)))
  })

  it("lines the dead-letter queue up with the worker pool it leaves", () => {
    const exit = layersOf("queue-workers").named("Competing workers to dead-invoices").layer
    if (exit.geometry?.kind !== "line") throw new Error("Expected a line")
    const ys = new Set(exit.geometry.points.map(({ y }) => Math.round(y)))
    expect(ys.size).toBe(1)
  })

  it("centres the support agent between the parts that feed it", () => {
    const { named } = layersOf("agent-architecture")
    const middle = (wanted: string) => named(wanted).y + named(wanted).layer.box.h / 2
    expect(middle("Support agent")).toBeCloseTo((middle("Content filter") + middle("Session memory")) / 2, 0)
  })

  it("leaves plain stroke on both sides of an upward alert's label", () => {
    const { named } = layersOf("mlops-lifecycle")
    const alert = named("Drift monitor to Training job")
    if (alert.layer.geometry?.kind !== "line") throw new Error("Expected a line")
    const ys = alert.layer.geometry.points.map(({ y }) => y)
    const run = Math.max(...ys) - Math.min(...ys)
    const label = linesOf(alert) * 31
    console.log("RUN", run - label)
    expect(run - label).toBeGreaterThanOrEqual(80)
  })
})
