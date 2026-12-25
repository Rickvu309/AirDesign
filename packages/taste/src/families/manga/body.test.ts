import { combinePaths, pathIslands, pathLimit, pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { characterLayers } from "./layers.js"
import { type CharacterSpec, drawCharacter, figureOf } from "./character.js"
import { inked } from "./ink.js"
import type { Flat } from "./view.js"
import { outfitNames, outfitOf } from "./outfits.js"
import { sheetBase } from "./testing/sheet.js"

const box = { w: 400, h: 900 }
const spec = (over: Partial<CharacterSpec>): CharacterSpec => ({ ...sheetBase, ...over })
const posed = (name: CharacterSpec["pose"]["name"], turn: number, outfit: CharacterSpec["look"]["outfit"] = "school") =>
  spec({
    look: { ...sheetBase.look, outfit },
    pose: { name, joints: {} },
    view: { turn, tilt: 0, lean: 0 },
  })

const poseNames = ["stand", "run", "sit", "point", "punch", "armsCrossed"] as const
const turns = [-45, 0, 35, 90, 180] as const
const outfits = outfitNames
const cases = outfits.flatMap((outfit, wearing) =>
  poseNames.flatMap((name, posing) =>
    turns
      .filter((turn, at) => name === "run" || turn === 35 || at === (wearing + posing) % turns.length)
      .map((turn) => ({ outfit, name, turn, said: `${outfit} ${name} ${String(turn)}` })),
  ),
)
const dressed = new Map<string, ReturnType<typeof figureOf>>()
const dressedAt = ({ outfit, name, turn, said }: (typeof cases)[number]) => {
  const figure = dressed.get(said) ?? figureOf(posed(name, turn, outfit))
  dressed.set(said, figure)
  return figure
}
const contours = (d: string) => pathSegments(d).filter((segment) => segment.kind === "move").length
const ring = (d: string): Flat[] =>
  pathSegments(d).flatMap((segment) => (segment.kind === "close" ? [] : [[segment.to.x, segment.to.y] as Flat]))
const holds = (d: string, [px, py]: Flat) => {
  const points = ring(d)
  let hit = false
  for (let i = 0, k = points.length - 1; i < points.length; k = i++) {
    const [a, b] = [points[i]!, points[k]!]
    if (a[1] > py !== b[1] > py && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}
const area = (d: string) =>
  pathIslands(d).reduce((sum, island) => {
    const points = ring(island)
    return (
      sum +
      Math.abs(
        points.reduce(
          (total, [x, y], i) =>
            total + x * points[(i + 1) % points.length]![1] - points[(i + 1) % points.length]![0] * y,
          0,
        ),
      ) /
        2
    )
  }, 0)
const leaning = (shadow: string, volume: string) => {
  const xs = ring(volume).map(([x]) => x)
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2
  const half = (from: number, to: number) =>
    area(combinePaths("intersect", [shadow, `M${from} -9999L${to} -9999L${to} 9999L${from} 9999Z`]))
  return Math.sign(half(mid, 9999) - half(-9999, mid))
}

describe("the body", () => {
  it("puts both shoulder points inside the outline of the top as a figure turns", { timeout: 120_000 }, () => {
    for (const each of cases) {
      const { pieces, marks } = dressedAt(each)
      const top = pieces.flatMap((piece) => piece.strokes).find((stroke) => stroke.name === "Chest")!
      for (const side of ["left", "right"] as const)
        expect(holds(top.d, marks[`${side}Shoulder`]!), `${each.said} ${side}`).toBe(true)
    }
  })

  it("draws each bare limb chain and each garment as one outline", { timeout: 120_000 }, () => {
    for (const each of cases) {
      const strokes = inked(dressedAt(each).pieces, { contour: 0.02, interior: 0.008 })
      const { bottom } = outfitOf(each.outfit).clothes
      const garments = [
        "Chest",
        "Hips",
        ...["Left", "Right"].flatMap((side) => [`${side} forearm`, `${side} sleeve`, `${side} shin`]),
        ...(bottom?.kind === "skirt" ? ["Skirt"] : []),
      ]
      for (const part of garments) {
        const found = strokes.filter((stroke) => stroke.name === part && stroke.fill !== undefined)
        const covered =
          bottom?.kind === "trousers" && part.endsWith("shin") && found.every(({ d }) => contours(d) === 0)
        if (covered) continue
        expect(found.length, `${each.said} ${part}`).toBe(1)
        expect(contours(found[0]!.d), `${each.said} ${part}`).toBe(1)
      }
      for (const part of ["upper arm", "thigh", "Waist"])
        expect(strokes.some((stroke) => stroke.name.endsWith(part))).toBe(false)
    }
  })

  it("hangs both open coat tails below the knees at every turn", () => {
    for (const turn of turns) {
      const { pieces, marks } = figureOf(posed("stand", turn, "coat"))
      const strokes = pieces.flatMap((piece) => piece.strokes)
      const coat = strokes.find((stroke) => stroke.name === "Chest")!
      expect(contours(coat.d), String(turn)).toBe(1)
      const knee = Math.max(marks.leftKnee![1], marks.rightKnee![1])
      for (const side of ["Left", "Right"]) {
        const tail = strokes.find((stroke) => stroke.name === `${side} coat tail`)!
        expect(Math.max(...ring(tail.d).map(([, y]) => y)), `${String(turn)} ${side}`).toBeGreaterThan(knee)
      }
    }
  })

  it("fills the armpit under a raised arm so the side runs straight up into the arm", () => {
    for (const outfit of ["coat", "casual"] as const)
      for (const turn of [-25, 0, 35]) {
        const { pieces, marks } = figureOf(posed("cut", turn, outfit))
        const strokes = pieces.flatMap((piece) => piece.strokes)
        for (const side of ["left", "right"] as const) {
          const [s, e] = [marks[`${side}Shoulder`]!, marks[`${side}Elbow`]!]
          const lat: Flat = [s[0] + (e[0] - s[0]) * 0.25, s[1] + (e[1] - s[1]) * 0.25]
          const cloth = strokes.filter(
            ({ name }) => name === "Chest" || name === `${side === "left" ? "Left" : "Right"} sleeve`,
          )
          expect(
            cloth.some(({ d }) => holds(d, lat)),
            `${outfit} ${String(turn)} ${side}`,
          ).toBe(true)
        }
      }
  })

  it("drapes the coat tail down from a raised thigh instead of wrapping past the knee", () => {
    for (const turn of [90, 270]) {
      const { pieces, marks } = figureOf(posed("kick", turn, "coat"))
      const coat = pieces.flatMap((piece) => piece.strokes).find((stroke) => stroke.name === "Right coat tail")!
      const [hip, knee] = [marks.rightHip!, marks.rightKnee!]
      const thigh = Math.hypot(knee[0] - hip[0], knee[1] - hip[1])
      const along = ([x, y]: Flat) => ((x - hip[0]) * (knee[0] - hip[0]) + (y - hip[1]) * (knee[1] - hip[1])) / thigh
      expect(Math.max(...ring(coat.d).map(along)), String(turn)).toBeLessThan(thigh + 0.3)
      expect(Math.max(...ring(coat.d).map(([, y]) => y)) - hip[1], String(turn)).toBeGreaterThan(0.9)
    }
  })

  it("hangs the skirt hem below the waist and above the knees in every pose", { timeout: 60_000 }, () => {
    for (const name of poseNames)
      for (const turn of turns) {
        const { pieces, marks } = figureOf(posed(name, turn))
        const skirt = pieces.flatMap((piece) => piece.strokes).find((stroke) => stroke.name === "Skirt")!
        const low = Math.max(...ring(skirt.d).map(([, y]) => y))
        expect(low, `${name} ${turn} waist`).toBeGreaterThan(marks.spine![1])
        const knee =
          name === "sit"
            ? Math.max(marks.leftAnkle![1], marks.rightAnkle![1])
            : Math.max(marks.leftKnee![1], marks.rightKnee![1])
        expect(low, `${name} ${turn} knee`).toBeLessThan(knee)
      }
  })

  it("drapes a sitting skirt over the thighs to the knee line", () => {
    for (const turn of [-45, 0, 45, 90]) {
      const { pieces, marks } = figureOf(posed("sit", turn))
      const skirt = pieces.flatMap((piece) => piece.strokes).find((stroke) => stroke.name === "Skirt")!
      for (const side of turn === 90 ? ["left"] : ["left", "right"]) {
        const [hip, knee] = [marks[`${side}Hip`]!, marks[`${side}Knee`]!]
        const [dx, dy] = [knee[0] - hip[0], knee[1] - hip[1]]
        const along = ([x, y]: Flat) => ((x - hip[0]) * dx + (y - hip[1]) * dy) / (dx * dx + dy * dy)
        expect(Math.max(...ring(skirt.d).map(along)), `${side} at ${String(turn)}`).toBeGreaterThan(0.9)
      }
    }
  })

  it("keeps a running leg kicked back inside its trouser leg", () => {
    for (const turn of [-45, 0, 35]) {
      const { pieces } = figureOf(posed("run", turn, "casual"))
      const shin = pieces.flatMap(({ strokes }) => strokes).find(({ name }) => name === "Right shin")!
      const seat = pieces.flatMap(({ strokes }) => strokes).find(({ name }) => name === "Hips")!
      const bare = shin.d.length > 0 ? area(combinePaths("subtract", [shin.d, seat.d])) : 0
      expect(bare, String(turn)).toBeLessThan(0.01)
    }
  })

  it("dresses a school uniform with long sleeves, a pleated skirt, socks and a collar", () => {
    const names = drawCharacter(posed("stand", 0, "school"), box).map((s) => s.name)
    for (const part of ["Left sleeve", "Right sleeve", "Skirt", "Pleat", "Sock", "Cuff", "Collar"])
      expect(
        names.some((name) => name.includes(part)),
        part,
      ).toBe(true)
  })

  it("dresses casual clothes with short sleeves over bare forearms, trousers and knee folds", () => {
    const { pieces } = figureOf(posed("stand", 0, "casual"))
    const strokes = pieces.flatMap((piece) => piece.strokes)
    for (const part of ["Left sleeve", "Knee fold", "Neckline"])
      expect(
        strokes.some((stroke) => stroke.name.includes(part)),
        part,
      ).toBe(true)
    const span = (name: string) => {
      const ys = ring(strokes.find((stroke) => stroke.name === name)!.d).map(([, y]) => y)
      return Math.max(...ys) - Math.min(...ys)
    }
    expect(span("Left sleeve")).toBeLessThan(span("Left forearm") * 0.5)
    expect(strokes.find((stroke) => stroke.name === "Hips")!.fill).toBe("tone")
  })

  it("shades each volume on the side away from the light and stays flat without one", () => {
    for (const [light, sign] of [
      [20, -1],
      [160, 1],
    ] as const) {
      const strokes = drawCharacter({ ...posed("stand", 0), light }, box)
      const pairs = [
        ["Chest", "Top shadow"],
        ["Left sleeve", "Left sleeve shadow"],
        ["Skirt", "Skirt shadow"],
      ] as const
      for (const [volume, shadow] of pairs) {
        const own = strokes.find((stroke) => stroke.name === volume)!
        const cast = strokes.find((stroke) => stroke.name === shadow)
        expect(cast, `${light} ${shadow}`).toBeDefined()
        expect(leaning(cast!.d, own.d), `${light} ${shadow}`).toBe(sign)
      }
      expect(strokes.some((s) => s.name === "Chin shadow" && s.fill === "shade")).toBe(true)
    }
    const { light: _light, ...unlit } = posed("stand", 0)
    const flat = drawCharacter(unlit, box)
    expect(
      flat.filter((s) => /^(Top|Left|Right|Seat|Skirt|Chin) .*(shadow|shade)$|^Skirt shade$/.test(s.name)),
    ).toEqual([])
  })

  it("places every layer on whole units inside the panel", () => {
    const [w, h] = [400, 900]
    const layers = characterLayers(drawCharacter(posed("stand", 0), { w, h }), w, h)
    expect(layers.length).toBeGreaterThan(0)
    for (const node of layers) {
      const props = node.props as {
        geometry?: { d?: string }
        box?: { x: number; y: number; w: number; h: number }
      }
      const drawn = props.box!
      expect([drawn.x, drawn.y, drawn.w, drawn.h].every(Number.isInteger), node.name).toBe(true)
      expect(drawn.x >= 0 && drawn.y >= 0 && drawn.x + drawn.w <= w && drawn.y + drawn.h <= h, node.name).toBe(true)
      expect(props.geometry?.d?.length ?? 0, node.name).toBeLessThanOrEqual(pathLimit)
    }
  })
})
