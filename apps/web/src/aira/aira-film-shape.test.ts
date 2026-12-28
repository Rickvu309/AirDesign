import { expect, it } from "vitest"
import { airaChat, askAira, retryAira, type AiraChat } from "./aira-loop"
import { asking, call, deck, edit, ended, said, scripted, stop, usage } from "./testing/aira-loop-script"

const wide = { w: 1920, h: 1080 }
const holding = (shots: readonly unknown[]) => ({
  structuredContent: { ok: true, deck, rev: 1, result: { name: "Blank", size: wide, shots } },
})
const film = holding([{ id: "s1", beats: 0 }])
const landed = (rev: number) => ({ structuredContent: { ok: true, deck, rev, runId: "run-1" }, text: `landed ${rev}` })
const slip = { structuredContent: { ok: false, refusal: "script" }, isError: true, text: "Nothing landed. A slip." }
const square = "variables({ name: 'Cactusy', size: { w: 1080, h: 1080 } })\ninsert({ kind: 'shot' })"
const script = (id: string, text: string) => call(id, edit, { deck, summary: `Shot ${id}`, script: text })
const first = script("one", square)
const second = script("two", "insert({ kind: 'shot', name: 'Two' })")
const third = script("three", "insert({ kind: 'shot', name: 'Three' })")
const repaired = script("again", `${square};`)
const reply = (...calls: readonly ReturnType<typeof script>[]) => ({
  lines: [...calls.map(({ id, name, input }) => ({ type: "tool", id, name, input })), ended(calls)],
})
const done = { lines: [ended([said("Done.") as { type: "text"; text: string }])] }
const scripts = (link: ReturnType<typeof scripted>) =>
  link.sent
    .filter(({ path }) => path === "/mcp")
    .map(({ body }) => (body.params as { name: string; arguments: Record<string, unknown> }).arguments.script)
const answers = (link: ReturnType<typeof scripted>, turn: number) =>
  (link.turnsSent()[turn]!.at(-1) as { content: readonly { tool_use_id: string; content: unknown }[] }).content
const states = (chat: AiraChat) =>
  chat.exchanges.at(-1)?.steps.flatMap((step) => (step.kind === "tool" ? [[step.id, step.state]] : []))
const motion = { product: "motion" } as const
const upright = 'variables({"size":{"w":1080,"h":1920}})'

it("gives the film the shape of the place the person named before her first script", async () => {
  const link = scripted([reply(second, third), done], [film, landed(2), landed(3), landed(4)])
  const { done: chat } = await asking(airaChat(deck), "need something for instagram", link, motion)
  expect(scripts(link)).toEqual(["get()", upright, second.input.script, third.input.script, undefined])
  expect(JSON.stringify(link.turnsSent()[0])).toContain('\\"size\\":{\\"w\\":1080,\\"h\\":1920}')
  expect(chat.exchanges[0]?.runs).toEqual(["run-1"])
  expect(states(chat)).toEqual([
    ["two", "done"],
    ["three", "done"],
  ])
})

it("keeps the shape the person named when her first script is refused", async () => {
  const tall = script("one", square.replace("h: 1080", "h: 1920"))
  const again = script("again", `${String(tall.input.script)};`)
  const link = scripted([reply(tall, second), reply(again), done], [film, landed(2), slip, landed(3), landed(4)])
  await asking(airaChat(deck), "a reel for my app, for TikTok", link, motion)
  const [one, two] = [again, second].map(({ input }) => input.script)
  expect(scripts(link)).toEqual(["get()", upright, tall.input.script, one, two, undefined])
})

it("changes nothing before she writes, and nothing in a video that has shots", async () => {
  const reading = script("read", "get()")
  const asked = scripted([reply(reading), done], [film, film])
  await asking(airaChat(deck), "for instagram", asked, motion)
  expect(scripts(asked)).toEqual(["get()", "get()"])
  const old = scripted([reply(second), done], [holding([{ id: "s1", beats: 8 }]), landed(2)])
  await asking(airaChat(deck), "for instagram", old, motion)
  expect(scripts(old)).toEqual(["get()", second.input.script, undefined])
})

it("holds the shots after a refused one, and runs them in their order once it is repaired", async () => {
  const link = scripted(
    [reply(first, second, third), reply(repaired), done],
    [film, slip, landed(2), landed(3), landed(4)],
  )
  const { done: chat } = await asking(airaChat(deck), "Make it", link, motion)
  const [one, two, , again] = [first, second, third, repaired].map(({ input }) => input.script)
  expect(scripts(link)).toEqual(["get()", one, again, two, third.input.script, undefined])
  expect(answers(link, 1).map(({ content }) => String(content).slice(0, 15))).toEqual([
    "Nothing landed.",
    "This call waits",
    "This call waits",
  ])
  const content = answers(link, 2)[0]!.content as readonly { readonly text: string }[]
  expect(content.map(({ text }) => text)).toEqual([
    "landed 2",
    'The call that waited, "Shot two", ran now. Its answer:',
    "landed 3",
    'The call that waited, "Shot three", ran now. Its answer:',
    "landed 4",
  ])
  expect(states(chat)).toEqual([
    ["one", "refused"],
    ["two", "done"],
    ["three", "done"],
    ["again", "done"],
  ])
})

it("goes on waiting while the repaired script is refused again", async () => {
  const twice = script("twice", square)
  const link = scripted(
    [reply(first, second), reply(twice), reply(repaired), done],
    [film, slip, slip, landed(2), landed(3)],
  )
  await asking(airaChat(deck), "Make it", link, motion)
  expect(scripts(link).slice(-3)).toEqual([repaired.input.script, second.input.script, undefined])
})

it("lets her look at the repaired shot in the same reply", async () => {
  const look = script("look", "screenshot()")
  const link = scripted(
    [reply(first, second), reply(repaired, look), done],
    [film, slip, landed(2), landed(2), landed(3)],
  )
  await asking(airaChat(deck), "Make it", link, motion)
  expect(scripts(link).slice(-3).toSorted()).toEqual(["screenshot()", second.input.script, undefined].toSorted())
  expect(JSON.stringify(answers(link, 2)[0])).toContain("The call that waited")
})

it("runs nothing twice when she sends the shots again herself, and names what did not run", async () => {
  const again = script("two-again", String(second.input.script))
  const link = scripted([reply(first, second, third), reply(repaired, again), done], [film, slip, landed(2), landed(3)])
  const { done: chat } = await asking(airaChat(deck), "Make it", link, motion)
  expect(states(chat)?.map(([id]) => id)).toEqual(["one", "again", "two-again"])
  expect(scripts(link)).toEqual(["get()", first.input.script, repaired.input.script, again.input.script, undefined])
  expect(JSON.stringify(answers(link, 2)[1])).toContain(
    'did not run, because you sent more than the repaired one: \\"Shot two\\", \\"Shot three\\"',
  )
})

it("loses no shot that waited when she ends without a repair", async () => {
  const link = scripted([reply(first, second), done, done], [film, slip, landed(2)])
  const { done: chat } = await asking(airaChat(deck), "Make it", link, motion)
  expect(scripts(link)).toEqual(["get()", first.input.script, second.input.script, undefined])
  expect(chat.exchanges[0]).toMatchObject({ end: "done", runs: ["run-1"] })
  expect(link.toolsSent().at(-1)).toBe(stop)
  expect(JSON.stringify(link.turnsSent().at(-1)?.at(-1))).toContain('The call that waited, \\"Shot two\\", ran now')
})

it("keeps the order when a shot that waited is refused itself", async () => {
  const second2 = script("two-again", `${String(second.input.script)};`)
  const link = scripted(
    [reply(first, second, third), reply(repaired), reply(second2), done],
    [film, slip, landed(2), slip, landed(3), landed(4)],
  )
  const { done: chat } = await asking(airaChat(deck), "Make it", link, motion)
  const order = [first, repaired, second, second2, third].map(({ input }) => input.script)
  expect(scripts(link)).toEqual(["get()", ...order, undefined])
  expect(JSON.stringify(answers(link, 2))).toContain('Still waiting for the refused one, repaired: \\"Shot three\\"')
  expect(states(chat)?.map(([id, state]) => [id, state])).toEqual([
    ["one", "refused"],
    ["three", "done"],
    ["again", "done"],
    ["two-again", "done"],
  ])
})

it("goes on waiting when only the shape was sent again, and until the shot itself is there", async () => {
  const shapeOnly = script("shape", "variables({ size: { w: 1080, h: 1080 } })")
  const link = scripted(
    [reply(first, second), reply(shapeOnly), reply(repaired), done],
    [film, slip, landed(2), landed(3), landed(4)],
  )
  await asking(airaChat(deck), "Make it", link, motion)
  const order = [first, shapeOnly, repaired, second].map(({ input }) => input.script)
  expect(scripts(link)).toEqual(["get()", ...order, undefined])
})

it("makes no shot twice when the repaired script makes all of them", async () => {
  const all = script("all", [first, second, third].map(({ input }) => input.script).join(";\n"))
  const link = scripted([reply(first, second, third), reply(all), done], [film, slip, landed(2)])
  await asking(airaChat(deck), "Make it", link, motion)
  expect(scripts(link)).toEqual(["get()", first.input.script, all.input.script, undefined])
  expect(JSON.stringify(answers(link, 2))).toContain("did not run")
})

it("tells her what never ran when the answer before ended early, once", async () => {
  const over = { status: 402, body: { ok: false, refusal: "usage", usage } }
  const link = scripted([reply(first, second, third), over], [film, slip])
  const { done: chat } = await asking(airaChat(deck), "Make it", link, motion)
  const next = scripted([done, done], [film, film])
  const more = { ...motion, signal: new AbortController().signal, fetch: next.send, show: () => undefined }
  const again = await retryAira(chat, more)
  const told = (turn: number) => JSON.stringify(next.turnsSent()[turn]?.at(-1))
  expect(told(0)).toContain(
    'did not run, because the answer before this one ended early: \\"Shot two\\", \\"Shot three\\"',
  )
  await askAira(again, "go on", more)
  expect(told(1)).not.toContain("did not run")
})

it("says nothing is missing once what waited ran, although the turn after it ended early", async () => {
  const over = { status: 402, body: { ok: false, refusal: "usage", usage } }
  const link = scripted([reply(first, second), done, over], [film, slip, landed(2)])
  const { done: chat } = await asking(airaChat(deck), "Make it", link, motion)
  const next = scripted([done], [film])
  const more = { ...motion, signal: new AbortController().signal, fetch: next.send, show: () => undefined }
  await retryAira(chat, more)
  expect(JSON.stringify(next.turnsSent()[0])).not.toContain("did not run")
})

it("keeps the run when the person stops while the app sets the shape", async () => {
  const link = scripted([reply(second), done], [film, landed(2)], { stopped: () => ({ ok: true, runId: "run-9" }) })
  const stopping = new AbortController()
  const send: typeof fetch = async (input, init) => {
    if (String(init?.body).includes("variables({")) {
      stopping.abort()
      throw new DOMException("stopped", "AbortError")
    }
    return link.send(input, init)
  }
  const chat = await askAira(airaChat(deck), "for instagram", {
    ...motion,
    signal: stopping.signal,
    fetch: send,
    show: () => undefined,
  })
  expect(chat.exchanges[0]).toMatchObject({ end: "stopped", runs: ["run-9"] })
})
