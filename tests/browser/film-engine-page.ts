import { type Film, lengthOf, type OpenFilm, openFilm } from "../../packages/film/src/index.ts"

type Colour = readonly number[]
type Looks = { readonly ground: Colour; readonly middle: Colour }
type Source = Parameters<typeof openFilm>[0]

const rate = 48_000
export const clickAt = 0.15
const violet = "rgb(90, 60, 200)"

const orange = async () => {
  const picture = new OffscreenCanvas(256, 256)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(240, 140, 40)"
  pen.arc(128, 128, 120, 0, Math.PI * 2)
  pen.fill()
  return picture.convertToBlob()
}

const scene = async () => {
  const picture = new OffscreenCanvas(256, 144)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(0, 160, 160)"
  pen.fillRect(0, 0, 256, 144)
  pen.fillStyle = "rgb(200, 50, 40)"
  pen.fillRect(98, 48, 60, 48)
  return picture.convertToBlob()
}

const toy = async () => {
  const picture = new OffscreenCanvas(256, 144)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(200, 50, 40)"
  pen.fillRect(98, 48, 60, 48)
  return picture.convertToBlob()
}

const card = async () => {
  const picture = new OffscreenCanvas(256, 144)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(40, 60, 160)"
  pen.fillRect(38, 32, 90, 80)
  pen.fillStyle = "rgb(230, 190, 60)"
  pen.fillRect(128, 32, 90, 80)
  return picture.convertToBlob()
}

const paints: Readonly<Record<string, readonly [left: string, right: string]>> = {
  front: ["rgb(200, 50, 40)", "rgb(240, 240, 240)"],
  right: ["rgb(230, 190, 60)", "rgb(60, 30, 20)"],
  back: ["rgb(40, 60, 160)", "rgb(240, 130, 180)"],
  left: ["rgb(20, 110, 90)", "rgb(120, 120, 120)"],
}

const sideOf = async (id: string) => {
  const [shape, side] = id.split("-") as [string, string]
  const picture = new OffscreenCanvas(200, 200)
  const pen = picture.getContext("2d")!
  const halves = paints[side]
  if (halves === undefined) throw new Error("no such photo")
  for (const [at, paint] of halves.entries()) {
    pen.fillStyle = paint
    pen.fillRect(40 + at * 60, 20, 60, 160)
  }
  if (shape === "ring") pen.clearRect(80, 130, 40, 30)
  return picture.convertToBlob()
}

const disc = async (colour: string, x: number, y: number, r: number) => {
  const picture = new OffscreenCanvas(256, 144)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(150, 150, 140)"
  pen.fillRect(0, 0, 256, 144)
  pen.fillStyle = colour
  pen.arc(x, y, r, 0, Math.PI * 2)
  pen.fill()
  return picture.convertToBlob()
}

const land = async () => {
  const depth = new OffscreenCanvas(64, 64)
  const pen = depth.getContext("2d")!
  for (const [shade, top] of [
    [0, 0],
    [60, 16],
    [150, 48],
  ]) {
    pen.fillStyle = `rgb(${shade}, ${shade}, ${shade})`
    pen.fillRect(0, top!, 64, 64)
  }
  return depth.convertToBlob()
}

const looksOf = (picture: CanvasImageSource, width: number, height: number): Looks => {
  const read = new OffscreenCanvas(width, height).getContext("2d")!
  read.drawImage(picture, 0, 0, width, height)
  const at = (x: number, y: number) => [...read.getImageData(Math.floor(x), Math.floor(y), 1, 1).data.slice(0, 3)]
  return { ground: at(width / 5, 4), middle: at(width / 2, height / 2) }
}

async function filmLooks(blob: Blob, seconds: number): Promise<Looks> {
  const video = document.createElement("video")
  video.muted = true
  video.src = URL.createObjectURL(blob)
  await new Promise((resolve) => (video.onloadeddata = resolve))
  const sought = new Promise<void>((resolve) => {
    const look = () =>
      video.requestVideoFrameCallback((_now, { mediaTime }) => {
        if (Math.abs(seconds - mediaTime) < 0.05) resolve()
        else look()
      })
    look()
  })
  video.currentTime = seconds
  await sought
  return looksOf(video, video.videoWidth, video.videoHeight)
}

const near = (colour: Colour, wanted: Colour) => colour.every((value, at) => Math.abs(value - wanted[at]!) < 26)

async function shows(canvas: HTMLCanvasElement, ground: Colour): Promise<Looks> {
  return new Promise((resolve) => {
    const look = () => {
      const looks = looksOf(canvas, canvas.width, canvas.height)
      if (near(looks.ground, ground)) resolve(looks)
      else requestAnimationFrame(look)
    }
    look()
  })
}

const ends = async (work: Promise<unknown>): Promise<string> =>
  work.then(
    () => "done",
    (error: unknown) => String(error),
  )

async function open(film: Film, more: Partial<Source> = {}) {
  const canvas = document.querySelector("canvas")!
  canvas.width = 256
  canvas.height = 144
  const failed: string[] = []
  const opened = await openFilm({
    film,
    canvas,
    short: 72,
    passes: 2,
    media: orange,
    face: async () => (await fetch("letters.ttf")).blob(),
    on(news) {
      if ("reason" in news) failed.push(news.reason)
    },
    ...more,
  })
  return { canvas, failed, opened }
}

const recoloured = (film: Film): Film => ({ ...film, shots: [film.shots[0], { ...film.shots[1]!, ground: violet }] })

async function shareFirst(opened: OpenFilm) {
  const shares: number[] = []
  const blob = await opened.export({ onProgress: (share) => shares.push(share) })
  return { blob, share: shares[0] ?? -1 }
}

async function flow(film: Film) {
  let stopped = () => {}
  const end = new Promise<void>((resolve) => (stopped = resolve))
  const { canvas, failed, opened } = await open(film, {
    async sound(now) {
      const length = Math.round((lengthOf(now) / now.fps) * rate)
      const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: rate })
      for (const channel of [0, 1]) buffer.getChannelData(channel).fill(0.9, clickAt * rate, clickAt * rate + 48)
      return buffer
    },
    on(news) {
      if ("reason" in news) failed.push(news.reason)
      if (news.kind === "stopped") stopped()
    },
  })
  const one = await shareFirst(opened)

  canvas.getContext("2d")!.fillRect(0, 0, canvas.width, canvas.height)
  await opened.play(0)
  const started = await shows(canvas, [134, 190, 232])
  await end
  const finished = await shows(canvas, [17, 119, 51])

  opened.set(recoloured(film))
  const again = shareFirst(opened)
  opened.set(film)
  const two = await again
  const heard = await new OfflineAudioContext(2, rate, rate).decodeAudioData(await two.blob.arrayBuffer())
  const click = heard.getChannelData(0).findIndex((value) => Math.abs(value) > 0.45)
  await opened.close()
  return {
    failed,
    length: lengthOf(film),
    shares: [one.share, two.share],
    played: [started, finished],
    exported: [
      await filmLooks(one.blob, 0.06),
      await filmLooks(one.blob, 0.19),
      await filmLooks(two.blob, 0.06),
      await filmLooks(two.blob, 0.19),
    ],
    click: click / rate,
  }
}

async function worded(film: Film) {
  const { opened } = await open(film)
  const stands = await opened.stands(film.shots[0], 2)
  const front = {
    ...film.shots[0],
    word: { ...film.shots[0].word, text: "gypsy", place: "front", arrive: "whole" },
  } as const
  const tails = await opened.stands(front, 2)
  const size = { width: 256, height: 144 }
  const inked = async (by: OpenFilm, face?: string) => {
    by.set({ ...film, shots: [front], ...(face === undefined ? {} : { face }) })
    const pen = new OffscreenCanvas(size.width, size.height).getContext("2d")!
    pen.drawImage((await by.draw(front, 2, size, 2))!, 0, 0)
    const { data } = pen.getImageData(0, 0, size.width, size.height)
    return data.reduce((sum, value, at) => sum + (at % 4 === 0 && value < 60 ? 1 : 0), 0)
  }
  const inks = [await inked(opened), await inked(opened, "anton"), await inked(opened)]
  opened.set({ ...film, shots: [{ ...front, word: { ...front.word, text: "語" } }] })
  const lost = await ends(opened.export())
  await opened.close()
  const wordless = await open(film, {
    face: async () => {
      throw new Error("no typeface")
    },
  })
  const refused = await ends(wordless.opened.export())
  await wordless.opened.close()
  return { stands, tails, inks, lost, refused }
}

async function trouble(film: Film) {
  let online = false
  const { canvas, opened } = await open(film, {
    async media() {
      if (!online) throw new Error("offline")
      return orange()
    },
  })
  const offline = await ends(opened.export())
  online = true
  const back = await filmLooks((await shareFirst(opened)).blob, 0.06)

  opened.set(recoloured(film))
  opened.seek(4)
  const boxes = await opened.boxes()
  const sought = await shows(canvas, [90, 60, 200])

  let asking = true
  const asks = (async () => {
    while (asking) {
      await opened.pick(0.5, 0.5)
      await new Promise(requestAnimationFrame)
    }
  })()
  opened.set({ ...film, bpm: 100 })
  const busy = await ends(opened.export())
  asking = false
  await asks

  const stop = new AbortController()
  opened.set({ ...film, shots: [{ ...film.shots[0], ground: violet }, film.shots[1]!] })
  const stoppedExport = ends(opened.export({ signal: stop.signal }))
  const second = await ends(opened.export())
  stop.abort(new Error("changed my mind"))
  const stopped = await stoppedExport

  const last = ends(opened.export())
  const still = opened.draw(film.shots[0], 0, { width: 64, height: 36 })
  await opened.close()
  await opened.close()
  return {
    offline,
    back,
    boxes: boxes.length,
    sought,
    busy,
    second,
    stopped,
    closed: [
      await last,
      await still,
      await ends(opened.export()),
      await opened.draw(film.shots[0], 0, { width: 8, height: 8 }),
    ],
  }
}

async function interrupted(film: Film) {
  const files: Uint8Array[] = []
  for (const busy of [false, true]) {
    const root = await navigator.storage.getDirectory()
    await root.removeEntry("airdesign-films", { recursive: true }).catch(() => undefined)
    const { opened } = await open({ ...film, shots: [film.shots[0]] }, { passes: 6 })
    let asks: Promise<void> | null = null
    const ask = async () => {
      for (let left = 2; left > 0; left--) {
        await opened.draw(film.shots[1]!, 1, { width: 64, height: 36 })
        await opened.draw({ ...film.shots[0], ground: violet }, 2, { width: 128, height: 72 })
      }
    }
    const blob = await opened.export({
      onProgress(share) {
        if (busy && share > 0) asks ??= ask()
      },
    })
    files.push(new Uint8Array(await blob.arrayBuffer()))
    await asks
    await opened.close()
  }
  const [calm, busy] = files
  return { sizes: files.map(({ length }) => length), apart: calm!.filter((byte, at) => byte !== busy![at]).length }
}

async function product(film: Film) {
  const { opened, failed } = await open(film, { media: card })
  const [straight, whole, sliced] = film.shots
  const read = new OffscreenCanvas(256, 144).getContext("2d", { willReadFrequently: true })!
  const drawn = async (shot: Film["shots"][0], passes: number) => {
    read.drawImage((await opened.draw(shot, 1, { width: 256, height: 144 }, passes))!, 0, 0)
    return read.getImageData(0, 0, 256, 144).data
  }
  const front = await drawn(straight, 16)
  const colours = [90, 166].map((x) => [...front.slice((72 * 256 + x) * 4, (72 * 256 + x) * 4 + 3)])
  const highs: number[] = []
  for (const shot of [whole!, sliced!]) {
    const seen = await drawn(shot, 4)
    const rows = Array.from({ length: 144 }, (_, y) =>
      Array.from({ length: 256 }, (_, x) => x).some((x) => {
        const at = (y * 256 + x) * 4
        return Math.abs(seen[at]! - seen[0]!) + Math.abs(seen[at + 2]! - seen[2]!) > 90
      }),
    )
    highs.push(rows.lastIndexOf(true) - rows.indexOf(true) + 1)
  }
  await opened.close()
  return { failed, colours, highs }
}

async function sided(film: Film) {
  const { opened, failed } = await open(film, { media: sideOf })
  const read = new OffscreenCanvas(256, 144).getContext("2d", { willReadFrequently: true })!
  const seen: Colour[][] = []
  for (const shot of film.shots) {
    read.drawImage((await opened.draw(shot, 1, { width: 256, height: 144 }, 4))!, 0, 0)
    seen.push([116, 140].map((x) => [...read.getImageData(x, 66, 1, 1).data.slice(0, 3)]))
  }
  await opened.close()
  return { failed, seen }
}

async function frozen(film: Film) {
  const { opened } = await open(film)
  const { actors, camera } = film.shots[0]
  const { from } = camera
  const circling = { ...actors[0], move: { how: "orbit" as const, amount: 1, every: 1 } }
  const stands: Film["shots"][0] = {
    ...film.shots[0],
    actors: [circling],
    beats: 4,
    camera: { from, to: from, ease: "even" as const },
  }
  const middleAt = async (shot: Film["shots"][0], frame: number) => {
    const picture = await opened.draw(shot, frame, { width: 64, height: 36 }, 2)
    const read = new OffscreenCanvas(64, 36).getContext("2d")!
    read.drawImage(picture!, 0, 0)
    return [...read.getImageData(20, 8, 24, 20).data]
  }
  const apart = async (shot: Film["shots"][0]) => {
    const [early, late] = [await middleAt(shot, 6), await middleAt(shot, 30)]
    return early.reduce((sum, value, at) => sum + Math.abs(value - late[at]!), 0) / early.length
  }
  const found = { still: await apart({ ...stands, freeze: 0.25 }), moving: await apart(stands) }
  await opened.close()
  return found
}

async function printed(film: Film) {
  const { opened, failed } = await open(film)
  const blob = await opened.export()
  const exported = [await filmLooks(blob, 0.06), await filmLooks(blob, 0.19)]
  opened.seek(0)
  const [wide] = await opened.boxes()
  opened.set({ ...film, shape: "9:16" })
  await opened.export()
  const [tall] = await opened.boxes()
  await opened.close()
  return { exported, failed, wide, tall }
}

async function world(film: Film) {
  const { opened, failed } = await open(film, { media: async (id) => (id === "depth" ? land() : orange()) })
  const size = { width: 256, height: 144 }
  const looks: Looks[] = []
  for (const shot of film.shots) looks.push(looksOf((await opened.draw(shot, 5, size, 2))!, size.width, size.height))
  await opened.close()
  return { looks, failed }
}

async function staged(film: Film, beats: readonly number[]) {
  const { opened, failed } = await open(film, { media: async (id) => (id === "toy" ? toy() : scene()) })
  const size = { width: 128, height: 72 }
  const [shot] = film.shots
  const seen = []
  for (const beat of beats) {
    const picture = (await opened.draw(shot, Math.round(beat * 12), size, 2))!
    const read = new OffscreenCanvas(size.width, size.height).getContext("2d")!
    read.drawImage(picture, 0, 0)
    const { data } = read.getImageData(0, 0, size.width, size.height)
    const share = (is: (red: number, green: number, blue: number) => boolean) => {
      let count = 0
      for (let at = 0; at < data.length; at += 4) if (is(data[at]!, data[at + 1]!, data[at + 2]!)) count++
      return count / size.width / size.height
    }
    seen.push({
      thing: share((red, green, blue) => red > 110 && green < 100 && blue < 100),
      photo: share((red, green, blue) => blue > red + 60 && green > red + 60),
      bare: share((_red, green, blue) => blue < 90 && green > 140),
      paper: share((red, green, blue) => Math.min(red, green, blue) > 215),
    })
  }
  await opened.close()
  return { seen, failed }
}

async function flashing(film: Film) {
  const { opened, failed } = await open(film)
  const early = await opened.flashes(90)
  await opened.export({ short: 90 })
  const { seen, found } = await opened.flashes(90)
  await opened.close()
  return { early: early.seen, seen, found, failed }
}

async function round(film: Film) {
  const discs = { cherry: disc("rgb(200, 40, 40)", 80, 60, 36), plum: disc("rgb(90, 60, 200)", 170, 84, 40) }
  const { opened, failed } = await open(film, { media: async (id) => discs[id as keyof typeof discs] })
  const size = { width: 128, height: 72 }
  const looks = []
  for (const beat of [0.5, 1.5, 3.5]) {
    const picture = (await opened.draw(film.shots[0], Math.round(beat * 12), size, 2))!
    looks.push(looksOf(picture, size.width, size.height))
  }
  await opened.seek(6)
  const first = await opened.pick(0.5, 0.5)
  await opened.seek(42)
  const last = await opened.pick(0.5, 0.5)
  await opened.close()
  return { looks, slots: [first?.slot, last?.slot], failed }
}

async function video(clip: Film, film: Film) {
  const first = await open(clip, { short: 180 })
  const recording = await first.opened.export()
  await first.opened.close()
  const { opened, failed } = await open(film, { media: async () => recording })
  const size = { width: 256, height: 144 }
  const looks: Colour[][] = []
  for (const shot of film.shots) {
    const seen: Colour[] = []
    for (const frame of [1, 4, 5, 2])
      seen.push(looksOf((await opened.draw(shot, frame, size, 2))!, size.width, size.height).middle)
    looks.push(seen)
  }
  const blob = await opened.export()
  const exported = [await filmLooks(blob, 1.5 / 24), await filmLooks(blob, 4.5 / 24)].map(({ middle }) => middle)
  await opened.close()
  return { looks, exported, failed }
}

async function kept(film: Film) {
  const painted: number[] = []
  let ended = false
  const { canvas, failed, opened } = await open(film, {
    on(news) {
      if ("reason" in news) failed.push(news.reason)
      if (news.kind === "stopped") ended = true
    },
  })
  await opened.export()
  const pen = canvas.getContext("2d")!
  const draw = pen.drawImage.bind(pen) as (...from: unknown[]) => void
  pen.drawImage = (...from: unknown[]) => {
    draw(...from)
    if (from[0] instanceof VideoFrame) painted.push(from[0].timestamp)
  }
  const until = async (done: () => boolean) => {
    while (!done()) await new Promise(requestAnimationFrame)
  }
  const goTo = async (frame: number) => {
    opened.seek(frame)
    await until(() => painted.at(-1) === frame)
    return canvas.toDataURL()
  }
  await goTo(0)
  return { failed, opened, painted, until, goTo, ended: () => ended }
}

async function jumped(film: Film, frames: readonly number[]) {
  const { failed, opened, goTo } = await kept(film)
  const steps: string[] = []
  for (let frame = 0; frame < lengthOf(film); frame++) steps.push(await goTo(frame))
  await goTo(0)
  const same: boolean[] = []
  for (const frame of frames) same.push((await goTo(frame)) === steps[frame])
  await opened.close()
  return { failed, same, pictures: new Set(steps).size }
}

async function stalled(film: Film, frame: number) {
  const { failed, opened, painted, until, ended } = await kept(film)
  await opened.play(0)
  await until(() => painted.at(-1)! > 0)
  while (opened.frame() < frame);
  await until(() => ended() && painted.at(-1) === lengthOf(film) - 1)
  await opened.close()
  return { failed, last: painted.at(-1) }
}

async function sought(film: Film, frames: readonly number[]) {
  const { failed, opened, painted, until, goTo } = await kept(film)
  for (const frame of frames) {
    opened.seek(frame)
    await new Promise(requestAnimationFrame)
  }
  await until(() => painted.at(-1) === frames.at(-1))
  const from = painted.length
  await goTo(frames.at(-1)! + 1)
  await opened.close()
  return { failed, after: painted.slice(from) }
}

const breaks = `const real = OffscreenCanvas.prototype.transferToImageBitmap
let pictures = 0
OffscreenCanvas.prototype.transferToImageBitmap = function () {
  if (++pictures === 3) this.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()
  return real.call(this)
}`

const scriptOf = (code: string) => URL.createObjectURL(new Blob([code], { type: "text/javascript" }))

async function dropped(film: Film) {
  const Real = window.Worker
  let workers = 0
  window.Worker = class extends Real {
    constructor(url: string | URL, options?: WorkerOptions) {
      const whole = new URL(url, location.href).href
      const first = `import ${JSON.stringify(scriptOf(breaks))}\nimport ${JSON.stringify(whole)}`
      super(workers++ === 0 ? scriptOf(first) : whole, options)
    }
  }
  const { opened, failed } = await open(film)
  const stills = await Promise.all(
    [0, 1, 2, 3, 4].map(async (frame) => opened.draw(film.shots[0], frame, { width: 64, height: 36 })),
  )
  const found = {
    workers,
    failed,
    looks: stills.map((still) => (still === null ? null : looksOf(still, 64, 36))),
    boxes: (await opened.boxes()).length,
  }
  window.Worker = Real
  await opened.close()
  return found
}

export const filmTries = {
  flow,
  worded,
  trouble,
  interrupted,
  product,
  sided,
  jumped,
  stalled,
  sought,
  frozen,
  printed,
  video,
  world,
  staged,
  round,
  dropped,
  flashing,
}
Object.assign(window, { filmTries })
