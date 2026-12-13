import * as doom from "@airdesign/doom"
import { orderKeyBetween } from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck, type DoomDeck } from "@airdesign/live"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/picture-later/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]
type State = NonNullable<ReturnType<ListGraph["states"]["get"]>>

const id = doom.nodeId
const [deckNode, row, slide, figure, picture] = [id("s:1"), id("s:2"), id("s:3"), id("s:4"), id("s:5")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const originAt = (pose: number): doom.Props["origin"] => ({ block: "figure", props: { pose } })
const shown = (pose: number): doom.Paint => ({ kind: "solid", color: { var: "accent2" }, opacity: (pose + 1) / 4 })
const marks: readonly doom.Paint[] = [
  { kind: "solid", color: { var: "accent1" }, opacity: 0, visible: false },
  { kind: "solid", color: { var: "accent2" }, opacity: 0, visible: false },
]
const waits = (paint: doom.Paint) => marks.some((mark) => doom.sameValue(paint, mark))

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: figure, prop: "type", value: "frame" },
    { node: figure, prop: "parent", value: at(slide) },
    { node: figure, prop: "origin", value: originAt(0) },
    { node: picture, prop: "type", value: "frame" },
    { node: picture, prop: "parent", value: at(figure) },
    { node: picture, prop: "fills", value: [shown(0)] },
  ],
}

const based = (fold: doom.Doom, node: doom.NodeId, prop: doom.WriteKey, value: unknown): doom.Write => {
  const base = fold.revs.get(node)?.get(prop)
  return { node, prop, value, ...(base === undefined ? {} : { base }) } as doom.Write
}

function writerOf(fold: doom.Doom, node: doom.NodeId, prop: doom.WriteKey): string | undefined {
  const rev = fold.revs.get(node)?.get(prop)
  for (const [once, landed] of fold.onces) if (landed === rev) return once
  return undefined
}

function seen(fold: doom.Doom) {
  const pose = (doom.propOf(fold.nodes.get(figure), "origin")?.props as { pose: number } | undefined)?.pose ?? 0
  const fills = doom.propOf(fold.nodes.get(picture), "fills") ?? []
  const drawn = fills.find((paint) => !waits(paint))
  const mark = marks.findIndex((each) => fills.some((paint) => doom.sameValue(paint, each)))
  return { pose, pic: Math.round((drawn?.opacity ?? 0) * 4) - 1, wait: mark + 1 }
}

type Tab = { readonly deck: DoomDeck; readonly mine: Set<string>; readonly asked: Set<number> }

async function tab(remote: ReturnType<typeof memoryDoomRemote>, name: string, how: "create" | "open"): Promise<Tab> {
  let next = 0
  const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, "picture-later", {
    once: () => `${name}-${(next += 1)}`,
    client: name,
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return { deck: opened.deck, mine: new Set(), asked: new Set() }
}

async function turn({ deck, mine, asked }: Tab, pose: number) {
  await deck.catchUp()
  const fold = deck.view()
  const fills = doom.propOf(fold.nodes.get(picture), "fills") ?? []
  const mark = marks.find((each) => !fills.some((paint) => doom.sameValue(paint, each)))!
  const pushed = deck.push([
    based(fold, figure, "origin", originAt(pose)),
    based(fold, picture, "fills", [...fills.filter((paint) => !waits(paint)), mark]),
  ])
  if (!pushed.ok || !("once" in pushed)) throw new Error(JSON.stringify(pushed))
  mine.add(pushed.once)
  asked.add(pose)
  await deck.sync()
}

async function print({ deck, mine }: Tab, pose: number, opened: boolean) {
  await deck.catchUp()
  const fold = deck.view()
  const now = seen(fold)
  const last = Math.max(fold.revs.get(picture)?.get("fills") ?? 0, fold.revs.get(figure)?.get("origin") ?? 0)
  const marked = [...fold.onces].find(([, landed]) => landed === last)?.[0]
  if (now.pose !== pose || now.wait === 0 || (!opened && (marked === undefined || !mine.has(marked)))) return
  const follows = writerOf(fold, figure, "origin")
  const pushed = deck.push(
    [based(fold, figure, "origin", originAt(pose)), based(fold, picture, "fills", [shown(pose)])],
    follows === undefined ? {} : { follows },
  )
  if (pushed.ok && "once" in pushed) mine.add(pushed.once)
  await deck.sync()
}

async function press(a: Tab, which: "undo" | "redo") {
  await a.deck.catchUp()
  const before = seen(a.deck.view())
  const turned = a.deck[which]()
  if (turned.ok) {
    a.mine.add(turned.once)
    const after = seen(a.deck.view())
    if (after.pose !== before.pose && after.wait !== 0) a.asked.add(after.pose)
  }
  await a.deck.sync()
}

async function replay(route: readonly Edge[], states: ListGraph["states"]) {
  const remote = memoryDoomRemote(start)
  const a = await tab(remote, "a", "create")
  const b = await tab(remote, "b", "open")
  let open = true
  for (const { action, from, to } of route) {
    if (action === "TurnA") await turn(a, 1)
    else if (action === "TurnB") await turn(b, 2)
    else if (action === "PrintB") await print(b, 2, false)
    else if (action === "PrintA") {
      const was = states.get(from)!.asked as readonly number[]
      const now = states.get(to)!.asked as readonly number[]
      const pose = was.find((each) => !now.includes(each))!
      a.asked.delete(pose)
      await print(a, pose, false)
    } else if (action === "Undo") await press(a, "undo")
    else if (action === "Redo") await press(a, "redo")
    else if (action === "Close") {
      open = false
      a.asked.clear()
    } else if (action === "Heal") await print(await tab(remote, "c", "open"), seen(a.deck.server()).pose, true)
    else throw new Error(`unknown step ${action}`)
    await a.deck.catchUp()
  }
  const stored = await remote.open({ deck: "picture-later" })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  return { ...seen(stored.fold), open, asked: [...a.asked].toSorted() }
}

const shapeOf = (state: State) => ({
  pose: state.pose,
  pic: state.pic,
  wait: state.wait,
  open: state.open,
  asked: [...(state.asked as readonly number[])].toSorted(),
})

function withoutStacks(dot: string): string {
  return dot
    .split("\n")
    .map((line) => {
      const [, head, text, tail] = line.match(/^(-?\d+ \[label=")(.*)("(?:,style = filled)?\]?;?)$/) ?? []
      if (head === undefined || text === undefined || tail === undefined) return line
      const parts = text.split(/\\n(?=\/\\\\ )/)
      return head + parts.filter((part) => !/^\/\\\\ (us|rs) = /.test(part)).join("\\n") + tail
    })
    .join("\n")
}

it("replays every edge of a turn whose picture arrives later through two device decks", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "picture-later")
  if (topic === undefined) throw new Error("no picture-later spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(withoutStacks(dump.graph))
  const initial = [...graph.states].find(([, state]) => state.n === 0)
  if (initial === undefined) throw new Error("no initial state")
  const paths = new Map<string, Edge[]>([[initial[0], []]])
  let checked = 0
  for (const [at, path] of paths) {
    for (const edge of graph.edges.filter((edge) => edge.from === at)) {
      const route = [...path, edge]
      const target = graph.states.get(edge.to)!
      expect(
        await replay(route, graph.states),
        `${view.state(graph.states.get(edge.from))} -${edge.action}-> ${view.state(target)}`,
      ).toEqual(shapeOf(target))
      checked += 1
      if (!paths.has(edge.to)) paths.set(edge.to, route)
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
}, 120_000)
