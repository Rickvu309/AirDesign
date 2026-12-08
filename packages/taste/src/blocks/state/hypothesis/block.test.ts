import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object) => {
  try {
    block("hypothesis", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`hypothesis drew ${JSON.stringify(props)}`)
}

const claim = (hypothesis: string, test = "", status = "") => ({ hypothesis, test, status })

describe("hypothesis", () => {
  it("sets the claim, what would prove it and its status in words on one row", () => {
    const drawing = drawn("hypothesis", {
      hypotheses: [claim("Members spend more after a price cut", "Price test in March", "testing")],
    })
    const at = "Members spend more after a price cut"
    expect(drawing.at(`Hypothesis: ${at}`).y).toBe(drawing.at(`Detail: ${at}`).y)
    expect(drawing.at(`Detail: ${at}`).x).toBeLessThan(drawing.at(`Rating: ${at}`).x)
    expect(drawing.text("Rated").chars).toBe("Testing")
    expect(drawing.problems()).toEqual([])
  })

  it("reads a missing test as Test to be defined and a missing status as Not yet tested", () => {
    const drawing = drawn("hypothesis", { hypotheses: [claim("Members spend more after a price cut")] })
    expect(drawing.text("Words").chars).not.toBe("")
    expect(drawing.text("Rated").chars).toBe("Not yet tested")
  })

  it("refuses a question, a status off the set, eight hypotheses and a claim past twenty words", () => {
    expect(refusal({ hypotheses: [claim("Do members spend more?")] }).message).toContain("not a question")
    expect(refusal({ hypotheses: [claim("Members spend more", "", "Likely")] }).message).toContain(
      "Supported or Rejected",
    )
    expect(
      refusal({ hypotheses: Array.from({ length: 8 }, (_, at) => claim(`Claim ${String(at)}`)) }).message,
    ).toContain("issue-tree")
    const long = Array.from({ length: 21 }, () => "word").join(" ")
    expect(refusal({ hypotheses: [claim(long)] }).message).toContain("one claim")
  })
})
