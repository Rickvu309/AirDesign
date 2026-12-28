import { byHand, isBlack } from "../../packages/film/src/keep/by-hand.ts"
import { pressOf } from "../../packages/film/src/keep/press.ts"
import { refuseBlack } from "../../packages/film/src/keep/proof.ts"
import { keep } from "../../packages/film/src/keep/store.ts"
import { yuvOf } from "../../packages/film/src/keep/yuv.ts"
import { openShow } from "../../packages/film/src/light/show.ts"

const [width, height] = [320, 180]
const quality = { width, height, passes: 1, codec: "avc1.42001f", bitsPerPixel: 0.2 }

function drawn(shade: number) {
  const sheet = new OffscreenCanvas(width, height)
  const pen = sheet.getContext("2d")!
  for (let at = 0; at < 90; at++) {
    pen.fillStyle = `hsl(${String(at * 4)} 80% ${String(shade * (30 + (at % 5) * 10))}%)`
    pen.fillRect((at % 15) * 21, Math.floor(at / 15) * 30, 21, 30)
  }
  return sheet
}

async function bytesOf(frame: VideoFrame) {
  const bytes = new Uint8Array(frame.allocationSize())
  await frame.copyTo(bytes)
  frame.close()
  return bytes
}

const apart = (one: Uint8Array, other: Uint8Array) =>
  one.reduce((most, each, at) => Math.max(most, Math.abs(each - other[at]!)), 0)

async function twoWays() {
  const show = openShow(new OffscreenCanvas(16, 16))
  const yuv = yuvOf(show, width, height)
  const sheet = drawn(1)
  show.flat(sheet, yuv.picture)
  const taken = yuv.take()
  while (!taken.done()) await new Promise(requestAnimationFrame)
  const [card, hand] = [taken.picture(), byHand(width, height)(sheet)]
  return {
    colours: apart(await bytesOf(card.frame), await bytesOf(hand.frame)),
    glances: apart(card.glance, hand.glance),
    size: card.glance.length === hand.glance.length,
  }
}

function plain(shade: number, caret = false) {
  const sheet = new OffscreenCanvas(width, height)
  const pen = sheet.getContext("2d")!
  pen.fillStyle = `rgb(${String(shade)} ${String(shade)} ${String(shade)})`
  pen.fillRect(0, 0, width, height)
  pen.fillStyle = "white"
  if (caret) pen.fillRect(100, 60, 1, 8)
  return sheet
}

const looks = {
  bright: () => drawn(1),
  black: () => plain(0),
  nearlyBlack: () => plain(10),
  caret: () => plain(0, true),
}
type Seen = keyof typeof looks

async function refused(shades: readonly [seen: Seen, filed: Seen]) {
  const [seen, filed] = shades.map((shade) => looks[shade]())
  const hand = byHand(width, height)
  const press = pressOf(quality, 30)
  for (let index = 0; index < 31; index++) {
    const [right, given] = [hand(seen!), hand(filed!)]
    right.frame.close()
    press.add({ frame: new VideoFrame(given.frame, { timestamp: index * 33_333 }), glance: right.glance }, index)
    given.frame.close()
  }
  const key = `black-${shades.join("-")}`
  await keep(key, await press.finish(), new Set())
  const piece = { key, shot: {} as never, from: 0, drawn: 31, at: 0, frames: 31 }
  try {
    await refuseBlack([piece])
    return null
  } catch (error) {
    return error instanceof Error ? error.name : "thrown"
  }
}

const blacks = () => {
  const hand = byHand(width, height)
  return [0, 1].map((shade) => {
    const sheet = drawn(shade)
    const { frame, glance } = hand(sheet)
    frame.close()
    return isBlack(glance)
  })
}

export const blackTries = { twoWays, refused, blacks }
Object.assign(window, { filmTries: blackTries })
