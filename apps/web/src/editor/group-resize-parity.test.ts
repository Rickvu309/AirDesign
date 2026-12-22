import * as doom from "@airdesign/doom"
import { compileIntent, placement, starts } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { transformedBy } from "./canvas-gestures/index"
import { grow, paint, spot } from "./testing/doom-fixtures"

const hug = { w: "hug", h: "hug" } as const
const line: doom.Props["geometry"] = {
  kind: "line",
  start: { x: 20, y: 180 },
  end: { x: 380, y: 60 },
  route: "straight",
  arrows: ["none", "arrow"],
}
const built = grow([
  {
    type: "frame",
    name: "group",
    props: { box: spot(100, 100, 400, 200), sizing: hug },
    children: [
      { type: "shape", name: "flat", props: { box: spot(0, 0, 160, 80), fills: paint } },
      { type: "shape", name: "turned", props: { box: spot(200, 0, 120, 60, 30), fills: paint } },
      { type: "shape", name: "line", props: { box: spot(20, 60, 360, 120), geometry: line, strokes: paint } },
      {
        type: "frame",
        name: "inner",
        props: { box: spot(240, 120, 160, 80, 90), sizing: hug },
        children: [
          { type: "shape", name: "deep", props: { box: spot(0, 0, 70, 80), fills: paint } },
          { type: "shape", name: "edge", props: { box: spot(90, 0, 70, 80), fills: paint } },
        ],
      },
    ],
  },
])
const group = built.ids.group!
const shown = built.geometry.byId.get(group)!.node.box
const boxes = doom.solveLayout(built.view, built.slides[0]!, built.measure)

const dragged = (dx: number, dy: number) =>
  transformedBy({
    view: built.view,
    geometry: built.geometry,
    ids: [group],
    grip: "bottom-right",
    origin: { x: shown.x + shown.w, y: shown.y + shown.h },
    at: { x: shown.x + shown.w + dx, y: shown.y + shown.h + dy },
    keepRatio: false,
    fromCenter: false,
    snapAngle: false,
    snap: false,
    scale: 1,
    size: { w: 1920, h: 1080 },
  }).writes

const asked = (box: Readonly<Record<string, number>>) => {
  const intent = doom.readIntent({ op: "update", target: group, box })
  if (doom.isRefusal(intent)) throw new Error("the box was refused")
  const writes = compileIntent(built.view, intent, () => doom.nodeId("m:1"), placement, starts, {
    boxes,
    measure: built.measure,
  })
  if (doom.isRefusal(writes)) throw new Error("the update was refused")
  return writes
}

it.each([
  [200, 100],
  [-120, 60],
  [90, -70],
])("lands an agent's resize of a group as a person's drag of its corner by %i, %i", (dx, dy) => {
  const person = dragged(dx, dy)
  expect(person.length).toBe(7)
  expect(asked({ w: Math.round(shown.w + dx), h: Math.round(shown.h + dy) })).toEqual(person)
})

it("moves a group to the place it was given, and leaves every layer inside it alone", () => {
  const writes = asked({ x: 300, y: 220 })
  expect(writes.map(({ node }) => node)).toEqual([group])
  const box = writes[0]!.value as doom.Box
  const next = doom
    .solveLayout(
      {
        ...built.view,
        nodes: new Map(built.view.nodes).set(group, { ...built.view.nodes.get(group)!, box } as doom.Node),
      },
      built.slides[0]!,
      built.measure,
    )
    .get(group)!
  expect(next.x).toBeCloseTo(300, 0)
  expect(next.y).toBeCloseTo(220, 0)
})
