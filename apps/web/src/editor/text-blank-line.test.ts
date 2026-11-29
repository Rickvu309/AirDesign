import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { grow, paint, spot } from "./testing/doom-fixtures"
import { blankLine } from "./text-blank-line"
import { testTheme } from "@airdesign/doom/testing"

const blank = (alignV: doom.Text["alignV"]): doom.Text => ({ ...doom.textFromMarkdown("", "body"), alignV })

describe("the caret line of an empty text", () => {
  const { geometry, ids } = grow([
    { type: "shape", name: "box", props: { box: spot(0, 0, 400, 200), fills: paint } },
    {
      type: "shape",
      name: "peak",
      props: { box: spot(0, 0, 400, 200), fills: paint, geometry: { kind: "preset", name: "triangle" } },
    },
  ])
  const node = (name: string) => geometry.byId.get(ids[name] as doom.NodeId)!.node
  const line = testTheme.textStyles.body.size * testTheme.textStyles.body.lineHeight

  it("sits where the first letter will: at the top, the middle or the bottom of the box", () => {
    expect(blankLine(blank("top"), testTheme, node("box"))).toMatchObject({ x: 0, y: 0, w: 400 })
    expect(blankLine(blank("center"), testTheme, node("box")).y).toBeCloseTo((200 - line) / 2)
    expect(blankLine(blank("bottom"), testTheme, node("box")).y).toBeCloseTo(200 - line)
  })

  it("sits halfway along a line, where its label will be", () => {
    const lined = grow([
      {
        type: "shape",
        name: "line",
        props: {
          strokes: paint,
          geometry: {
            kind: "line",
            start: { x: 0, y: 40 },
            end: { x: 400, y: 40 },
            route: "straight",
            arrows: ["none", "none"],
          },
        },
      },
    ])
    const caret = blankLine(blank("top"), testTheme, lined.geometry.byId.get(lined.ids.line as doom.NodeId)!.node)
    expect(caret.x + caret.w / 2).toBeCloseTo(200)
    expect(caret.y + caret.h / 2).toBeCloseTo(0)
  })

  it("sits in a preset's text area, not its box", () => {
    const caret = blankLine(blank("center"), testTheme, node("peak"))
    expect(caret).toMatchObject({ x: 100, w: 200 })
    expect(caret.y).toBeCloseTo(100 + (100 - line) / 2)
  })
})
