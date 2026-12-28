import { type OpenFilm, openFilm } from "../../packages/film/src/index.ts"
import { isFlat } from "../../packages/film/src/film.ts"
import { openTypeface } from "../../packages/film/src/flat/typeface.ts"
import {
  flatFilm,
  growingBar,
  halfSeen,
  joinedGrounds,
  joinedFilm,
  liftedPicture,
  manyCarried,
  pausingBar,
  playingFilm,
  takenOut,
  movingGrounds,
} from "../../packages/film/src/testing/flat-film.ts"
import { frameAt } from "./film-engine-shares.ts"

type Spot = readonly [number, number]

const letters = async () => (await fetch("letters.ttf")).blob()

const pictureSide = 400

async function roundPicture() {
  const sheet = new OffscreenCanvas(pictureSide, pictureSide)
  const pen = sheet.getContext("2d")!
  pen.fillStyle = "white"
  pen.arc(pictureSide / 2, pictureSide / 2, pictureSide / 2, 0, 7)
  pen.fill()
  return sheet.convertToBlob()
}

async function opened(show = flatFilm, media: () => Promise<Blob> = roundPicture) {
  const typeface = await openTypeface(new Map([["Geist", new Uint8Array(await (await letters()).arrayBuffer())]]))
  const failed: string[] = []
  const film = show(typeface)
  const player = await openFilm({
    film,
    canvas: document.querySelector("canvas")!,
    short: 180,
    media,
    face: letters,
    on(news) {
      if ("reason" in news) failed.push(news.reason)
    },
  })
  return { film, player, failed }
}

function reader(picture: ImageBitmap | HTMLVideoElement, width: number, height: number) {
  const pen = new OffscreenCanvas(width, height).getContext("2d")!
  pen.drawImage(picture, 0, 0, width, height)
  return pen.getImageData(0, 0, width, height).data
}

const colourAt = (data: Uint8ClampedArray, [x, y]: Spot, width: number) => [
  ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3),
]

async function drawn(player: OpenFilm, shot: Parameters<OpenFilm["draw"]>[0], frame: number) {
  const image = await player.draw(shot, frame, { width: 640, height: 360 })
  if (image === null) throw new Error("nothing was drawn")
  return reader(image, 640, 360)
}

const apart = (one: Uint8ClampedArray, other: Uint8ClampedArray) =>
  one.filter((value, at) => Math.abs(value - other[at]!) > 24).length / one.length

async function carried(spots: Readonly<Record<string, Spot>>) {
  const { film, player, failed } = await opened()
  const [first, second] = film.shots
  const last = await drawn(player, first, 35)
  const pictures = {
    pressed: last,
    started: await drawn(player, second!, 0),
    between: await drawn(player, second!, 5),
    settled: await drawn(player, second!, 35),
  }
  const seen = Object.fromEntries(
    Object.entries(pictures).map(([name, data]) => [
      name,
      Object.fromEntries(Object.entries(spots).map(([spot, at]) => [spot, colourAt(data, at, 640)])),
    ]),
  )
  await player.close()
  return { seen, jump: apart(last, pictures.started), failed }
}

async function manyAtOnce() {
  const { film, player, failed } = await opened(manyCarried)
  const [last, started] = [await drawn(player, film.shots[0], 35), await drawn(player, film.shots[1]!, 0)]
  await player.close()
  return { jump: apart(last, started), failed }
}

const joinedBy = { how: "through", layer: "send", beats: 2, ease: "even" } as const

async function joined() {
  const [plain, own] = [
    await opened((typeface) => joinedFilm(typeface, undefined)),
    await opened((typeface) => joinedFilm(typeface, joinedBy)),
  ]
  const differences = async (at: 0 | 1, frame: number) =>
    apart(await drawn(plain.player, plain.film.shots[at]!, frame), await drawn(own.player, own.film.shots[at]!, frame))
  const [starts, goes] = [await differences(0, 23), await differences(0, 33)]
  const [comes, ends] = [await differences(1, 2), await differences(1, 15)]
  await plain.player.close()
  await own.player.close()
  return { still: [starts, ends], joins: [goes, comes], failed: [...plain.failed, ...own.failed] }
}

async function half(spots: readonly Spot[]) {
  const { film, player, failed } = await opened(halfSeen)
  const [moves, rests] = [await drawn(player, film.shots[0], 15), await drawn(player, film.shots[0], 35)]
  await player.close()
  return { colours: spots.map((spot) => [moves, rests].map((data) => colourAt(data, spot, 640))), failed }
}

async function taken(spots: readonly Spot[]) {
  const { film, player, failed } = await opened(takenOut)
  const data = await drawn(player, film.shots[0], 30)
  await player.close()
  return { colours: spots.map((spot) => colourAt(data, spot, 640)), failed }
}

async function lifted(spots: readonly Spot[]) {
  const { film, player, failed } = await opened(liftedPicture)
  const data = await drawn(player, film.shots[0], 0)
  await player.close()
  return { colours: spots.map((spot) => colourAt(data, spot, 640)), failed }
}

const change = (one: Uint8ClampedArray, other: Uint8ClampedArray) =>
  one.reduce((most, value, at) => Math.max(most, Math.abs(value - other[at]!)), 0)

async function groundsJoined(spots: Readonly<Record<string, Spot>>) {
  const { film, player, failed } = await opened(joinedGrounds)
  const at = (shot: number, frame: number) => drawn(player, film.shots[shot]!, frame)
  const [halfway, again, carried] = [await at(1, 0), await at(2, 35), await at(3, 0)]
  const [settled, beside, further] = [await at(4, 35), await at(5, 35), await at(6, 35)]
  const [waits, cut] = [await at(7, 18), await at(7, 26)]
  await player.close()
  return {
    halfway: Object.fromEntries(Object.entries(spots).map(([name, spot]) => [name, colourAt(halfway, spot, 640)])),
    carried: change(again, carried),
    beside: change(settled, beside),
    further: change(settled, further),
    late: [waits, cut].map((data) => colourAt(data, [320, 180], 640)),
    failed,
  }
}

async function grounds(near: Spot, distant: Spot) {
  const { film, player, failed } = await opened(movingGrounds)
  const [flows, turns, answers] = film.shots
  const [first, last, next] = [
    await drawn(player, flows, 0),
    await drawn(player, flows, 35),
    await drawn(player, turns!, 0),
  ]
  const [turning, turned] = [await drawn(player, turns!, 14), await drawn(player, turns!, 30)]
  const blueIn = async (frame: number) => {
    const data = await drawn(player, answers!, frame)
    return data.filter((red, at) => at % 4 === 0 && red < 120 && data[at + 2]! > 200).length
  }
  const waves = [await blueIn(11), await blueIn(16), await blueIn(35)]
  await player.close()
  return {
    drifts: change(first, last),
    cut: change(last, next),
    turning: [near, distant].map((spot) => colourAt(turning, spot, 640)),
    turned: [near, distant].map((spot) => colourAt(turned, spot, 640)),
    waves,
    failed,
  }
}

async function sought(file: Blob, seconds: number) {
  const video = document.createElement("video")
  video.muted = true
  video.src = URL.createObjectURL(file)
  await new Promise((resolve, reject) => {
    video.onloadeddata = resolve
    video.onerror = reject
  })
  await frameAt(video, seconds, 0.05)
  return { data: reader(video, 640, 360), long: video.duration }
}

const covered = (data: Uint8ClampedArray) =>
  Array.from({ length: 320 }, (_, at) => colourAt(data, [160 + at, 180], 640)[0]!).filter((red) => red < 128).length /
  320

async function coveredIn(file: Blob, frames: readonly number[], fps: number) {
  const shares: number[] = []
  for (const frame of frames) shares.push(covered((await sought(file, (frame + 0.5) / fps)).data))
  return shares
}

async function recorded(frames: readonly number[]) {
  const bar = await opened(growingBar)
  const recording = await bar.player.export()
  await bar.player.close()
  const { film, player, failed } = await opened(playingFilm, async () => recording)
  const seen: number[] = []
  for (const frame of frames) seen.push(covered(await drawn(player, film.shots[0], frame)))
  const file = await player.export()
  const kept = await coveredIn(file, frames, film.fps)
  await player.close()
  return { seen, kept, failed: [...bar.failed, ...failed] }
}

async function touched() {
  const { film, player, failed } = await opened()
  const [press] = film.shots
  const canvas = document.querySelector("canvas")!
  const middleOf = async () => {
    const { layers } = await player.layers()
    const { matrix, w, h } = layers.find(({ id }) => id === "send")!
    const [a, b, c, d, x, y] = matrix
    return [a * (w / 2) + c * (h / 4) + x, b * (w / 2) + d * (h / 4) + y] as const
  }
  const shown = (spot: Spot) => {
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data
    return colourAt(data, [Math.round(spot[0] * canvas.width), Math.round(spot[1] * canvas.height)], canvas.width)
  }
  const becomes = async (spot: Spot, orange: boolean) => {
    const until = performance.now() + 4000
    const is = () => shown(spot)[2]! < 100
    while (is() !== orange && performance.now() < until) await new Promise(requestAnimationFrame)
    return is() === orange
  }
  if (press === undefined || !isFlat(press)) throw new Error("no flat shot")
  const movedTo = (y: number) => ({
    ...press,
    layers: press.layers.map((each) => (each.id === "send" ? { ...each, box: { ...each.box, y } } : each)),
  })
  const moved = movedTo(860)
  player.seek(18)
  const was = await middleOf()
  const seen = [await becomes(was, true)]
  const names = (await player.layers()).under(...was).map(({ id }) => id)
  player.try(moved)
  const is = await middleOf()
  seen.push(await becomes(is, true), await becomes(was, false))
  player.try(null)
  seen.push(await becomes(was, true), await becomes(is, false))
  player.try(moved)
  player.set({ ...film, shots: [moved, ...film.shots.slice(1)] })
  seen.push(await becomes(is, true), await becomes(was, false))
  const long = performance.now() + 1500
  let followed = false
  for (let step = 0; !followed && performance.now() < long; step++) {
    for (let more = 0; more < 5; more++) player.try(movedTo(660 + (step % 2) + more / 5))
    await new Promise(requestAnimationFrame)
    followed = shown(was)[2]! < 100
  }
  seen.push(followed)
  player.set({ ...film, shots: [moved, ...film.shots.slice(1)] })
  player.try(press)
  const kept = (await middleOf())[1]
  seen.push(await becomes(was, true), kept === was[1])
  for (let frame = 0; frame < 8; frame++) await new Promise(requestAnimationFrame)
  seen.push(shown(was)[2]! < 100)
  await player.close()
  return { names, down: is[1] - was[1], seen, failed }
}

async function sharp(frame: number, row: number, plain: readonly (readonly number[])[]) {
  const canvas = document.querySelector("canvas")!
  canvas.width = 640
  canvas.height = 360
  const { film, player, failed } = await opened(takenOut)
  const softIn = (data: Uint8ClampedArray) =>
    Array.from({ length: 640 }, (_, x) => colourAt(data, [x, row], 640)).filter((colour) =>
      plain.every((each) => Math.max(...each.map((value, part) => Math.abs(value - colour[part]!))) > 25),
    ).length
  const soft = () => softIn(canvas.getContext("2d")!.getImageData(0, 0, 640, 360).data)
  const settles = async () => {
    const until = performance.now() + 3000
    for (let calm = 0, was = ""; calm < 40 && performance.now() < until; calm++) {
      await new Promise(requestAnimationFrame)
      const now = canvas.toDataURL()
      if (now !== was) calm = 0
      was = now
    }
    return soft()
  }
  const { data } = await sought(await player.export(), (frame + 0.5) / film.fps)
  player.seek(frame)
  const seen = [await settles()]
  player.seek(frame + 1)
  seen.push(await settles())
  await player.close()
  return { seen, smeared: softIn(data), failed }
}

async function paused(frames: readonly number[]) {
  const { film, player, failed } = await opened(pausingBar)
  const kept = await coveredIn(await player.export(), frames, film.fps)
  await player.close()
  return { kept, failed }
}

async function exported(spots: readonly Spot[], seconds: number) {
  const { player, failed } = await opened()
  const { data, long } = await sought(await player.export(), seconds)
  await player.close()
  return { long, colours: spots.map((spot) => colourAt(data, spot, 640)), failed }
}

export const flatTries = {
  carried,
  exported,
  grounds,
  groundsJoined,
  half,
  joined,
  lifted,
  manyAtOnce,
  paused,
  recorded,
  sharp,
  taken,
  touched,
}

Object.assign(window, { filmTries: flatTries })
