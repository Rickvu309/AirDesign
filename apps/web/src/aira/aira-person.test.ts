import { mcpRoutes, person } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"
import { airaChat, askAira, type AiraChat } from "./aira-loop"
import { personAskCopy } from "@/copy/aira-copy"
import { personHosts } from "./aira-person"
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
  hosts: ["pictures.example.org"],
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
    expect(JSON.stringify(wire.turnsSent()[1])).toContain(JSON.stringify(personAskCopy.copyRefused).slice(1, -1))
  })

  it("counts a typed answer as no", async () => {
    const { metas } = await asked(() => "yes please")
    expect(metas.some((meta) => ((meta as { allowed?: unknown[] }).allowed ?? []).length > 0)).toBe(false)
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
            { kind: "added", text: "also http://cdn.example.net/b.jpg" },
          ],
          end: "done",
          runs: [],
        },
      ],
    }
    expect(personHosts(chat)).toEqual(["pictures.example.org", "cdn.example.net"])
  })
})

describe("the card's sentence", () => {
  const ask = { from: '"Board plan"', template: false, fromReaders: 0, to: '"Board plan"', readers: 1 }
  it("tells two decks with one name apart by who can see each", () => {
    expect(personAskCopy.copy(ask)).toBe(
      'Copy words from "Board plan", which only you can see, into "Board plan", which 1 other person can see?',
    )
  })

  it("names a template, a deck open by link, and words the chat read earlier", () => {
    expect(personAskCopy.copy({ ...ask, template: true, fromReaders: 2, to: '"Team update"', readers: null })).toBe(
      'Copy words from the template "Board plan", which 2 other people can see, into "Team update", which anyone with the link can see?',
    )
    expect(personAskCopy.copy({ ...ask, from: null, to: '"Team update"', readers: 3 })).toBe(
      'Copy words this chat read from other decks into "Team update", which 3 other people can see?',
    )
  })
})
