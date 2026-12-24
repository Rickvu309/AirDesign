import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { type Finding, problemNote } from "./problem-words.js"
import { testTheme } from "@airdesign/doom/testing"

const grown = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      children: [
        { type: "shape", name: "Region", props: {} },
        { type: "shape", name: "Note rule", props: {} },
        { type: "shape", props: {} },
        { type: "frame", name: "Figures", props: {} },
      ],
    },
  ],
})
const fold = grown.doom
const region = grown.ids.Region!
const rule = grown.ids["Note rule"]!
const figures = grown.ids.Figures!
const id = "t:6" as doom.NodeId

describe("the agent words each problem Doom measures", () => {
  it.each<[string, doom.LayoutProblem, string]>([
    [
      "spilled words",
      { code: "overflow", node: id, need: 60, room: 30 },
      "t:6: its words need 60 px of height and its box holds 30, so they spill out; make the box at least 60 tall or cut words.",
    ],
    [
      "words past the one line they keep",
      { code: "overflow", node: id, need: 60, room: 30, lines: 1 },
      "t:6: its words run past the 1 line they keep; cut words.",
    ],
    [
      "words past the two lines they keep",
      { code: "overflow", node: id, need: 90, room: 60, lines: 2 },
      "t:6: its words run past the 2 lines they keep; cut words.",
    ],
    [
      "a frame too short for the words it holds",
      { code: "overflow", node: figures, need: 449, room: 420 },
      `"Figures" (${figures}): the words it holds need 449 px of height and it has 420, so they spill out; give it 29 px more height or cut words.`,
    ],
    [
      "a row too narrow for its words",
      { code: "overflow", node: figures, need: 176, room: 150, side: "w" },
      `"Figures" (${figures}): the words it holds need 176 px of width and it has 150, so they spill out; give it 26 px more width or cut words.`,
    ],
    [
      "a label cut on its width",
      { code: "overflow", node: id, need: 320, room: 200, ellipsis: "w" },
      "t:6: the label was shortened to fit. Use fewer words or make the box wider.",
    ],
    [
      "a label cut on its height",
      { code: "overflow", node: id, need: 90, room: 30, ellipsis: "h" },
      "t:6: the label was shortened to fit. Use fewer words or make the box taller.",
    ],
    [
      "a label cut that a taller box would not help",
      { code: "overflow", node: id, need: 30, room: 30, ellipsis: "h" },
      "t:6: the label was shortened to fit. Use fewer words.",
    ],
    [
      "an overlap",
      { code: "overlap", node: id, with: "t:7" as doom.NodeId, area: { x: 100, y: 140, w: 44, h: 15 } },
      "t:6: its words and t:7 overlap over 44x15 px at 100,140; move one clear of the other.",
    ],
    [
      "a line across named words",
      { code: "line-crosses-text", node: region, with: rule },
      `Move "Note rule" (${rule}) so it no longer crosses "Region" (${region}).`,
    ],
    [
      "a line across an unnamed layer",
      { code: "line-crosses-text", node: id, with: rule },
      `Move "Note rule" (${rule}) so it no longer crosses t:6.`,
    ],
    [
      "an arrowhead across its own label",
      { code: "line-crosses-text", node: rule, with: rule },
      `The arrowhead on "Note rule" (${rule}) crowds its own label. Move the label along the line or shorten it.`,
    ],
    [
      "a branch bar crowds its own label",
      { code: "line-crosses-text", node: rule, with: rule, part: "bar" },
      `A segment of "Note rule" (${rule}) crowds its own label. Move the label along the line.`,
    ],
    [
      "a thin rule through words",
      { code: "rule-crosses-text", node: region, with: rule },
      `"Region" (${region}): the thin rule "Note rule" (${rule}) runs through its words; move the rule or the words so the rule passes beside them.`,
    ],
    [
      "faint words",
      { code: "low-contrast", node: id, ratio: 1.16, min: 4.5 },
      "t:6: its words reach 1.16:1 contrast with what lies behind them, under the 4.5:1 a room can read; set them in the theme colour farthest from that fill, or change the fill.",
    ],
    [
      "a layer past the edge",
      { code: "off-slide", node: id, past: 40, whole: false },
      "t:6: it runs 40 px past the slide's edge, where the slide cuts it off.",
    ],
    [
      "a layer wholly off the slide",
      { code: "off-slide", node: id, past: 3000, whole: true },
      "t:6: it lies wholly off the slide, where no one sees it.",
    ],
    [
      "small text",
      { code: "small-text", node: id, size: 14, min: 20 },
      "t:6: its words are 14 px, under the 20 px a room can read; set size: 20.",
    ],
    [
      "small text that wraps at the readable size",
      { code: "small-text", node: id, size: 14, min: 20, wraps: { lines: 2, now: 1, wide: 212, keep: 14 } },
      "t:6: its words are 14 px, under the 20 px a room can read; set size: 20. At 20 px they take 2 lines where they now take 1: widen its box to 212 px or cut them to about 14 characters.",
    ],
    [
      "a lone word a wider box keeps",
      { code: "lone-word", node: id, extra: 13 },
      "t:6: Shorten the text or widen its box by 13 px to keep the last word with the rest.",
    ],
    [
      "a lone word no box keeps",
      { code: "lone-word", node: id, extra: 0 },
      "t:6: Shorten the text to keep the last word with the rest.",
    ],
    [
      "a word broken across lines",
      { code: "broken-word", node: id, word: "operating" },
      't:6: "operating" breaks across two lines; give the box room for its longest word or use fewer words.',
    ],
  ])("says what to fix for %s", (_, problem, words) => {
    expect(problemNote(fold, problem)).toBe(words)
  })
})

function opened(product: doom.Product) {
  const tree = doom.doomFromTree({
    theme: testTheme,
    slides: [{ children: [{ type: "shape", name: "Region", props: {} }] }, { children: [] }],
  })
  const deck = tree.edit.writes[0]!.node
  const landed = doom.applyEdit(doom.emptyDoom, {
    ...tree.edit,
    rev: doom.rev(1),
    writes: [...tree.edit.writes, { node: deck, prop: "product", value: product }],
  })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  const [first, second] = doom.slidesOf(landed)
  return { fold: landed, layer: tree.ids.Region!, first: first!.id, second: second!.id }
}

const rect = { x: 0, y: 0, w: 10, h: 10 }

describe("the noun a problem says", () => {
  const { layer, first, second } = opened("deck")
  const bar = { code: "accent-bar", node: layer, on: "slide", thickness: 4, coloured: true, certain: true } as const
  const cases: [string, Finding, string][] = [
    [
      "a layer partly off",
      { code: "off-slide", node: layer, past: 40, whole: false },
      `${layer}: it runs 40 px past the slide's edge, where the slide cuts it off.`,
    ],
    [
      "a layer wholly off",
      { code: "off-slide", node: layer, past: 40, whole: true },
      `${layer}: it lies wholly off the slide, where no one sees it.`,
    ],
    [
      "starter text left in place",
      { code: "placeholder", node: layer, words: "Title", starter: true },
      `"Region" (${layer}) on slide 1 (${first}): "Title" is a new slide's starter text, and it shows in the deck; write its real words, or remove it if the slide needs none.`,
    ],
    [
      "an empty band",
      { code: "empty-band", node: first, empty: rect, fix: { kind: "put", box: rect } },
      `slide 1 (${first}): nothing sits in { x: 0, y: 0, w: 10, h: 10 }, a band over a quarter of the slide; keep what is above it where it is and insert a second exhibit with that box, which it fills. Give it something the slide does not show yet, not the same figures again.`,
    ],
    [
      "a number only the title says",
      { code: "title-number", node: first, figure: "40%", value: "40%", panel: rect, fix: { kind: "put" } },
      `slide 1 (${first}): the title claims "40%" and nothing on the slide shows it large; keep it in the title and add insert({ kind: "block", block: "headline-number", parent: "${first}", box: { x: 0, y: 0, w: 10, h: 10 }, value: "40%", words: "what 40% counts, in one line" }).`,
    ],
    [
      "a body that starts elsewhere",
      { code: "body-gap", node: first, gap: 20, usual: 60, lines: 1, shared: 3, of: 4 },
      `slide 1 (${first}): the body starts 20 px under the title here, and 60 px under it on 3 of the 4 slides whose title runs 1 line; move the body down 40 px so it starts where theirs does.`,
    ],
    [
      "a source that moves",
      { code: "source-moves", node: layer, y: 900, usual: 940, on: second },
      `"Region" (${layer}) on slide 1 (${first}): its last line sits at y 900 here and at y 940 on slide 2 (${second}); move it down 40 px so the source stays put from slide to slide.`,
    ],
    [
      "a bar along the top edge",
      { ...bar, mark: "bar", side: "top" },
      `"Region" (${layer}): this thin coloured bar along the slide's top edge is decoration, not content. Delete it; the slide needs no frame, so let the title open it.`,
    ],
    [
      "a stroke along the left edge",
      { ...bar, mark: "stroke", side: "left" },
      `"Region" (${layer}): its coloured stroke on the left edge is decoration, not content. Take that stroke off; the slide needs no frame, so let the title open it.`,
    ],
  ]

  it.each(cases)("is slide in a deck and page in a page file, for %s", (_, problem, words) => {
    expect(problemNote(opened("deck").fold, problem)).toBe(words)
    expect(problemNote(opened("page").fold, problem)).toBe(words.replace(/slide|deck/g, "page"))
  })
})

const page = doom.doomFromTree({
  theme: testTheme,
  size: { w: 1080, h: 1920, product: "page" },
  slides: [{ children: [{ type: "shape", name: "Handle", props: {} }] }],
})
const handle = page.ids.Handle!
const room = { top: 270, bottom: 1540 }

describe("the agent words a problem on a page for the page", () => {
  it.each<[string, doom.LayoutProblem, string]>([
    [
      "a layer under the controls at the top",
      { code: "safe-area", node: handle, top: 120, bottom: 200, backdrop: false, room },
      `"Handle" (${handle}): it reaches where the phone app draws its own controls, at the top; move it down 150 px, to start at y 270 of the page.`,
    ],
    [
      "a layer under the controls at the bottom",
      { code: "safe-area", node: handle, top: 1500, bottom: 1700, backdrop: false, room },
      `"Handle" (${handle}): it reaches where the phone app draws its own controls, at the bottom; move it up 160 px, to end at y 1540 of the page.`,
    ],
    [
      "a layer too tall for the room between the controls",
      { code: "safe-area", node: handle, top: 100, bottom: 1700, backdrop: false, room },
      `"Handle" (${handle}): it reaches where the phone app draws its own controls; fit it between y 270 and y 1540 of the page.`,
    ],
    [
      "the words of a shape that fills the page's edge",
      { code: "safe-area", node: handle, top: 120, bottom: 200, backdrop: true, room },
      `"Handle" (${handle}): its words reach where the phone app draws its own controls; keep its box, replace it with the same shape without text, and set those words in a text layer of their own between y 270 and y 1540 of the page.`,
    ],
    [
      "small text",
      { code: "small-text", node: id, size: 20, min: 28 },
      "t:6: its words are 20 px, under the 28 px a reader can make out at this page's real size; set size: 28.",
    ],
    [
      "faint words",
      { code: "low-contrast", node: id, ratio: 1.16, min: 4.5 },
      "t:6: its words reach 1.16:1 contrast with what lies behind them, under the 4.5:1 a reader can make out at this page's real size; set them in the theme colour farthest from that fill, or change the fill.",
    ],
  ])("says what to fix for %s", (_, problem, words) => {
    expect(problemNote(page.doom, problem)).toBe(words)
  })
})
