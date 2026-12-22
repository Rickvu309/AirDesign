import { describe, expect, it } from "vitest"
import type { Intent } from "@airdesign/doom"
import { agentReadFixture } from "@airdesign/doom/testing"
import { readForAgent } from "./agent-read.js"

const { build, ids, richDeck } = agentReadFixture
const change = (value: Record<string, unknown>) => value as Intent
const lineOf = (doom: ReturnType<typeof build>) =>
  readForAgent(doom, [ids.slide])
    .split("\n")
    .find((each) => each.includes(ids.caption))

describe("readForAgent words a shape's handles", () => {
  it("in the field that sets them, when the layer holds them", () => {
    const arrow = build(
      richDeck(),
      change({ op: "update", target: ids.caption, shape: "rightArrow", adjust: { adj2: 80_000 } }),
    )
    expect(lineOf(arrow)).toContain("shape=rightArrow adjust=adj1:50000,adj2:80000")
  })

  it("not at all when the layer holds none", () => {
    const star = build(richDeck(), change({ op: "update", target: ids.caption, shape: "star5" }))
    expect(lineOf(star)).toContain("shape=star5")
    expect(lineOf(star)).not.toContain("adjust=")
  })
})
