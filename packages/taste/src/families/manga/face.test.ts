import { pathSegments } from "@airdesign/doom"
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { characterCast } from "./cast.js"
import { type BuildName, type CharacterSpec, buildNames, drawCharacter } from "./character.js"
import { type FaceName, castFaces, faceNames } from "./face.js"
import { type HairStyle } from "./hair.js"
import { drawHead } from "./head.js"
import type { Stroke } from "./ink.js"
import { colour, frame, page } from "./testing/sheet-art.js"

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
      "8ba6e4df9220a733e30406a562ae670c8683f74bbb34b5560f855d848d24acc2",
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
        const strokes = drawn({ face, expression: "neutral", turn, shot: "waist", hair: false })
        const chin = Math.max(...turnsOf(strokes.find((stroke) => stroke.name === "Head")!.d).map((point) => point.y))
        const collar = Math.min(
          ...pathSegments(strokes.find((stroke) => stroke.name === "Neckline")!.d, true).flatMap((segment) =>
            segment.kind === "close" ? [] : [segment.to.y],
          ),
        )
        expect(chin, `${face} ${String(turn)}`).toBeLessThan(collar)
      }
  }, 60_000)

  it("writes the face sheets", async () => {
    const out = process.env.MANGA_SHEET
    if (out === undefined) return
    mkdirSync(out, { recursive: true })
    const cell = { w: 200, h: 230 }
    const rows = [
      ["neutral", 0],
      ["neutral", 45],
      ["neutral", 90],
      ["angry", 0],
      ["angry", 45],
      ["angry", 90],
    ] as const
    const faces = castFaces
    const cells = rows.flatMap(([expression, turn], row) =>
      faces.map((face, column) => ({
        x: column * cell.w,
        y: row * cell.h,
        ...cell,
        label: row === 0 ? face : "",
        row: column === 0 ? `${expression} ${String(turn)}` : "",
        strokes: drawn({ face, expression, turn, shot: "face", hair: false }),
      })),
    )
    writeFileSync(join(out, "faces.png"), await png(sheet(cells, "Eight faces, hair hidden")))
    const pair = [
      { face: "soft" as const, turn: 40, x: 0, name: "hero soft" },
      { face: "sharp" as const, turn: -40, x: 360, name: "rival sharp" },
    ].map((each) => ({
      x: each.x,
      y: 0,
      w: 360,
      h: 460,
      label: each.name,
      row: "",
      strokes: drawn({ face: each.face, expression: "determined", turn: each.turn, shot: "bust", hair: false }),
    }))
    writeFileSync(join(out, "bust.png"), await png(sheet(pair, "Hero and rival, hair hidden")))
    const line = (["young", "sharp", "bold", "long"] as const).map((face, column) => ({
      x: column * 280,
      y: 0,
      w: 280,
      h: 520,
      label: face,
      row: "",
      strokes: drawn({ face, expression: "neutral", turn: 0, shot: "waist", hair: false }),
    }))
    writeFileSync(join(out, "lineup.png"), await png(sheet(line, "Four at the waist, hair hidden")))
    const built = buildNames.flatMap((build, row) =>
      faces.map((face, column) => ({
        x: column * 160,
        y: row * 200,
        w: 160,
        h: 200,
        label: row === 0 ? face : "",
        row: column === 0 ? build : "",
        strokes: drawn({ face, expression: "neutral", turn: 0, shot: "face", hair: false, build }),
      })),
    )
    writeFileSync(join(out, "builds.png"), await png(sheet(built, "Faces on every build")))
    const hairs = ["bob", "short", "undercut", "braid", "bun", "ponytail", "messyMedium", "twinTails"] as const
    const worn = [0, 45].flatMap((turn, row) =>
      faces.map((face, column) => ({
        x: column * cell.w,
        y: row * cell.h,
        ...cell,
        label: face,
        row: `${hairs[column]} ${String(turn)}`,
        strokes: drawn({ face, expression: "neutral", turn, shot: "face", hair: true, hairStyle: hairs[column]! }),
      })),
    )
    writeFileSync(join(out, "hair.png"), await png(sheet(worn, "Eight faces, hair on")))
    const quarter = [30, 40, 50].flatMap((turn, row) =>
      faces.map((face, column) => ({
        x: column * cell.w,
        y: row * cell.h,
        ...cell,
        label: row === 0 ? face : "",
        row: column === 0 ? `turn ${String(turn)}` : "",
        strokes: drawn({ face, expression: "neutral", turn, shot: "face", hair: false }),
      })),
    )
    writeFileSync(join(out, "quarter.png"), await png(sheet(quarter, "Turns 30, 40 and 50, hair hidden")))
  }, 120_000)
})

describe("a manhwa head", () => {
  const head = (face: FaceName, turn = 0, expression: CharacterSpec["expression"] = "neutral") =>
    drawHead({ ...plainHead, face, expression }, { turn, tilt: 0, lean: 0 }).face

  const span = (strokes: readonly Stroke[], name: string) => {
    const points = strokes
      .filter((stroke) => stroke.name === name)
      .flatMap(({ d }) => pathSegments(d, true).flatMap((edge) => (edge.kind === "close" ? [] : [edge.to])))
    const ys = points.map((point) => point.y)
    const xs = points.map((point) => point.x)
    return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
  }

  it("draws a bridge and a nostril on every face", () => {
    for (const face of faceNames)
      for (const turn of [0, 40, 70]) {
        const art = head(face, turn)
        const bridge = art.find((stroke) => stroke.name === "Nose")
        expect(bridge?.d.length, `${face} ${String(turn)}`).toBeGreaterThan(8)
        expect(span(art, "Nose").h, `${face} ${String(turn)}`).toBeGreaterThan(0.08)
        expect(
          art.some((stroke) => stroke.name === "Nostril" && stroke.fill === "ink"),
          `${face} ${String(turn)}`,
        ).toBe(true)
        expect(
          art.some((stroke) => stroke.name === "Nose shadow"),
          `${face} ${String(turn)}`,
        ).toBe(true)
      }
  })

  it("draws the closed mouth as an upper lip and a lower lip", () => {
    for (const expression of ["neutral", "smile", "sad", "determined", "embarrassed"] as const) {
      const art = head("plain", 20, expression)
      const upper = art.find((stroke) => stroke.name === "Upper lip")
      const lower = art.find((stroke) => stroke.name === "Lower lip")
      expect(upper?.d.endsWith("Z"), expression).toBe(true)
      expect(lower?.d.endsWith("Z"), expression).toBe(true)
      expect(lower?.fill, expression).toBe("tone")
      expect(span(art, "Lower lip").h, expression).toBeGreaterThan(span(art, "Upper lip").h * 0.8)
    }
  })

  it("gives a male face a wider jaw and a heavier brow than a fine face", () => {
    const jaw = (face: FaceName) => {
      const points = pathSegments(head(face).find((stroke) => stroke.name === "Head")!.d, true).flatMap((edge) =>
        edge.kind === "close" ? [] : [edge.to],
      )
      const band = points.filter((point) => point.y > 0.26 && point.y < 0.4)
      return Math.max(...band.map((point) => point.x)) - Math.min(...band.map((point) => point.x))
    }
    expect(jaw("bold")).toBeGreaterThan(jaw("fine"))
    expect(jaw("sharp")).toBeGreaterThan(jaw("soft"))
    expect(span(head("bold"), "Brow").h).toBeGreaterThan(span(head("fine"), "Brow").h * 1.4)
    expect(span(head("broad"), "Brow").h).toBeGreaterThan(span(head("young"), "Brow").h)
  })

  it("lashes a soft face and leaves a sharp face with a lid line", () => {
    const lashes = (face: FaceName) =>
      head(face).filter((stroke) => stroke.name === "Lash tips" || stroke.name === "Lashes").length
    expect(lashes("soft")).toBeGreaterThan(lashes("sharp"))
    expect(lashes("fine")).toBeGreaterThan(0)
    expect(lashes("bold")).toBe(0)
    expect(head("sharp").some((stroke) => stroke.name === "Lower lid" && stroke.d.length > 12)).toBe(true)
  })

  it("changes brow, eye and mouth together", () => {
    for (const expression of ["angry", "smile", "sad", "scared"] as const) {
      const calm = head("sharp", 25)
      const acted = head("sharp", 25, expression)
      const joined = (art: readonly Stroke[], names: readonly string[]) =>
        art
          .filter((stroke) => names.includes(stroke.name))
          .map((stroke) => stroke.d)
          .join("|")
      expect(joined(acted, ["Brow"]), expression).not.toBe(joined(calm, ["Brow"]))
      expect(joined(acted, ["Upper lid", "Iris"]), expression).not.toBe(joined(calm, ["Upper lid", "Iris"]))
      expect(joined(acted, ["Upper lip", "Lower lip", "Mouth", "Lip"]), expression).not.toBe(
        joined(calm, ["Upper lip", "Lower lip", "Mouth", "Lip"]),
      )
    }
  })

  it("paints cel shadows under the brow, beside the nose, under the lip and below the jaw", () => {
    const strokes = drawCharacter(
      {
        look: { build: "adult", hair: "short", eyes: "sharp", outfit: "coat", hairInk: "black", face: "sharp" },
        pose: { name: "stand", joints: {} },
        view: { turn: -35, tilt: 0, lean: 0 },
        shot: "face",
        expression: "neutral",
        gaze: [0, 0],
        marks: [],
        light: 60,
        script: "dusk",
      },
      { w: 420, h: 480 },
    )
    for (const name of ["Brow shadow", "Nose shadow", "Lip shadow", "Jaw shadow"]) {
      const shadow = strokes.find((stroke) => stroke.name === name)
      expect(shadow?.d.length, name).toBeGreaterThan(8)
      expect(shadow?.color, name).toBe(strokes.find((stroke) => stroke.name === "Nose shadow")?.color)
    }
  })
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

function drawn({
  face,
  expression,
  turn,
  shot,
  hair,
  build = "teen",
  hairStyle = "bob",
}: {
  readonly face: FaceName
  readonly expression: CharacterSpec["expression"]
  readonly turn: number
  readonly shot: CharacterSpec["shot"]
  readonly hair: boolean
  readonly build?: BuildName
  readonly hairStyle?: HairStyle
}): readonly Stroke[] {
  return drawCharacter(
    {
      look: { build, hair: hairStyle, eyes: "round", outfit: "casual", hairInk: "black", face },
      pose: { name: "stand", joints: {} },
      view: { turn, tilt: 0, lean: 0 },
      shot,
      expression,
      gaze: [0, 0],
      marks: [],
    },
    { w: shot === "face" ? 180 : 320, h: shot === "face" ? 210 : shot === "bust" ? 420 : 480 },
  ).filter((stroke) => hair || !stroke.name.startsWith("Hair"))
}

function sheet(
  cells: readonly {
    readonly x: number
    readonly y: number
    readonly w: number
    readonly h: number
    readonly label: string
    readonly row: string
    readonly strokes: readonly Stroke[]
  }[],
  title: string,
): string {
  const w = Math.max(...cells.map((c) => c.x + c.w))
  const h = Math.max(...cells.map((c) => c.y + c.h)) + 28
  const body = cells
    .map((c) => {
      const y = c.y + 28
      return `<g><rect x="${String(c.x)}" y="${String(y)}" width="${String(c.w)}" height="${String(c.h)}" fill="${page}" stroke="${frame}"/><g transform="translate(${String(c.x + 8)} ${String(y + 22)})">${c.strokes
        .map(
          (s) =>
            `<path d="${s.d}" fill="${s.fill === undefined ? "none" : colour[s.fill]}" stroke="${s.stroke === undefined ? "none" : colour[s.stroke]}" stroke-width="${String(s.width ?? 0)}" stroke-linejoin="round" stroke-linecap="round"/>`,
        )
        .join(
          "",
        )}</g><text x="${String(c.x + 8)}" y="${String(y + 16)}" font-size="13" font-family="sans-serif" fill="${colour.ink}">${c.label}</text><text x="${String(c.x + 4)}" y="${String(y + c.h - 8)}" font-size="11" font-family="sans-serif" fill="${colour.shade}">${c.row}</text></g>`
    })
    .join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(w)}" height="${String(h)}" viewBox="0 0 ${String(w)} ${String(h)}"><rect width="100%" height="100%" fill="${page}"/><text x="8" y="18" font-size="14" font-family="sans-serif" fill="${colour.ink}">${title}</text>${body}</svg>`
}

async function png(svg: string): Promise<Buffer> {
  const { createCanvas, loadImage } = await import("@napi-rs/canvas")
  const image = await loadImage(Buffer.from(svg))
  const canvas = createCanvas(image.width, image.height)
  canvas.getContext("2d").drawImage(image, 0, 0)
  return canvas.toBuffer("image/png")
}
