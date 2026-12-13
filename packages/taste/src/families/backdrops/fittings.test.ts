import { describe, expect, it } from "vitest"
import { viewOf } from "./camera.js"
import type { Face, Line, Mark, Thing } from "./marks.js"
import { piecesOf } from "./objects.js"
import { inkBackdrop } from "./scene.js"
import { settingNames } from "./settings.js"

const view = viewOf({ at: [0, 0], height: 1.6, turn: 0, tilt: 0, lens: 28 }, 600, 400)
const from = (degrees: number) => [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)] as const
const marksOf = (things: readonly Thing[], light = from(210), time: "day" | "night" = "day") =>
  piecesOf(things).flatMap((piece) => piece.groups(view, light, time).flat())
const faces = (marks: readonly Mark[]) => marks.filter((mark): mark is Face => mark.kind === "face")
const linesOf = (marks: readonly Mark[]) => marks.filter((mark): mark is Line => mark.kind === "line")
const thing = (kind: Thing["kind"], at: Thing["at"], size: Thing["size"], more: Partial<Thing> = {}): Thing => ({
  kind,
  name: kind,
  at,
  size,
  ...more,
})

describe("backdrop fittings", () => {
  it.each(["kitchen", "livingRoom", "cafe", "oldTown", "workshop", "shrine"] as const)(
    "offers the %s setting",
    (name) => expect(settingNames).toContain(name),
  )

  it("tones the roof slope turned away from the light and lines its tiles down the slope", () => {
    const roof = thing("roof", [-3, 6, 3], [6, 4, 1.5])
    const slopes = (light: readonly [number, number]) =>
      faces(marksOf([roof], light)).filter((mark) => mark.points.length === 4)
    const near = (marks: readonly Face[]) => marks.find((mark) => mark.points.some(([, y]) => y === 6))!
    expect(near(slopes(from(0))).fill).toBe("mist")
    expect(near(slopes(from(180))).fill).not.toBe("mist")
    const rows = linesOf(marksOf([roof])).filter((mark) => mark.fine === true)
    expect(rows.length).toBeGreaterThan(10)
    expect(rows.every((mark) => mark.points[0]![2] !== mark.points[1]![2])).toBe(true)
  })

  it("runs a roof ridge along the front it names", () => {
    const top = (front: "near" | "left") =>
      Math.max(
        ...faces(marksOf([thing("roof", [-3, 6, 3], [6, 6, 1.5], { front })])).flatMap(({ points }) =>
          points.map(([, , z]) => z),
        ),
      )
    const ridge = (front: "near" | "left") =>
      faces(marksOf([thing("roof", [-3, 6, 3], [6, 6, 1.5], { front })]))
        .flatMap(({ points }) => points)
        .filter(([, , z]) => z === top(front))
    expect(new Set(ridge("near").map(([, y]) => y))).toEqual(new Set([9]))
    expect(new Set(ridge("left").map(([x]) => x))).toEqual(new Set([0]))
  })

  it("slopes an awning down toward its front", () => {
    const awning = thing("awning", [-3, 6, 2.6], [6, 1, 0.5], { front: "near" })
    const slope = faces(marksOf([awning])).find(
      (mark) => mark.points.length === 4 && mark.points.some(([, y]) => y === 6),
    )!
    const at = (y: number) => slope.points.filter(([, py]) => py === y).map(([, , z]) => z)
    expect(Math.max(...at(6))).toBeLessThan(Math.min(...at(7)))
  })

  it("hangs a lantern on a cord from the top of its box and keeps it paper at night", () => {
    const lantern = thing("lantern", [-0.2, 4, 2], [0.4, 0.4, 1])
    const cord = linesOf(marksOf([lantern])).find((mark) => mark.points.some(([, , z]) => z === 3))!
    expect(cord.points.every(([x, y]) => Math.abs(x) < 1e-9 && Math.abs(y - 4.2) < 1e-9)).toBe(true)
    expect(faces(marksOf([lantern], from(210), "night")).every(({ fill }) => fill === "paper")).toBe(true)
  })

  it("rounds a pot with a lit and a shaded side and an opening seen from above", () => {
    const pot = thing("pot", [-0.3, 2, 0], [0.6, 0.6, 0.5])
    const fills = new Set(faces(marksOf([pot], from(90))).map(({ fill }) => fill))
    expect(fills).toEqual(new Set(["paper", "mist"]))
    const opening = faces(marksOf([pot])).find((mark) => mark.points.every(([, , z]) => z === 0.5))
    expect(opening).toBeDefined()
    const silhouette = linesOf(marksOf([pot]))
    expect(silhouette.length).toBeGreaterThan(0)
  })

  it("draws a stool as a seat on legs with no back", () => {
    const names = piecesOf([thing("stool", [0, 3, 0], [0.35, 0.35, 0.6])]).map(({ name }) => name)
    expect(names).toContain("stool top")
    expect(names.some((name) => name.endsWith("back"))).toBe(false)
  })

  it("puts doors on a cabinet's front and a lattice on a screen", () => {
    const cabinet = thing("cabinet", [-1, 3, 0], [2, 0.6, 0.9], { front: "near" })
    const doors = faces(marksOf([cabinet])).filter((mark) => mark.edges === "ring")
    expect(doors.length).toBe(4)
    expect(doors.every((mark) => mark.points.every(([, y]) => y === 3))).toBe(true)
    const screen = thing("screen", [-1, 3, 0], [1.8, 0.05, 1.8], { grid: [6, 1] })
    expect(linesOf(marksOf([screen])).filter((mark) => mark.fine === true)).toHaveLength(5)
  })

  it("strings lanterns along a sagging wire, one every metre and a half", () => {
    const pieces = piecesOf([thing("lanterns", [-3, 5, 3.5], [6, 0, 0.7], { every: 1.5 })])
    expect(pieces.filter(({ name }) => /^lanterns \d{1,3}$/.test(name))).toHaveLength(4)
  })

  it("stands a gate on two posts under a top beam wider than they are", () => {
    const pieces = piecesOf([thing("gate", [-2, 8, 0], [4, 0.4, 4])])
    const posts = pieces.filter(({ name }) => name.includes("post"))
    const top = pieces.find(({ name }) => name.endsWith("top"))!
    expect(posts).toHaveLength(2)
    expect(top.lo[0]).toBeLessThan(Math.min(...posts.map(({ lo }) => lo[0])))
    expect(top.hi[0]).toBeGreaterThan(Math.max(...posts.map(({ hi }) => hi[0])))
  })

  it("spans beams as trusses every few metres", () => {
    const beams = linesOf(marksOf([thing("beams", [-6, 0, 6], [12, 12, 2], { every: 4 })]))
    const across = beams.filter((mark) => mark.points[0]![1] === mark.points[1]![1])
    expect(new Set(across.map((mark) => mark.points[0]![1]))).toEqual(new Set([0, 4, 8, 12]))
  })

  it.each(["oldTown", "shrine"] as const)(
    "keeps every %s fill by day at the 20 percent wall tone or lighter",
    (setting) => {
      const layers = inkBackdrop(
        { setting, camera: {}, time: "day", light: 210, objects: [] },
        600,
        400,
        [2.4, 1.5, 1, 0.6],
      )
      const light = new Set(["paper", "haze", "mist"])
      expect(layers.flatMap(({ fill }) => (fill === undefined || light.has(fill) ? [] : [fill]))).toEqual([])
    },
  )
})
