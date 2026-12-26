import { type OpenFilm, openFilm } from "../../packages/film/src/index.ts"
import { openTypeface } from "../../packages/film/src/flat/typeface.ts"
import {
  flatFilm,
  halfSeen,
  joinedFilm,
  liftedPicture,
  manyCarried,
  takenOut,
} from "../../packages/film/src/testing/flat-film.ts"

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

async function opened(show = flatFilm) {
  const typeface = await openTypeface(new Map([["Geist", new Uint8Array(await (await letters()).arrayBuffer())]]))
  const failed: string[] = []
  const film = show(typeface)
  const player = await openFilm({
    film,
    canvas: document.querySelector("canvas")!,
    short: 180,
    media: roundPicture,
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

async function exported(spots: readonly Spot[], seconds: number) {
  const { player, failed } = await opened()
  const file = await player.export()
  const video = document.createElement("video")
  video.muted = true
  video.src = URL.createObjectURL(file)
  await new Promise((resolve, reject) => {
    video.onloadeddata = resolve
    video.onerror = reject
  })
  const sought = new Promise((resolve) => {
    video.onseeked = resolve
  })
  video.currentTime = seconds
  await sought
  const data = reader(video, 640, 360)
  await player.close()
  return { long: video.duration, colours: spots.map((spot) => colourAt(data, spot, 640)), failed }
}

export const flatTries = { carried, exported, half, joined, lifted, manyAtOnce, taken }

Object.assign(window, { filmTries: flatTries })
