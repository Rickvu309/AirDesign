import type { Props, TreeNode } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, rebuildOf, styles } from "../index.js"
import { blockDefinitions } from "./block-names.js"

const { theme } = styles.find(({ id }) => id === "consulting")!
const size = formats[0]!.size

const words = (node: TreeNode): string =>
  [
    (node.props as { readonly text?: { readonly chars?: string } } | undefined)?.text?.chars ?? "",
    ...(node.children ?? []).map(words),
  ].join("\n")

const originOf = (node: TreeNode) => (node.props as Props).origin

describe("a block's source", () => {
  it("is empty until someone names one, so no sample source ships", () => {
    const named = [...blockDefinitions.values()].flatMap((definition) => {
      const props: Readonly<
        Record<string, { readonly default: unknown; readonly accepts: (value: unknown) => boolean }>
      > = definition.props
      const source = props.source
      if (source === undefined) return []
      return source.default === "" && source.accepts("") ? [] : [definition.name]
    })
    expect(named).toEqual([])
  })

  it.each([
    ["org-chart", "Finance structure approved by the Halden Foods board, 12 November 2026", { organisation: "Halden" }],
    [
      "quote-wall",
      "Interviews with 24 truck drivers, dispatchers and gate staff",
      { title: "Drivers want fixed slots" },
    ],
    ["rollout-map", "Programme office plan, March 2027", { heading: "Rollout by region" }],
    ["conversation", "Illustrative dispatch call", { title: "A dispatch call" }],
  ])("keeps the source an older %s holds when it redraws", (name, source, change) => {
    const placed = block(name, { source }, { theme, size })
    const origin = originOf(placed)
    expect(origin.props.source).toBe(source)
    const { next } = rebuildOf(origin, change, { theme, size, room: {} })
    expect(originOf(next).props.source).toBe(source)
    expect(words(next)).toContain(source)
  })
})
