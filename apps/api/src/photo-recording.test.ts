import { createHash, randomBytes } from "node:crypto"
import { type DeckId, storedPicture } from "@airdesign/catalog"
import { type FilmTrack, movieFile, wavFile } from "@airdesign/doom/testing"
import sharp from "sharp"
import { afterAll, beforeAll, expect, it } from "vitest"

import { createDoom } from "./doom/doom-deck.js"
import { PhotoBench } from "./photo/photo-bench.js"
import { recordedIn } from "./photo/photo-recording.js"
import type { Served } from "./photo/photo-service.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("recorder")
})

afterAll(async () => {
  await stack.close()
})

const named = (bytes: Uint8Array) => storedPicture(createHash("sha256").update(bytes).digest("hex"))
const seconds = (ms: number) => () => ms
const movie = (part: Partial<FilmTrack> = {}) => movieFile([{ role: "vide", codec: "avc1", seconds: 4, ...part }])
const box = { x: 1, y: 2, w: 3, h: 4 }

async function drawn(red: number): Promise<string> {
  const create = { width: 8, height: 6, channels: 3, background: { r: red, g: 20, b: 40 } } as const
  return (await sharp({ create }).png().toBuffer()).toString("base64")
}

async function filmed(answer?: () => Promise<Served>, product: "motion" | "deck" = "motion") {
  const deck = `rec${randomBytes(6).toString("hex")}` as DeckId
  expect(await createDoom(stack.deck, { deck }, owner.email, { product })).toMatchObject({ ok: true })
  const heard: { readonly bytes: Buffer; readonly at: readonly number[] | undefined }[] = []
  const never = async (): Promise<Served> => ({ ok: false, refusal: "service" })
  const bench = new PhotoBench({
    cutOut: never,
    erase: never,
    place: never,
    split: never,
    words: never,
    recording: async (film, at) => {
      const parts: Uint8Array[] = []
      for await (const part of film()) parts.push(part)
      heard.push({ bytes: Buffer.concat(parts), at })
      return (answer ?? never)()
    },
  })
  const visit = { db: stack.deck, email: owner.email, store: stack.store, stores: Number.POSITIVE_INFINITY }
  const ask = (bytes: Uint8Array, at?: readonly number[], ms = 30_000, sha256 = named(bytes)) =>
    recordedIn(bench, visit, { deck, sha256, bytes: bytes.length, ...(at === undefined ? {} : { at }) }, seconds(ms))
  const sent = async (bytes: Uint8Array, at?: readonly number[], ms?: number) => {
    const first = await ask(bytes, at, ms)
    if (!("send" in first)) return first
    stack.store.put(first.send.url, bytes, first.send.headers)
    return ask(bytes, at, ms)
  }
  return { ask, sent, heard }
}

const told = (value: object): Served => ({ ok: true, bytes: Buffer.from(JSON.stringify(value)) })

it("asks for the file, reads it once it is there, and keeps its screens as pictures of the film", async () => {
  const [one, other] = [await drawn(10), await drawn(200)]
  const screen = { from: 0, to: 1, like: null, pointer: null, words: [{ box, text: "Plants", sure: true }] }
  const screens = [
    { ...screen, picture: one },
    { ...screen, picture: null },
    { ...screen, picture: other },
  ]
  const { sent, heard } = await filmed(async () =>
    told({ seconds: 4, width: 8, height: 6, screens, events: [], touches: [], pointed: true }),
  )
  const film = movie()
  const answer = await sent(film)
  const kept = [one, null, other].map((each) => (each === null ? null : named(Buffer.from(each, "base64"))))
  expect(answer).toMatchObject({ ok: true, seconds: 4, screens: kept.map((picture) => ({ picture })) })
  expect(heard.map(({ bytes }) => named(bytes))).toEqual([named(film)])
  await sent(film)
  expect(heard).toHaveLength(1)
})

it("gives the pictures of the seconds asked for, in their order", async () => {
  const shots = [await drawn(1), await drawn(2)]
  const { sent, heard } = await filmed(async () => told({ seconds: 4, shots }))
  expect(await sent(movie(), [3, 1.5])).toEqual({
    ok: true,
    seconds: 4,
    pictures: shots.map((each) => named(Buffer.from(each, "base64"))),
  })
  expect(heard[0]!.at).toEqual([3, 1.5])
})

it.each([
  ["HEVC", () => movie({ codec: "hvc1" }), "codec", "H.264"],
  ["more than a minute", () => movie({ seconds: 80 }), "length", "60 seconds"],
  ["a sound", () => wavFile({ seconds: 1 }), "type", "MP4"],
  ["not a film", () => new Uint8Array(400).fill(7), "type", "MP4"],
])("refuses %s, and says what to do", async (_, bytes, refusal, note) => {
  const { sent, heard } = await filmed()
  expect(await sent(bytes())).toMatchObject({ ok: false, refusal, note: expect.stringContaining(note) })
  expect(heard).toEqual([])
})

it("takes a recording only into a film", async () => {
  const { ask } = await filmed(undefined, "deck")
  expect(await ask(movie())).toMatchObject({ ok: false, refusal: "deck" })
})

it("says when the reading goes on, and has the answer for the next call", async () => {
  let finish: (served: Served) => void = () => undefined
  const { sent, ask, heard } = await filmed(() => new Promise((resolve) => (finish = resolve)))
  const film = movie()
  expect(await sent(film, undefined, 20)).toEqual({ ok: false, refusal: "reading" })
  await expect.poll(() => heard.length).toBe(1)
  finish(told({ seconds: 4, width: 8, height: 6, screens: [], events: [], touches: [], pointed: true }))
  expect(await ask(film)).toMatchObject({ ok: true, seconds: 4 })
  expect(heard).toHaveLength(1)
})

it.each([
  ["film", "film"],
  ["service", "reader"],
  ["size", "long"],
] as const)("passes on that the photo server says %s", async (refusal, own) => {
  const { sent } = await filmed(async () => ({ ok: false, refusal }))
  expect(await sent(movie())).toEqual({ ok: false, refusal: own })
})
