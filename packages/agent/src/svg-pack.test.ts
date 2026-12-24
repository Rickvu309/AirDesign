import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

async function layersOf(svg: string, script = JSON.stringify(svg)) {
  const { run, view } = await canvas()
  const answer = await run(`draw({parent, svg: ${script}})`)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { id, parts } = answer.fields.result as { id: doom.NodeId; parts: Record<string, string> }
  return { kids: doom.childrenOf(view(), id), parts }
}
const dOf = (node: doom.Node | undefined) => {
  const geometry = doom.propOf(node, "geometry")
  return geometry?.kind === "path" ? [geometry.d, ...(geometry.more ?? [])].join("") : ""
}
const windows = (count: number, look = `fill="gold"`) =>
  Array.from({ length: count }, (_, i) => `<rect x="${String(i * 20)}" width="10" height="12" ${look}/>`).join("")

it("packs neighbours of one paint into one path that keeps every outline in place", async () => {
  const { kids } = await layersOf(windows(3) + `<circle cx="95" cy="50" r="5" fill="gold"/>`)
  expect(kids).toHaveLength(1)
  expect(doom.propOf(kids[0], "box")).toMatchObject({ x: 0, y: 0, w: 100, h: 55 })
  expect(
    dOf(kids[0])
      .match(/M[^A-Z]*/g)
      ?.map((each) => Number(each.slice(1).split(" ")[0])),
  ).toEqual([0, 0.2, 0.4, 0.9])
})

it.each([
  ["another paint between them", windows(1) + `<rect y="50" width="9" height="9" fill="red"/>` + windows(1), 3],
  ["an id", `<rect id="Door" width="9" height="9" fill="gold"/>` + windows(1), 2],
  ["a group of their own", `<g id="A">${windows(2)}</g>${windows(1)}`, 2],
  ["another opacity", windows(1) + `<rect x="50" width="9" height="9" fill="gold" opacity=".5"/>`, 2],
  [
    "a gradient",
    `<defs><linearGradient id="g"><stop/><stop offset="1" stop-color="red"/></linearGradient></defs>` +
      windows(2, `fill="url(#g)"`),
    2,
  ],
  ["glass over glass", `<circle r="9" opacity=".5"/><circle cx="5" r="9" opacity=".5"/>`, 2],
  [
    "an outline over a neighbour",
    `<circle r="9" fill="gold" stroke="red"/><circle cx="5" r="9" fill="gold" stroke="red"/>`,
    2,
  ],
  [
    "a hole under a neighbour",
    `<path d="M0 0H50V50H0Z M10 10V40H40V10Z" fill="gold"/><path d="M5 5V45H20V5Z" fill="gold"/>`,
    2,
  ],
])("keeps shapes apart for %s", async (_, svg, count) => {
  expect((await layersOf(svg)).kids).toHaveLength(count)
})

it.each([
  ["glass beside glass", `<circle r="9" opacity=".5"/><circle cx="30" r="9" opacity=".5"/>`],
  [
    "glass whose boxes cross but whose ink does not",
    `<path d="M0 0L40 0L0 40Z" opacity=".5"/><path d="M50 10L50 50L10 50Z" opacity=".5"/>`,
  ],
  [
    "solid over solid, drawn the other way round",
    `<path d="M0 0H50V50H0Z" fill="gold"/><path d="M20 20V90H90V20Z" fill="gold"/>`,
  ],
  [
    "crossing lines of one ink",
    `<path d="M0 0L50 50" fill="none" stroke="red"/><path d="M0 50L50 0" fill="none" stroke="red"/>`,
  ],
])("joins %s", async (_, svg) => {
  const { kids } = await layersOf(svg)
  expect(kids).toHaveLength(1)
  const turns = doom.pathSegments(dOf(kids[0])).filter(({ kind }) => kind === "move")
  expect(turns).toHaveLength(2)
})

it("starts another path before one grows past what a path may hold", async () => {
  const { kids } = await layersOf(
    "",
    "Array.from({ length: 3000 }, (_, i) => '<path d=\"M' + i + ' 0l1 9l-.5 3Z\" fill=\"green\"/>').join('')",
  )
  expect(kids.length).toBeGreaterThan(1)
  expect(kids.length).toBeLessThan(12)
  expect(kids.reduce((sum, kid) => sum + (dOf(kid).match(/M/g)?.length ?? 0), 0)).toBe(3_000)
})
