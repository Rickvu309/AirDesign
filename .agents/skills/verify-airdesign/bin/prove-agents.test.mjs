import { describe, expect, it } from "vitest"
import { agentsReport, budgetRows, diffAnswers, grouped, readCap, readFirstCall, whatDiffers } from "./prove-agents.mjs"

const answer = (fields, images = 0) =>
  JSON.stringify({
    content: [
      ...Array.from({ length: images }, () => ({ type: "image" })),
      { type: "text", text: JSON.stringify(fields) },
    ],
    structuredContent: fields,
  })
const probe = (key, fields) => ({ key, answer: answer(fields) })

describe("what differs between two answers", () => {
  it("names changed fields with a count, a size or the values", () => {
    const before = answer({ ok: true, problems: [], text: "abc", rev: 2 })
    const after = answer({ ok: true, problems: [{ kind: "empty-band" }], text: "abcdef", rev: 3 }, 1)
    expect(whatDiffers(before, after)).toBe(
      'pictures 0 -> 1; problems 0 -> 1 items; text 3 -> 6 bytes, from character 3: "" -> "def"',
    )
  })

  it("names the finding codes a list gains", () => {
    const before = answer({ result: { checked: "overflow", findings: [] } })
    const after = answer({
      result: { checked: "overflow, empty bands", findings: [{ code: "empty-band", note: "237 px" }] },
    })
    expect(whatDiffers(before, after)).toBe(
      'result.checked 8 -> 21 bytes, from character 8: "" -> ", empty bands"; result.findings 0 -> 1 items: empty-band',
    )
  })

  it("points at the first changed path inside a result", () => {
    const before = answer({ result: { found: [{ name: "kpi", score: 3 }, { name: "list" }] } })
    const after = answer({ result: { found: [{ name: "kpi", score: 3 }, { name: "figure" }] } })
    expect(whatDiffers(before, after)).toBe('result.found[1].name 4 -> 6 bytes, from character 0: "list" -> "figure"')
  })

  it("splits probes into identical, different, new and gone", () => {
    const before = [probe("a", { ok: true }), probe("b", { ok: true }), probe("gone", {})]
    const after = [probe("a", { ok: true }), probe("b", { ok: false }), probe("new", {})]
    expect(diffAnswers(before, after)).toEqual({
      same: 1,
      differ: [{ key: "b", why: "ok true -> false" }],
      fresh: ["new"],
      gone: ["gone"],
    })
  })
})

describe("alike answers", () => {
  it("counts answers that differ the same way together", () => {
    const differ = [
      { key: "a", why: 'text 3 -> 6 bytes, from character 3: "" -> "x"; findings 0 -> 1 items: empty-band' },
      { key: "b", why: 'text 4 -> 7 bytes, from character 4: "" -> "x"; findings 0 -> 1 items: empty-band' },
      { key: "c", why: "items[2].name changed" },
    ]
    expect(grouped(differ)).toEqual([
      ['text: "" -> "x"; findings N -> N items: empty-band', 2],
      ["items[i].name changed", 1],
    ])
  })
})

describe("budgets", () => {
  it("reads the first call tokens and the read_skill cap the repo states", () => {
    expect(readFirstCall("stdout | first call: 987/1000 tokens (700 listing, 287 instructions)")).toBe(987)
    expect(readFirstCall("no line")).toBeUndefined()
    expect(readCap("  airdesign_read_skill: 24_000,\n")).toBe(24000)
  })

  it("puts the execute guide first and marks a guide over its cap", () => {
    const rows = budgetRows(
      { firstCall: 990, guideBytes: { execute: 23_000, kit: 11_000 } },
      { firstCall: 1001, guideBytes: { execute: 24_100, kit: 11_000 }, cap: 24_000 },
    )
    expect(rows.map(({ what, over }) => [what, over])).toEqual([
      ["first call tokens", true],
      ["execute guide bytes", true],
      ["kit guide bytes", false],
    ])
  })
})

describe("the agents box", () => {
  const names = { before: "main 1234", after: "head 5678" }
  const side = (answers, firstCall = 900, execute = 20_000) => ({
    answers,
    firstCall,
    guideBytes: { execute },
    cap: 24_000,
  })

  it("fails when either recorder did not run, with its reason", () => {
    const report = agentsReport({ before: { error: "the recorder wrote nothing, exit 1" }, after: side([]), names })
    expect(report).toMatchObject({ status: "FAIL", evidence: "main 1234: the recorder wrote nothing, exit 1" })
  })

  it("passes with differences, and leaves a reason slot on each for the author", () => {
    const report = agentsReport({
      before: side([probe("a", { problems: [] })]),
      after: side([probe("a", { problems: [{}] })], 910, 20_500),
      names,
    })
    expect(report.status).toBe("PASS")
    expect(report.evidence).toBe(
      "1 probes: 0 identical, 1 differ, 0 new, 0 gone; first call 900 -> 910 tokens; execute guide 20,000 -> 20,500 bytes",
    )
    expect(report.lines).toContain("| `a` | problems 0 -> 1 items | |")
  })

  it("fails when the head's first call goes over 1,000 tokens", () => {
    const report = agentsReport({ before: side([]), after: side([], 1_001), names })
    expect(report.status).toBe("FAIL")
    expect(report.evidence).toMatch(/^first call tokens 1,001 over 1,000/)
  })
})
