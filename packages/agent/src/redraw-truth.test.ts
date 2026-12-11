import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { type Broken, redrawBroken, sampledRedraw, tellRedraws } from "./redraw-truth.js"
import { memoryDecks } from "./testing/memory-decks.js"

const tools = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "One", children: [] }] }).doom

function agent(every = 1) {
  const found: Broken[] = []
  const decks = { ...memoryDecks(start), truth: { every, broken: (each: readonly Broken[]) => found.push(...each) } }
  let calls = 0
  const session: Session = { agent: "truth", name: "truth", mint: () => `t${String((calls += 1))}` }
  const run = async (script: string, deck?: string) => {
    session.once = `truth-${String((calls += 1))}`
    const answer = await callTool(tools.execute!, deck === undefined ? { script } : { deck, script }, session, decks)
    const body = answer.fields as { ok: boolean; deck: string }
    expect(body.ok, JSON.stringify(answer.fields)).toBe(true)
    return body.deck
  }
  const made = async (script: string) => {
    const deck = await run("createDeck()")
    await run(`const s = get().slides[0]\n${script}`, deck)
    return deck
  }
  return { found, decks, run, made }
}

const built = `insert({ kind: "block", block: "bar", parent: s, box: { x: 100, y: 100 } })
insert({ kind: "block", block: "stacked-column", parent: s, box: { x: 1000, y: 100 } })`

const rootOf = (fold: doom.Doom, block: string) =>
  [...fold.nodes.values()].find((node) => doom.propOf(node, "origin")?.block === block)!.id

it("counts nothing over honest draws, a recolour kept by hand, a data change and a label typed over its data", async () => {
  const { found, decks, run, made } = agent()
  const deck = await made(built)
  const fold = () => decks.decks.get(deck as never)!
  const [bar, stacked] = [rootOf(fold(), "bar"), rootOf(fold(), "stacked-column")]
  const coloured = named(fold(), bar, "Bar").id
  const typed = named(fold(), stacked, "Value: ").id
  await run(`update({ target: "${coloured}", fill: "accent2" })\nupdate({ target: "${typed}", text: "999" })`, deck)
  expect(doom.handOf(fold().nodes.get(coloured))).toMatchObject({ fills: true })
  await run(
    `update({ target: "${bar}", props: { rows: [["Germany", 500.5], ["France", 268], ["Spain", 12.5]] } })
update({ target: "${stacked}", props: { parts: [["Cloud", [5, 6, 7.5, 8, 9]], ["Licences", [1, 2, 3, 4, 5]]] } })`,
    deck,
  )
  expect(doom.propOf(fold().nodes.get(typed), "text")?.chars).toBe("999")
  expect(doom.isLive(fold().nodes.get(coloured)!)).toBe(true)
  expect(doom.propOf(fold().nodes.get(coloured), "fills")).toEqual([{ kind: "solid", color: { var: "accent2" } }])
  expect(found).toEqual([])
})

it("counts nothing for a chart whose values carry a unit after them, such as k on values in thousands", async () => {
  const { found, made } = agent()
  const rows = [
    ["Store 1", 100],
    ["Store 2", 137],
    ["Store 3", 470],
  ]
  await made(
    `insert({ kind: "block", block: "column", parent: s, rows: ${JSON.stringify(rows)}, suffix: "k", order: "given" })
insert({ kind: "block", block: "bar", parent: s, box: { x: 1000, y: 100 }, rows: ${JSON.stringify(rows)}, suffix: "M" })`,
  )
  expect(found).toEqual([])
})

const redrawOf = (before: doom.Doom, after: doom.Doom, root: doom.NodeId) =>
  sampledRedraw(
    "once",
    before,
    after,
    { op: "rebuild", target: root, base: { type: "frame" }, next: { type: "frame" } },
    [{ node: root, prop: "origin", value: doom.propOf(after.nodes.get(root), "origin")! }],
    1,
  )!

async function drawn(block: string, props: object = {}) {
  const { decks, made } = agent()
  const deck = await made(
    `insert({ kind: "block", block: "${block}", parent: s, box: { x: 100, y: 100 }, ...${JSON.stringify(props)} })`,
  )
  const fold = [...decks.decks.values()][0]!
  const root = [...fold.nodes.values()].find((node) => doom.propOf(node, "origin")?.block === block)!
  return { fold, root: root.id, deck }
}

function edited(fold: doom.Doom, node: doom.NodeId, change: Readonly<Record<string, unknown>>): doom.Doom {
  const nodes = new Map(fold.nodes)
  nodes.set(node, { ...fold.nodes.get(node)!, ...change } as doom.Node)
  return { ...fold, nodes }
}

const named = (fold: doom.Doom, root: doom.NodeId, start: string) =>
  doom.descendantsOf(fold, root).find((node) => doom.propOf(node, "name")?.startsWith(start))!

it("names a printed value that is not what its data says, under the bar block's name", async () => {
  const { fold, root } = await drawn("bar")
  const label = named(fold, root, "Value: ")
  const text = doom.propOf(label, "text")!
  const after = edited(fold, label.id, { text: { ...text, chars: "4242.42" } })
  expect(redrawBroken([redrawOf(fold, after, root)])).toEqual([
    { invariant: "numbers-follow-data", kind: "printed", block: "bar" },
  ])
})

it("names a total that is not the sum of the parts it prints", async () => {
  const { fold, root } = await drawn("stacked-column")
  const total = named(fold, root, "Total: ")
  const text = doom.propOf(total, "text")!
  const after = edited(fold, total.id, { text: { ...text, chars: `${text.chars}0` } })
  expect(redrawBroken([redrawOf(fold, after, root)])).toEqual([
    { invariant: "numbers-follow-data", kind: "total", block: "stacked-column" },
  ])
})

it("names a redraw that changes a field a person set, and one that drops its mark", async () => {
  const { fold, root } = await drawn("bar")
  const bar = named(fold, root, "Bar")
  const marked = edited(fold, bar.id, { fills: [{ kind: "solid", color: { var: "accent2" } }], hand: { fills: true } })
  const changed = edited(marked, bar.id, { fills: [{ kind: "solid", color: { var: "accent3" } }] })
  const unmarked = edited(marked, bar.id, { hand: undefined })
  expect(redrawBroken([redrawOf(marked, changed, root)])).toEqual([
    { invariant: "redraw-keeps-hand", kind: "changed", block: "bar" },
  ])
  expect(redrawBroken([redrawOf(marked, unmarked, root)])).toEqual([
    { invariant: "redraw-keeps-hand", kind: "unmarked", block: "bar" },
  ])
  expect(redrawBroken([redrawOf(marked, marked, root)])).toEqual([])
})

it("counts a fault inside the check as its own kind and never fails the call that redrew", async () => {
  const { fold, root } = await drawn("bar")
  const throwing = { ...fold, nodes: new Map(fold.nodes) }
  const label = named(fold, root, "Value: ")
  throwing.nodes.set(label.id, { ...label, text: null } as unknown as doom.Node)
  expect(redrawBroken([redrawOf(fold, throwing, root)])).toContainEqual({
    invariant: "numbers-follow-data",
    kind: "fault",
    block: "bar",
  })
  const { decks, made } = agent()
  const failing = {
    ...decks,
    truth: {
      every: 1,
      broken: () => {
        throw new Error("tally down")
      },
    },
  }
  const deck = await made(built)
  const bar = rootOf(decks.decks.get(deck as never)!, "bar")
  const session: Session = { agent: "truth", name: "truth", mint: () => "f1", once: "failing-1" }
  const answer = await callTool(
    tools.execute!,
    { deck, script: `update({ target: "${bar}", props: { rows: [["North", 1], ["South", 2]] } })` },
    session,
    failing,
  )
  expect((answer.fields as { ok: boolean }).ok).toBe(true)
})

it("stops checking a call once it has read its layers, so a large call never pays more than a few milliseconds", async () => {
  const { fold, root } = await drawn("bar")
  const label = named(fold, root, "Value: ")
  const after = edited(fold, label.id, { text: { ...doom.propOf(label, "text")!, chars: "4242.42" } })
  const redraw = redrawOf(fold, after, root)
  expect(redrawBroken([redraw])).toHaveLength(1)
  expect(redrawBroken([redraw], doom.descendantsOf(fold, root).length)).toEqual([])
})

it("picks the same redraws every time, about one in twenty, from ids the call already has", () => {
  const fold = start()
  const roots = Array.from({ length: 4_000 }, (_, at) => `n${String(at)}` as doom.NodeId)
  const pick = () =>
    roots.filter(
      (root) =>
        sampledRedraw(
          "call-7",
          fold,
          fold,
          { op: "rebuild", target: root, base: { type: "frame" }, next: { type: "frame" } },
          [{ node: root, prop: "origin", value: { block: "bar", props: {} } }],
          20,
        ) !== undefined,
    )
  const first = pick()
  expect(pick()).toEqual(first)
  expect(first.length).toBeGreaterThan(150)
  expect(first.length).toBeLessThan(250)
})

it("counts one fault, and throws nothing, when the redrawn layers cannot be read or the counter fails", async () => {
  const { fold, root } = await drawn("bar")
  const unreadable = {
    ...fold,
    nodes: {
      get: () => {
        throw new Error("planted layer fault")
      },
    },
  } as unknown as doom.Doom
  const redraw = redrawOf(fold, fold, root)
  const found: Broken[] = []
  const fault = [{ invariant: "numbers-follow-data", kind: "fault", block: "none" }]
  tellRedraws({ truth: { broken: (each) => found.push(...each) } }, [{ ...redraw, after: unreadable }])
  expect(found).toEqual(fault)
  const late: Broken[] = []
  let first = true
  const counter = (each: readonly Broken[]) => {
    if (!first) return void late.push(...each)
    first = false
    return Promise.reject(new Error("planted late rejection")) as never
  }
  const label = named(fold, root, "Value: ")
  const wrong = edited(fold, label.id, { text: { ...doom.propOf(label, "text")!, chars: "4242.42" } })
  tellRedraws({ truth: { broken: counter } }, [redrawOf(fold, wrong, root)])
  await new Promise<void>((resolve) => setImmediate(resolve))
  expect(late).toEqual(fault)
  const planted = {
    get truth(): never {
      throw new Error("planted host fault")
    },
  }
  expect(() => tellRedraws(planted, [redraw])).not.toThrow()
})
