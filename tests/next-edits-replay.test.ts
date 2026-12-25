import { doomRoutes, landInTurn } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck, type DoomRemote } from "@airdesign/live"
import { expect, it, vi } from "vitest"
import * as view from "../specs/next-edits/view.mjs"
import { topics } from "../tooling/specs/check-specs.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type State = NonNullable<ReturnType<ListGraph["states"]["get"]>>
type Step = { readonly action: string; readonly target: State }
type Body = Parameters<DoomRemote["edit"]>[0]
type Answer = Awaited<ReturnType<DoomRemote["edit"]>>
type Request = {
  readonly sent: readonly number[]
  readonly rest: number[]
  readonly hear: () => void
  readonly lose: () => void
  land?: (() => void) | undefined
  reply?: Answer
}

const id = doom.nodeId
const [deckNode, row, slide, title] = [id("q:1"), id("q:2"), id("q:3"), id("q:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const words = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: title, prop: "type", value: "shape" },
    { node: title, prop: "parent", value: at(slide) },
    { node: title, prop: "text", value: words("Title") },
  ],
}
const opened = 2
const numbers: Readonly<Record<string, number>> = { "a-1": 0, "a-2": 1, "a-3": 2, "a-4": 3, "b-1": 4 }
const numberOf = ({ once }: { readonly once: string }) => numbers[once]!
const json = <Value>(raw: Value) => JSON.parse(JSON.stringify(raw)) as Value

async function replay(initial: State, route: readonly Step[]) {
  const memory = memoryDoomRemote(start)
  let request: Request | undefined
  let ghost: Request | undefined
  let old = false
  let cuts = 0
  let offline = true

  function serve(body: Body, sent: Request) {
    if (old && body.next !== undefined) {
      sent.rest.length = 0
      sent.reply = { ok: false, refusal: "field" }
      return
    }
    const older = old
    void landInTurn(body.edit, body.next ?? [], async (edit) => {
      await new Promise<void>((resolve) => (sent.land = resolve))
      const answer = await memory.edit({ deck: body.deck, edit: edit as doom.Edit })
      sent.rest.shift()
      return answer.ok ? { ok: true as const, deck: answer.deck, rev: answer.rev } : answer
    }).then((answer) => {
      sent.rest.length = 0
      sent.reply = older ? ({ ...answer, next: undefined } as unknown as Answer) : answer
    })
  }

  const remote: DoomRemote = {
    ...memory,
    edit: (asked) =>
      new Promise((resolve, reject) => {
        if (offline) throw new TypeError("offline")
        const body = json(asked)
        const edits = [body, ...(body.next ?? [])].map(({ edit }) => numberOf(edit))
        const sent: Request = {
          sent: edits,
          rest: [...edits],
          hear: () => resolve(doomRoutes.edit.result(json(sent.reply))),
          lose: () => reject(new TypeError("Failed to fetch")),
        }
        request = sent
        serve(body, sent)
      }),
  }
  const join = async (client: string, how: typeof openDoomDeck, wire: DoomRemote) => {
    let next = 0
    const made = await how(wire, "next-edits", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
    })
    if (!made.ok) throw new Error(JSON.stringify(made))
    return made.deck
  }
  const mine = await join("a", createDoomDeck, remote)
  const theirs = await join("b", openDoomDeck, memory)

  const landing = (which: Request | undefined) => {
    const land = which?.land
    if (which === undefined || land === undefined) throw new Error("nothing to land")
    which.land = undefined
    land()
  }
  const hear = () => {
    const heard = request!
    request = undefined
    heard.hear()
  }
  const lose = (goesOn: boolean) => {
    const lost = request!
    request = undefined
    ghost = goesOn ? lost : undefined
    cuts += 1
    lost.lose()
  }
  const reach = (check: () => void) => vi.waitFor(check, { interval: 1, timeout: 2_000 })

  mine.push([{ node: deckNode, prop: "name", value: "First" }])
  mine.push([{ node: title, prop: "text", value: words("Mine") }])
  mine.push([{ node: title, prop: "text", value: words("Mine again") }])
  mine.push([{ node: slide, prop: "name", value: "Mine" }])
  expect(await mine.sync()).toEqual({ ok: false, reason: "offline" })
  offline = false
  void mine.sync()
  await reach(() => expect(request?.land).toBeDefined())
  landing(request)
  await reach(() => expect(request?.reply).toBeDefined())
  hear()

  const observe = async () => {
    const log = await memory.since({ deck: mine.deck, rev: opened })
    if (!log.ok) throw new Error(JSON.stringify(log))
    const reply = request?.reply
    return {
      log: (log.edits as readonly doom.Landed[]).map(numberOf),
      known: mine.server().rev - opened,
      told: mine.notices().map(numberOf).toSorted(),
      sent: request?.sent ?? [],
      rest: request?.rest ?? [],
      reply: reply === undefined ? 0 : reply.ok ? reply.rev - opened : -1,
      ghost: ghost?.rest ?? [],
      old,
      cuts,
    }
  }
  const reaches = (state: State, label: string) =>
    vi.waitFor(
      async () => {
        const { takes, ...wanted } = state
        expect(await observe(), label).toEqual(wanted)
        for (const each of [request, ghost])
          expect(each === undefined || each.rest.length === 0 || each.land !== undefined, label).toBe(true)
        if (request?.reply?.ok === true) expect(request.reply.next === true, label).toBe(takes)
      },
      { interval: 1, timeout: 2_000 },
    )

  await reaches(initial, view.state(initial))
  let from = initial
  for (const { action, target } of route) {
    if (action === "Online") void mine.sync()
    else if (action === "Land") landing(request)
    else if (action === "GhostLand") landing(ghost)
    else if (action === "Hear") hear()
    else if (action === "CatchUp") await mine.catchUp()
    else if (action === "Other") {
      await theirs.catchUp()
      expect(theirs.push([{ node: title, prop: "text", value: words("Theirs") }]).ok).toBe(true)
      expect(await theirs.sync()).toEqual({ ok: true })
    } else if (action === "GiveUp") lose(true)
    else if (action === "Restart") lose(false)
    else if (action === "RollBack") old = true
    else throw new Error(`no step for ${action}`)
    await reaches(target, `${view.state(from)} -${action}-> ${view.state(target)}`)
    from = target
  }
}

it("replays every edge of a list of waiting edits through the device deck and the server's landing loop", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "next-edits")
  if (topic === undefined) throw new Error("no next-edits spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const targets = new Set(graph.edges.map((edge) => edge.to))
  const [initialId, initial] = [...graph.states].find(([key]) => !targets.has(key))!
  const paths = new Map<string, readonly Step[]>([[initialId, []]])
  let checked = 0
  for (const [key, path] of paths)
    for (const edge of graph.edges.filter((each) => each.from === key)) {
      const route = [...path, { action: edge.action, target: graph.states.get(edge.to)! }]
      await replay(initial, route)
      checked += 1
      if (!paths.has(edge.to)) paths.set(edge.to, route)
    }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
  expect(new Set(graph.edges.map((edge) => edge.action)).size).toBe(9)
}, 240_000)
