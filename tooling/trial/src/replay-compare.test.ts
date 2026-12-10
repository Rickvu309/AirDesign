import "./test-home.ts"
import { describe, expect, it } from "vitest"
import { changedPart, compareOne, limitWords, reportOf, tokensOf, verdictOf } from "./replay-compare.ts"
import type { Recorded } from "./replay-record.ts"
import type { Replayed } from "./replay-worker.ts"

const recorded: Recorded = {
  name: "column",
  firstSeen: {},
  calls: [
    { tool: "read_skill", input: { name: "execute" }, ok: true },
    { tool: "execute", input: { script: "createDeck()" }, ok: true, rev: 1 },
    { tool: "execute", input: { script: "insert()" }, ok: true, rev: 2 },
    { tool: "execute", input: { script: "nope()" }, ok: false },
  ],
}

const said = (ok: boolean, words: string) => JSON.stringify({ ok, note: words })

const replayed = (oks: readonly boolean[], extra: Partial<Replayed> = {}): Replayed => ({
  name: "column",
  calls: oks.map((ok, at) => ({ at, tool: recorded.calls[at]!.tool, ok, text: said(ok, `answer ${at}`), bytes: 30 })),
  findings: [],
  more: {},
  pictures: ["/out/base/01.jpg"],
  ...extra,
})

const noPixels = () => 0

describe("comparing a replay on base and head", () => {
  it("is the same when every call answers alike and every slide paints alike", () => {
    const compared = compareOne(
      recorded,
      replayed([true, true, true, false]),
      replayed([true, true, true, false]),
      noPixels,
    )
    expect(verdictOf(compared)).toBe("same")
  })

  it("stops at the first call the head refuses that the base took, with the refusal's words", () => {
    const head = replayed([true, true, false, false])
    const compared = compareOne(recorded, replayed([true, true, true, false]), head, noPixels)
    expect(compared.stop).toEqual({ kind: "head", at: 2, tool: "execute", refused: true, note: "answer 2" })
    expect(verdictOf(compared)).toBe("cannot be replayed past call 3: needs a paid run")
    expect(compared.slides).toEqual([])
  })

  it("stops at a call the head newly takes, since the model saw a refusal there", () => {
    const base = replayed([true, true, true, false])
    const head = replayed([true, true, true, true])
    expect(compareOne(recorded, base, head, noPixels).stop).toMatchObject({ kind: "head", at: 3, refused: false })
  })

  it("gives no verdict past a call the base itself no longer answers as recorded", () => {
    const compared = compareOne(
      recorded,
      replayed([true, false, true, false]),
      replayed([true, true, true, false]),
      noPixels,
    )
    expect(verdictOf(compared)).toBe("the recording no longer replays on base past call 2: not a verdict")
  })

  it("counts reworded answers in tokens, and findings gained and lost at the end", () => {
    const base = replayed([true, true, true, false], {
      findings: [{ code: "overlap", node: "m1:2", note: "" }],
      more: { "lone-word": 1 },
    })
    const head = replayed([true, true, true, false], {
      findings: [{ code: "empty-band", node: "s:3", note: "" }],
      more: { "lone-word": 1 },
    })
    const longer = { ...head.calls[0]!, text: `${head.calls[0]!.text}${"x".repeat(40)}`, bytes: 70 }
    const compared = compareOne(recorded, base, { ...head, calls: [longer, ...head.calls.slice(1)] }, noPixels)
    expect(compared.reworded.map(({ at, tokens }) => ({ at, tokens }))).toEqual([{ at: 0, tokens: 10 }])
    expect(compared.gained).toEqual(["empty-band at s:3"])
    expect(compared.lost).toEqual(["overlap at m1:2"])
    expect(verdictOf(compared)).toBe("changed: look")
  })

  it("names each slide whose pixels moved", () => {
    const head = replayed([true, true, true, false], { pictures: ["/out/head/01.jpg"] })
    const compared = compareOne(recorded, replayed([true, true, true, false]), head, () => 1200)
    expect(compared.slides).toEqual([{ slide: 1, base: "/out/base/01.jpg", head: "/out/head/01.jpg", pixels: 1200 }])
  })
})

describe("the replay report", () => {
  it("leads with a verdict an agent acts on and says what a replay cannot show", () => {
    const same = compareOne(
      recorded,
      replayed([true, true, true, false]),
      replayed([true, true, true, false]),
      noPixels,
    )
    const stopped = {
      ...same,
      name: "figures",
      stop: { kind: "head", at: 2, tool: "execute", refused: true, note: "No." },
    } as const
    const sides = { base: "main", head: "change" }
    expect(reportOf([same], sides, new Map()).verdict).toBe("same")
    const report = reportOf([same, stopped], sides, new Map())
    expect(report.verdict).toBe("cannot be replayed past a call in 1 transcript: needs a paid run")
    expect(report.text).toContain("figures: cannot be replayed past call 3: needs a paid run")
    expect(report.text).toContain("call 3 (execute) newly refused: No.")
    expect(report.text).toContain(limitWords)
    expect(reportOf([same, stopped], sides, new Map()).text).toBe(report.text)
    const reworded = { ...same, reworded: [{ at: 0, tool: "read_skill", tokens: -9, base: "a", head: "b" }] }
    expect(reportOf([reworded, reworded], sides, new Map()).text).toContain(
      "answers whose words changed: 2, -18 tokens in all (read_skill: 2, -18 tokens); each in answers.diff",
    )
  })

  it("never says same while a transcript went uncompared, even when the change hides past where it stopped", () => {
    const sides = { base: "main", head: "change" }
    const same = compareOne(
      recorded,
      replayed([true, true, true, false]),
      replayed([true, true, true, false]),
      noPixels,
    )
    const late = { ...replayed([true, true, true, false]), calls: replayed([true, true, true, false]).calls.slice() }
    late.calls[2] = { ...late.calls[2]!, text: said(true, "a late answer the change rewords") }
    const stale = compareOne({ ...recorded, name: "old" }, replayed([true, false, true, false]), late, noPixels)
    const report = reportOf([same, stale], sides, new Map())
    expect(report.verdict).toBe(
      "no change in the 1 of 2 transcripts compared; 1 could not be compared, so this is no verdict on them",
    )
    expect(report.text.split("\n").slice(2, 4)).toEqual([
      "compared to the end on both sides: 1 of 2 transcripts (8 calls); stopped by the change: 0; not compared: 1 (no longer replay on base as recorded, named in not-compared.txt)",
      limitWords,
    ])
    expect(report.notCompared).toBe("old: the recording no longer replays on base past call 2: not a verdict\n")
    expect(reportOf([stale], sides, new Map()).verdict).toBe(
      "nothing compared: none of the 1 transcript replays to its end on base",
    )
    const early = compareOne(
      { ...recorded, name: "old" },
      replayed([true, true, false, false]),
      { ...late, calls: [{ ...late.calls[0]!, text: "reworded" }, ...late.calls.slice(1)] },
      noPixels,
    )
    expect(reportOf([same, early], sides, new Map()).verdict).toBe("changed: look")
  })

  it("shows the changed words of an answer with a little context", () => {
    const base = `${"a".repeat(100)}old words${"b".repeat(100)}`
    const head = `${"a".repeat(100)}new longer words${"b".repeat(100)}`
    expect(changedPart(base, head, 3)).toEqual({ base: "...aaaold wo...", head: "...aaanew longer wo..." })
    expect(tokensOf(5)).toBe(2)
  })
})
