import { describe, expect, it } from "vitest"

import { block, blockDefinitions } from "./blocks/index.js"
import { exhibitSheet, exhibitShelves } from "./exhibit-sheet.js"
import { blockPropsOf } from "./lenient-props.js"
import { style } from "./styles.js"
import { formats } from "./variables.js"

describe("block props an agent sends as a list", () => {
  it("joins a list of strings into lines where the block's sample is lines, at any depth", () => {
    expect(blockPropsOf("pros-and-cons", { pros: ["Cheaper", "Faster"], cons: "Slower start" })).toEqual({
      pros: "Cheaper\nFaster",
      cons: "Slower start",
    })
    expect(
      blockPropsOf("decisions-needed", {
        decisions: [{ decision: "Fund it", options: ["Yes", "No"], decides: "Board", date: "1 Mar" }],
      }),
    ).toEqual({ decisions: [{ decision: "Fund it", options: "Yes\nNo", decides: "Board", date: "1 Mar" }] })
  })

  it("leaves rows, numbers and unknown blocks as they came", () => {
    const rows = {
      rows: [
        ["A", 1],
        ["B", 2],
      ],
    }
    expect(blockPropsOf("bar", rows)).toEqual(rows)
    expect(blockPropsOf("no-such-block", { pros: ["a"] })).toEqual({ pros: ["a"] })
  })

  it("blanks a text an item leaves out only when the block would refuse the item without it", () => {
    const deck = { theme: style("consulting")!.theme, size: formats[0]!.size }
    const decisions = [
      { decision: "Hire six staff", options: ["Approve", "Decline"], decides: "Exec team" },
      { decision: "Retire Starter", options: ["Approve", "Decline"], decides: "Exec team" },
    ]
    expect(() => block("decisions-needed", { decisions }, deck)).toThrow()
    const dated = blockPropsOf("decisions-needed", { decisions })
    expect(dated).toMatchObject({ decisions: [{ date: "" }, { date: "" }] })
    expect(() => block("decisions-needed", dated, deck)).not.toThrow()
    const props: Readonly<Record<string, { readonly default: unknown }>> = blockDefinitions.get("card-grid")!.props
    const sample = props.cards!.default as Record<string, unknown>[]
    const untitled = sample.map(({ title: _, ...rest }) => rest)
    expect(blockPropsOf("card-grid", { cards: untitled })).toEqual({ cards: untitled })
  })

  it("builds the block from the joined lines", () => {
    const deck = { theme: style("consulting")!.theme, size: formats[0]!.size }
    const props = blockPropsOf("pros-and-cons", {
      subject: "Move to one cloud",
      pros: ["Cheaper hosting", "One security model"],
      cons: ["Nine months of migration"],
    })
    expect(() => block("pros-and-cons", props, deck)).not.toThrow()
  })
})

describe("the exhibit shelves in the air-mode guide", () => {
  it("name only blocks that exist, and print each block's own sample data without the slide-owned fields", () => {
    for (const { blocks } of exhibitShelves)
      for (const name of blocks) expect(blockDefinitions.has(name), name).toBe(true)
    const sheet = exhibitSheet()
    expect(sheet).toContain("- `bar`: Rank categories.")
    expect(sheet).toContain('series: [["Actual", [28, …]], …]')
    expect(sheet).toContain('options: ["+ $14M')
    expect(sheet).not.toMatch(/`\{ title:/)
  })
})
