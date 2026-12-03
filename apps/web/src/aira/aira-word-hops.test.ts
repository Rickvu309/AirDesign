import { describe, expect, it } from "vitest"
import { toolAnswer } from "@/aira/aira-answers"
import type { AiraStep } from "@/aira/aira-chat"
import { airaChat } from "@/aira/aira-loop"
import { cutMark, hoppedWord, namedNodes, wordFixes, wordReport } from "@/aira/aira-word-hops"
import { asking, call, deck, edit, ended, read, scripted } from "@/aira/testing/aira-loop-script"

const lone = (node: string) => ({ code: "lone-word", node, note: `${node}: Shorten the text.` })
const answer = (fields: Record<string, unknown>) => toolAnswer("call", JSON.stringify(fields), true)
const landed = (problems: readonly unknown[], note = "Landed as one undo step.") =>
  answer({ ok: true, deck: "d", rev: 4, runId: "r", problems, note })

const tool = (id: string, report: Pick<Extract<AiraStep, { kind: "tool" }>, "lone" | "cleared">): AiraStep => ({
  kind: "tool",
  id,
  name: "airdesign_execute",
  state: "done",
  ...report,
})

describe("wordReport", () => {
  it("reads the lone words a tool answer reports", () => {
    expect(wordReport(answer({ ok: true, problems: [lone("t:12"), lone("t:12")], note: "" }), [])).toEqual({
      lone: ["t:12"],
    })
  })

  it("clears a named node a landed, measured edit no longer reports", () => {
    expect(wordReport(landed([]), ["t:12", "s:4"])).toEqual({ cleared: ["t:12", "s:4"] })
  })

  it("keeps a named node the edit still reports", () => {
    expect(wordReport(landed([lone("t:12")]), ["t:12"])).toEqual({ lone: ["t:12"] })
  })

  it("clears nothing when the edit landed nothing", () => {
    expect(wordReport(landed([], "Nothing changed: the script only read the deck."), ["t:12"])).toEqual({})
  })

  it("clears nothing when the layout went unchecked", () => {
    const note =
      "Landed as one undo step. The layout went unchecked: it could not be worked out. Overflow and overlap are unknown."
    expect(wordReport(landed([], note), ["t:12"])).toEqual({})
  })

  it("clears nothing when the answer lists as many problems as it shows", () => {
    const full = Array.from({ length: 10 }, (_, at) => ({ code: "overlap", node: `t:${String(at + 20)}`, note: "" }))
    expect(wordReport(landed(full), ["t:12"])).toEqual({})
  })

  it("reads an answer that carries screenshots", () => {
    const shot = toolAnswer("call", "", true, [
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "AA" } },
      { type: "text", text: JSON.stringify({ ok: true, problems: [lone("t:7")], note: "" }) },
    ])
    expect(wordReport(shot, [])).toEqual({ lone: ["t:7"] })
  })
})

describe("namedNodes", () => {
  it("finds each node id a script names once", () => {
    expect(namedNodes({ script: 'set("t:12", { w: 400 }); set("t:12", {}); get({ target: "s:4" }); "t:123"' })).toEqual(
      ["t:12", "s:4", "t:123"],
    )
  })

  it("finds nothing without a script", () => {
    expect(namedNodes({})).toEqual([])
  })
})

describe("wordFixes", () => {
  it("finds a reported word a later edit fixed", () => {
    expect(wordFixes([tool("a", { lone: ["t:12"] }), tool("b", { cleared: ["t:12"] })])).toEqual([
      { node: "t:12", step: "b" },
    ])
  })

  it("finds no fix while the word is still reported", () => {
    expect(
      wordFixes([tool("a", { lone: ["t:12"] }), tool("b", { cleared: ["t:12"] }), tool("c", { lone: ["t:12"] })]),
    ).toEqual([])
  })

  it("finds no fix for a node that was never reported", () => {
    expect(wordFixes([tool("b", { cleared: ["t:12"] })])).toEqual([])
  })

  it("shows a node fixed twice once, at its last fix", () => {
    expect(
      wordFixes([
        tool("a", { lone: ["t:12"] }),
        tool("b", { cleared: ["t:12"] }),
        tool("c", { lone: ["t:12"] }),
        tool("d", { cleared: ["t:12"] }),
      ]),
    ).toEqual([{ node: "t:12", step: "d" }])
  })
})

describe("hoppedWord", () => {
  it("reads the whole line, its last word apart", () => {
    expect(hoppedWord("No more missed pickup slots at the port.")).toEqual({
      before: "No more missed pickup slots at the",
      word: "port.",
      cut: false,
    })
  })

  it("drops words from the start until the line fits", () => {
    const fits = (line: string) => line.length <= 24
    expect(hoppedWord("No more missed pickup slots at the port.", fits)).toEqual({
      before: "slots at the",
      word: "port.",
      cut: true,
    })
    expect(`${cutMark}slots at the port.`.length).toBeLessThanOrEqual(24)
  })

  it("keeps one word before the hop when nothing fits", () => {
    expect(hoppedWord("Profitable growth everywhere", () => false)).toEqual({
      before: "growth",
      word: "everywhere",
      cut: true,
    })
  })

  it("reads no word from text with more than one paragraph", () => {
    expect(hoppedWord("First line\nSecond line")).toBeUndefined()
  })

  it("reads no word from a single word or no text", () => {
    expect(hoppedWord("Port")).toBeUndefined()
    expect(hoppedWord(undefined)).toBeUndefined()
  })
})

describe("a run that fixes a lone word", () => {
  const reported = { structuredContent: { ok: true, problems: [lone("t:12")], note: "Read slide 3." } }
  const fixedEdit = {
    structuredContent: { ok: true, deck, rev: 5, runId: "run_1", problems: [], note: "Landed as one undo step." },
  }

  it("records the report and the fix on the run's steps", async () => {
    const look = call("call_1", read, { deck, script: 'get({ target: "s:3" })' })
    const widen = call("call_2", edit, { deck, script: 'set("t:12", { w: 420 })' })
    const link = scripted(
      [{ lines: [ended([look])] }, { lines: [ended([widen])] }, { lines: [ended([{ type: "text", text: "Done" }])] }],
      [reported, fixedEdit],
    )
    const { done } = await asking(airaChat(deck), "Fix slide three", link)
    expect(wordFixes(done.exchanges[0]?.steps ?? [])).toEqual([{ node: "t:12", step: "call_2" }])
  })

  it("records no fix when the edit still leaves the word alone", async () => {
    const look = call("call_1", read, { deck, script: 'get({ target: "s:3" })' })
    const widen = call("call_2", edit, { deck, script: 'set("t:12", { w: 410 })' })
    const still = { structuredContent: { ...fixedEdit.structuredContent, problems: [lone("t:12")] } }
    const link = scripted(
      [{ lines: [ended([look])] }, { lines: [ended([widen])] }, { lines: [ended([{ type: "text", text: "Done" }])] }],
      [reported, still],
    )
    const { done } = await asking(airaChat(deck), "Fix slide three", link)
    expect(wordFixes(done.exchanges[0]?.steps ?? [])).toEqual([])
  })
})
