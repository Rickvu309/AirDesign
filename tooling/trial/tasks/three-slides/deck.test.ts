import { describe, expect, it } from "vitest"
import { facts, type DeckRead } from "./deck.ts"

const layers = [
  'slide s:3 "Title" group=s:2',
  '  s:4 text:title @160,424.96 1600x95.04 name="Title" style=display resize=height alignV=bottom text="Revenue review"',
  '  s:5 text:subtitle @120,564 1680x135 name="Subtitle" style=body resize=fixed color=text2 text="Subtitle"',
  'slide m:1 "Slide 2" group=s:2',
  '  m:2 frame @120,280 1280x680 name="Bar chart" layout=column gap=24',
  '    m:6 frame @0,105 1280x519.8 name="Plot" layout=plot x=linear:0..412 y=band:3',
  '      m:8 shape @336,54.6 897.7x64 name="Bar: Germany" fill=accent1',
  '      m:11 shape @336,227.9 583.9x64 name="Bar: France" fill=text opacity=0.2',
  '      m:14 shape @336,401.1 357.3x64 name="Bar: Spain" fill=text opacity=0.2',
  '    m:17 text @0,648.8 1280x31.2 name="Source" style=caption resize=height color=text2 text="Source: Company filings 2026"',
  'slide m:18 "Slide 3" group=s:2',
  '  m:19 text:title @160,80 1600x61.6 style=title resize=height text="Next steps"',
].join("\n")

const done: DeckRead = { decks: 1, slides: ["s:3", "m:1", "m:18"], layers, problems: [] }

const missing = (read: DeckRead) =>
  Object.entries(facts).flatMap(([name, fact]) => (fact(read) === undefined ? [] : [name]))

describe("the three-slide deck checks", () => {
  it("pass a deck with a title, a bar chart and its source line", () => {
    expect(missing(done)).toEqual([])
  })

  it("fail a cover that keeps the placeholder title", () => {
    expect(missing({ ...done, layers: layers.replace('text="Revenue review"', 'text="Title"') })).toEqual([
      "a title slide",
    ])
  })

  it("fail a chart with no source line on its slide", () => {
    const moved = layers
      .replace(/\n.*name="Source".*/, "")
      .concat('\n  m:20 text @160,900 1600x40 style=caption text="Source: Company filings 2026"')
    expect(missing({ ...done, layers: moved })).toEqual(["a source line"])
  })

  it("fail a deck with no bars", () => {
    expect(missing({ ...done, layers: layers.replaceAll('name="Bar: ', 'name="Box: ') })).toEqual([
      "a bar chart",
      "a source line",
    ])
  })

  it("fail the wrong count of decks or slides and any layout problem", () => {
    expect(missing({ ...done, decks: 2, slides: ["s:3", "m:1"], problems: [{ code: "overlap" }] })).toEqual([
      "one deck",
      "three slides",
      "a clear layout",
    ])
  })

  it("read a bold source line as plain text", () => {
    expect(missing({ ...done, layers: layers.replace('text="Source: Company', 'text="**Source:** Company') })).toEqual(
      [],
    )
  })
})
