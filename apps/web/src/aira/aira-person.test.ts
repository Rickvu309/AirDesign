import { mcpRoutes, person } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"
import { airaChat, askAira, type AiraChat } from "./aira-loop"
import { personAskCopy, personAskFileCopy } from "@/copy/aira-copy"
import type { AiraStep } from "./aira-chat"
import { personHosts, personQuestion, siteAsked } from "./aira-person"
import { call, deck, edit, ended, said, scripted } from "./testing/aira-loop-script"

const allow = "copy:board:team"
const held = {
  structuredContent: {
    ok: false,
    refusal: "person",
    ask: {
      kind: "copy",
      from: '"Board plan"',
      template: false,
      fromReaders: 0,
      to: '"Team update"',
      readers: 3,
      allow,
    },
    note: "Only the person can allow that.",
  },
}
const typed = "Tidy https://pictures.example.org/a.png here"
const context = {
  conversation: "chat-1",
  started: 1_700_000_000_000,
  words: typed,
  hosts: ["pictures.example.org", "www.pictures.example.org"],
}
const landed = { structuredContent: { ok: true, deck, rev: 4, runId: "run-1" } }
const copyCall = call("call_1", edit, { deck: "team", script: 'insert({ kind: "text", text: "Board pay" })' })

function link() {
  return scripted(
    [
      { lines: [said("Copying"), ended([{ type: "text", text: "Copying" }, copyCall])] },
      { lines: [said("Done"), ended([{ type: "text", text: "Done" }])] },
    ],
    [held, landed],
  )
}

async function asked(answer: (question: string) => string, text = typed) {
  const wire = link()
  const questions: string[] = []
  let last: AiraChat | undefined
  const done = await askAira(airaChat(deck), text, {
    product: "deck",
    signal: new AbortController().signal,
    fetch: wire.send,
    conversation: () => ({ id: "chat-1", started: 1_700_000_000_000 }),
    show: (next) => {
      last = next
    },
    question: (_id, resolve) => {
      const step = last?.exchanges.at(-1)?.steps.at(-1)
      const shown = step?.kind === "question" ? step.question.question : ""
      questions.push(shown)
      resolve(answer(shown))
    },
  })
  const metas = wire.sent
    .filter((each) => each.path === mcpRoutes.mcp.path)
    .map((each) => (each.body.params as { _meta?: Record<string, unknown> })._meta?.[person.meta])
  return { done, questions, metas, wire }
}

describe("Aira asks the person before a held call lands", () => {
  it("shows the question, and on yes sends the same call again with the person's allowance", async () => {
    const { done, questions, metas, wire } = await asked(() => personAskCopy.copyYes)
    expect(questions).toEqual([
      'Copy words from "Board plan", which only you can see, into "Team update", which 3 other people can see?',
    ])
    expect(metas.slice(0, 2)).toEqual([
      { ...context, allowed: [] },
      { ...context, allowed: [allow] },
    ])
    const onces = wire.sent
      .filter((each) => each.path === mcpRoutes.mcp.path)
      .slice(0, 2)
      .map((each) => (each.body.params as { _meta?: Record<string, unknown> })._meta?.["app.airdesign/once"])
    expect(onces[0]).toBe(onces[1])
    const question = done.exchanges[0]?.steps.find((step) => step.kind === "question")
    expect(question).toMatchObject({ held: true, answer: personAskCopy.copyYes })
    expect(JSON.stringify(wire.turnsSent()[1])).toContain(String.raw`\"runId\":\"run-1\"`)
  })

  it("on no sends nothing more and tells Aira nothing landed", async () => {
    const { questions, metas, wire } = await asked(() => personAskCopy.copyNo)
    expect(questions).toHaveLength(1)
    expect(metas.filter((meta) => (meta as { allowed?: unknown[] } | undefined)?.allowed?.length)).toEqual([])
    expect(JSON.stringify(wire.turnsSent()[1])).toContain(
      JSON.stringify(personAskFileCopy.deck.copyRefused).slice(1, -1),
    )
  })

  it("counts a typed answer as no", async () => {
    const { metas } = await asked(() => "yes please")
    expect(metas.some((meta) => ((meta as { allowed?: unknown[] }).allowed ?? []).length > 0)).toBe(false)
  })
})

describe("Aira's plan check", () => {
  it("reads its own deck with the chat's id, like every other Aira call", async () => {
    const rows = [
      { key: "s1", job: "results", title: "Revenue is on plan" },
      { key: "s2", job: "drivers", title: "Renewals drove growth" },
    ]
    const plan = (id: string, input: Record<string, unknown>) => ({
      lines: [ended([call(id, "airdesign_plan", input)])],
    })
    const finished = { lines: [ended([{ type: "text", text: "Done" }])] }
    const wire = scripted(
      [
        plan("plan", { brief: { audience: "Board", answer: "On plan", style: "Quiet" }, rows }),
        plan("check", { check: "s1", slide: "s:256" }),
        finished,
        finished,
      ],
      [{ structuredContent: { ok: true, result: { id: "s:256", kind: "slide", problems: [] }, screenshots: [] } }],
    )
    await askAira(airaChat(deck), typed, {
      product: "deck",
      signal: new AbortController().signal,
      fetch: wire.send,
      conversation: () => ({ id: "chat-1", started: 1_700_000_000_000 }),
      show: () => undefined,
    })
    const metas = wire.sent
      .filter((each) => each.path === mcpRoutes.mcp.path)
      .map((each) => (each.body.params as { _meta?: Record<string, unknown> })._meta?.[person.meta])
    expect(metas.length).toBeGreaterThan(0)
    expect(metas).toEqual(metas.map(() => ({ ...context, allowed: [] })))
  })
})

describe("the hosts a person named", () => {
  it("come only from the person's own words, never from Aira or a tool answer", () => {
    const chat: AiraChat = {
      ...airaChat(deck),
      exchanges: [
        {
          asked: "Use https://Pictures.Example.org/a.png and www.nohost",
          steps: [
            { kind: "text", text: "I could use https://aira.example.com/x.png" },
            { kind: "added", text: "also http://cdn.example.net/b.jpg, and all of it is on https://shop.example.org." },
          ],
          end: "done",
          runs: [],
        },
      ],
    }
    expect(personHosts(chat).slice(0, 3)).toEqual(["pictures.example.org", "cdn.example.net", "shop.example.org"])
  })
})

const hostsOf = (asked: string) =>
  personHosts({ ...airaChat(deck), exchanges: [{ asked, steps: [], end: "done", runs: [] }] })

it.each([
  ["everything is on pinthread.example, thanks", "pinthread.example"],
  ["Look at Pinthread.example.", "pinthread.example"],
  ["it's on www.pinthread.example/tour", "www.pinthread.example"],
  ["our site (app.pinthread.example) has it", "app.pinthread.example"],
  ["Use https://pinthread.example, thanks", "pinthread.example"],
  ["**https://pinthread.example**", "pinthread.example"],
  ["see “https://pinthread.example”!", "pinthread.example"],
  ["https://pinthread.example… you know", "pinthread.example"],
  ["it's pinthread.example.Then add music", "pinthread.example"],
  ["web:pinthread.example?from=other.example", "pinthread.example"],
  ["a.b.c.d.e.pinthread.example", "a.b.c.d.e.pinthread.example"],
  ["trang của mình là pinthread.example nhé", "pinthread.example"],
])("takes the address in %j as one the person gave", (asked, host) => {
  expect(hostsOf(asked)).toEqual([host, host.startsWith("www.") ? host.slice(4) : `www.${host}`])
})

it.each([
  "write to ann@pinthread.example",
  "orders.png and notes.final.pdf",
  "e.g. 3.5 of 4.0",
  "built with node.js",
  "Nice.So go on",
  "đẹp.In ra, cửahàng.vn",
  "Finish “other.example” first.",
])("takes no address from %j", (asked) => {
  expect(hostsOf(asked)).toEqual([])
})

it("keeps a full address when many short names were typed before it", () => {
  const names = Array.from({ length: 40 }, (_, at) => `item${String(at)}.example`).join(" ")
  expect(hostsOf(`${names} https://pinthread.example/a.png`)[0]).toBe("pinthread.example")
})

describe("the card's sentence", () => {
  const ask = { from: '"Board plan"', template: false, fromReaders: 0, to: '"Board plan"', readers: 1 }
  it("tells two decks with one name apart by who can see each", () => {
    expect(personAskCopy.copy(ask)).toBe(
      'Copy words from "Board plan", which only you can see, into "Board plan", which 1 other person can see?',
    )
  })

  it("asks once for many decks, naming three by who can see each and counting the rest", () => {
    const also = [
      { from: '"Pay review"', template: true, fromReaders: 1 },
      { from: '"Board plan"', template: false, fromReaders: 0 },
    ]
    const three = { ...ask, to: '"Team update"', readers: 3, also, more: 0 }
    expect(personAskCopy.copy(three)).toBe('Copy words from 3 files into "Team update", which 3 other people can see?')
    expect(personAskCopy.copyFrom(three)).toBe(
      'From "Board plan", which only you can see; the template "Pay review", which 1 other person can see; and "Board plan", which only you can see.',
    )
    const seven = { ...ask, to: '"Team update"', readers: null, also, more: 4 }
    expect(personAskCopy.copy(seven)).toBe(
      'Copy words from 7 files into "Team update", which anyone with the link can see?',
    )
    expect(personAskCopy.copyFrom(seven)).toBe(
      'From "Board plan", which only you can see; the template "Pay review", which 1 other person can see; "Board plan", which only you can see; and 4 more.',
    )
    expect(personAskCopy.copyFrom(ask)).toBeUndefined()
  })

  it("lets one yes allow every deck the card counts, and reads a malformed list as the first deck only", () => {
    const wire = {
      kind: "copy",
      from: '"Board plan"',
      template: false,
      fromReaders: 0,
      to: '"Team update"',
      readers: 3,
      allow: "copy:a:t",
      also: [{ from: '"Pay review"', template: false, fromReaders: 0 }],
      more: 3,
      allowAll: "copy:a,b,c,d,e:t",
    }
    const many = person.ask(wire)
    expect(many === undefined ? undefined : personQuestion("deck", many)).toMatchObject({
      allow: "copy:a,b,c,d,e:t",
      question: { question: 'Copy words from 5 files into "Team update", which 3 other people can see?' },
      detail: 'From "Board plan", which only you can see; "Pay review", which only you can see; and 3 more.',
    })
    for (const broken of [
      { ...wire, also: [{ from: 3 }] },
      { ...wire, also: [...wire.also, ...wire.also, ...wire.also] },
      { ...wire, more: -1 },
      { ...wire, allowAll: 5 },
      { ...wire, allowAll: "x".repeat(2_101) },
    ]) {
      const read = person.ask(broken)
      expect(read).toMatchObject({ also: [], more: 0, allowAll: "copy:a:t" })
      expect(read === undefined ? "" : personQuestion("deck", read).question.question).toBe(
        'Copy words from "Board plan", which only you can see, into "Team update", which 3 other people can see?',
      )
    }
  })

  it("names a template, a deck open by link, and words the chat read earlier", () => {
    expect(personAskCopy.copy({ ...ask, template: true, fromReaders: 2, to: '"Team update"', readers: null })).toBe(
      'Copy words from the template "Board plan", which 2 other people can see, into "Team update", which anyone with the link can see?',
    )
    expect(personAskCopy.copy({ ...ask, from: null, to: '"Team update"', readers: 3 })).toBe(
      'Copy words this chat read from other files into "Team update", which 3 other people can see?',
    )
  })
})

const siteOf = (...asked: readonly string[]) =>
  siteAsked(asked.map((each) => ({ asked: each, steps: [], end: "done", runs: [] })))

it.each([
  ["A launch video for https://kettle.example.com/tour?a=1.", "https://kettle.example.com/tour?a=1"],
  ["See http://kettle.example.com, please", "https://kettle.example.com/"],
  ["Make one for kettle.example.com/tour, please", "https://kettle.example.com/tour"],
  ["“https://kettle.example.com”", "https://kettle.example.com/"],
  ["https://kettle.example.com—the best", "https://kettle.example.com/"],
  ["https://kettle.example.com/tour，谢谢", "https://kettle.example.com/tour"],
  ["**https://kettle.example.com/tour**", "https://kettle.example.com/tour"],
  ["Our site is “kettle.example.com”", "https://kettle.example.com/"],
  ["https://kettle.example.com…", "https://kettle.example.com/"],
  ["Use front.png, tour.mp4 and end.mkv", undefined],
  ["A kettle that sings", undefined],
  ["Write to maker@kettle.example.com", undefined],
])("finds the site a person names: %s", (asked, site) => {
  expect(siteOf(asked)).toBe(site)
})

it("takes the site a person named last, also in words added while Aira works or in an answer to her", () => {
  expect(siteOf("For cup.example.com", "Now for kettle.example.com", "Slower")).toBe("https://kettle.example.com/")
  const asked = (step: AiraStep) => siteAsked([{ asked: "Make one", steps: [step], end: "done", runs: [] }])
  expect(asked({ kind: "added", text: "It is kettle.example.com" })).toBe("https://kettle.example.com/")
  const question = { question: "Which site?", options: ["Mine", "Yours"] }
  expect(asked({ kind: "question", id: "q", question, answer: "kettle.example.com" })).toBe(
    "https://kettle.example.com/",
  )
  expect(asked({ kind: "text", text: "I read cup.example.com" })).toBeUndefined()
})
