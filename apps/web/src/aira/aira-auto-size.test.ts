import { airaNotePrefix, airaRoutes, readTurn } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { expect, it, vi } from "vitest"
import { leaveSizeOnAuto } from "@/aira/auto-size"
import { userMessage, withAutoSize, withFilm } from "./aira-context"
import { airaChat, askAira, retryAira, type AiraChat } from "./aira-loop"

const usage = { used: 0.5, allowed: 2, resets: "2026-11-16T00:00:00.000Z" }

function listener(product: Product = "page") {
  const bodies: string[] = []
  const send: typeof fetch = async (input, init) => {
    if (String(input) !== airaRoutes.turn.path) return new Response(JSON.stringify({ ok: true }))
    bodies.push(String(init?.body))
    const end = { type: "end", ok: true, stop: "end_turn", content: [{ type: "text", text: "Done" }], usage }
    return new Response(`${JSON.stringify(end)}\n`, { status: 200 })
  }
  const options = {
    product,
    signal: new AbortController().signal,
    fetch: send,
    show: () => undefined,
  }
  const notes = (body = "") => body.split(airaNotePrefix).length - 1
  return { bodies, options, notes, ask: (chat: AiraChat, text: string) => askAira(chat, text, options) }
}

it("tells Aira once that the size is hers when a page was left on Auto, in words the server takes", async () => {
  leaveSizeOnAuto("auto")
  const { bodies, notes, ask } = listener()
  const said = await ask(airaChat("auto"), "A poster for our launch")
  await ask(said, "Make the date larger")
  expect(bodies.map((body) => notes(body))).toEqual([1, 1])
  for (const body of bodies) expect(readTurn(JSON.parse(body))).toMatchObject({ ok: true })
})

it("tells her again when the first message never got through", async () => {
  leaveSizeOnAuto("retried")
  const { bodies, notes, options } = listener()
  await retryAira({ ...airaChat("retried"), exchanges: [] }, options, "A poster for our launch")
  expect(notes(bodies[0])).toBe(1)
})

it("says nothing about the size of a page that somebody picked", async () => {
  const { bodies, notes, ask } = listener()
  await ask(airaChat("picked"), "A poster for our launch")
  expect(notes(bodies[0])).toBe(0)
})

it.each(["deck", "page", "motion"] as const)("tells Aira the sizes of a %s, and of no other kind", async (product) => {
  leaveSizeOnAuto(product)
  const { bodies, ask } = listener(product)
  await ask(airaChat(product), "For our shop window")
  const told = (kind: Product) => {
    const { content } = withAutoSize(userMessage([], { text: "" }), kind)
    return bodies[0]?.includes(JSON.stringify(content.at(-1)))
  }
  expect([told("deck"), told("page"), told("motion")]).toEqual(
    (["deck", "page", "motion"] as const).map((kind) => kind === product),
  )
})

it("keeps what two tabs each left on Auto", async () => {
  const stored = new Map<string, string>()
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  })
  leaveSizeOnAuto("mine")
  vi.resetModules()
  const other = await import("@/aira/auto-size")
  other.leaveSizeOnAuto("theirs")
  leaveSizeOnAuto("later")
  expect(["mine", "theirs", "later"].filter((file) => !other.sizeOnAuto(file))).toEqual([])
  vi.unstubAllGlobals()
})

it("puts what a film holds and its size in one note, the most the server takes", () => {
  const said = withFilm(withAutoSize(userMessage([], { text: "A reel for our app" }), "motion"), '{"size":{}}')
  expect(JSON.stringify(said).split(airaNotePrefix)).toHaveLength(2)
  expect(readTurn({ deck: "film", messages: [said] })).toMatchObject({ ok: true })
})
