import { describe, expect, it } from "vitest"

import { block, styles } from "./index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { layersOf } from "./testing/layers.js"
import { sampleOf } from "./testing/samples.js"
import { formats } from "./variables.js"

const runsOf = (drawn: ReturnType<typeof drawnPart>, name: string) =>
  (drawn.layer(name).resolved.text?.lines ?? []).flatMap(({ runs }) => runs.filter(({ text }) => text.trim() !== ""))

describe("the label", () => {
  it("sets an emphasised label in bold as well as the accent, so it never reads as a link", () => {
    for (const look of looks) {
      const drawn = drawnPart(
        (kit) => ({
          type: "frame",
          name: "Labels",
          props: { layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" } },
          children: [
            kit.part("label", { name: "Plain", text: "Base case", size: "caption" }),
            kit.part("label", { name: "Marked", text: "Base case", size: "caption", emphasis: "emphasised" }),
            kit.part("label", { name: "Quiet", text: "Base case", size: "caption", emphasis: "muted" }),
          ],
        }),
        look,
      )
      expect(
        runsOf(drawn, "Marked").every(({ bold }) => bold),
        look.label,
      ).toBe(true)
      expect(
        runsOf(drawn, "Plain").some(({ bold }) => bold),
        look.label,
      ).toBe(false)
      expect(
        runsOf(drawn, "Quiet").some(({ bold }) => bold),
        look.label,
      ).toBe(false)
    }
  })

  const rowWords = { "progress-bars": "Name: ", "owners-table": "Letters" }
  for (const [block, prefix] of Object.entries(rowWords))
    it(`sets the ${block} row words a step below body text, so they never rival the title`, () => {
      for (const { id, theme } of styles)
        for (const format of formats) {
          const names = layersOf(block, theme, format).filter(({ name }) => name.startsWith(prefix))
          expect(names.length, `${id} ${format.name}`).toBeGreaterThan(0)
          for (const { name, fontSize } of names)
            expect(fontSize, `${id} ${format.name} ${name}`).toBeLessThan(theme.textStyles.body.size)
        }
    })

  const accented = (name: string) => {
    const tree = block(name, sampleOf(name), { theme: styles[0]!.theme, size: formats[0]!.size })
    const found: string[] = []
    const visit = (node: {
      readonly name?: string
      readonly props?: unknown
      readonly children?: readonly unknown[]
    }) => {
      const text = (node.props as { text?: { spans?: readonly { color?: { var?: string } }[] } } | undefined)?.text
      if (text?.spans?.some(({ color }) => color?.var === "accent1")) found.push(node.name ?? "")
      for (const child of node.children ?? []) visit(child as typeof node)
    }
    visit(tree as Parameters<typeof visit>[0])
    return found
  }

  it("lets the calendar accent only its one highlight, so routine entries stay quiet", () => {
    expect(accented("calendar").filter((name) => /^\d/.test(name) || name.includes(": "))).toHaveLength(1)
  })

  it("keeps the gap analysis callouts plain beside their coloured gap lines", () => {
    expect(accented("gap-analysis").filter((name) => name.startsWith("Gap: "))).toEqual([])
  })
})
