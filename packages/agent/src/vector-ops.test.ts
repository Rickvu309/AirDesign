import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const square = (x: number, y: number, s: number) => `M${x} ${y}H${x + s}V${y + s}H${x}Z`

function boxOf(n: doom.Node | undefined) {
  if (n?.type !== "shape") throw Error("expected a path")
  return n.box!
}

function placed(n: doom.Node) {
  if (n.type !== "shape" || n.geometry?.kind !== "path") throw Error("expected a path")
  const box = n.box!
  return doom
    .pathSegments(n.geometry.d)
    .flatMap((s) => (s.kind === "close" ? [] : [{ x: box.x + s.to.x * box.w, y: box.y + s.to.y * box.h }]))
}

it("unites, cuts and offsets outlines into ordinary filled paths", async () => {
  const { draw } = await canvas()
  const [union] = await draw([
    { name: "Limbs", op: "union", of: [{ d: square(100, 100, 100) }, { d: square(150, 150, 100) }] },
  ])
  expect(union?.name).toBe("Limbs")
  expect(boxOf(union)).toMatchObject({ w: 150, h: 150 })
  const [cut] = await draw([
    { op: "subtract", of: [{ d: square(100, 100, 100) }, { d: square(150, 100, 100) }], fill: "accent1" },
  ])
  expect(boxOf(cut)).toMatchObject({ w: 50, h: 100 })
  const [rim] = await draw([{ offset: 10, join: "miter", of: { d: square(100, 100, 100) } }])
  expect(boxOf(rim)).toMatchObject({ w: 120, h: 120 })
  const [line] = await draw([{ offset: 5, of: { d: "M100 100H300" } }])
  expect(boxOf(line).h).toBeCloseTo(10)
  const wobble =
    "M100 100" +
    Array.from({ length: 60 }, (_, i) => "L" + String(102 + i * 2) + " " + String(100 + (i % 2) * 0.2)).join("")
  const [plain] = await draw([{ simplify: 0.5, of: { d: wobble }, stroke: "text" }])
  if (plain?.type !== "shape" || plain.geometry?.kind !== "path") throw Error("expected a path")
  expect(doom.pathSegments(plain.geometry.d)).toHaveLength(2)
})

it("clips hatching to an outline and cuts a paper highlight out of solid ink", async () => {
  const { draw } = await canvas()
  const hair = "M100 100C150 50 250 50 300 100L300 300H100Z"
  const [hatch] = await draw([
    { d: "M50 150H350M50 200H350M50 250H350", stroke: "text", strokeWidth: 2, clip: { d: hair } },
  ])
  const xs = placed(hatch!).map((p) => Math.round(p.x))
  expect(Math.max(...xs) - Math.min(...xs)).toBe(200)
  const toned = await draw([{ d: square(80, 40, 240), tone: { kind: "dots", pitch: 12, width: 4 }, clip: { d: hair } }])
  const dots = toned.flatMap(placed)
  expect(Math.max(...dots.map((p) => p.x)) - Math.min(...dots.map((p) => p.x))).toBeLessThanOrEqual(200.01)
  const [black] = await draw([{ d: square(100, 100, 100), clip: { d: "M120 120L160 120L140 170Z", keep: "outside" } }])
  if (black?.type !== "shape" || black.geometry?.kind !== "path") throw Error("expected a path")
  expect(doom.pathSegments(black.geometry.d).filter((s) => s.kind === "move")).toHaveLength(2)
})

it("refuses unclear combinations with the fix", async () => {
  const { run } = await canvas()
  const painted = await run(`draw({parent, paths:[{op:"union", of:[{d:"${square(0, 0, 10)}", fill:"text"}]}]})`)
  expect(painted.ok).toBe(false)
  expect(JSON.stringify(painted.fields)).toContain("Paint the combined path")
  const empty = await run(
    `draw({parent, paths:[{op:"intersect", of:[{d:"${square(0, 0, 10)}"},{d:"${square(50, 0, 10)}"}]}]})`,
  )
  expect(JSON.stringify(empty.fields)).toContain("Nothing is left")
  const wrong = await run(
    `draw({parent, paths:[{d:"${square(0, 0, 10)}", clip:{d:"${square(0, 0, 5)}", keep:"middle"}}]})`,
  )
  expect(JSON.stringify(wrong.fields)).toContain("keep as inside or outside")
})

it("undoes a combined drawing in one step", async () => {
  const { run, view, undo } = await canvas()
  const answer = await run(
    `draw({parent, paths:[{op:"exclude", of:[{d:"${square(0, 0, 100)}"},{d:"${square(50, 50, 100)}"}]}]})`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const ids = (answer.fields.result as { paths: doom.NodeId[] }).paths
  expect(ids).toHaveLength(1)
  expect((await undo(answer.fields.runId)).ok).toBe(true)
  for (const id of ids) expect(doom.onDeck(view().nodes, id)).toBe(false)
})
