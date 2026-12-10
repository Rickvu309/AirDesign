import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "../../../tree/index.js"
import { figureProblems, paintFigure, readScene } from "../../../families/figures/index.js"
import { viseScene, viseSubtitle, viseTitle } from "./sample.js"
import { frameScene, trayScene } from "./testing/scenes.js"
import { lattice, logPile, pairs, scales, woven } from "./testing/loose.js"
import { column } from "./testing/worst.js"
import { machines } from "./testing/machines.js"
import { faulty, refused, restingFrames, stand } from "./testing/faulty.js"
import { elevator, hungRows, meshed, spaced, tagged } from "./testing/hanging.js"
import { pumpScene, pumpSubtitle, pumpTitle } from "./testing/pump.js"
import { machineScene } from "./testing/rounds.js"

type Raw = Readonly<Record<string, unknown>>
type Scene = { readonly parts: readonly Raw[] } & Raw

const room = {
  w: 900,
  h: 500,
  pad: 6,
  shade: [
    "{opacity.figure.shade.0}",
    "{opacity.figure.shade.1}",
    "{opacity.figure.shade.2}",
    "{opacity.figure.shade.3}",
  ],
  litBody: 0.85,
  litShade: [0.55, 0.64, 0.72, 0.79],
  marks: { tail: 0.2, dot: 0.18 },
} as const
const sized = { tail: 0.2, dot: 0.18 }

const plate = (at: number) => ({
  name: `Plate ${String(at)}`,
  kind: "box",
  tone: at === 7 ? "lit" : "structure",
  group: "g",
  at: [at * 6 - 90, (at % 2) * 8 - 20, at * 0.6],
  size: [40, 40, 0.5],
})
const { title: _title, subtitle: _subtitle, ...pump } = pumpScene

const honest: Readonly<Record<string, Scene>> = {
  ...machines,
  elevator,
  tagged,
  meshed,
  geared: meshed,
  spaced,
  pump,
  machine: machineScene,
  stand,
  vise: viseScene,
  frame: frameScene,
  thinPlates: { groups: [{ name: "g", apart: [0, 0, 10] }], parts: Array.from({ length: 30 }, (_, at) => plate(at)) },
  restingFrames,
  boardUnderPosts: {
    parts: [
      { name: "Board", kind: "box", tone: "base", at: [-100, -60, 0], size: [200, 120, 8] },
      ...Array.from({ length: 9 }, (_, at) => ({
        name: `Post ${String(at + 1)}`,
        kind: "cylinder",
        tone: at === 0 ? "lit" : "structure",
        at: [at * 20 - 80, 0, 8],
        radius: 3,
        height: 10,
      })),
    ],
  },
}

const titles: Readonly<Record<string, string>> = {
  elevator: "A counterweight on the rope over the sheave balances the car, so the motor lifts less",
  meshed: "A small pinion handles the input, and its teeth turn the wheel three times slower",
  tagged: "A counterweight on the rope over the sheave balances the car, so the motor lifts less",
  geared: "The key: the pinion gears the wheel down, el piñón mueve la rueda",
  spaced: "The disc turns with the hub",
  pump: `${pumpTitle} ${pumpSubtitle}`,
  vise: `${viseTitle} ${viseSubtitle}`,
  stage: "Each turn of the knob drives the screw, which moves the carriage along the rails",
  pillowBlock: "The housing carries the shaft, and the pulley turns on it",
  bracket: "The roller turns on its pin, held by the collar against the plate",
  motorPump: "The motor shaft turns the pump shaft through the coupling",
  leverPump: "The handle lifts the piston rod, and water leaves by the spout",
  cabinet: "Each drawer slides out between the sides",
  lock: "The key lifts the bar out of the plug",
  thermostat: "The dial sets the needle on the scale, and the lamp lights when it is warm",
  robotArm: "The shoulder pin lets the upper arm lift the forearm and gripper",
  dialGauge: "The plunger lifts the hand on the dial as the contact point rides the workpiece",
}

const found = (raw: unknown, title = "") =>
  figureProblems(readScene(raw), sized, { work: 0 }, title).filter(({ code }) => code !== "figure-stand")

function refusal(raw: unknown) {
  try {
    paintFigure(readScene(raw), room)
    return undefined
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
}

const quotedIn = (words: string) => [...words.matchAll(/"([^"]+)"/g)].map(([, name]) => name!)

function followed(scene: Scene, says: string): Scene {
  const move =
    /Move (.+?) (up|down|along [+-][xyz]) by ([\d.]+) \((?:add|subtract) [\d.]+ (?:to|from) the ([xyz]) of/.exec(says)
  if (move !== null) {
    const [, who, way, by, axis] = move
    const tail = says.slice(move.index)
    const riders = /with the details? (.+?) on (?:it|them)/.exec(tail)
    const names = new Set([...quotedIn(who!), ...(riders === null ? [] : quotedIn(riders[1]!))])
    const sign = way === "down" || way!.includes("-") ? -1 : 1
    const at = "xyz".indexOf(axis!)
    return {
      ...scene,
      parts: scene.parts.map((part) => {
        if (!names.has(String(part.name))) return part
        const place = [...(part.at as number[])]
        place[at] = place[at]! + sign * Number(by)
        return { ...part, at: place }
      }),
    }
  }
  const [detail] = quotedIn(says)
  const patch = (change: Raw) => ({
    ...scene,
    parts: scene.parts.map((part) => (part.name === detail ? { ...part, ...change } : part)),
  })
  const number = (rule: RegExp) => Number(rule.exec(says)![1])
  const host = scene.parts.find(({ name }) => name === detail)!
  if (says.includes("Set the z of its at to"))
    return patch({ at: [...(host.at as number[]).slice(0, 2), number(/Set the z of its at to ([\d.-]+)/)] })
  if (says.includes("Set its mark to")) return patch({ mark: number(/Set its mark to ([\d.-]+)/) })
  if (says.includes("Shorten its length to")) return patch({ length: number(/Shorten its length to ([\d.]+)/) })
  if (says.includes("Make its radius at most")) return patch({ radius: number(/Make its radius at most ([\d.]+)/) })
  if (says.includes("Make its length at most")) return patch({ length: number(/Make its length at most ([\d.]+)/) })
  const grid = /Use at most (\d+) columns and (\d+) rows/.exec(says)
  if (grid !== null) return patch({ columns: Number(grid[1]), rows: Number(grid[2]) })
  throw new Error(`no fix line to follow in: ${says}`)
}

describe("figure checks", () => {
  for (const [name, scene] of Object.entries(honest))
    it(`finds nothing on the honest ${name}, assembled, half apart and apart`, { timeout: 60_000 }, () => {
      for (const apart of [0, 0.5, 1]) {
        const posed = { ...scene, pose: { apart } }
        expect(found(posed, titles[name]), `apart ${String(apart)}`).toEqual([])
        for (const azimuth of [-150, -30, 90])
          for (const elevation of [15, 60])
            expect(
              refusal({ ...posed, camera: { azimuth, elevation } }),
              `${String(azimuth)} ${String(elevation)}`,
            ).toBe(undefined)
      }
    })

  for (const { name, finds, scene, title } of faulty)
    it(`finds exactly ${finds.join(", ")} on ${name}, and draws it`, () => {
      expect(refusal(scene)).toBe(undefined)
      const said = found(scene, title)
      expect(said.map(({ code }) => code).toSorted(), JSON.stringify(said, null, 1)).toEqual([...finds].toSorted())
      expect(said.every(({ says }) => !/[—·]/.test(says))).toBe(true)
    })

  for (const { name, finds, scene, title } of faulty.filter(
    ({ finds }) => !finds.includes("figure-slabs") && !finds.includes("figure-title-part"),
  ))
    it(`is clean after following the fix line once on ${name}`, () => {
      const [first] = found(scene, title)
      const fixed = name === "scale on a rod" ? machines.dialGauge : followed(scene as Scene, first!.says)
      expect(found(fixed, title), `${finds.join(", ")}: ${first!.says}`).toEqual([])
      expect(refusal(fixed)).toBe(undefined)
    })

  for (const { name, says, scene } of refused)
    it(`refuses ${name} with the move that clears it, and draws after the move`, () => {
      const words = refusal(scene)
      expect(words).toContain(says)
      expect(refusal(followed(scene as Scene, words!))).toBe(undefined)
    })
})

describe("figure checks, every pair of solids and the bound", () => {
  it("reads a title of one 200,000-letter word without splitting it 200,000 ways", () => {
    expect(found(viseScene, "a".repeat(200_000))).toEqual([])
  })

  for (const { name, scene } of pairs)
    it(`lowers ${name} onto it by the exact gap`, () => {
      const said = found(scene).filter(({ code }) => code !== "figure-slabs")
      const gap = Number(/ ([\d.]+) above /.exec(name)![1])
      expect(said.map(({ code }) => code)).toEqual([gap < 2.4 ? "figure-hairline-gap" : "figure-unsupported"])
      const fixed = followed(scene as Scene, said[0]!.says)
      expect(found(fixed).filter(({ code }) => code !== "figure-slabs")).toEqual([])
      expect(refusal(fixed)).toBe(undefined)
    })

  it("draws 16 woven triples, whose rings take all 48 splits, and refuses a 17th naming its bars", () => {
    expect(refusal(woven(16))).toBe(undefined)
    expect(refusal(woven(17))).toContain(`"Bar 17a", "Bar 17b" and "Bar 17c" each cover the next in a ring`)
  })

  for (const [name, scene] of Object.entries({
    "200 floating logs": logPile(200),
    "200 stacked discs": column(200),
    "200 crossed strips, each sunk in 100 others when put together": lattice(100),
    "2,400 ticks": scales(200),
    "the 157-part tray": trayScene,
    "the 49-part vise": viseScene,
    "49 cars, each hung from a rope that holds on to nothing": hungRows(49),
  }))
    it(`checks ${name} in fewer than 100,000 counted steps`, () => {
      const tally = { work: 0 }
      figureProblems(readScene(scene), sized, tally, "The rope lifts the car, the pin turns the wheel")
      expect(tally.work).toBeLessThan(100_000)
    })
})
