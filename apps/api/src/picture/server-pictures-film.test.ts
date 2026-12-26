import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import sharp from "sharp"
import { afterAll, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import { ServerPictures } from "./server-pictures.js"

const fonts = new FontSource(undefined, async () => {
  throw new Error("no network in this test")
})
const pictures = new ServerPictures()

afterAll(async () => {
  await pictures.close()
})

const at = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const dark = [{ kind: "solid", color: { var: "text" } }] as const
const rect = (name: string, box: ReturnType<typeof at>): doom.TreeNode => ({
  type: "shape",
  name,
  props: { box, geometry: { kind: "rect" }, fills: dark },
})
const words = (text: string, box: ReturnType<typeof at>): doom.TreeNode => ({
  type: "shape",
  props: { box, text: { ...doom.textFromMarkdown(text, "heading"), spans: [{ end: text.length, size: 80 }] } },
})

function filmOf(shots: readonly { beats: number; children: doom.TreeNode[] }[]) {
  const made = doom.doomFromTree({
    theme: { ...testTheme, fonts: { heading: "Geist", body: "Geist" } },
    size: { w: 1920, h: 1080, product: "motion" },
    slides: shots.map(({ beats, children }) => ({ props: { timing: { beats } }, children })),
  })
  const layers = made.slides.map((slide) => doom.descendantsOf(made.doom, slide).map(({ id }) => id))
  const moved = (motions: Readonly<Record<string, readonly object[]>>) => {
    const nodes = new Map(made.doom.nodes)
    for (const [id, moves] of Object.entries(motions)) {
      const node = nodes.get(id as doom.NodeId)!
      const motion = { moves: moves.map((move, index) => ({ id: index + 1, ...move })) }
      nodes.set(node.id, { ...node, motion } as doom.Node)
    }
    return { ...made.doom, nodes }
  }
  return { slides: made.slides, layers, moved }
}

let asked = 0
const film = async (fold: doom.Doom, shots: readonly doom.NodeId[], beats?: readonly number[]) => {
  const made = await pictures.film({
    account: "one@example.com",
    key: String((asked += 1)),
    fold,
    shots,
    ...(beats === undefined ? {} : { beats }),
    bytes: 600_000,
    sources: { fonts, asset: async () => undefined },
  })
  if ("failure" in made) throw new Error(JSON.stringify(made))
  return made
}

async function darkIn(data: string, columns: number) {
  const { data: grey, info } = await sharp(Buffer.from(data, "base64"))
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const wide = Math.floor(info.width / columns)
  return Array.from({ length: columns }, (_, column) => {
    let sum = 0
    for (let y = 60; y < info.height; y += 1)
      for (let x = column * wide; x < (column + 1) * wide; x += 1) if (grey[y * info.width + x]! < 60) sum += x
    return sum
  })
}

it("draws a shot at the beats asked for, with every layer where it is then", async () => {
  const { slides, layers, moved } = filmOf([{ beats: 4, children: [rect("Card", at(0, 400, 200, 200))] }])
  const fold = moved({ [layers[0]![0]!]: [{ at: 1, for: 1, to: { x: 1600, opacity: 1 } }] })
  const [first, second] = await darkIn((await film(fold, slides, [0, 3])).data, 2)
  expect(first).toBeGreaterThan(0)
  expect(second! - first!).toBeGreaterThan(first!)
})

it("tells what a join carries, what jumps through it, and what plain cuts leave behind", async () => {
  const card = rect("Card", at(300, 300, 500, 400))
  const { slides, moved, layers } = filmOf([
    { beats: 4, children: [card, words("Your week", at(200, 100, 900, 160))] },
    { beats: 4, children: [rect("Plan", at(100, 500, 1500, 500)), words("Your week", at(260, 100, 900, 160))] },
    { beats: 4, children: [rect("End", at(1300, 40, 300, 100))] },
  ])
  const [[from], [to]] = layers as [doom.NodeId[], doom.NodeId[]]
  const { shots } = (await film(moved({ [to!]: [{ at: 0, from: { as: from! } }] }), slides)).film
  expect(shots.map(({ carried, holds }) => ({ carried, holds }))).toEqual([
    { carried: undefined, holds: undefined },
    { carried: 1, holds: true },
    { carried: 0, holds: false },
  ])
  expect(shots[1]!.jumps).toEqual([{ from: layers[0]![1], to: layers[1]![1], by: expect.closeTo(60 / 1920, 3) }])
})

it("tells of a press without an effect, words nobody can read, a move nobody sees and an empty picture", async () => {
  const { slides, layers, moved } = filmOf([
    {
      beats: 8,
      children: [
        rect("Button", at(700, 800, 400, 120)),
        rect("Pointer", at(1500, 900, 40, 40)),
        words("Plan the whole week for everyone", at(200, 200, 1500, 200)),
      ],
    },
  ])
  const [button, pointer, line] = layers[0]!
  const leaves = { at: 4, for: 0.5, to: { opacity: 0 } }
  const fold = moved({
    [button!]: [leaves, { at: 9, to: { x: 40 } }],
    [pointer!]: [{ at: 1, for: 1, to: { on: button }, press: true }, leaves],
    [line!]: [{ at: 0, for: 3.5, from: { opacity: 0 } }, leaves],
  })
  const { shots, calm, rests, ending } = (await film(fold, slides)).film
  const [shot] = shots
  expect(shot!.idle).toEqual([2])
  expect(shot!.short).toEqual([{ layer: line, seconds: 0.25, needs: expect.closeTo(1.4) }])
  expect(shot!.faults).toEqual([{ why: "late", layer: button, move: 2 }])
  expect(shot!.empty![0]).toBeCloseTo(4.5, 0)
  expect(shot!.empty![1]).toBeGreaterThan(7)
  expect(shot!.plays.find(({ press }) => press)).toEqual({ layer: pointer, start: 1, end: 2, press: true })
  expect(shot!.tallest).toBeCloseTo(80 / 1080, 2)
  expect(rests.at(-1)!.seconds).toBe(ending)
  expect(ending).toBeCloseTo(1.75, 0)
  expect(calm.still).toBeGreaterThan(0.4)
  expect(calm.still + calm.small + calm.big).toBeCloseTo(1)
})
