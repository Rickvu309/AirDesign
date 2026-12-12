import { describe, expect, it } from "vitest"

import { applyEdit, doomFromTree, textGrownPast } from "../history/index.js"
import {
  type Author,
  type Doom,
  type NodeId,
  type Text,
  foldToJson,
  isRefusal,
  limits,
  propOf,
  readFold,
  rev,
} from "../model/index.js"
import { plainTheme } from "../testing/doom-fixtures-art.js"

const person: Author = { kind: "person", id: "tab" }

const textOf = (paragraphs: number, spans = 0): Text => {
  const chars = Array.from({ length: paragraphs }, () => (paragraphs > 1_000 ? "a" : "abcd")).join("\n")
  const ends = Array.from({ length: spans }, (_, at) => Math.round(((at + 1) * chars.length) / spans))
  return {
    chars,
    spans: [...new Set(ends)].map((end, at) => ({ end, ...(at % 2 === 0 ? { bold: true } : {}) })),
    paras: chars.split("\n").map(() => ({})),
    style: "body",
    resize: "height",
    alignV: "top",
  }
}

const grown = doomFromTree({
  theme: plainTheme,
  slides: [
    {
      children: [
        {
          type: "shape",
          name: "words",
          props: { box: { x: 0, y: 0, w: 400, h: 60, rotation: 0, flipH: false, flipV: false }, text: textOf(3) },
        },
        {
          type: "shape",
          name: "caption",
          props: { box: { x: 0, y: 80, w: 400, h: 60, rotation: 0, flipH: false, flipV: false }, text: textOf(1) },
        },
      ],
    },
  ],
})
const words = grown.ids.words!
const caption = grown.ids.caption!

const written = (fold: Doom, value: unknown, node: NodeId = words) =>
  applyEdit(fold, {
    once: `w${String(fold.rev)}`,
    author: person,
    writes: [{ node, prop: "text", value, base: fold.rev }] as never,
    rev: rev(fold.rev + 1),
  })

function planted(text: Text): Doom {
  const json = foldToJson(grown.doom) as { nodes: Record<string, { text?: unknown }> }
  json.nodes[words]!.text = text
  return readFold(json)!
}

describe("a text's paragraphs and changes of style", () => {
  it("refuses a write that raises a text past either limit, naming the count and the limit", () => {
    expect(isRefusal(written(grown.doom, textOf(limits.paragraphs)))).toBe(false)
    expect(written(grown.doom, textOf(limits.paragraphs + 1))).toMatchObject({
      refused: "limit",
      node: words,
      prop: "text",
      expect: { code: "text-paragraphs", max: limits.paragraphs, has: limits.paragraphs + 1 },
    })
    const both = applyEdit(grown.doom, {
      once: "both",
      author: person,
      writes: [
        { node: caption, prop: "text", value: textOf(2), base: grown.doom.rev },
        { node: words, prop: "text", value: textOf(limits.paragraphs + 1), base: grown.doom.rev },
      ] as never,
      rev: rev(grown.doom.rev + 1),
    })
    expect(both).toMatchObject({ refused: "limit", node: words, expect: { code: "text-paragraphs" } })
    expect(isRefusal(written(grown.doom, textOf(limits.paragraphs, limits.spans)))).toBe(false)
    expect(written(grown.doom, textOf(limits.paragraphs, limits.spans + 1))).toMatchObject({
      refused: "limit",
      expect: { code: "text-spans", max: limits.spans, has: limits.spans + 1 },
    })
  })

  it("keeps a text already past the limits open and lets it be edited down or kept its size, never raised", () => {
    const old = planted(textOf(3_990, 2_000))
    expect(isRefusal(written(old, textOf(3_000, 1_500)))).toBe(false)
    expect(isRefusal(written(old, textOf(3_990, 2_000)))).toBe(false)
    expect(isRefusal(written(old, textOf(3, 0)))).toBe(false)
    expect(written(old, textOf(3_991, 2_000))).toMatchObject({ refused: "limit", expect: { code: "text-paragraphs" } })
    expect(written(old, textOf(3_990, 2_001))).toMatchObject({ refused: "limit", expect: { code: "text-spans" } })
    const moved = applyEdit(old, {
      once: "move",
      author: person,
      writes: [
        {
          node: words,
          prop: "box",
          value: { x: 9, y: 0, w: 400, h: 60, rotation: 0, flipH: false, flipV: false },
          base: old.rev,
        },
      ] as never,
      rev: rev(old.rev + 1),
    })
    expect(isRefusal(moved)).toBe(false)
  })

  it("tells an open text's draft the same refusal its write would land with, before any write is sent", () => {
    const old = planted(textOf(300, 500))
    const drafts: readonly [Doom, Text][] = [
      [grown.doom, textOf(limits.paragraphs)],
      [grown.doom, textOf(limits.paragraphs + 1)],
      [grown.doom, textOf(limits.paragraphs, limits.spans)],
      [grown.doom, textOf(limits.paragraphs, limits.spans + 1)],
      [old, textOf(300, 500)],
      [old, textOf(250, 100)],
      [old, textOf(301, 500)],
      [old, textOf(300, 501)],
    ]
    for (const [fold, draft] of drafts) {
      const landed = written(fold, draft)
      const told = textGrownPast(words, propOf(fold.nodes.get(words), "text"), draft)
      expect(told).toEqual(isRefusal(landed) ? landed : undefined)
    }
    expect(textGrownPast(words, undefined, textOf(limits.paragraphs + 1))).toMatchObject({
      expect: { code: "text-paragraphs", has: limits.paragraphs + 1 },
    })
  })
})
