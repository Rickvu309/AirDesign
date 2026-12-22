import { expect, it } from "vitest"
import { svgTree, type Drawn } from "./testing/svg-tree.js"

const shapes = (layer: Drawn): readonly Drawn[] => (layer.type === "shape" ? [layer] : layer.children.flatMap(shapes))

it("places a symbol at each use, sized by the use and painted by it", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 300 100" fill="var(--text)"><defs><symbol id="star" viewBox="0 0 10 10"><path d="M5 0L10 10H0Z"/></symbol></defs><use href="#star" x="0" y="0" width="20" height="20" fill="var(--accent2)"/><use xlink:href="#star" x="100" y="20" width="40" height="40" fill="var(--accent1)"/><use href="#star" x="200" y="0" width="80" height="40"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(top!.children.map((layer) => layer.name)).toEqual(["star", "star", "star"])
  const stars = shapes(top!)
  expect(stars.map((star) => [star.props.geometry?.kind, star.props.fills])).toEqual([
    ["path", [{ kind: "solid", color: { var: "accent2" } }]],
    ["path", [{ kind: "solid", color: { var: "accent1" } }]],
    ["path", [{ kind: "solid", color: { var: "text" } }]],
  ])
  expect(top!.children.map((star) => star.box)).toEqual([
    { x: 0, y: 0, w: 20, h: 20 },
    { x: 100, y: 20, w: 40, h: 40 },
    { x: 220, y: 0, w: 40, h: 40 },
  ])
})

it("styles a copy from its use, not from where the original sits", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 200 100"><g fill="var(--accent1)"><rect id="tile" width="40" height="40"/></g><use href="#tile" x="100" y="10" fill="var(--accent2)" opacity="0.5"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const [original, copy] = shapes(top!)
  expect(original).toMatchObject({ box: { x: 0, y: 0 }, props: { fills: [{ color: { var: "accent1" } }] } })
  expect(copy).toMatchObject({
    name: "tile",
    box: { x: 100, y: 10, w: 40, h: 40 },
    props: { opacity: 0.5, fills: [{ color: { var: "accent2" } }] },
  })
})

it("leaves out a use that refers back to itself and draws the rest", async () => {
  const { answer, top, notes } = await svgTree(
    `<svg viewBox="0 0 100 100"><defs><g id="a"><circle cx="5" cy="5" r="5"/><use href="#b"/></g><g id="b"><use href="#a" x="20"/></g></defs><g id="loop"><rect width="10" height="10"/><use href="#loop" x="20"/></g><use href="#a" y="50"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(notes).toEqual(expect.arrayContaining([expect.stringContaining("refers back to itself")]))
  expect(shapes(top!).filter((layer) => layer.props.geometry?.kind === "rect")).toHaveLength(1)
})

it("refuses uses that multiply past the element limit", async () => {
  const level = (n: number) =>
    `<g id="l${String(n)}">${Array.from({ length: 10 }, () => `<use href="#l${String(n - 1)}"/>`).join("")}</g>`
  const { answer } = await svgTree(
    `<svg viewBox="0 0 10 10"><defs><rect id="l0" width="1" height="1"/>${[1, 2, 3, 4, 5].map(level).join("")}</defs><use href="#l5"/></svg>`,
  )
  expect(answer.ok).toBe(false)
  expect(JSON.stringify(answer.fields)).toContain("<use>")
})

it("says which use names nothing", async () => {
  const { answer, notes } = await svgTree(
    `<svg viewBox="0 0 100 100"><rect width="10" height="10"/><use href="#gone"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(notes).toEqual([expect.stringContaining("#gone")])
})
