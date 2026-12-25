import { pathSegments } from "@airdesign/doom"
import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import { characterCast } from "./cast.js"
import { buildNames, drawCharacter } from "./character.js"
import { type FaceName, castFaces, faceNames } from "./face.js"
import { drawHead } from "./head.js"
import type { Stroke } from "./ink.js"

const plainHead = {
  eyes: "round" as const,
  expression: "neutral" as const,
  gaze: [0, 0] as const,
  marks: [] as const,
}

describe("a face of one's own", () => {
  it("draws plain as the head on main", () => {
    const art = drawHead({ ...plainHead, face: "plain" }, { turn: 0, tilt: 0, lean: 0 })
    expect(art).toEqual(drawHead(plainHead, { turn: 0, tilt: 0, lean: 0 }))
    expect(createHash("sha256").update(JSON.stringify(art)).digest("hex")).toBe(
      "46fe79a59b5454e30378a1b767a6890862a6b573fb1e94933eb6e89b43bdc720",
    )
  })

  it("draws eight faces apart at front, three-quarter and profile, calm and angry", () => {
    expect(castFaces).toEqual(["soft", "sharp", "bold", "long", "young", "lean", "broad", "fine"])
    expect(faceNames).toContain("plain")
    for (const turn of [0, 45, 90]) {
      for (const expression of ["neutral", "angry"] as const) {
        const heads = castFaces.map(
          (face) =>
            drawHead({ ...plainHead, face, expression }, { turn, tilt: 0, lean: 0 }).face.find(
              (s) => s.name === "Head",
            )!.d,
        )
        expect(new Set(heads).size, `${String(turn)} ${expression}`).toBe(castFaces.length)
        const calm = drawHead({ ...plainHead, face: "sharp" }, { turn, tilt: 0, lean: 0 })
        const angry = drawHead({ ...plainHead, face: "sharp", expression: "angry" }, { turn, tilt: 0, lean: 0 })
        expect(JSON.stringify(angry.face)).not.toBe(JSON.stringify(calm.face))
      }
    }
  })

  it("draws each face on every build, and keeps age lines on an elderly face", () => {
    for (const build of buildNames) {
      const aged = build === "elderly"
      const plain = drawHead({ ...plainHead, face: "plain", aged }, { turn: 0, tilt: 0, lean: 0 }).face.find(
        (stroke) => stroke.name === "Head",
      )!.d
      for (const face of castFaces) {
        const art = drawHead({ ...plainHead, face, aged }, { turn: 0, tilt: 0, lean: 0 })
        expect(art.face.find((stroke) => stroke.name === "Head")!.d, `${build} ${face}`).not.toBe(plain)
        if (aged) expect(art.face.some((stroke) => stroke.name === "Age line")).toBe(true)
      }
      const figure = drawCharacter(
        {
          look: { build, hair: "bob", eyes: "round", outfit: "school", hairInk: "black", face: "sharp" },
          pose: { name: "stand", joints: {} },
          view: { turn: 0, tilt: 0, lean: 0 },
          shot: "face",
          expression: "neutral",
          gaze: [0, 0],
          marks: [],
        },
        { w: 240, h: 280 },
      )
      expect(
        figure.some((stroke) => stroke.name === "Head"),
        build,
      ).toBe(true)
      if (aged) expect(figure.some((stroke) => stroke.name === "Age line")).toBe(true)
    }
  })

  it("gives a new name a face no other cast member has", () => {
    const taken: Readonly<Record<string, string>>[] = []
    const looks = ["Aoi", "Ren", "Mai", "Ken", "Hana", "Sora", "Yuki", "Rin"].map((name) => {
      const look = characterCast.fresh(name, taken)
      taken.push(look)
      return look
    })
    expect(new Set(looks.map((look) => look.face)).size).toBe(8)
    expect(looks.every((look) => look.face !== "plain")).toBe(true)
    expect(characterCast.alike({ face: "sharp", hair: "bob" }, { face: "sharp" })).toEqual([
      "build",
      "hair",
      "outfit",
      "hairInk",
      "face",
    ])
  })

  it("keeps every face one smooth contour", () => {
    const kinks: string[] = []
    for (const face of faceNames)
      for (const turn of [-90, -45, 0, 30, 45, 50, 90]) {
        const d = drawHead({ ...plainHead, face }, { turn, tilt: 0, lean: 0 }).face.find(
          (stroke) => stroke.name === "Head",
        )!.d
        const worst = turnsOf(d).reduce((best, sample) => (sample.angle > best.angle ? sample : best))
        if (worst.angle > 74)
          kinks.push(`${face} ${String(turn)} ${String(worst.angle)} @ ${String(worst.x)},${String(worst.y)}`)
      }
    expect(kinks).toEqual([])
  })

  it("keeps the chin above the collar", () => {
    for (const face of castFaces)
      for (const turn of [-90, -45, 0, 45, 90]) {
        const strokes = hairlessWaist(face, turn)
        const chin = Math.max(...turnsOf(strokes.find((stroke) => stroke.name === "Head")!.d).map((point) => point.y))
        const collar = Math.min(
          ...pathSegments(strokes.find((stroke) => stroke.name === "Neckline")!.d, true).flatMap((segment) =>
            segment.kind === "close" ? [] : [segment.to.y],
          ),
        )
        expect(chin, `${face} ${String(turn)}`).toBeLessThan(collar)
      }
  }, 60_000)
})

function turnsOf(d: string): { x: number; y: number; angle: number }[] {
  const segments = pathSegments(d, true)
  const contour = segments.flatMap((edge, i) => {
    const start = segments[i - 1]
    if (!start || start.kind === "close" || edge.kind === "close" || edge.kind === "move") return []
    if (edge.kind !== "cubic") return [{ x: edge.to.x, y: edge.to.y }]
    return [0.25, 0.5, 0.75, 1].map((t) => {
      const u = 1 - t
      const at = (k: "x" | "y") =>
        u ** 3 * start.to[k] + 3 * u * u * t * edge.c1[k] + 3 * u * t * t * edge.c2[k] + t ** 3 * edge.to[k]
      return { x: at("x"), y: at("y") }
    })
  })
  return contour.map((a, i) => {
    const p = contour.at(i - 1)!
    const b = contour[(i + 1) % contour.length]!
    const ux = a.x - p.x
    const uy = a.y - p.y
    const vx = b.x - a.x
    const vy = b.y - a.y
    const short = Math.hypot(ux, uy) < 0.004 || Math.hypot(vx, vy) < 0.004
    const angle = short ? 0 : Math.abs((Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180) / Math.PI)
    return { x: Math.round(a.x * 1000) / 1000, y: Math.round(a.y * 1000) / 1000, angle }
  })
}

function hairlessWaist(face: FaceName, turn: number): readonly Stroke[] {
  return drawCharacter(
    {
      look: { build: "teen", hair: "bob", eyes: "round", outfit: "casual", hairInk: "black", face },
      pose: { name: "stand", joints: {} },
      view: { turn, tilt: 0, lean: 0 },
      shot: "waist",
      expression: "neutral",
      gaze: [0, 0],
      marks: [],
    },
    { w: 320, h: 480 },
  ).filter((stroke) => !stroke.name.startsWith("Hair"))
}
