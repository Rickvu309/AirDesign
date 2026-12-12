import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import {
  at,
  card,
  frame,
  id,
  nudge,
  offline,
  online,
  parentOf,
  slide,
  start,
  title,
  xOf,
} from "./testing/offline-tabs.js"

const held = id("q:7")
const into = (node: doom.NodeId, parent: doom.NodeId): doom.Write => ({ node, prop: "parent", value: at(parent) })
const lifted = [into(title, slide), ...nudge(20)]

function framedTitle() {
  const writes: doom.Write[] = [...start.writes, { node: held, prop: "type", value: "frame" }, into(held, slide)]
  writes.push(into(title, frame))
  let holder = slide
  for (let level = 1; level < doom.limits.depth; level += 1) {
    const next = id(`q:${String(10 + level)}`)
    writes.push({ node: next, prop: "type", value: "frame" }, into(next, holder))
    holder = next
  }
  return { first: { ...start, writes }, deepest: holder }
}

for (const go of [online, offline])
  it(`an undo ${go.name} keeps the title another tab moved, nests nothing past the limit and undoes the nudge`, async () => {
    const { first, deepest } = framedTitle()
    const mine = await go([lifted], ["undo"], [into(title, held), into(frame, deepest)], first)
    expect(parentOf(mine.server(), title)).toBe(held)
    expect(parentOf(mine.server(), frame)).toBe(deepest)
    expect(xOf(mine.server())).toBe(0)
    expect(mine.notices()).toEqual([])
  })

for (const go of [online, offline])
  it(`an undo and redo ${go.name} keep the title another tab moved and land the nudge again`, async () => {
    const { first, deepest } = framedTitle()
    const mine = await go([lifted], ["undo", "redo"], [into(title, held), into(frame, deepest)], first)
    expect(parentOf(mine.server(), title)).toBe(held)
    expect(xOf(mine.server())).toBe(20)
    expect(mine.notices()).toEqual([])
  })

it("an undo queued offline that would still nest the title past the limit is set aside whole", async () => {
  const { first, deepest } = framedTitle()
  const mine = await offline([lifted], ["undo"], [into(frame, deepest)], first)
  expect(parentOf(mine.server(), title)).toBe(slide)
  expect(xOf(mine.server())).toBe(20)
  expect(mine.notices()).toEqual([{ once: "a-2", refused: "limit", node: title, prop: "parent" }])
  expect(doom.propOf(mine.view().nodes.get(card), "box")).toEqual(doom.propOf(mine.server().nodes.get(card), "box"))
})
