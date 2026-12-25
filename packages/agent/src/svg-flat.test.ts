import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"
import { canvas } from "./testing/draw-canvas.js"
import { navyBlue } from "./testing/svg-colors-art.js"

vi.mock("@airdesign/catalog", async (original) => ({ ...(await original<object>()), stampedFormat: 8 }))

type Drawn = { readonly id: doom.NodeId; readonly left?: readonly string[] }

async function painted(defs: string, shape: string) {
  const { run, view } = await canvas()
  const answer = await run(`draw({parent, svg: ${JSON.stringify(`<defs>${defs}</defs>${shape}`)}})`)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { id, left } = answer.fields.result as Drawn
  const under = (parent: doom.NodeId): doom.Node[] =>
    doom.childrenOf(view(), parent).flatMap((node) => [node, ...under(node.id)])
  return { layers: under(id), left }
}

const prop = <K extends keyof doom.Props>(node: doom.Node | undefined, key: K) => doom.propOf(node, key)
const fillOf = (node: doom.Node) => prop(node, "fills")?.[0]
const blurOf = (node: doom.Node) => {
  const effects = prop(node, "effects")
  return Array.isArray(effects) ? effects.find(({ kind }) => kind === "layerBlur") : undefined
}
const solids = (layers: readonly doom.Node[]) =>
  layers.filter((node) => fillOf(node)?.kind === "solid" && prop(node, "mask") !== true).map((node) => fillOf(node)!)
const masks = (layers: readonly doom.Node[]) => layers.filter((node) => prop(node, "mask") === true)
const fade = `<stop stop-color="navy"/><stop offset="1" stop-color="navy" stop-opacity="0"/>`
const opaque = `<stop stop-color="navy"/><stop offset="1" stop-color="teal"/>`
const softBands = '<linearGradient id="g">: the fade is drawn as soft, blurred bands that look like the gradient.'

it("fades a shape in small steps of one colour, softened together inside its outline", async () => {
  const { layers, left } = await painted(
    `<linearGradient id="g">${fade}</linearGradient>`,
    `<path d="M0 0H200V100Z" fill="url(#g)"/>`,
  )
  const shares = solids(layers).map((fill) => fill.opacity ?? 1)
  expect(shares.length).toBeGreaterThanOrEqual(9)
  expect(shares).toEqual(shares.toSorted((a, b) => b - a))
  expect(Math.max(...shares.slice(1).map((share, i) => shares[i]! - share))).toBeLessThan(0.13)
  expect(solids(layers).every((fill) => fill.kind === "solid" && fill.color === navyBlue)).toBe(true)
  expect(layers.filter(blurOf)).toHaveLength(1)
  expect(masks(layers)).toHaveLength(1)
  expect(left).toEqual([softBands])
})

it("leaves a glow that is clear before its outline free of a mask, and still soft", async () => {
  const { layers } = await painted(
    `<radialGradient id="g">${fade}</radialGradient>`,
    `<circle cx="100" cy="100" r="100" fill="url(#g)"/>`,
  )
  expect(masks(layers)).toHaveLength(0)
  expect(layers.filter(blurOf)).toHaveLength(1)
  expect(solids(layers).length).toBeGreaterThanOrEqual(9)
  expect(Math.min(...solids(layers).map((fill) => fill.opacity ?? 1))).toBeLessThan(0.13)
})

it("keeps an off-centre light where it was drawn, on a larger layer behind the outline", async () => {
  const { layers, left } = await painted(
    `<radialGradient id="g" cx=".25" cy=".5" r=".75">${opaque}</radialGradient>`,
    `<rect width="200" height="100" fill="url(#g)"/>`,
  )
  const [lit] = layers.filter((node) => fillOf(node)?.kind === "gradient")
  const box = prop(lit, "box")!
  expect(box.w).toBeGreaterThan(200)
  expect(box.x + box.w / 2 - prop(masks(layers)[0], "box")!.x).toBeCloseTo(50, 0)
  expect(masks(layers)).toHaveLength(1)
  expect(left).toBeUndefined()
})

it("fades a stroke by its outline, and a dashed one evenly, saying so", async () => {
  const defs = `<linearGradient id="g" gradientUnits="userSpaceOnUse" x2="200">${fade}</linearGradient>`
  const line = (more: string) =>
    painted(defs, `<path d="M0 50H200" fill="none" stroke="url(#g)" stroke-width="20" stroke-linecap="round" ${more}/>`)
  const plain = await line("")
  expect(solids(plain.layers).length).toBeGreaterThanOrEqual(9)
  expect(masks(plain.layers)).toHaveLength(1)
  const dashed = await line(`stroke-dasharray="40 40"`)
  expect(dashed.layers.flatMap((node) => prop(node, "strokes") ?? [])).toMatchObject([
    { kind: "gradient", opacity: 0.5 },
  ])
  expect(dashed.left).toContainEqual(expect.stringContaining("one even opacity in place of a fade"))
})
