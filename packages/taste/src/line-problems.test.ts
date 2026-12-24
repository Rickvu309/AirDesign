import {
  type End,
  type Geometry,
  type NodeId,
  type TreeNode,
  doomFromTree,
  measureWith,
  resolveSlide,
} from "@airdesign/doom"
import { corpus, slideOf, testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { block } from "./catalog/index.js"
import { slideLineProblems } from "./catalog/slide-line-problems.js"
import { lineProblems } from "./line-problems.js"
import { style } from "./variables/index.js"

type Line = Extract<Geometry, { kind: "line" }>

const box = (x: number, y: number, w: number, h: number) => ({
  x,
  y,
  w,
  h,
  rotation: 0,
  flipH: false,
  flipV: false,
})
const fill = { kind: "solid", color: { var: "text" } } as const

function card(name: string, x: number, y: number, w = 100, h = 100, children: readonly TreeNode[] = []): TreeNode {
  return { type: "frame", name, props: { box: box(x, y, w, h), fills: [fill] }, children }
}

function line(
  name: string,
  ends: (ids: Readonly<Record<string, NodeId>>) => readonly [End, End],
  options: Partial<Pick<Line, "route" | "channels" | "gap">> = {},
): TreeNode {
  return {
    type: "shape",
    name,
    props: (ids) => {
      const [start, end] = ends(ids)
      return {
        geometry: { kind: "line", start, end, route: "straight", arrows: ["none", "arrow"], ...options },
        strokes: [fill],
      }
    },
  }
}

function found(children: readonly TreeNode[]) {
  const grown = doomFromTree({ theme: testTheme, slides: [{ children }] })
  const slide = grown.slides[0]!
  const layers = resolveSlide(grown.doom, slide, measureWith({}))
  return { ids: grown.ids, problems: lineProblems(grown.doom, layers), reported: slideLineProblems(grown.doom, layers) }
}

describe("connector geometry", () => {
  it("finds Mobile to Billing behind Auth in the tight connector corpus slide", () => {
    const tight = corpus.find(({ name }) => name === "label midpoint inside a third card")!
    const { ids, problems } = found(slideOf(tight).children ?? [])
    expect(problems).toContainEqual({
      code: "line-behind-box",
      node: ids["Mobile to Billing: TLS 1.3"],
      with: ids.Auth,
    })
  })

  it("reports lines behind boxes only inside blocks that opt in", () => {
    const tight = corpus.find(({ name }) => name === "label midpoint inside a third card")!
    const children = slideOf(tight).children ?? []
    expect(found(children).reported).toEqual([])
    const { ids, reported } = found([
      { type: "frame", props: { origin: { block: "architecture", props: {} } }, children },
    ])
    expect(reported).toEqual([{ code: "line-behind-box", node: ids["Mobile to Billing: TLS 1.3"], with: ids.Auth }])
  })

  it("exempts both attached boxes and their zones, and allows a line along a box edge", () => {
    const { problems } = found([
      card("Zone", 100, 100, 400, 300, [card("Start", 40, 40)]),
      card("End", 800, 140),
      card("Edge", 550, 190),
      line("Link", ({ Start, End }) => [
        { node: Start!, site: "c" },
        { node: End!, site: "c" },
      ]),
    ])
    expect(problems).toEqual([])
  })

  it("counts each crossing of a pair and ignores shared endpoints and collinear contact", () => {
    const { ids, problems } = found([
      line(
        "Zigzag",
        () => [
          { x: 400, y: 50 },
          { x: 800, y: 150 },
        ],
        {
          route: "elbow",
          channels: [
            { axis: "x", at: 500 },
            { axis: "y", at: 300 },
            { axis: "x", at: 700 },
          ],
        },
      ),
      line("Across", () => [
        { x: 400, y: 200 },
        { x: 800, y: 200 },
      ]),
      line("Meeting", () => [
        { x: 800, y: 200 },
        { x: 900, y: 150 },
      ]),
      line("Collinear", () => [
        { x: 300, y: 200 },
        { x: 450, y: 200 },
      ]),
    ])
    expect(problems.filter(({ code }) => code === "line-crossing")).toEqual([
      { code: "line-crossing", node: ids.Zigzag, with: ids.Across, count: 2 },
    ])
  })

  it("reports a third bend and permits two bends", () => {
    const { ids, problems } = found([
      line(
        "Two",
        () => [
          { x: 100, y: 100 },
          { x: 500, y: 500 },
        ],
        {
          route: "elbow",
          channels: [{ axis: "x", at: 250 }],
        },
      ),
      line(
        "Three",
        () => [
          { x: 600, y: 100 },
          { x: 1000, y: 500 },
        ],
        {
          route: "elbow",
          channels: [
            { axis: "x", at: 750 },
            { axis: "y", at: 300 },
          ],
        },
      ),
    ])
    expect(problems).toEqual([{ code: "line-bends", node: ids.Three, count: 3 }])
  })

  it("reports both corner attachments through a gap and permits side attachments", () => {
    const { ids, problems } = found([
      card("Start", 100, 100),
      card("End", 500, 300),
      line(
        "Corners",
        ({ Start, End }) => [
          { node: Start!, site: "r", along: 1 },
          { node: End!, site: "t", along: 0 },
        ],
        {
          gap: 10,
        },
      ),
      line("Sides", ({ Start, End }) => [
        { node: Start!, site: "r" },
        { node: End!, site: "l" },
      ]),
    ])
    expect(problems.filter(({ code }) => code === "line-corner")).toEqual([
      { code: "line-corner", node: ids.Corners, with: ids.Start },
      { code: "line-corner", node: ids.Corners, with: ids.End },
    ])
  })

  it.each([
    ["classic", '"Alpha to Gamma" crosses "Beta to Delta"'],
    ["visual", '"Alpha to Gamma" and "Beta to Delta" would touch and read as one line'],
  ])("refuses conflicting architecture connectors in %s notation", (notation, reason) => {
    const elements = ["Alpha", "Beta", "Delta", "Gamma"].map((name, index) => ({
      name,
      layer: index < 2 ? "Clients" : "Data",
      type: "App",
      technology: "Node",
      does: "Handles orders",
    }))
    const links = [
      { from: "Alpha", to: "Gamma", says: "Reads orders", over: "SQL" },
      { from: "Beta", to: "Delta", says: "Reads orders", over: "SQL" },
    ]
    const deck = { theme: style("consulting")!.theme, size: { w: 1920, h: 1080, product: "deck" as const } }
    expect(() => block("architecture", { elements, links, path: [], notation }, deck)).toThrow(reason)
  })
})
