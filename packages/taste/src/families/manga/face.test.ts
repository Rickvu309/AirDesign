import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { character } from "../../blocks/show/character/block.js"
import { characterCast } from "./cast.js"
import { type BuildName, type CharacterSpec, buildNames, drawCharacter } from "./character.js"
import { type FaceName, castFaces, faceNames } from "./face.js"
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

  it("names the faces on the character block", () => {
    expect(character.props.look.accepts({ face: "sharp" })).toBe(true)
    expect(character.props.look.accepts({ face: "round" })).toBe(false)
    expect(character.guidance).toContain("face is plain, soft, sharp, bold, long, young, lean, broad or fine")
  })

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
  }, 60_000)
})

function drawn({
  face,
  expression,
  turn,
  shot,
  hair,
  build = "teen",
}: {
  readonly face: FaceName
  readonly expression: CharacterSpec["expression"]
  readonly turn: number
  readonly shot: CharacterSpec["shot"]
  readonly hair: boolean
  readonly build?: BuildName
}): readonly Stroke[] {
  return drawCharacter(
    {
      look: { build, hair: "bob", eyes: "round", outfit: "casual", hairInk: "black", face },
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
