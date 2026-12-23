import type { DeckId } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "../index.js"
import { memoryDecks, started } from "../testing/memory-decks.js"

type Box = { x: number; y: number; w: number; h: number }
type Drawing = {
  scale: number
  stages: { name: string; amount: number; box: Box; label?: Box }[]
  flows: { d: string; run?: Box; label?: Box }[]
}

const box = { x: 96, y: 240, w: 1728, h: 720 }
const reach = [1000, 910, 640, 600, 410, 370]
const names = ["Email", "Code", "Workspace", "Invite", "Project", "Finish"]
const label = { w: 200, h: 32 }
const signup = {
  box,
  stages: names.map((name) => ({ name, label })),
  flows: names.slice(1).flatMap((to, at) => [
    { from: names[at], to, amount: reach[at + 1] },
    { from: names[at], amount: reach[at]! - reach[at + 1]!, label },
  ]),
}
const notes = {
  box,
  stages: ["New", "Write", "Share", "Link", "Open"].map((name) => ({ name, label: { w: 180, h: 60 } })),
  flows: [
    { from: "New", to: "Write", amount: 62 },
    { from: "New", amount: 38 },
    { from: "Write", to: "Share", amount: 31 },
    { from: "Write", amount: 31 },
    { from: "Share", to: "Link", amount: 31, becomes: 93 },
    { from: "Link", to: "Open", amount: 47 },
    { from: "Link", amount: 46 },
    { from: "Open", to: "New", amount: 14, label: { w: 400, h: 32 } },
    { from: "Open", amount: 24, label: { w: 300, h: 60 } },
    { from: "Open", amount: 9, label: { w: 150, h: 60 } },
  ],
}
const camera = {
  box,
  stages: ["Paid", "Seller", "Fees", "Kept", "Card", "Check"].map((name) => ({ name, label: { w: 260, h: 60 } })),
  flows: [
    { from: "Paid", to: "Seller", amount: 920 },
    { from: "Paid", to: "Fees", amount: 130 },
    { from: "Fees", to: "Kept", amount: 79 },
    { from: "Fees", to: "Card", amount: 31 },
    { from: "Fees", to: "Check", amount: 20 },
  ],
}

async function run(script: string) {
  const decks = memoryDecks(started)
  let calls = 0
  const session: Session = { agent: "flow", mint: () => "minted" }
  const call = async (args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return (await callTool("airdesign_execute", args, session, decks)).fields as Record<string, any>
  }
  const { deck } = (await call({ script: "createDeck()" })) as { deck: DeckId }
  return call({ deck, script })
}

const drawn = async (ask: object) => {
  const { result, note } = await run(`flowGeometry(${JSON.stringify(ask)})`)
  expect(result, note).toBeDefined()
  return result as Drawing
}

const refusal = async (ask: object) => {
  const { ok, note } = await run(`flowGeometry(${JSON.stringify(ask)})`)
  expect(ok).toBe(false)
  return note as string
}

const right = ({ x, w }: Box) => x + w
const bottom = ({ y, h }: Box) => y + h

describe("flowGeometry", () => {
  it("draws a funnel whose stages and exits are each their number times one scale", async () => {
    const { scale, stages, flows } = await drawn(signup)
    stages.forEach(({ amount, box: { h } }, at) => {
      expect(amount).toBe(reach[at])
      expect(h).toBeCloseTo(reach[at]! * scale, 1)
    })
    const exits = flows.flatMap(({ run: leg }) => (leg === undefined ? [] : [leg]))
    expect(exits.map(({ w }) => Math.round(w / scale))).toEqual([90, 270, 40, 190, 40])
    for (const leg of exits) expect(bottom(leg)).toBeLessThanOrEqual(bottom(box))
    expect(new Set(stages.map(({ box: { y } }) => y)).size).toBe(1)
  })

  it("puts each stage at the x the caller fixed", async () => {
    const at = [96, 400, 700, 1010, 1320, 1600]
    const { stages } = await drawn({ ...signup, stages: names.map((name, each) => ({ name, x: at[each] })) })
    expect(stages.map(({ box: { x } }) => x)).toEqual(at)
  })

  it("widens a band where each person becomes several, and brings the last stage back to the first", async () => {
    const { scale, stages, flows } = await drawn(notes)
    expect(stages[2]!.box.h).toBeCloseTo(31 * scale, 1)
    expect(stages[3]!.box.h).toBeCloseTo(93 * scale, 1)
    const loop = flows[7]!
    expect(loop.run!.h).toBeCloseTo(14 * scale, 1)
    expect(bottom(loop.label!)).toBeLessThan(loop.run!.y)
    for (const stage of stages) expect(stage.label!.y).toBeGreaterThan(bottom(loop.run!))
  })

  it("splits an amount into parts, and splits a part again, with room between the parts", async () => {
    const { scale, stages } = await drawn(camera)
    const [paid, seller, fees, kept, card, check] = stages.map((stage) => stage.box) as [Box, Box, Box, Box, Box, Box]
    expect([paid, seller, fees, kept, card, check].map(({ h }) => Math.round(h / scale))).toEqual([
      1050, 920, 130, 79, 31, 20,
    ])
    expect(fees.y).toBeGreaterThan(bottom(seller))
    expect(kept.x).toBeGreaterThan(right(fees))
    expect(card.y).toBeGreaterThan(bottom(kept))
    expect(check.y).toBeGreaterThan(bottom(card))
    expect(seller.y).toBe(paid.y)
  })

  it("keeps two flows on one scale", async () => {
    const small = await drawn({ ...camera, scale: 0.2 })
    expect(small.scale).toBe(0.2)
    expect(small.stages[0]!.box.h).toBeCloseTo(210, 1)
    expect(await refusal({ ...camera, scale: 2 })).toContain("The largest scale that fits is")
  })

  it("drops into draw, insert and update with no conversion", async () => {
    const answer = await run(`
      const s = get().slides[0]
      const id = insert({ parent: s, kind: "text", text: "Reach", box: { x: 0, y: 0, w: 200, h: 32 } })
      const flow = flowGeometry(${JSON.stringify(signup)})
      const art = draw({ parent: s, paths: flow.flows.map(({ d }) => ({ d, fill: "accent1" })) })
      flow.stages.forEach(({ box }) => insert({ parent: s, kind: "shape", box, fill: "text" }))
      update({ target: id, box: flow.stages[0].label })
      const at = get({ target: art.id }).box
      const read = [at.y - flow.stages[0].box.y, get({ target: id }).box.x - flow.stages[0].box.x]
      read
    `)
    expect(answer.ok, answer.note).toBe(true)
    expect(answer.result.map((off: number) => Math.round(off))).toEqual([0, 0])
  })

  it.each([
    [
      "people nobody accounts for",
      { ...signup, flows: signup.flows.toSpliced(3, 1) },
      '910 reach "Code" but 640 go on. Add the other 270 as a flow with no to',
    ],
    [
      "more going on than arrive",
      { ...signup, flows: signup.flows.with(2, { from: "Code", to: "Workspace", amount: 700 }) },
      '910 reach "Code" but 970 go on',
    ],
    [
      "a stage passed over",
      {
        ...camera,
        flows: [...camera.flows, { from: "Paid", to: "Kept", amount: 5 }],
      },
      '"Paid" to "Kept" passes a stage',
    ],
    [
      "bands that cross",
      {
        box,
        stages: ["A", "B", "C", "D"].map((name) => ({ name })),
        flows: [
          { from: "A", to: "D", amount: 5 },
          { from: "B", to: "C", amount: 5 },
        ],
      },
      '"A" to "D" would cross "B" to "C". List "D" before "C".',
    ],
    [
      "a way back that is not the whole loop",
      {
        box,
        stages: ["Draft", "Review", "Done"].map((name) => ({ name })),
        flows: [
          { from: "Draft", to: "Review", amount: 10 },
          { from: "Review", to: "Draft", amount: 4 },
          { from: "Review", to: "Done", amount: 6 },
        ],
      },
      'Draw "Review" to "Draft" as a line',
    ],
    [
      "a band too thin to see",
      {
        box,
        stages: [{ name: "Sent" }, { name: "Opened" }],
        flows: [
          { from: "Sent", to: "Opened", amount: 99_999 },
          { from: "Sent", amount: 1 },
        ],
      },
      "too thin to see",
    ],
    ["a box too short", { ...signup, box: { ...box, h: 90 } }, "px of height and the box has 90"],
    [
      "labels too wide",
      { ...signup, stages: names.map((name) => ({ name, label: { w: 400, h: 32 } })) },
      "px across and the box has 1728",
    ],
    [
      "some stages placed and some not",
      { ...signup, stages: [{ name: "Email", x: 96 }, ...signup.stages.slice(1)] },
      "Give every stage an x",
    ],
    [
      "an amount too small to work with",
      {
        box,
        stages: [{ name: "Sent" }, { name: "Opened" }],
        flows: [{ from: "Sent", to: "Opened", amount: 1e-320 }],
      },
      "too large or too small to draw",
    ],
    [
      "a box too large to work with",
      { ...signup, box: { x: 0, y: 0, w: 1e308, h: 1e308 } },
      "too large or too small to draw",
    ],
    [
      "a box too large to work with and no labels",
      { ...signup, stages: names.map((name) => ({ name })), box: { x: 0, y: 0, w: 1e308, h: 1e308 } },
      "too large or too small to draw",
    ],
    ["a scale too large to work with", { ...signup, scale: 1e308 }, "too large or too small to draw"],
    [
      "amounts whose sum is too large to work with",
      {
        box,
        stages: [{ name: "Sent" }, { name: "Opened" }, { name: "Read" }],
        flows: [
          { from: "Sent", to: "Opened", amount: 1.7e308 },
          { from: "Sent", to: "Read", amount: 1.7e308 },
        ],
      },
      "too large or too small to draw",
    ],
    ["a look", { ...signup, stages: [{ name: "Email", fill: "red" }] }, "stages[0] takes name, x, label"],
  ])("refuses %s and says what to change", async (_, ask, words) => {
    expect(await refusal(ask)).toContain(words)
  })
})
