import sharp from "sharp"
import { expect, test } from "vitest"

import { photoWork } from "../photo-work.ts"
import type { PhotoAsk } from "../photo-wire.ts"
import { type Street, streetHigh, streetSeen, streetWide } from "../testing/street.ts"

type Ask = Omit<Extract<PhotoAsk, { op: "place" }>, "op" | "image">
type Numbers = readonly number[]

const statue = { wide: 0.8, tall: 1.8, deep: 0.6, table: false }
const bottle = { wide: 0.05, tall: 0.14, deep: 0.05, table: true }
const plain = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 150, g: 145, b: 140 } } })
    .png()
    .toBuffer()
const image = await plain(streetWide, streetHigh)
const large = await plain(streetWide * 2, streetHigh * 2)
const neverAsked = async () => Promise.reject(new Error("only the place is read"))

type Placed = Extract<Awaited<ReturnType<typeof photoWork>>, { placed: unknown }>["placed"]
const known = new Map<string, Promise<Placed>>()

function placed(ask: Partial<Ask> = {}, street: Street = {}, photo = image): Promise<Placed> {
  const key = JSON.stringify([ask, street, photo.length])
  const own = known.get(key) ?? read(ask, street, photo)
  known.set(key, own)
  return own
}

async function read(ask: Partial<Ask>, street: Street, photo: Buffer): Promise<Placed> {
  const { runs } = streetSeen(street)
  const whole = { thing: statue, size: "true", move: "still", ratio: 16 / 9, ...ask } as const
  const done = await photoWork(
    { op: "place", image: photo, ...whole },
    { matte: neverAsked, fill: neverAsked, words: neverAsked, read: runs },
  )
  if (!("placed" in done)) throw new Error(JSON.stringify(done))
  return done.placed
}

async function stands(...asked: Parameters<typeof placed>) {
  const found = await placed(...asked)
  if (!found.works) throw new Error(found.why)
  const numbers = (name: string): Numbers => String(found.props[name]).split(" ").map(Number)
  const views = Object.keys(found.props).filter((name) => name.startsWith("view"))
  return { ...found, numbers, views }
}

function inView(view: Numbers, [x, y, z]: Numbers, ratio: number): readonly [number, number] {
  const [, eyeX, eyeY, eyeZ, toX, toY, toZ, mm] = view as [number, ...number[]]
  const [aheadX, aheadY, aheadZ] = [toX! - eyeX!, toY! - eyeY!, toZ! - eyeZ!]
  const [flat, long] = [Math.hypot(aheadX, aheadZ), Math.hypot(aheadX, aheadY, aheadZ)]
  const [wayX, wayY, wayZ] = [x! - eyeX!, y! - eyeY!, z! - eyeZ!]
  const deep = (wayX * aheadX + wayY * aheadY + wayZ * aheadZ) / long
  const across = (wayZ * aheadX - wayX * aheadZ) / flat
  const above = (wayY * flat * flat - aheadY * (wayX * aheadX + wayZ * aheadZ)) / flat / long
  const half = (18 / mm!) * deep
  return [across / half, (above / half) * ratio]
}

test("a thing of real size stands on the street, whole in the picture and in the photo's own sun", async () => {
  const { numbers, props } = await stands()
  const [x, y, z] = numbers("spot")
  expect(y).toBeCloseTo(-1.5, 1)
  expect(Math.abs(x!)).toBeLessThan(5 - statue.wide / 2)
  expect(props.tall).toBe(statue.tall)
  const [foot, head] = [y!, y! + statue.tall].map((height) => inView(numbers("view1"), [x!, height, z!], 16 / 9))
  expect(foot![1]).toBeGreaterThan(-1)
  expect(head![1]).toBeLessThan(1)
  expect((head![1] - foot![1]) / 2).toBeGreaterThan(0.2)
  const [turned, high] = numbers("sun")
  expect(Math.abs(turned! - 141)).toBeLessThan(8)
  expect(Math.abs(high! - 37)).toBeLessThan(8)
  expect(props.sunlight).toBeGreaterThan(0.3)
})

async function metresOf(depth: Uint8Array) {
  const { data, info } = await sharp(depth).raw().toBuffer({ resolveWithObject: true })
  return (across: number, down: number) => {
    const at = (Math.floor(down * info.height) * info.width + Math.floor(across * info.width)) * info.channels
    return 0.3 * 1000 ** (1 - (data[at]! * 256 + data[at + 1]!) / 65_535)
  }
}

test("the depth picture holds the distance of the ground and of the sky", async () => {
  const metres = await metresOf((await stands()).depth)
  const { hit } = streetSeen()
  for (const [across, down] of [
    [0.5, 0.95],
    [0.3, 0.8],
    [0.05, 0.4],
  ] as const) {
    const far = hit(across, down).far
    expect(Math.abs(metres(across, down) / far - 1), `${String(across)} ${String(down)}`).toBeLessThan(0.08)
  }
  expect(metres(0.5, 0.05)).toBeGreaterThan(280)
})

test("a wall beside something as tall as a house stays where it is", async () => {
  const metres = await metresOf((await stands({ thing: bottle, size: "monument" })).depth)
  expect(Math.abs(metres(0.05, 0.56) / streetSeen().hit(0.05, 0.56).far - 1)).toBeLessThan(0.08)
})

test("a sun nobody can be sure of gives soft light and no hard shadow", async () => {
  const { props } = await stands({}, { sure: false })
  expect(props).toMatchObject({ light: "unsure", sunlight: 0, soft: 0.09 })
})

test("a small bottle is lost at its real size, and is offered as tall as a house", async () => {
  expect(await placed({ thing: bottle })).toEqual({ works: false, why: "too-small", instead: "monument" })
})

test("a small bottle stands there as tall as a house, whole in the picture", async () => {
  const { props, numbers } = await stands({ thing: bottle, size: "monument" })
  expect(props.tall).toBeGreaterThan(2.5)
  const [x, y, z] = numbers("spot")
  const head = inView(numbers("view1"), [x!, y! + Number(props.tall), z!], 16 / 9)
  expect(Math.max(...head.map(Math.abs))).toBeLessThan(1)
})

test.for([9 / 16, 1, 16 / 9])("a film of shape %s shows the whole thing", async (ratio) => {
  const { props, numbers } = await stands({ thing: bottle, size: "monument", ratio })
  const [x, y, z] = numbers("spot")
  for (const height of [y!, y! + Number(props.tall)])
    expect(Math.max(...inView(numbers("view1"), [x!, height, z!], ratio).map(Math.abs))).toBeLessThan(1)
})

test("the camera comes round and finds it: out of the picture first, whole at the end", async () => {
  const { views, numbers, props } = await stands({ thing: bottle, size: "monument", move: "found" }, {}, large)
  expect(views).toHaveLength(4)
  const [x, y, z] = numbers("spot")
  const middle = [x!, y! + Number(props.tall) / 2, z!]
  const half = (Number(props.tall) * bottle.wide) / bottle.tall / 2
  const edges = [-half, half].map((off) => inView(numbers("view1"), [x! + off, middle[1]!, z!], 16 / 9)[0])
  expect(Math.min(...edges.map(Math.abs))).toBeGreaterThan(1)
  expect(Math.max(...inView(numbers("view4"), middle, 16 / 9).map(Math.abs))).toBeLessThan(0.8)
})

test("going closer makes it larger", async () => {
  const closer = await stands({ thing: bottle, size: "monument", move: "closer" })
  const [x, y, z] = closer.numbers("spot")
  const tall = (view: Numbers) =>
    inView(view, [x!, y! + Number(closer.props.tall), z!], 16 / 9)[1] - inView(view, [x!, y!, z!], 16 / 9)[1]
  expect(tall(closer.numbers("view2"))).toBeGreaterThan(tall(closer.numbers("view1")) * 1.05)
})

test("rising starts at its foot and ends on all of it", async () => {
  const rise = await stands({ thing: bottle, size: "monument", move: "rise" }, {}, large)
  const [x, y, z] = rise.numbers("spot")
  const head = [x!, y! + Number(rise.props.tall), z!]
  expect(inView(rise.numbers("view1"), head, 16 / 9)[1]).toBeGreaterThan(1)
  expect(Math.abs(inView(rise.numbers("view1"), [x!, y!, z!], 16 / 9)[1])).toBeLessThan(1)
  expect(inView(rise.numbers("view4"), head, 16 / 9)[1]).toBeLessThan(1)
})

test.for([
  ["water", { floor: "water" }, statue],
  ["sky", { tilt: -0.6 }, statue],
  ["no-room", { floor: "alive" }, statue],
  ["straight-down", { tilt: 1.2, walls: 0.9 }, { ...statue, tall: 1 }],
] as const)("a photo that cannot carry it says why: %s", async ([why, street, thing]) => {
  expect(await placed({ thing }, street)).toMatchObject({ works: false, why })
})

test.for([
  ["still", 160, 100],
  ["found", 640, 427],
] as const)("a photo too small to fill the film is turned down: %s", async ([move, wide, high]) => {
  const asked = { thing: bottle, size: "monument", move } as const
  expect(await placed(asked, {}, await plain(wide, high))).toMatchObject({ works: false, why: "small-photo" })
})

test("a photo too long to be read is turned down before it is used", async () => {
  const { runs: read } = streetSeen()
  let runs = 0
  const counted: typeof read = async (...ask) => {
    runs += 1
    return read(...ask)
  }
  const thin = {
    op: "place",
    image: await plain(4096, 40),
    thing: bottle,
    size: "monument",
    move: "still",
    ratio: 1.778,
  } as const
  const done = await photoWork(thin, { matte: neverAsked, fill: neverAsked, words: neverAsked, read: counted })
  expect(done).toEqual({ placed: { works: false, why: "too-long", instead: null } })
  expect(runs).toBe(0)
})

test("a tall film needs no larger photo than a wide one of the same quality", async () => {
  expect(await placed({ ratio: 9 / 16 }, {}, await plain(1500, 1000))).toMatchObject({ works: true })
})

test("a sun told by someone who looked at the photo beats an unsure reader", async () => {
  const told = await stands({ sun: [-135, 35] }, { sure: false })
  expect(told.numbers("sun")).toEqual([-135, 35])
  expect(told.props.sunlight).toBeGreaterThan(0.3)
})

test("light told to be soft throws no hard shadow, though the reader sees a sun", async () => {
  expect((await stands({ sun: "soft" })).props.sunlight).toBe(0)
})

test("people beside the product are told", async () => {
  expect((await stands({ thing: bottle, size: "monument" }, { crowd: true })).props.people).toBe("near")
})

test("an empty street has no people beside the product", async () => {
  expect((await stands({ thing: bottle, size: "monument" })).props.people).toBe("none")
})
