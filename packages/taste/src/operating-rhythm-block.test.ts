import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "./index.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("operating-rhythm", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const texts = (node: doom.Resolved) => all(node).flatMap((each) => (textOf(each) === undefined ? [] : [textOf(each)]))
  return root!.children.map(texts)
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`operating-rhythm drew ${JSON.stringify(props)}`)
}

const forum = (cadence: string, name: string) => ({ cadence, forum: name, chair: "CEO", decides: "Budget" })

describe("the operating rhythm", () => {
  it("draws one row per cadence in the order given, each forum with its chair and decisions", () => {
    expect(
      drawn({
        forums: [
          { cadence: "Quarterly", forum: "Board review", chair: "Chair", decides: "Strategy" },
          { cadence: "Weekly", forum: "Ops review", chair: "COO", decides: "Staffing" },
        ],
      }),
    ).toEqual([
      ["Quarterly", "Board review", "Decides  Strategy", "Chair: Chair"],
      ["Weekly", "Ops review", "Decides  Staffing", "Chair: COO"],
    ])
  })

  it("refuses one cadence, five cadences, four forums in a cadence, a forum named twice and a missing chair", () => {
    expect(refusal({ forums: [forum("Weekly", "A"), forum("Weekly", "B")] }).message).toMatch(/two cadences/)
    const five = ["A", "B", "C", "D", "E"].map((name) => forum(name, `Forum ${name}`))
    expect(refusal({ forums: five }).message).toMatch(/at most four/)
    const crowded = [forum("Monthly", "M"), ...["A", "B", "C", "D"].map((name) => forum("Weekly", name))]
    expect(refusal({ forums: crowded }).message).toMatch(/at most three a cadence/)
    expect(refusal({ forums: [forum("Weekly", "A"), forum("Monthly", "A")] }).message).toMatch(/once/)
    expect(refusal({ forums: [forum("Weekly", "A"), { ...forum("Monthly", "B"), chair: " " }] })).toMatchObject({
      field: "forums",
    })
  })
})
