import { expect, it } from "vitest"
import { type NodeId, solveLayout } from "../index.js"
import { doomFromTree } from "../history/doom-tree.js"
import { label, measure, plainTheme, row } from "../testing/doom-fixtures-art.js"

it("lays out twice as many siblings with at most two and a half times the work", () => {
  const work = (count: number) => {
    let reads = 0
    class CountedChildren<T> extends Array<T> {
      override includes(value: T): boolean {
        const at = this.indexOf(value)
        reads += at < 0 ? this.length : at + 1
        return at >= 0
      }
    }
    const children = Array.from({ length: count }, (_, at) => label(`Layer ${String(at)}`, ""))
    const { doom, slides, ids } = doomFromTree({
      theme: plainTheme,
      slides: [{ children: [{ type: "frame", name: "Row", props: { layout: row() }, children }] }],
    })
    const siblings = doom.children.get(ids.Row!)!
    const counted = new CountedChildren<NodeId>(...siblings)
    const countedDoom = { ...doom, children: new Map(doom.children).set(ids.Row!, counted) }
    const boxes = solveLayout(countedDoom, slides[0]!, measure)
    expect(boxes.get(siblings.at(-1)!)).toMatchObject({ x: (count - 1) * 200, w: 200 })
    return count + reads
  }

  const small = work(128)
  expect(work(256)).toBeLessThanOrEqual(small * 2.5)
})
