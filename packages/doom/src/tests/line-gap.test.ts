import { describe, expect, it } from "vitest"
import { doomFromTree } from "../history/doom-tree.js"
import type { End } from "../model/geometry.js"
import type { NodeId } from "../model/ids.js"
import { resolveSlide } from "../index.js"
import type { Point } from "../model/resolved.js"
import { measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"

type Route = "straight" | "elbow" | "curve"
type Ends = (ids: Readonly<Record<string, NodeId>>) => { readonly start: End; readonly end: End }

const facing: Ends = (ids) => ({ start: { node: ids.a!, site: "r" }, end: { node: ids.b!, site: "l" } })

function drawn(route: Route, gap: number | undefined, ends: Ends = facing, below = 0) {
  const grown = doomFromTree({
    theme: plainTheme,
    slides: [
      {
        children: [
          { type: "shape", name: "a", props: { box: spot(100, 100, 200, 100) } },
          { type: "shape", name: "b", props: { box: spot(500, 100 + below, 200, 100) } },
          {
            type: "shape",
            name: "l",
            props: (ids) => ({
              geometry: {
                kind: "line",
                ...ends(ids),
                route,
                arrows: ["none", "triangle"],
                ...(gap === undefined ? {} : { gap }),
              },
            }),
          },
        ],
      },
    ],
  })
  const line = resolveSlide(grown.doom, grown.slides[0]!, measure).find((node) => node.id === grown.ids.l)!
  if (line.geometry?.kind !== "line") throw new Error("no line")
  const onSlide = ({ x, y }: Point) => ({ x: line.box.x + x, y: line.box.y + y })
  const points = line.geometry.points.map(onSlide)
  return {
    points,
    from: onSlide(line.geometry.from),
    to: onSlide(line.geometry.to),
    box: line.box,
    arrows: line.geometry.arrows,
  }
}

describe("a line's gap at the layers it joins", () => {
  it("ends a straight line that far from each box edge, and its box follows the drawn route", () => {
    const line = drawn("straight", 8)
    expect(line.points).toEqual([
      { x: 308, y: 150 },
      { x: 492, y: 150 },
    ])
    expect([line.from, line.to]).toEqual([
      { x: 308, y: 150 },
      { x: 492, y: 150 },
    ])
    expect([line.box.x, line.box.w]).toEqual([308, 184])
  })

  it("draws a line with no gap, or a gap of 0, exactly at the box edges as before", () => {
    const edges = [
      { x: 300, y: 150 },
      { x: 500, y: 150 },
    ]
    expect(drawn("straight", undefined).points).toEqual(edges)
    expect(drawn("straight", 0).points).toEqual(edges)
    expect(drawn("elbow", 0, facing, 200).points).toEqual(drawn("elbow", undefined, facing, 200).points)
    expect(drawn("curve", 0, facing, 200).points).toEqual(drawn("curve", undefined, facing, 200).points)
  })

  it("shortens an elbow along its first and last legs, keeping the legs between", () => {
    const touching = drawn("elbow", undefined, facing, 200).points
    const gapped = drawn("elbow", 12, facing, 200).points
    expect(gapped).toEqual([{ x: 312, y: 150 }, ...touching.slice(1, -1), { x: 488, y: 350 }])
  })

  it("shortens a curve along the way it leaves and enters, keeping its pulls", () => {
    const touching = drawn("curve", undefined, facing, 200).points
    const gapped = drawn("curve", 10, facing, 200).points
    expect(gapped).toEqual([{ x: 310, y: 150 }, touching[1], touching[2], { x: 490, y: 350 }])
  })

  it("leaves a point end where it is and gaps only the end that joins a layer", () => {
    const toPoint: Ends = (ids) => ({ start: { node: ids.a!, site: "r" }, end: { x: 450, y: 150 } })
    expect(drawn("straight", 8, toPoint).points).toEqual([
      { x: 308, y: 150 },
      { x: 450, y: 150 },
    ])
  })

  it("meets in the middle when the gaps take the whole line, with no arrowhead to point", () => {
    const line = drawn("straight", 150)
    expect(line.points).toEqual([
      { x: 400, y: 150 },
      { x: 400, y: 150 },
    ])
    expect(line.arrows).toEqual(["none", "none"])
  })
})
