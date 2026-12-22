import { describe, expect, it } from "vitest"
import type { Intent } from "../intents/index.js"
import { readIntent } from "../intents/index.js"
import { compileIntent } from "../intents/index.js"
import { agentDeck, build, compiled, minter, started } from "../testing/agent-fixtures.js"
import { propOf, textToMarkdown } from "../model/index.js"
import type { Doom, Text } from "../model/index.js"
import { ids, land, revOf, sampleDeck, textOf } from "../testing/sample-deck.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const set = (target: string, look: Record<string, unknown>): Intent => ({ op: "update", target, ...look }) as Intent
const textAt = (doom: Doom) => propOf(doom.nodes.get(ids.title)!, "text")!

describe("raw text values: an agent sets what the panel's text controls set", () => {
  it("writes size, font, line height, letter spacing, case, underline, strike and justify", () => {
    const doom = build(
      agentDeck(),
      set(ids.title, {
        size: 72,
        font: "Montserrat",
        lineHeight: 1.1,
        letterSpacing: -1,
        case: "upper",
        underline: true,
        strike: true,
        align: "justify",
      }),
    )
    expect(textAt(doom).spans).toEqual([
      { end: 7, size: 72, font: "Montserrat", tracking: -1, case: "upper", underline: true, strike: true },
    ])
    expect(textAt(doom).paras).toEqual([{ align: "justify", lineHeight: 1.1 }])
  })

  it("lets a text style clear the size, font, spacing and case, as the panel's style picker does", () => {
    let doom = build(agentDeck(), set(ids.title, { size: 72, font: "Montserrat", lineHeight: 1.1, underline: true }))
    doom = build(doom, set(ids.title, { textStyle: "heading" }))
    expect(textAt(doom)).toMatchObject({ style: "heading", spans: [{ end: 7, underline: true }], paras: [{}] })
    const cased = build(build(doom, set(ids.title, { case: "upper" })), set(ids.title, { case: "none" }))
    expect(textAt(cased).spans).toEqual([{ end: 7, underline: true }])
  })

  it("sets the weight on a named face", () => {
    const before = sampleDeck()
    const held = { ...textOf("Revenue"), spans: [{ end: 7, font: "Inter SemiBold", bold: false as const }] }
    const seeded = started(
      land(before, [{ node: ids.title, prop: "text", value: held, base: revOf(before, ids.title, "text")! }]),
    )
    const bold = build(seeded, set(ids.title, { weight: "Bold" }))
    expect(textAt(bold).spans[0]).toMatchObject({ bold: true })
    expect(textAt(bold).spans[0]?.font).toBeUndefined()
    const again = build(bold, set(ids.title, { weight: "SemiBold" }))
    expect(textAt(again).spans).toEqual([{ end: 7, font: "Inter SemiBold", bold: false }])
  })

  it("sets Regular on a style that rests bold", () => {
    let doom = build(agentDeck(), set(ids.title, { textStyle: "title" }))
    doom = build(doom, set(ids.title, { weight: "Bold" }))
    doom = build(doom, set(ids.title, { weight: "Regular" }))
    expect(textAt(doom).spans[0]).toMatchObject({ bold: false })
  })

  it("refuses a value past what the panel takes, before anything compiles", () => {
    for (const look of [
      { size: 5000 },
      { size: 0 },
      { lineHeight: 9 },
      { letterSpacing: 500 },
      { font: "</style><script>" },
      { font: "" },
      { case: "shout" },
      { underline: "yes" },
    ])
      expect(readIntent(set(ids.title, look))).toMatchObject({ refused: "shape" })
  })

  it("refuses text values on a frame, and justify as where a frame places its children", () => {
    for (const look of [{ size: 40 }, { font: "Inter" }, { align: "justify" }])
      expect(compileIntent(agentDeck(), set(ids.card, look), minter(), placement, starts)).toMatchObject({
        refused: "shape",
      })
  })
})

describe("new words keep the look a person gave the old ones", () => {
  it("carries a size, font, underline and strike set on all the words across a rewrite", () => {
    const sized = {
      ...textOf("Revenue"),
      spans: [{ end: 7, size: 31, font: "Inter", underline: true, strike: true, tracking: 2, case: "upper" as const }],
      paras: [{ lineHeight: 1.4 }],
    }
    const before = sampleDeck()
    const typed = land(before, [
      { node: ids.title, prop: "text", value: sized, base: revOf(before, ids.title, "text")! },
    ])
    const doom = build(started(typed), set(ids.title, { text: "Revenue **grew**" }))
    expect(textAt(doom).spans).toEqual([
      { end: 8, size: 31, font: "Inter", underline: true, strike: true, tracking: 2, case: "upper" },
      { end: 12, bold: true, size: 31, font: "Inter", underline: true, strike: true, tracking: 2, case: "upper" },
    ])
    expect(textAt(doom).paras).toEqual([{ lineHeight: 1.4 }])
  })

  const seeded = (text: Text) => {
    const before = sampleDeck()
    return started(
      land(before, [{ node: ids.title, prop: "text", value: text, base: revOf(before, ids.title, "text")! }]),
    )
  }
  const rich: Text = {
    chars: "Big red\nsecond",
    spans: [
      { end: 3, size: 60, color: { var: "accent1" } },
      { end: 4 },
      { end: 7, italic: true, font: "Inter Medium", tracking: 2 },
      { end: 14, figures: "tabular" },
    ],
    paras: [
      { align: "center", spaceBefore: 10, spaceAfter: 20, lineHeight: 1.4, wrap: "pretty", maxLines: 2 },
      { align: "right", spaceBefore: 10, spaceAfter: 20, lineHeight: 1.4 },
    ],
    style: "body",
    resize: "fixed",
    alignV: "top",
    overflow: "ellipsis",
  }

  it("changes nothing when an agent sends back the words it read", () => {
    const doom = build(seeded(rich), set(ids.title, { text: textToMarkdown(rich) }))
    expect(textAt(doom)).toEqual(rich)
  })

  it("keeps a word a person un-bolded inside a bold style", () => {
    const title: Text = { ...textOf("Bold not"), style: "title", spans: [{ end: 5 }, { end: 8, bold: false }] }
    const doom = build(seeded(title), set(ids.title, { text: textToMarkdown(title) }))
    expect(textAt(doom)).toEqual(title)
  })

  it("fixes a typo and leaves every other word's look alone", () => {
    const doom = build(seeded(rich), set(ids.title, { text: "Big *red*\nsecnod" }))
    expect(textAt(doom).chars).toBe("Big red\nsecnod")
    expect(textAt(doom).spans).toEqual(rich.spans)
    expect(textAt(doom).paras).toEqual(rich.paras)
  })

  it("gives new words the look of the words before them, as typing does", () => {
    const doom = build(seeded(rich), set(ids.title, { text: "Bigger *red*\nsecond" }))
    expect(textAt(doom).spans).toEqual([
      { end: 6, size: 60, color: { var: "accent1" } },
      { end: 7 },
      { end: 10, italic: true, font: "Inter Medium", tracking: 2 },
      { end: 17, figures: "tabular" },
    ])
  })

  it("gives a new paragraph the look of the one it split from", () => {
    const doom = build(seeded(rich), set(ids.title, { text: "Big *red*\nsecond\nthird" }))
    expect(textAt(doom).spans.at(-1)).toEqual({ end: 20, figures: "tabular" })
    expect(textAt(doom).paras).toEqual([rich.paras[0], rich.paras[1], rich.paras[1]])
  })

  it("keeps spacing set on every paragraph when the words change", () => {
    const spaced: Text = {
      ...textOf("one\ntwo"),
      paras: [
        { spaceBefore: 8, spaceAfter: 8 },
        { spaceBefore: 8, spaceAfter: 8 },
      ],
    }
    const doom = build(seeded(spaced), set(ids.title, { text: "first\nsecond" }))
    expect(textAt(doom).paras).toEqual(spaced.paras)
  })

  it("takes bold, links and lists from the words, and a look field over every word", () => {
    const doom = build(seeded(rich), set(ids.title, { text: "Big **red**\n- [second](https://a.b)", color: "text2" }))
    expect(textAt(doom).spans).toEqual([
      { end: 3, size: 60, color: { var: "text2" } },
      { end: 4, color: { var: "text2" } },
      { end: 7, bold: true, font: "Inter Medium", tracking: 2, color: { var: "text2" } },
      { end: 8, figures: "tabular", color: { var: "text2" } },
      { end: 14, figures: "tabular", link: "https://a.b", color: { var: "text2" } },
    ])
    expect(textAt(doom).paras[1]).toEqual({ ...rich.paras[1], list: "bullet" })
  })
})

describe("ranges: an agent sets what a person sets on selected words", () => {
  const titled = build(agentDeck(), set(ids.title, { text: "Up 42% on last year" }))

  it("changes only the words found, after the looks for the whole layer", () => {
    const doom = build(
      titled,
      set(ids.title, { size: 40, ranges: [{ find: "42%", color: "accent1", size: 120, underline: true }] }),
    )
    expect(textAt(doom).spans).toEqual([
      { end: 3, size: 40 },
      { end: 6, size: 120, color: { var: "accent1" }, underline: true },
      { end: 19, size: 40 },
    ])
  })

  it("finds words in the text the same change sends", () => {
    const doom = build(titled, set(ids.title, { text: "Down **7%** now", ranges: [{ find: "7%", color: "accent2" }] }))
    expect(textAt(doom)).toMatchObject({
      chars: "Down 7% now",
      spans: [{ end: 5 }, { end: 7, bold: true, color: { var: "accent2" } }, { end: 11 }],
    })
  })

  it("aligns each paragraph the words touch and leaves the others", () => {
    const doom = build(
      titled,
      set(ids.title, { text: "One\nTwo\nThree", ranges: [{ find: "Two\nThree", align: "right" }] }),
    )
    expect(textAt(doom).paras).toEqual([{}, { align: "right" }, { align: "right" }])
  })

  it("refuses a layer with no text", () => {
    expect(
      compileIntent(agentDeck(), set(ids.card, { ranges: [{ find: "Up", size: 40 }] }), minter(), placement, starts),
    ).toMatchObject({ refused: "shape", field: "ranges" })
  })
})

describe("italic: an agent turns it on and off for the whole layer, as the panel does", () => {
  it("sets italic on every word, clears it with false, and keeps every other look", () => {
    const styled = build(agentDeck(), set(ids.title, { size: 40, ranges: [{ find: "Rev", color: "accent1" }] }))
    const on = build(styled, set(ids.title, { italic: true }))
    expect(textToMarkdown(textAt(on))).toBe("*Revenue*")
    const off = build(on, set(ids.title, { italic: false }))
    expect(textToMarkdown(textAt(off))).toBe("Revenue")
    expect(textAt(off).spans).toMatchObject([
      { end: 3, size: 40, color: { var: "accent1" } },
      { end: 7, size: 40 },
    ])
  })

  it("sets italic on one word", () => {
    const doom = build(agentDeck(), set(ids.title, { text: "Up a lot", ranges: [{ find: "lot", italic: true }] }))
    expect(textToMarkdown(textAt(doom))).toBe("Up a *lot*")
  })
})

describe("resize: an agent sets how a text's box follows its words", () => {
  it("sets auto width, auto height and fixed, in any order", () => {
    let doom = agentDeck()
    for (const resize of ["widthAndHeight", "height", "fixed", "height"]) {
      doom = build(doom, set(ids.title, { resize }))
      expect(textAt(doom).resize).toBe(resize)
    }
  })

  it("wins over the resize a box alone implies", () => {
    const boxed = set(ids.title, { resize: "height", box: { w: 300, h: 400 } })
    expect(textAt(build(agentDeck(), boxed)).resize).toBe("height")
  })

  it("fixes the box at the size the words have on the slide, not at an older stored one", () => {
    const shown = { ...propOf(agentDeck().nodes.get(ids.title)!, "box")!, h: 432 }
    const writes = compileIntent(agentDeck(), set(ids.title, { resize: "fixed" }), minter(), placement, starts, {
      boxes: new Map([[ids.title, shown]]),
    })
    expect(writes).toContainEqual(expect.objectContaining({ prop: "box", value: shown }))
  })

  it("makes a new text auto width", () => {
    const writes = compiled(agentDeck(), {
      op: "insert",
      kind: "text",
      parent: ids.slide,
      text: "Q3",
      resize: "widthAndHeight",
      box: { x: 0, y: 0, w: 400, h: 60 },
    })
    expect(writes.find((write) => write.prop === "text")?.value).toMatchObject({ resize: "widthAndHeight" })
  })

  it("refuses a layer with no text", () => {
    expect(compileIntent(agentDeck(), set(ids.card, { resize: "height" }), minter(), placement, starts)).toMatchObject({
      refused: "shape",
      field: "resize",
    })
  })
})
