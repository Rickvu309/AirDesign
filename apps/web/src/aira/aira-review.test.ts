import { airaScreenshotBytes, airaScreenshotCap, readReviewTurn, type Run } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"
import { reviewFindings, reviewInstructions, reviewRequest, reviewRows } from "./aira-review"

const brief = { audience: "Board", answer: "Renewals drove growth", style: "Consulting" }
const rows = Array.from({ length: 40 }, (_, at): Run["rows"][number] => ({
  key: `s${at}`,
  title: `Growth driver ${at}`,
  job: "results",
  state: "done",
  attempts: 0,
  looked: true,
  slide: `s:${256 + at}`,
}))

describe("the slide reviewer", () => {
  it.each([1, 12, 40])("fits %i slides in one request without dropping any", async (count) => {
    const left = {
      key: "left",
      job: "outlook",
      title: "Forecast",
      state: "left" as const,
      attempts: 0,
      looked: false,
      reason: "No forecast",
    }
    const run: Run = { brief, rows: count < rows.length ? [...rows.slice(0, count), left] : rows }
    const included = reviewRows(run)
    const review = await reviewRequest({
      run,
      rows: included,
      signal: new AbortController().signal,
      capture: async ({ groups, bytesPerImage }) => {
        expect(groups.flat()).toEqual(included.map(({ slide }) => slide))
        return groups.map(() => "A".repeat(bytesPerImage))
      },
    })
    expect(review?.rows.map(({ key }) => key)).toEqual(run.rows.map(({ key }) => key))
    expect(review?.batches.flatMap(({ keys }) => keys)).toEqual(included.map(({ key }) => key))
    const body = { deck: "airadeck", ask: "ask-1", review }
    const read = readReviewTurn(body)
    expect(read?.messages).toHaveLength(1)
    const images = read?.messages[0]?.content.filter((block) => block.type === "image") ?? []
    expect(images).toHaveLength(Math.ceil(count / Math.ceil(count / airaScreenshotCap)))
    expect(images.reduce((sum, { source }) => sum + source.data.length, 0)).toBeLessThanOrEqual(airaScreenshotBytes)
    expect(readReviewTurn({ ...body, messages: [] })).toBeUndefined()
    expect(
      readReviewTurn({ ...body, review: { ...review, batches: [...(review?.batches ?? []), { keys: ["s0"] }] } }),
    ).toBeUndefined()
  })

  it("refuses a capture that exceeds its byte budget", async () => {
    const selected = reviewRows({ brief, rows })
    const review = await reviewRequest({
      run: { brief, rows },
      rows: selected,
      signal: new AbortController().signal,
      capture: async ({ groups, bytesPerImage }) => groups.map(() => "A".repeat(bytesPerImage + 1)),
    })
    expect(review).toBeUndefined()
  })

  it("parses JSON, keeps two distinct faults per known row, and preserves their order", () => {
    const report = `\`\`\`json
      {"s1":["  Bring the chart forward. ","Bring the chart forward.","Cut a label.","Third fault"],"other":["Ignore"]}
      \`\`\``
    const found = reviewFindings(report, rows)
    expect(found).toEqual(new Map([["s1", ["Bring the chart forward.", "Cut a label."]]]))
    expect(reviewFindings("{}", rows)).toEqual(new Map())
    for (const bad of ['{"s1":[false]}', "null", "[]", '{"s1":["unfinished']) {
      expect(reviewFindings(bad, rows)).toBeUndefined()
    }
  })

  it("fits all findings in the repair message", () => {
    const found = new Map(
      Array.from({ length: 40 }, (_, at) => [String(at).padEnd(32, "s"), ["a".repeat(80), "b".repeat(80)]]),
    )
    expect(reviewInstructions(found).length).toBeLessThanOrEqual(8_000)
  })
})
