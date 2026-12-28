import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import sharp from "sharp"
import { afterAll, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import { ServerPictures } from "./server-pictures.js"

const emoji = fileURLToPath(new URL("../../../../tests/fixtures/fonts/NotoColorEmoji-sample.ttf", import.meta.url))
const fonts = new FontSource({ read: async () => undefined, write: async () => {} }, async (url) => {
  const asked = String(url)
  if (asked.endsWith("notocoloremoji/NotoColorEmoji-Regular.ttf"))
    return new Response(new Uint8Array(readFileSync(emoji)))
  if (asked.endsWith("notocoloremoji/METADATA.pb"))
    return new Response(
      [
        'name: "Noto Color Emoji"',
        'license: "OFL"',
        "fonts {",
        'style: "normal"',
        "weight: 400",
        'filename: "NotoColorEmoji-Regular.ttf"',
        "}",
      ].join("\n"),
    )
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
  const [first, second] = await darkIn((await film(fold, slides, [0, 3])).sheets[0]!.data, 2)
  expect(first).toBeGreaterThan(0)
  expect(second! - first!).toBeGreaterThan(first!)
})

it("cuts a shot of another format to its own frame, as the editor does", async () => {
  const { slides, moved } = filmOf([{ beats: 4, children: [rect("Waits", at(600, 1300, 700, 500))] }])
  const tall = doom.inShape(moved({}), "tall")
  const { bands: _, ...uncut } = tall
  const [seen, past] = await Promise.all(
    [tall, uncut].map(async (fold) => darkIn((await film(fold, slides, [1])).sheets[0]!.data, 1)),
  )
  expect(seen).toEqual([0])
  expect(past![0]).toBeGreaterThan(0)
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
    { carried: 1, holds: undefined },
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
    [line!]: [{ at: 0, for: 3.5, feel: "even", from: { opacity: 0 } }, leaves],
  })
  const { shots, calm, rests, ending } = (await film(fold, slides)).film
  const [shot] = shots
  expect(shot!.idle).toEqual([2])
  expect(shot!.short).toEqual([{ layer: line, seconds: 0.375, needs: expect.closeTo(1.4) }])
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

it("plays the join it was given, and calls it no cut", async () => {
  const wide = (name: string, x: number) => rect(name, at(x, 300, 400, 400))
  const { slides, moved } = filmOf([
    { beats: 4, children: [wide("Left", 100)] },
    { beats: 4, children: [wide("Right", 1400)] },
  ])
  const fold = moved({})
  const nodes = new Map(fold.nodes)
  const second = nodes.get(slides[1]!)!
  nodes.set(second.id, { ...second, timing: { beats: 4, join: { how: "push", side: "left", for: 2 } } } as doom.Node)
  const { sheets, film: told } = await film({ ...fold, nodes }, [slides[1]!], [0, 3])
  const [joining, there] = await darkIn(sheets[0]!.data, 2)
  expect(joining).not.toBe(there)
  expect(told.shots).toMatchObject([{ id: slides[1], join: "push", carried: 0 }])
  expect(told.shots[0]).not.toHaveProperty("holds")
})

it("rests on across a cut only when the picture stays, and lets typing count as something happening", async () => {
  const card = () => rect("Card", at(300, 300, 500, 400))
  const same = filmOf([
    { beats: 4, children: [card()] },
    { beats: 4, children: [card()] },
  ])
  const other = filmOf([
    { beats: 4, children: [card()] },
    { beats: 4, children: [rect("Card", at(900, 100, 500, 400))] },
  ])
  const restsIn = async (each: typeof same) =>
    (await film(each.moved({}), each.slides)).film.rests.map(({ seconds }) => seconds)
  expect(await restsIn(same)).toEqual([4])
  expect(await restsIn(other)).toEqual([2, 2])
  const { slides, layers, moved } = filmOf([{ beats: 8, children: [words("a", at(300, 300, 400, 100))] }])
  const typing = moved({ [layers[0]![0]!]: [{ at: 0, for: 8, by: "letter", from: { typed: 0 } }] })
  const { rests, ending } = (await film(typing, slides)).film
  expect([rests, ending]).toEqual([[], 0])
})

const said = "Plan the whole week for everyone"
const line = (text: string, y = 200) => words(text, at(200, y, 1500, 200))
const problemsIn = async (each: ReturnType<typeof filmOf>, moves: Parameters<ReturnType<typeof filmOf>["moved"]>[0]) =>
  (await film(each.moved(moves), each.slides)).film.shots

it("counts words as read while a piece of them moves, and on through a join", async () => {
  const one = filmOf([{ beats: 8, children: [line(said)] }])
  const wave = { at: 5, for: 1, by: "letter", every: 0.05, from: { y: 20 } }
  expect((await problemsIn(one, { [one.layers[0]![0]!]: [wave] }))[0]!.short).toEqual([])
  const brief = filmOf([1, 2].map(() => ({ beats: 2, children: [line(said)] })))
  expect((await problemsIn(brief, {})).map(({ short }) => short)).toEqual([[], []])
})

it("calls it no jump when the words had left, changed, or stand in their place already", async () => {
  const jumps = async (move: object | undefined, second: readonly doom.TreeNode[]) => {
    const each = filmOf([
      { beats: 4, children: [line("Total")] },
      { beats: 4, children: [...second] },
    ])
    return (await problemsIn(each, move === undefined ? {} : { [each.layers[0]![0]!]: [move] }))[1]!.jumps.length
  }
  expect(await jumps(undefined, [line("Total", 260)])).toBe(1)
  expect(await jumps({ at: 1, to: { typed: 0 } }, [line("Total", 260)])).toBe(0)
  expect(await jumps({ at: 1, to: { text: "Sum" } }, [line("Total", 260)])).toBe(0)
  expect(await jumps(undefined, [line("Total"), line("Total", 260)])).toBe(0)
})

it("takes a press as answered by what begins just before it, by a cut of the camera, or by the button itself", async () => {
  const idle = async (press: object, answer: object) => {
    const [button, card] = [rect("Button", at(200, 800, 300, 90)), rect("Card", at(900, 200, 600, 400))]
    const each = filmOf([{ beats: 8, children: [button, card] }])
    const [first, second] = each.layers[0]!
    return (await problemsIn(each, { [first!]: [{ press: true, ...press }], [second!]: [answer] }))[0]!.idle
  }
  const slight = { at: 2, for: 0.5, to: { scale: 0.9 } }
  const later = { at: 6, to: { x: 40 } }
  expect(await idle(slight, later)).toEqual([2.5])
  expect(await idle(slight, { at: 2.2, to: { x: 40 } })).toEqual([])
  expect(await idle({ ...slight, to: { fill: { var: "accent1" } } }, later)).toEqual([])
  expect(
    await idle(
      {
        at: 2,
        steps: [
          { at: 1, x: 5 },
          { at: 3.5, x: 0 },
        ],
      },
      later,
    ),
  ).toEqual([])
})

it("measures a long film as moving as it is, and pictures every shot of it", async () => {
  const count = 24
  const long = filmOf(
    Array.from({ length: count }, (_, each) => ({ beats: 8, children: [rect("Card", at(each, 300, 500, 400))] })),
  )
  const half = [{ at: 0, for: 4, feel: "even", to: { x: 900 } }]
  const made = await film(long.moved(Object.fromEntries(long.layers.map(([id]) => [id!, half]))), long.slides)
  expect(made.film.calm.still).toBeCloseTo(0.5, 1)
  expect(made.sheets.flatMap(({ shots }) => shots)).toEqual(long.slides)
  expect(made.sheets).toHaveLength(3)
})

it("says when pictures are missing, and draws the rest", async () => {
  const fills = [{ kind: "image", asset: "a".repeat(64), fit: "fill" }] as const
  const photo = { ...rect("Photo", at(300, 300, 500, 400)) }
  photo.props = { ...photo.props, fills }
  const { slides, moved } = filmOf([{ beats: 4, children: [photo] }])
  const { notes, sheets } = await film(moved({}), slides)
  expect(notes).toEqual([expect.stringContaining("1 picture of the film")])
  expect(sheets).toHaveLength(1)
})

it("draws an emoji in its own colours, and fades it as one thing", async () => {
  const { slides, layers, moved } = filmOf([{ beats: 4, children: [words("\u{2705}", at(900, 480, 200, 120))] }])
  const fold = moved({ [layers[0]![0]!]: [{ at: 1, for: 1, to: { opacity: 0.5 } }] })
  const { sheets, film: told } = await film(fold, slides, [0, 3])
  expect(told!.shots[0]).toMatchObject({ lost: [] })
  const { data, info } = await sharp(Buffer.from(sheets[0]!.data, "base64")).raw().toBuffer({ resolveWithObject: true })
  const greens = [0, 1].map((half) => {
    const found: number[] = []
    for (let y = 60; y < info.height; y += 1)
      for (let x = (half * info.width) / 2; x < ((half + 1) * info.width) / 2; x += 1) {
        const [red, green, blue] = data.subarray((y * info.width + x) * info.channels)
        if (green! - Math.max(red!, blue!) > 15) found.push(red!)
      }
    return found
  })
  expect(greens[0]!.length).toBeGreaterThan(100)
  expect(greens[1]!.length).toBeGreaterThan(100)
  const middle = (all: readonly number[]) => all.toSorted((one, other) => one - other)[all.length >> 1]!
  expect(middle(greens[1]!)).toBeGreaterThan(middle(greens[0]!) + 60)
})

it("draws the ground of a shot as it turns, and takes the turn as the answer to a press", async () => {
  const { slides, layers, moved } = filmOf([{ beats: 8, children: [rect("Button", at(200, 40, 100, 20))] }])
  const button = layers[0]![0]!
  const fold = moved({ [button]: [{ at: 1, for: 0.5, to: { scale: 0.9 }, press: true }] })
  const nodes = new Map(fold.nodes)
  const [light, night] = [{ var: "background" }, { var: "text" }]
  const turn = { after: { layer: button, move: 1 }, for: 1, colors: [night], side: "left" }
  const ground = { look: "flow", colors: [light], turns: [turn] }
  nodes.set(slides[0]!, { ...nodes.get(slides[0]!)!, timing: { beats: 8, ground } } as doom.Node)
  const { sheets, film: told } = await film({ ...fold, nodes }, slides, [0, 6])
  const [before, after] = await darkIn(sheets[0]!.data, 2)
  expect(after! / Math.max(before!, 1)).toBeGreaterThan(20)
  expect(told.shots[0]).toMatchObject({ idle: [], faults: [] })
})

it("sees an empty picture and a bare cut on a ground of dots as on a plain one", async () => {
  const { slides, moved } = filmOf([
    { beats: 4, children: [] },
    { beats: 4, children: [rect("Left", at(100, 300, 300, 300))] },
    { beats: 4, children: [rect("Right", at(1500, 300, 300, 300))] },
  ])
  const fold = moved({})
  const nodes = new Map(fold.nodes)
  const ground = { look: "dots", colors: [{ var: "background" }, { var: "accent1" }] }
  for (const id of slides) nodes.set(id, { ...nodes.get(id)!, timing: { beats: 4, ground } } as doom.Node)
  const { shots } = (await film({ ...fold, nodes }, slides)).film
  expect(shots[0]!.empty).toEqual([0, 4])
  expect(shots.slice(1).map(({ holds }) => holds)).toEqual([false, false])
})

const card = (
  fold: doom.Doom,
  key: string,
  shots: readonly doom.NodeId[],
  asset: () => Promise<Uint8Array | undefined> = async () => undefined,
) => pictures.card({ key, fold, shots, sources: { fonts, asset } })

it("draws a film's card at the calm moment of the shots it may show, plain, once for each key", async () => {
  const { slides, layers, moved } = filmOf([
    { beats: 4, children: [rect("Small", at(900, 500, 60, 60))] },
    { beats: 8, children: [words("Your week, done", at(200, 300, 1500, 300))] },
  ])
  const fold = moved({ [layers[1]![0]!]: [{ at: 4, for: 1, from: { opacity: 0 } }] })
  const [first, again] = await Promise.all([card(fold, "calm", slides), card(fold, "calm", slides)])
  expect(again).toBe(first)
  const darkOf = async (made: Uint8Array | "busy" | undefined) => {
    const { data, info } = await sharp(made as Uint8Array)
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true })
    expect([info.width, info.height]).toEqual([1280, 720])
    return (x: number, y: number, w: number, h: number) => {
      let found = 0
      for (let down = y; down < y + h; down += 1)
        for (let over = x; over < x + w; over += 1) if (data[down * info.width + over]! < 60) found += 1
      return found
    }
  }
  const dark = await darkOf(first)
  expect(dark(133, 200, 1000, 200)).toBeGreaterThan(500)
  expect(dark(0, 0, 1280, 60)).toBe(0)
  const small = await darkOf(await card(fold, "small", slides.slice(0, 1)))
  expect(small(600, 333, 40, 40)).toBeGreaterThan(1000)
  expect(small(133, 200, 400, 200)).toBe(0)
})

it("gives no card while a picture is missing, and doesn't draw it again at once", async () => {
  const fills = [{ kind: "image", asset: "a".repeat(64), fit: "fill" }] as const
  const image = { ...rect("Shot", at(200, 200, 900, 600)) }
  image.props = { ...image.props, fills }
  const { slides, moved } = filmOf([{ beats: 4, children: [image, words("Your week", at(200, 40, 900, 120))] }])
  const fold = moved({})
  let asked = 0
  const asset = async () => {
    asked += 1
    return undefined
  }
  expect(pictures.cardFailed("missing")).toBe(false)
  expect(await card(fold, "missing", slides, asset)).toBeUndefined()
  expect(pictures.cardFailed("missing")).toBe(true)
  const once = asked
  expect(await card(fold, "missing", slides, asset)).toBeUndefined()
  expect(asked).toBe(once)
})
