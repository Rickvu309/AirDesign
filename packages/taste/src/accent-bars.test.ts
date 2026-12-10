import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { accentBars } from "./accent-bars.js"
import { styles } from "./variables/index.js"

const theme = styles.find((style) => style.id === "consulting")!.theme
const size = { w: 1920, h: 1080 }
const at = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
type Paints = readonly { readonly kind: "solid"; readonly color: { readonly var: doom.ColorVar } }[]
const accent: Paints = [{ kind: "solid", color: { var: "accent1" } }]
const grey: Paints = [{ kind: "solid", color: { var: "text2" } }]
const words = (name: string, box: ReturnType<typeof at>, style: doom.TextStyleName = "body") => ({
  type: "shape" as const,
  name,
  props: { box, text: doom.textFromMarkdown(name, style) },
})
const bar = (name: string, box: ReturnType<typeof at>, fills = accent) => ({
  type: "shape" as const,
  name,
  props: { box, geometry: { kind: "rect" as const }, fills },
})
const frame = (name: string, box: ReturnType<typeof at>, children: readonly object[], props: object = {}) => ({
  type: "frame" as const,
  name,
  props: { box, layout: { mode: "none" as const }, ...props },
  children,
})

const found = (...children: readonly object[]) => {
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: children as doom.TreeNode[] }] })
  const layers = doom.resolveSlide(fold, slides[0]!, doom.measureWith({}))
  const names = new Map([...fold.nodes.values()].map((node) => [node.id as string, doom.propOf(node, "name")]))
  return accentBars(layers, theme, size).map(({ node, side, on, certain }) => [names.get(node), side, on, certain])
}

const card = { fills: [{ kind: "solid" as const, color: { var: "background2" as const } }] }

describe("an accent bar is a thin coloured mark that decorates and separates nothing", () => {
  it("names a bar along a card's top edge, a coloured one-sided top stroke and a short mark above a title for certain, and a short mark above body words only for our own drawings", () => {
    expect(
      found(
        frame(
          "Card",
          at(100, 100, 600, 300),
          [bar("Top bar", at(0, 0, 600, 4)), words("Revenue grew", at(24, 32, 500, 60))],
          card,
        ),
        frame("Edge card", at(800, 100, 600, 300), [words("Margin held", at(24, 24, 500, 60))], {
          ...card,
          strokes: accent,
          stroke: { weight: 4, align: "inside", dash: "solid", sides: { t: 4 } },
        }),
        frame("Cover", at(100, 500, 1400, 300), [
          bar("Mark", at(0, 0, 96, 8)),
          words("Enter Benelux in 2027", at(0, 40, 1200, 100), "title"),
        ]),
        frame("Note", at(100, 850, 1400, 200), [bar("Dash", at(0, 0, 96, 8)), words("Plan ahead", at(0, 24, 600, 60))]),
      ),
    ).toEqual([
      ["Edge card", "top", "card", true],
      ["Top bar", "top", "card", true],
      ["Mark", "top", "title", true],
      ["Dash", "top", "words", false],
    ])
  })

  it("leaves rules that mean something: a table rule, an axis, a divider, a spine, a progress bar, a swatch, a bar series", () => {
    expect(
      found(
        frame("Table", at(100, 100, 800, 200), [
          words("Region", at(0, 0, 400, 40)),
          bar("Header rule", at(0, 44, 800, 2), grey),
          words("North", at(0, 52, 400, 40)),
        ]),
        frame("Plot", at(100, 320, 800, 300), [
          bar("Axis", at(0, 280, 800, 2), grey),
          bar("Bar A", at(40, 100, 60, 180)),
          bar("Bar B", at(140, 276, 60, 4)),
          bar("Bar C", at(240, 200, 60, 80)),
        ]),
        frame("Sections", at(1000, 100, 800, 300), [
          words("Before", at(0, 0, 800, 60)),
          bar("Divider", at(0, 80, 800, 4)),
          words("After", at(0, 100, 800, 60)),
        ]),
        frame("Timeline", at(1000, 420, 400, 600), [
          bar("Spine", at(20, 0, 4, 600)),
          bar("Dot", at(12, 100, 20, 20)),
          words("Launch", at(48, 96, 300, 40)),
        ]),
        frame("Progress", at(100, 700, 600, 12), [bar("Fill", at(0, 0, 300, 12))], card),
        frame("Legend", at(100, 760, 600, 40), [
          bar("Swatch", at(0, 14, 48, 12)),
          words("Planned", at(60, 0, 300, 40)),
        ]),
      ),
    ).toEqual([])
  })

  it("names a rule of any colour down the left of a quote for certain, and down the left of other words only for our own drawings", () => {
    expect(
      found(
        frame("Quote", at(100, 100, 800, 200), [
          bar("Quote rule", at(0, 0, 3, 120), grey),
          frame("Quote words", at(24, 0, 700, 120), [
            words("“We ship in two days”", at(0, 0, 700, 60)),
            words("Maya Chen", at(0, 70, 300, 40)),
          ]),
        ]),
        frame(
          "Stroked quote",
          at(100, 400, 800, 120),
          [words("“We close in four days”", at(24, 0, 700, 60)), words("Finance Director", at(24, 70, 300, 40))],
          {
            strokes: grey,
            stroke: { weight: 3, align: "inside", dash: "solid", sides: { l: 3 } },
          },
        ),
        frame("List", at(100, 700, 800, 120), [
          bar("Bracket", at(0, 0, 3, 100), grey),
          frame("Items", at(20, 0, 400, 100), [
            words("Build in house", at(0, 0, 400, 45)),
            words("Buy a vendor", at(0, 55, 400, 45)),
          ]),
        ]),
      ),
    ).toEqual([
      ["Stroked quote", "left", "quote", true],
      ["Quote rule", "left", "quote", true],
      ["Bracket", "left", "words", false],
    ])
  })

  it("leaves an ink rule above a section label, an ink rule between two columns and a line key beside its label", () => {
    expect(
      found(
        frame("Section", at(100, 100, 800, 200), [
          bar("Section rule", at(0, 0, 800, 3), grey),
          words("Delivery", at(0, 16, 400, 40)),
        ]),
        frame("Columns", at(100, 400, 900, 300), [
          words("Build", at(0, 0, 400, 200)),
          bar("Column rule", at(440, 0, 2, 200), grey),
          words("Buy", at(480, 0, 400, 200)),
        ]),
        frame("Line key", at(100, 760, 600, 40), [
          bar("Key line", at(0, 0, 2, 40), grey),
          words("England average", at(12, 0, 400, 40)),
        ]),
      ),
    ).toEqual([])
  })
})
