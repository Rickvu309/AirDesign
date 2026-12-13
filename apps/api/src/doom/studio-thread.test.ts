import { loadFontLayout } from "@airdesign/fonts"
import { beforeAll, expect, it } from "vitest"

import { corpusDeck, prelude } from "./testing/findings-corpus.js"

const bound = 2_000

const timed = async <T>(work: () => Promise<T>) => {
  const before = process.threadCpuUsage()
  const result = await work()
  const { user, system } = process.threadCpuUsage(before)
  return { result, ms: (user + system) / 1000 }
}

const eye = (azimuth: number) => `
const parts = []
const add = (name, material, shape, at = [0, 0, 0], options = {}) => parts.push({ name, material, shape, at, ...options })
const section = (name, material, profile) =>
  add(name, material, { kind: "lathe", profile, sweep: 180, segments: 48 }, [0, parts.length * 0.06, 0], { rotate: [180, 90, 0] })
const arc = (r, start, end) => Array.from({ length: 33 }, (_, i) => {
  const a = ((start + ((end - start) * i) / 32) * Math.PI) / 180
  return [r * Math.cos(a), r * Math.sin(a)].map((n) => Math.round(n * 1000) / 1000)
})
const coat = (name, material, r, inner, start) => section(name, material, [...arc(r, start, 180), ...arc(inner, 180, start)])
coat("Sclera", "Plastic", 40, 37, 32)
coat("Choroid", "Copper", 37, 35, 38)
coat("Retina", "Brass", 35, 33, 58)
section("Cornea", "Glass", [[33.92, 21.2], [39, 17], [42, 12], [44, 6], [44.6, 0], [42.6, 0], [42, 6], [40, 11], [37, 15], [31.38, 19.61]])
section("Iris", "Enamel", [[30, 21], [32, 5], [30.3, 5], [27, 20]])
section("Ciliary body", "Rubber", [[31.38, 19.61], [29, 23], [20, 31], [17, 29], [22, 22], [28, 18]])
add("Lens", "Glass", { kind: "sphere", radius: 16, segments: 64 }, [-22, 0, 0], { scale: [0.5, 1, 1] })
add("Optic nerve", "Brass", { kind: "tube", radius: 6, segments: 48, points: [[34, -6, 0], [44, -6, -9], [53, -9, -13], [67, -10, -14]] })
insert({ kind: "block", block: "figure", parent: first, parts,
  pins: [{ on: "Cornea", label: "Cornea bends light" }, { on: "Lens", label: "Lens adjusts focus" }],
  camera: { azimuth: ${String(azimuth)}, elevation: 14 },
  studio: { materials: ["Plastic", "Copper", "Brass", "Glass", "Enamel", "Rubber"].map((name) => ({ name, finish: name.toLowerCase() })), exposure: 1.1, ground: 0 } })
`

const turned = (azimuth: number) => `
const figure = get().layers.split("\\n").find((line) => line.includes("block=")).trim().split(" ")[0]
update({ target: figure, props: { camera: { azimuth: ${String(azimuth)}, elevation: 20 } } })
`

beforeAll(async () => {
  await loadFontLayout()
})

it(
  "paints a new studio figure and turns its camera without holding the thread past the bound",
  { timeout: 300_000 },
  async () => {
    const read = await corpusDeck()
    const made = await timed(() => read(`${prelude}\n${eye(112)}`))
    expect(made.result).not.toHaveProperty("refused")
    expect(made.ms).toBeLessThan(bound)
    const turn = await timed(() => read(`${prelude}\n${turned(64)}`))
    expect(turn.result).not.toHaveProperty("refused")
    expect(turn.ms).toBeLessThan(bound)
  },
)
