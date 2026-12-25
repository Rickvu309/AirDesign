import { callTool, type Session } from "@airdesign/agent"
import * as doom from "@airdesign/doom"
import { loadFontLayout } from "@airdesign/fonts"
import { beforeAll, describe, expect, it } from "vitest"

import { corpusDeck, corpusHost, prelude } from "./testing/findings-corpus.js"
import { printPlainly } from "../platform/testing/plain-prints.js"

printPlainly()

const bound = 2_000

const timed = async <T>(work: () => Promise<T>) => {
  const before = process.threadCpuUsage()
  const result = await work()
  const { user, system } = process.threadCpuUsage(before)
  return { result, ms: (user + system) / 1000 }
}

const eyeParts = `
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
`

const studioOf = `{ materials: ["Plastic", "Copper", "Brass", "Glass", "Enamel", "Rubber"].map((name) => ({ name, finish: name.toLowerCase() })), exposure: 1.1, ground: 0 }`

const eye = (azimuth: number) => `
${eyeParts}
insert({ kind: "block", block: "figure", parent: first, parts,
  pins: [{ on: "Cornea", label: "Cornea bends light" }, { on: "Lens", label: "Lens adjusts focus" }],
  camera: { azimuth: ${String(azimuth)}, elevation: 14 },
  studio: ${studioOf} })
`

const turned = (azimuth: number) => `
const figure = get().layers.split("\\n").find((line) => line.includes("block=")).trim().split(" ")[0]
update({ target: figure, props: { camera: { azimuth: ${String(azimuth)}, elevation: 20 } } })
`

const cup = (azimuth: number) => `
insert({ kind: "block", block: "figure", parent: get().slides[0], box: { x: 1280, y: 200, w: 600, h: 600 },
  parts: [{ name: "Cup", material: "Enamel", shape: { kind: "lathe", profile: [[0, 0], [20, 0], [24, 30], [0, 30]], segments: 24 } }],
  camera: { azimuth: ${String(azimuth)}, elevation: 25 },
  studio: { materials: [{ name: "Enamel", finish: "enamel" }] } })
`

const figureId = `get().layers.split("\\n").find((line) => line.includes("block=figure")).trim().split(" ")[0]`

type Answer = { readonly ok: boolean; readonly note?: string; readonly deck?: string }

function agentOn(account: string, decks: ReadonlyMap<string, doom.Doom> = new Map()) {
  const { host, memory } = corpusHost("consulting", decks)
  let calls = 0
  const session: Session = { agent: account, mint: () => `${account}${String(calls)}` }
  const run = async (script: string, deck?: string) => {
    calls += 1
    session.once = `${account}-${String(calls)}`
    const { fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      { ...host, account },
    )
    return fields as Answer
  }
  return { run, saved: () => [...memory.decks.values()][0]! }
}

let lane = 0

async function coldEye(azimuth: number, marked = "") {
  const { run, saved } = agentOn(`cold-${String((lane += 1))}`)
  const { deck } = await run('createDeck({ style: "consulting" })')
  const made = await run(
    `${eyeParts}\ninsert({ kind: "block", block: "figure", parent: get().slides[0], parts, box: { x: 40, y: 160, w: 1200, h: 800 }, camera: { azimuth: ${String(azimuth)}, elevation: 14 }, pins: [{ on: "Cornea", label: "Cornea bends light" }], studio: ${studioOf} })\n${marked}`,
    deck,
  )
  expect(made, made.note).toMatchObject({ ok: true })
  for (const turn of [1, 2, 3, 4]) {
    const evicted = await run(`${cup(azimuth + turn)}`, deck)
    expect(evicted, evicted.note).toMatchObject({ ok: true })
  }
  return { run, deck: deck!, saved }
}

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

describe("a studio figure whose print is no longer kept", () => {
  it.each([
    ["resized", 131, `update({ target: ${figureId}, box: { w: 1150, h: 760 } })`],
    ["restyled with the deck", 143, `variables({ size: { w: 1440, h: 1080 } })`],
  ])("is %s without holding the thread past the bound", { timeout: 300_000 }, async (_, azimuth, script) => {
    const { run, deck } = await coldEye(azimuth)
    const done = await timed(() => run(script, deck))
    expect(done.result, done.result.note).toMatchObject({ ok: true })
    expect(done.ms).toBeLessThan(bound)
  })

  it(
    "is moved, and its slide's check reads a number typed into its label, without holding the thread past the bound",
    { timeout: 300_000 },
    async () => {
      const label = `get({ target: ${figureId} }).layers.split("\\n").find((line) => line.includes("Cornea bends")).trim().split(" ")[0]`
      const { deck, saved } = await coldEye(137, `update({ target: ${label}, text: "Cornea bends light 12 degrees" })`)
      const read = doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(saved()))))!
      const { run } = agentOn("reopened", new Map([[deck, read]]))
      const done = await timed(() => run(`update({ target: ${figureId}, box: { x: 160 } })`, deck))
      expect(done.result, done.result.note).toMatchObject({ ok: true })
      expect(done.ms).toBeLessThan(bound)
    },
  )
})
