import { catalog, projectTools } from "@airdesign/catalog"
import { callTool, type DeckHost, type Session } from "@airdesign/agent"
import { operations } from "@airdesign/agent/testing/evals"
import * as doom from "@airdesign/doom"
import { loadFontLayout } from "@airdesign/fonts"
import { beforeAll, expect, it } from "vitest"

import { corpusHost } from "./testing/findings-corpus.js"

const bound = 2_000
const headroom = 1_000
const turnsAnswered = 2
const style = "consulting"

const threadMs = () => {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}

type Answered = { readonly ok: boolean; readonly note?: string; readonly deck?: string; readonly result?: unknown }

function caller(host: DeckHost, agent: string) {
  let calls = 0
  const session: Session = { agent, mint: () => `${agent}${String(calls)}` }
  return async (tool: string, input: Readonly<Record<string, unknown>>): Promise<Answered> => {
    calls += 1
    session.once = `${agent}-${String(calls)}`
    return (await callTool(tool, input, session, host)).fields as Answered
  }
}

async function held<T>(work: () => Promise<T>, other: () => Promise<unknown>) {
  let last = threadMs()
  let longest = 0
  let done = false
  const tick = () => {
    const now = threadMs()
    longest = Math.max(longest, now - last)
    last = now
    if (!done) setImmediate(tick)
  }
  setImmediate(tick)
  const waits: number[] = []
  const asking = (async () => {
    while (!done) {
      const asked = performance.now()
      await new Promise<void>((resolve) => setImmediate(resolve))
      await other()
      waits.push(performance.now() - asked)
    }
  })()
  const result = await work()
  done = true
  await asking
  tick()
  return { result, longest, waits }
}

const waterfall = (count: number) => ({
  block: "waterfall",
  props: { steps: Array.from({ length: count }, (_, at) => [`s${String(at)}`, at % 2 === 0 ? 3 : -2]) },
})
const charts = ["column", "line", "bar", "stacked-column", "mekko", "area", "table", "gantt"]
const wide = { w: 24_200, h: 1_080 }
const frames = 8

async function crafted() {
  const { memory, host } = corpusHost(style)
  const call = caller(host, "maker")
  const deck = (await call("airdesign_execute", { script: `createDeck({ style: "${style}" })` })).deck!
  await call("airdesign_execute", {
    deck,
    script: `variables({ size: { w: ${String(wide.w)}, h: ${String(wide.h)} } })`,
  })
  for (let at = 0; at < 40; at += 8) {
    const script = charts
      .map((name) => `insert({ kind: "block", block: "${name}", parent: insert({ kind: "slide" }) })`)
      .join("\n")
    const made = await call("airdesign_execute", { deck, script })
    if (!made.ok) throw new Error(String(made.note))
  }
  const fold = [...memory.decks.values()][0]!
  const slide = doom.slidesOf(fold)[0]!.id
  return { deck, slide, fold }
}

type Crafted = Awaited<ReturnType<typeof crafted>>

function planted({ slide }: Crafted, steps: number, count = frames) {
  const box = { x: 100, y: 200, w: 22_000, h: 600, rotation: 0, flipH: false, flipV: false }
  const label = { x: 10, y: 10, w: 200, h: 60, rotation: 0, flipH: false, flipV: false }
  let after: string | null = null
  return Array.from({ length: count }, (_, at) => {
    const [frame, plot, text] = [`p:${String(at)}`, `g:${String(at)}`, `q:${String(at)}`]
    after = doom.orderKeyBetween(after as never, null)
    return [
      { node: frame, prop: "type", value: "frame" },
      { node: frame, prop: "parent", value: { id: slide, at: after } },
      { node: frame, prop: "box", value: box },
      { node: frame, prop: "origin", value: waterfall(steps) },
      { node: plot, prop: "type", value: "frame" },
      { node: plot, prop: "parent", value: { id: frame, at: doom.orderKeyBetween(null, null) } },
      { node: plot, prop: "name", value: "Plot" },
      { node: plot, prop: "box", value: label },
      { node: text, prop: "type", value: "shape" },
      { node: text, prop: "parent", value: { id: plot, at: doom.orderKeyBetween(null, null) } },
      { node: text, prop: "name", value: "Value: s0" },
      { node: text, prop: "box", value: label },
      { node: text, prop: "text", value: doom.textFromMarkdown("+9", "body") },
      { node: text, prop: "hand.text.chars", value: true },
    ]
  }).flat()
}

const lineBreaks = doom.limits.paragraphs
const texts = 600

function textsPlanted({ slide }: Crafted) {
  const width = Math.floor(doom.limits.valueBytes / lineBreaks) - 1
  const chars = Array.from({ length: lineBreaks }, () => "a".repeat(width)).join("\n")
  const value = {
    chars,
    spans: Array.from({ length: doom.limits.spans }, (_, at) => ({
      end: Math.round(((at + 1) * chars.length) / doom.limits.spans),
      ...(at % 2 === 0 ? { bold: true } : {}),
    })),
    paras: chars.split("\n").map(() => ({})),
    style: "body",
    resize: "height",
    alignV: "top",
  }
  let after: string | null = null
  return Array.from({ length: texts }, (_, at) => {
    const node = `p:${String(at)}`
    after = doom.orderKeyBetween(after as never, null)
    return [
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: { id: slide, at: after } },
      { node, prop: "box", value: { x: 10 + at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false } },
      { node, prop: "sizing", value: { w: "fixed", h: "hug" } },
      { node, prop: "text", value },
    ]
  }).flat()
}

const targets = ({ layers }: Swept) =>
  JSON.stringify(Array.from({ length: 100 }, (_, at) => layers[at % layers.length]))

type Swept = Crafted & { readonly layers: readonly string[] }

const own = "example"

const longWords =
  "elegant warm serif retro calm luxury playful bold tech rounded kids sport menu law beer jazz ".repeat(1_000)

const stackedMarks = '"elegant serif a" + "\\u0301\\u0323".repeat(80_000)'

const worst: Readonly<Record<string, ((at: Swept) => string) | typeof own>> = {
  insert: () =>
    `insert({ kind: "block", block: "waterfall", parent: slide, box: { x: 100, y: 200, w: 1720, h: 600 }, steps: ${JSON.stringify(waterfall(300).props.steps)} })`,
  draw: () =>
    `draw({ parent: slide, paths: [{ points: Array.from({ length: ${String(doom.limits.svgElements)} }, (_, i) => [i, 300 + i % 2]) }] })`,
  replace: () =>
    `replace({ target: "p:0", kind: "block", block: "waterfall", steps: ${JSON.stringify(waterfall(300).props.steps)} })`,
  balance: (at) => `balance({ targets: ${targets(at)} })`,
  define: () => `define({ name: "planted", target: "p:0", slots: {} })`,
  ungroup: () => `ungroup({ target: "p:0" })`,
  update: () => `update({ target: "p:0", box: { w: 700, h: 400 } })`,
  move: (at) => `move({ targets: ${targets(at)}, box: { x: 10, y: 200, w: 22100, h: 600 } })`,
  reorder: (at) => `reorder({ targets: ${targets(at)}, direction: "front" })`,
  remove: (at) => `remove({ targets: ${targets(at)} })`,
  group: (at) => `group({ targets: ${targets(at)} })`,
  copy: (at) => `copy({ targets: ${targets(at)} })`,
  variables: () => "variables({ colors: { accent1: variables({}).colors.accent2 } })",
  get: () => `get({ target: slide })`,
  findings: () => `findings({ target: slide })`,
  floorPlan: () =>
    `floorPlan({ rooms: Array.from({ length: 8 }, (_, i) => {
      const x = -98 + 24.5 * i
      return {
        name: "Hall " + i,
        outline: [[x, 0], [x, 24.4], [x + 24.4, 24.4], [x + 24.4, 0]],
        doors: Array.from({ length: 24 }, (_, at) => ({ wall: 1, at, width: 0.9 })),
        windows: Array.from({ length: 24 }, (_, at) => ({ wall: 3, at, width: 0.9 })),
        furniture: Array.from({ length: 24 }, (_, k) => ({
          kind: "stairL", at: [x + 2 + k % 6 * 4, 3 + Math.floor(k / 6) * 5], size: [3, 4]
        }))
      }
    }) }).areas`,
  fonts: () => `fonts({ query: ${stackedMarks}, count: 24 })`,
  looks: () => `looks({ query: ${stackedMarks}, count: 24 })`,
  palettes: () => `palettes({ query: ${JSON.stringify(longWords)}, count: 24 })`,
  find: own,
  icons: own,
  shapes: own,
  importModel: own,
  people: own,
  screenshot: own,
  exportDeck: own,
  template: own,
  templates: own,
  makeTemplate: own,
  publishTemplate: own,
  templateAccess: own,
  presentLink: own,
  shareLink: own,
  share: own,
  unshare: own,
  uploadLink: own,
  photo: own,
  photos: own,
  createDeck: own,
  admin: own,
  credits: own,
  handleFeedback: own,
  act: own,
  animate: own,
  camera: own,
  same: own,
  format: own,
  shift: own,
  split: own,
  recording: own,
}

const tools: Readonly<Record<string, (at: Crafted) => Readonly<Record<string, unknown>>>> = {
  airdesign_get_app_state: () => ({}),
  airdesign_read_skill: () => ({ name: "air-mode" }),
  airdesign_get_style: () => ({ style }),
  airdesign_send_feedback: () => ({ text: "A note." }),
  airdesign_stop_run: ({ deck }) => ({ deck, runId: "run" }),
  airdesign_undo_run: ({ deck }) => ({ deck, runId: "run" }),
}

let made: Crafted

beforeAll(async () => {
  await loadFontLayout()
  made = await crafted()
}, 600_000)

type Shape = { readonly shape: string; readonly steps: number; readonly most: number; readonly draws: boolean }

const shapes: readonly Shape[] = [
  { shape: "honest", steps: 128, most: bound, draws: true },
  { shape: "crafted", steps: 490, most: bound + headroom, draws: true },
  { shape: "planted past one drawing", steps: 998, most: bound, draws: false },
]

const textShape = {
  shape: `${String(texts)} texts at the most paragraphs and changes of style`,
  steps: 0,
  most: bound,
  draws: true,
}

async function plantedOn(steps: number, count: number) {
  const { host, memory } = corpusHost(style, new Map([[made.deck, made.fold]]))
  const plant = await host.edit(
    made.deck as never,
    {
      once: "tab-plant",
      author: { kind: "person", id: "tab" },
      writes: steps === 0 ? textsPlanted(made) : planted(made, steps, count),
    } as never,
  )
  if (!plant.ok) throw new Error(JSON.stringify(plant))
  return { host, fold: [...memory.decks.values()][0]! }
}

const seenBefore = new Map<number, doom.Doom>()

async function hostAt(steps: number, count: number, fresh: boolean) {
  const known = fresh ? undefined : seenBefore.get(steps)
  if (known !== undefined) return corpusHost(style, new Map([[made.deck, known]])).host
  const { host, fold } = await plantedOn(steps, count)
  if (!fresh) seenBefore.set(steps, fold)
  return host
}

async function measured(
  send: (call: ReturnType<typeof caller>, deck: string) => Promise<Answered>,
  steps: number,
  { count = frames, fresh = true }: { readonly count?: number; readonly fresh?: boolean } = {},
) {
  const host = await hostAt(steps, count, fresh)
  const other = corpusHost(style)
  const second = caller(other.host, "second")
  await second("airdesign_execute", { script: `createDeck({ style: "${style}" })` })
  return held(
    () => send(caller(host, "agent"), made.deck),
    () => second("airdesign_get_app_state", {}),
  )
}

const verbs = Object.keys(operations)

async function swept({ verb, steps, most }: { readonly verb: string; readonly steps: number; readonly most: number }) {
  const declared = worst[verb]!
  const layers = steps === 0 ? Array.from({ length: texts }, (_, at) => `p:${String(at)}`) : ["p:0"]
  const script =
    declared === own
      ? (operations as Record<string, { example: string }>)[verb]!.example
      : declared({ ...made, layers })
  const { longest, waits, result } = await measured(
    (call, deck) => call("airdesign_execute", { deck, script: `const slide = "${made.slide}"\n${script}` }),
    steps,
    { fresh: declared !== own },
  )
  const said = `${verb} ${result.ok ? "landed" : String(result.note)}`
  expect(longest, said).toBeLessThan(most)
  expect(waits.length, said).toBeGreaterThan(0)
  expect(
    waits.reduce((slowest, wait) => Math.max(slowest, wait), 0),
    said,
  ).toBeLessThan(most * turnsAnswered)
}

it("names a worst call, or its own example, for every operation, and every tool", () => {
  expect(Object.keys(worst).filter((verb) => !verbs.includes(verb))).toEqual([])
  expect(verbs.filter((verb) => !Object.hasOwn(worst, verb))).toEqual([])
  expect(
    projectTools(catalog)
      .map(({ name }) => name)
      .filter((name) => name !== "airdesign_execute")
      .sort(),
  ).toEqual(Object.keys(tools).sort())
})

it.for(shapes.flatMap((shape) => verbs.map((verb) => ({ ...shape, verb }))))(
  "holds the thread under the bound for the worst $verb an agent can send on $shape charts, while a second account is answered",
  { timeout: 600_000 },
  swept,
)

it.for(verbs.map((verb) => ({ ...textShape, verb })))(
  "holds the thread under the bound for the worst $verb an agent can send on a slide of $shape, while a second account is answered",
  { timeout: 600_000 },
  swept,
)

it.for(Object.keys(tools))(
  "holds the thread under the bound for the worst %s call",
  { timeout: 600_000 },
  async (tool) => {
    const { longest } = await measured((call) => call(tool, tools[tool]!(made)), shapes[0]!.steps)
    expect(longest).toBeLessThan(bound)
  },
)

it.for(shapes.flatMap((shape) => [1, frames].map((count) => ({ ...shape, count }))))(
  "reads the numbers typed into $count planted $shape charts, reporting one or naming the slide it left, within the bound",
  { timeout: 600_000 },
  async ({ count, steps, most, draws }) => {
    const { longest, result } = await measured(
      (call, deck) => call("airdesign_execute", { deck, script: `findings({ target: "${made.slide}" })` }),
      steps,
      { count },
    )
    const said = JSON.stringify(result)
    expect(longest, said.slice(0, 400)).toBeLessThan(most)
    if (!draws)
      expect(said).toMatch(/more data than one block can draw, so (it keeps its|they keep their) last drawing/u)
    else if (count === 1) expect(said).toContain('"code":"stale-number"')
    else expect(said).toMatch(/"code":"stale-number"|"stale-number":\d|went unchecked against their data/u)
  },
)
