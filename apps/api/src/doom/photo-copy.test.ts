import { crc32 } from "node:zlib"

import { mediaTypeOf } from "@airdesign/doom"
import sharp from "sharp"
import { describe, expect, it } from "vitest"

import { LocalOriginalStore } from "../platform/local-original-store.js"
import { photoOf } from "./photo-copy.js"
import { viewOf } from "./picture-view.js"

const patient = 60_000

const grain = (width: number, height: number, mean = 128) =>
  sharp({ create: { width, height, channels: 3, background: "teal", noise: { type: "gaussian", mean, sigma: 30 } } })

const lane = "author@example.com"

const shrinking = (store: LocalOriginalStore, key: string, held = true) =>
  ({ key, bytes: 1_000_000, store, lane, size: "small", held: async () => held }) as const

const originalOf = (photo: Uint8Array) => ({
  read: async () => photo,
  show: async (stored: Uint8Array) => stored,
})

const smaller = (shown: unknown, photo: Uint8Array) =>
  shown instanceof Uint8Array && shown.byteLength < photo.byteLength / 2

describe("a small copy never holds a photo back", () => {
  it("answers thirty photos asked for at once with six copies and the originals of the rest, then makes every copy", async () => {
    const store = new LocalOriginalStore()
    const photos = await Promise.all(
      Array.from({ length: 30 }, (_, at) =>
        grain(1600, 1200, 60 + at * 4)
          .jpeg()
          .toBuffer(),
      ),
    )
    let reads = 0
    const ask = () =>
      Promise.all(
        photos.map((photo, at) =>
          photoOf(
            { ...originalOf(photo), read: async () => ((reads += 1), photo) },
            shrinking(store, `media/wall/${String(at)}`),
            patient,
          ),
        ),
      )
    const first = await ask()
    expect(first.filter((shown, at) => smaller(shown, photos[at]!))).toHaveLength(6)
    expect(first.filter((shown, at) => shown === photos[at])).toHaveLength(24)
    await expect.poll(() => store.objects.size, { timeout: patient }).toBe(30)
    reads = 0
    expect((await ask()).every((shown, at) => smaller(shown, photos[at]!))).toBe(true)
    expect(reads).toBe(0)
  }, 120_000)

  it("sends the original when the copy is not ready in time, and the copy from then on", async () => {
    const store = new LocalOriginalStore()
    const photo = await grain(4000, 3000).jpeg().toBuffer()
    const asked = shrinking(store, "media/slow/photo")
    expect(await photoOf(originalOf(photo), asked, 0)).toBe(photo)
    await expect.poll(() => store.objects.size, { timeout: patient }).toBe(1)
    expect(smaller(await photoOf(originalOf(photo), asked, 0), photo)).toBe(true)
  }, 120_000)

  it("sends the original when the copy cannot be kept", async () => {
    const store = Object.assign(new LocalOriginalStore(), {
      write: async () => {
        throw new Error("storage")
      },
    })
    const photo = await grain(1600, 1200).jpeg().toBuffer()
    expect(await photoOf(originalOf(photo), shrinking(store, "media/refused/photo"), patient)).toBe(photo)
  }, 60_000)

  it("sends the original when the stored copy cannot be read", async () => {
    const store = Object.assign(new LocalOriginalStore(), {
      read: async () => {
        throw new Error("storage")
      },
    })
    const photo = await grain(1600, 1200).jpeg().toBuffer()
    expect(await photoOf(originalOf(photo), shrinking(store, "media/unread/photo"), 0)).toBe(photo)
  }, 60_000)

  it("shows nothing for a photo with more pixels than a slide may show, and keeps no copy of it", async () => {
    const store = new LocalOriginalStore()
    const photo = await grain(1600, 1200).jpeg().toBuffer()
    const refused = { ...originalOf(photo), show: async () => undefined }
    expect(await photoOf(refused, shrinking(store, "media/huge/photo"), patient)).toBeUndefined()
    expect(store.objects.size).toBe(0)
  }, 60_000)

  it("lets an SVG be drawn while photos wait for their copies", async () => {
    const store = new LocalOriginalStore()
    const logo = (at: number) =>
      new TextEncoder().encode(
        `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="${String(at)}" height="80" fill="teal"/></svg>`,
      )
    const draw = (at: number) => viewOf(logo(at), { key: `media/svg/${String(at)}`, store, lane, size: "card" })
    await draw(10)
    const photo = await grain(6000, 4000).jpeg().toBuffer()
    const done: string[] = []
    const photos = Array.from({ length: 6 }, async (_, at) => {
      await photoOf(originalOf(photo), shrinking(store, `media/queue/${String(at)}`), patient)
      done.push("photo")
    })
    const drawn = draw(20).then((view) => {
      done.push("svg")
      return view
    })
    await Promise.all([...photos, drawn])
    expect(mediaTypeOf((await drawn) as Uint8Array)).toBe("image/png")
    expect(done.indexOf("svg")).toBeLessThan(2)
  }, 120_000)
})

it("leaves no copy of a photo deleted while its copy was made", async () => {
  const store = new LocalOriginalStore()
  const photo = await grain(1600, 1200).jpeg().toBuffer()
  expect(smaller(await photoOf(originalOf(photo), shrinking(store, "media/gone/photo", false), patient), photo)).toBe(
    true,
  )
  expect([...store.objects.keys()]).toEqual([])
}, 60_000)

it("reads a stored copy once, however many people ask for it together and however many photos came before", async () => {
  const store = new LocalOriginalStore()
  const copy = await grain(320, 240).webp({ quality: 100 }).toBuffer()
  const held = Buffer.concat([copy, Buffer.alloc(100_000)])
  const ask = (at: number) => photoOf(originalOf(held), shrinking(store, `media/crowd/${String(at)}`))
  for (let at = 0; at < 300; at += 1) {
    await store.write(`media/crowd/${String(at)}.card`, held)
    await Promise.all([ask(at), ask(at), ask(at), ask(at)])
  }
  store.read = async () => {
    throw new Error("read again")
  }
  expect(await ask(299)).toBeInstanceOf(Uint8Array)
  expect(await ask(0)).toBeInstanceOf(Uint8Array)
}, 60_000)

it("copies a still photo whose own data happens to spell the mark of a moving picture", async () => {
  const store = new LocalOriginalStore()
  const mark = Buffer.from("acTL")
  const [jpeg, png] = await Promise.all([grain(1600, 1200).jpeg().toBuffer(), grain(1600, 1200).png().toBuffer()])
  const spelled = [
    Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xfe, 0, 6]), mark, jpeg.subarray(2)]),
    Buffer.concat([png, mark]),
  ]
  for (const [at, photo] of spelled.entries())
    expect(
      smaller(await photoOf(originalOf(photo), shrinking(store, `media/spelled/${String(at)}`), patient), photo),
    ).toBe(true)
}, 60_000)

it("keeps a photo whole when it moves, or when it is already small", async () => {
  const store = new LocalOriginalStore()
  const still = await grain(900, 700).png().toBuffer()
  const control = Buffer.concat([Buffer.from("acTL"), Buffer.from([0, 0, 0, 1, 0, 0, 0, 0])])
  const checked = Buffer.alloc(4)
  checked.writeUInt32BE(crc32(control))
  const moves = Buffer.concat([still.subarray(0, 33), Buffer.from([0, 0, 0, 8]), control, checked, still.subarray(33)])
  const frames = await Promise.all([1, 2].map(() => grain(900, 700).png().toBuffer()))
  const moving = sharp(frames, { join: { animated: true } })
  const wholes = [
    moves,
    await moving.clone().gif().toBuffer(),
    await moving.clone().webp().toBuffer(),
    await grain(120, 90).png().toBuffer(),
  ]
  for (const [at, whole] of wholes.entries())
    expect(
      await photoOf(
        originalOf(whole),
        { ...shrinking(store, `media/whole/${String(at)}`), bytes: whole.byteLength },
        patient,
      ),
    ).toBe(whole)
  expect(store.objects.size).toBe(0)
}, 60_000)
