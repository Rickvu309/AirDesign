import { airaRoutes, keptHeader, readTurn, type ModelMessage } from "@airdesign/catalog"
import { sameValue } from "@airdesign/doom"
import { expect, it, vi } from "vitest"
import { airaChat, askAira, type AiraChat } from "@/aira/aira-loop"
import { call, deck, ended, read, scripted } from "@/aira/testing/aira-loop-script"
import { openKeptTurns } from "../apps/api/src/aira/kept-turns.js"

const account = "a@example.com"
const picture = { type: "image", mimeType: "image/jpeg", data: "A".repeat(40_000) }
const look = (at: number) => call(`call_${String(at)}`, read, { deck, script: `look(${String(at)})` })
const steps = 20

type Server = { kept: ReturnType<typeof openKeptTurns> | undefined }

function driven(server: Server, before: (at: number) => "lost" | undefined = () => undefined, again = 0) {
  const link = scripted(
    [
      ...Array.from({ length: steps }, (_, at) => ({ lines: [ended([look(at)])] })),
      { lines: [ended([{ type: "text" as const, text: "Done." }])] },
      ...Array.from({ length: again }, (_, at) => ({ lines: [ended([look(steps + at)])] })),
      { lines: [ended([{ type: "text" as const, text: "Done again." }])] },
    ],
    Array.from({ length: steps + again }, (_, at) => ({
      content: [{ type: "text", text: `Read ${String(at)}` }, picture],
    })),
  )
  const prompts: (readonly ModelMessage[])[] = []
  const statuses: number[] = []
  let sent = 0
  let ids = 0
  const send: typeof fetch = async (input, init) => {
    if (String(input) !== airaRoutes.turn.path) return link.send(input, init)
    const lost = before(prompts.length)
    sent += String(init?.body).length
    const raw: unknown = JSON.parse(String(init?.body))
    const whole = server.kept === undefined ? raw : server.kept.whole(account, raw)
    const turn = whole === undefined ? undefined : readTurn(whole)
    const status = turn === undefined ? 412 : turn.ok ? 200 : 400
    statuses.push(status)
    if (turn?.ok !== true) return Response.json({ ok: false, refusal: "after" }, { status })
    prompts.push(turn.messages)
    const id = `kept-${String((ids += 1))}`
    server.kept?.keep(id, account, whole)
    if (lost === "lost") return new Response("", { status: 200, headers: { [keptHeader]: id } })
    const reply = await link.send(input, init)
    return new Response(reply.body, server.kept === undefined ? {} : { headers: { [keptHeader]: id } })
  }
  const ask = (chat: AiraChat, text: string) =>
    askAira(chat, text, {
      product: "deck",
      signal: new AbortController().signal,
      fetch: send,
      show: () => undefined,
    })
  return { ask, prompts, statuses, sent: () => sent }
}

async function talked(server: Server, before?: Parameters<typeof driven>[1], again?: number) {
  const run = driven(server, before, again)
  const first = await run.ask(airaChat(deck), "Look at every slide")
  const chat = await run.ask(first, "And again")
  expect(chat.exchanges.map(({ end }) => end)).toEqual(["done", "done"])
  return run
}

it("sends each picture once in a 20-step reply, and the model reads the same bytes as before", async () => {
  const today = await talked({ kept: undefined })
  const now = await talked({ kept: openKeptTurns() })
  expect(JSON.stringify(now.prompts)).toBe(JSON.stringify(today.prompts))
  expect(new Set(now.statuses)).toEqual(new Set([200]))
  expect(now.sent()).toBeLessThan(steps * 42_000)
  expect(today.sent() / now.sent()).toBeGreaterThan(8)
})

it.each([
  ["passes 20 pictures and its older messages lose theirs", 1],
  ["grows too long and its older messages are left out", 90],
])("uploads the conversation again when a chat %s", async (_when, again) => {
  const today = await talked({ kept: undefined }, undefined, again)
  const now = await talked({ kept: openKeptTurns() }, undefined, again)
  const changed = today.prompts.filter((messages, at) =>
    today.prompts[at - 1]?.some((message, was) => !sameValue(message, messages[was])),
  )
  expect(changed.length).toBeGreaterThan(0)
  expect(JSON.stringify(now.prompts)).toBe(JSON.stringify(today.prompts))
  expect(new Set(now.statuses)).toEqual(new Set([200]))
})

it("uploads the whole conversation once more after the API restarts, and the person sees nothing", async () => {
  const today = await talked({ kept: undefined })
  const server: Server = { kept: openKeptTurns() }
  const now = await talked(server, (at) => {
    if (at === 5) server.kept = openKeptTurns()
    return undefined
  })
  expect(JSON.stringify(now.prompts)).toBe(JSON.stringify(today.prompts))
})

it("goes on when the API rolls back to one that knows nothing of kept turns", async () => {
  const today = await talked({ kept: undefined })
  const server: Server = { kept: openKeptTurns() }
  const now = await talked(server, (at) => {
    if (at === 5) server.kept = undefined
    return undefined
  })
  expect(JSON.stringify(now.prompts)).toBe(JSON.stringify(today.prompts))
  expect(now.statuses.filter((status) => status === 400)).toHaveLength(1)
})

it("sends nothing again that arrived before the connection dropped", async () => {
  const today = await talked({ kept: undefined })
  let lost = false
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const talking = talked({ kept: openKeptTurns() }, (at) => {
    if (at !== 5 || lost) return undefined
    lost = true
    return "lost"
  })
  await vi.advanceTimersByTimeAsync(60_000)
  vi.useRealTimers()
  const now = await talking
  expect(now.prompts[6]).toEqual(now.prompts[5])
  expect(JSON.stringify(now.prompts.filter((_, at) => at !== 6))).toBe(JSON.stringify(today.prompts))
  expect(now.sent()).toBeLessThan(steps * 42_000)
})
