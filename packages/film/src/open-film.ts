import { type Film, lengthOf, type Shot } from "./film.js"
import { join } from "./keep/join.js"
import { type Piece, pieceAt, piecesOf, type Quality } from "./keep/pieces.js"
import { keptKeys } from "./keep/store.js"
import type { Size } from "./light/show.js"
import { type Later, later } from "./later.js"
import type { Media } from "./photo/solid.js"
import { clockOf } from "./play/clock.js"
import { drawerOf } from "./play/drawer.js"
import { qualityFor } from "./play/quality.js"
import type { Box, Hit } from "./stage/set.js"
import type { FromDrawer, FromPlayer, Seen, ToPlayer } from "./work/messages.js"

type FilmNews =
  | { readonly kind: "frame"; readonly frame: number }
  | { readonly kind: "stopped"; readonly frame: number }
  | { readonly kind: "ready"; readonly share: number }
  | { readonly kind: "failed"; readonly reason: string }

type FilmSource = {
  readonly film: Film
  readonly media: Media
  readonly canvas: HTMLCanvasElement
  readonly face?: ArrayBuffer
  readonly short?: number
  readonly passes?: number
  readonly sound?: (film: Film, context: BaseAudioContext) => Promise<AudioBuffer | null>
  readonly on?: (news: FilmNews) => void
}
type ExportWish = {
  readonly short?: number
  readonly signal?: AbortSignal
  readonly onProgress?: (share: number) => void
}
export type OpenFilm = {
  readonly set: (film: Film) => void
  readonly play: (from?: number, to?: number) => Promise<void>
  readonly pause: () => void
  readonly seek: (frame: number) => void
  readonly touch: (frame: number) => void
  readonly frame: () => number
  readonly playing: () => boolean
  readonly draw: (shot: Shot, frame: number, size: Size, passes?: number) => Promise<ImageBitmap | null>
  readonly boxes: () => Promise<readonly (Box | null)[]>
  readonly pick: (x: number, y: number) => Promise<Hit | null>
  readonly export: (wish?: ExportWish) => Promise<Blob>
  readonly close: () => Promise<void>
}

const settles = 400
const quietly = 260
const liveShare = 0.8
const patience = 90

type Waiting = {
  readonly left: Set<string>
  readonly whole: Later<undefined>
  readonly tell: () => void
}

export async function openFilm(source: FilmSource): Promise<OpenFilm> {
  const { media, canvas, face = null, short = 1080, passes: most = 64, sound, on = () => undefined } = source
  const pen = canvas.getContext("2d", { alpha: false })
  if (pen === null) throw new Error("no canvas")
  let { film } = source
  let quality: Quality = await qualityFor(film, short, most)
  let pieces: readonly Piece[] = []
  const done = await keptKeys()
  const clock = clockOf()
  let edit = 0
  let asked = 0
  let shownAt = -1
  let last = lengthOf(film)
  let closed = false
  let mode: "live" | "kept" = "live"
  let drawing = false
  let settling: ReturnType<typeof setTimeout> | undefined
  let hushed: ReturnType<typeof setTimeout> | undefined
  let mixing: Promise<AudioBuffer | null> = Promise.resolve(null)
  let waiting: Waiting | null = null
  let extra: { readonly film: Film; readonly pieces: readonly Piece[]; readonly quality: Quality } | null = null
  const partly = new Map<string, number>()
  const stills = new Map<number, (image: ImageBitmap | null) => void>()
  const looks = new Map<number, (seen: Seen) => void>()

  const drawer = drawerOf({ media, face }, heardDrawer, () => {
    for (const settle of stills.values()) settle(null)
    for (const settle of looks.values()) settle({ boxes: [], hit: null })
    stills.clear()
    looks.clear()
    drawing = false
    drawRest()
    show(true)
  })
  const player = new Worker(new URL("./work/play.worker.js", import.meta.url), { type: "module" })
  const askPlayer = (message: ToPlayer) => {
    player.postMessage(message)
  }

  const frameNow = () => Math.min(last - 1, Math.max(0, clock.at() * film.fps))

  function paint(image: ImageBitmap | VideoFrame) {
    pen!.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.close()
  }

  function heardDrawer(message: Exclude<FromDrawer, { kind: "media" | "lost" }>) {
    switch (message.kind) {
      case "live":
        drawing = false
        if (mode === "live" && message.shown >= asked - (clock.playing() ? patience : 0)) paint(message.image)
        else message.image.close()
        return
      case "still":
        stills.get(message.id)?.(message.image)
        stills.delete(message.id)
        return
      case "looked":
        looks.get(message.id)?.(message.seen)
        looks.delete(message.id)
        return
      case "drawn":
        partly.set(message.key, message.done)
        break
      case "ready":
        done.add(message.key)
        partly.delete(message.key)
        tellPlayer()
        waiting?.left.delete(message.key)
        if (waiting?.left.size === 0) waiting.whole.resolve(undefined)
        break
      case "failed":
        drawing = false
        if (message.key !== null) waiting?.whole.reject(new Error(message.reason))
        on({ kind: "failed", reason: message.reason })
        return
    }
    on({ kind: "ready", share: shareOf(pieces) })
    waiting?.tell()
  }

  player.addEventListener("message", ({ data }: MessageEvent<FromPlayer>) => {
    switch (data.kind) {
      case "frame":
        if (mode === "kept" && (clock.playing() || data.frame === Math.floor(frameNow()))) paint(data.image)
        else data.image.close()
        return
      case "missing":
        done.delete(data.key)
        drawRest()
        show(true)
        return
      case "failed":
        on({ kind: "failed", reason: data.reason })
    }
  })

  function shareOf(all: readonly Piece[]): number {
    const whole = all.reduce((sum, { drawn }) => sum + drawn, 0)
    return all.reduce((sum, { key, drawn }) => sum + drawn * (done.has(key) ? 1 : (partly.get(key) ?? 0)), 0) / whole
  }

  const sceneOf = ({ bpm, fps, shape, material }: Film) => ({ bpm, fps, shape, material })

  function tellPlayer() {
    askPlayer({
      kind: "list",
      list: pieces.filter(({ key }) => done.has(key)).map(({ key, at, frames }) => ({ key, at, frames })),
    })
  }

  function drawRest() {
    const now = frameNow()
    const far = ({ at, frames }: Piece) => (at + frames > now ? at - now : last + at)
    const { film: from, pieces: all, quality: wanted } = extra ?? { film, pieces, quality }
    const left = all.filter(({ key }) => !done.has(key)).sort((a, b) => far(a) - far(b))
    drawer.ask({ kind: "pieces", scene: sceneOf(from), pieces: left, quality: wanted })
  }

  function show(again = false) {
    const frame = Math.floor(frameNow())
    if (frame === shownAt && !again) return
    const piece = pieceAt(pieces, frame)
    if (piece === undefined) return
    shownAt = frame
    on({ kind: "frame", frame })
    if (done.has(piece.key)) {
      mode = "kept"
      askPlayer({ kind: "frame", frame })
      return
    }
    mode = "live"
    const rests = !clock.playing()
    if (!rests && drawing) return
    drawing = true
    drawer.ask({
      kind: "live",
      ask: {
        scene: sceneOf(film),
        shot: piece.shot,
        frame: piece.from + frame - piece.at,
        shown: ++asked,
        size: { width: canvas.width, height: canvas.height },
        budget: rests ? patience : (liveShare * 1000) / film.fps,
        rests,
      },
    })
  }

  function stop() {
    if (!clock.playing()) return
    clock.stop()
    on({ kind: "stopped", frame: Math.floor(frameNow()) })
    show(true)
  }

  function tick() {
    if (closed || !clock.playing()) return
    show()
    if (clock.at() >= ends) stop()
    else requestAnimationFrame(tick)
  }
  let ends = 0

  function remix(wait: number) {
    if (sound === undefined) return
    clearTimeout(hushed)
    hushed = setTimeout(() => {
      const now = film
      const mine = sound(now, clock.context)
      mixing = mine
      mine.then(
        (mixed) => {
          if (mixing === mine && !closed) clock.use(mixed)
        },
        (error: unknown) => {
          on({ kind: "failed", reason: String(error) })
        },
      )
    }, wait)
  }

  async function set(next: Film) {
    const mine = ++edit
    const wanted = next.shape === film.shape && next.fps === film.fps ? quality : await qualityFor(next, short, most)
    const cut = await piecesOf(next, wanted)
    if (mine !== edit || closed) return
    const at = frameNow() / next.fps
    film = next
    quality = wanted
    pieces = cut
    last = lengthOf(next)
    ends = Math.min(ends, last / next.fps)
    if (!clock.playing()) clock.seek(Math.min(at, (last - 1) / next.fps))
    tellPlayer()
    show(true)
    on({ kind: "ready", share: shareOf(pieces) })
    clearTimeout(settling)
    settling = setTimeout(drawRest, settles)
  }

  async function look(x: number, y: number): Promise<Seen> {
    const frame = Math.floor(frameNow())
    const piece = pieceAt(pieces, frame)
    if (piece === undefined) return { boxes: [], hit: null }
    const id = ++asked
    const { promise, resolve } = later<Seen>()
    looks.set(id, resolve)
    drawer.ask({
      kind: "look",
      ask: { scene: sceneOf(film), id, shot: piece.shot, frame: piece.from + frame - piece.at, x, y },
    })
    return promise
  }

  async function exported({ short: wish = short, signal, onProgress = () => undefined }: ExportWish = {}) {
    await setting
    signal?.throwIfAborted()
    if (extra !== null) throw new Error("the film is being exported already")
    const now = film
    const wanted = wish === short ? quality : await qualityFor(now, wish, most)
    const all = await piecesOf(now, wanted)
    const whole = later<undefined>()
    const held = await keptKeys()
    for (const { key } of all) if (!held.has(key)) done.delete(key)
    const left = new Set(all.filter(({ key }) => !done.has(key)).map(({ key }) => key))
    const tell = () => {
      onProgress(shareOf(all))
    }
    const halt = () => {
      whole.reject(signal?.reason)
    }
    signal?.addEventListener("abort", halt)
    try {
      tell()
      if (left.size > 0) {
        waiting = { left, whole, tell }
        extra = { film: now, pieces: all, quality: wanted }
        drawRest()
        await whole.promise
      }
      const mixed = sound === undefined ? null : await sound(now, clock.context)
      return await join(all, now.fps, mixed, signal)
    } finally {
      signal?.removeEventListener("abort", halt)
      waiting = null
      extra = null
      if (left.size > 0 && !closed) drawRest()
    }
  }

  let setting = set(film)
  await setting
  remix(0)

  return {
    set(next) {
      setting = set(next).catch((error: unknown) => {
        on({ kind: "failed", reason: String(error) })
      })
      remix(quietly)
    },
    async play(from = frameNow() >= last - 1 ? 0 : frameNow(), to = last) {
      ends = to / film.fps
      const already = clock.playing()
      await clock.start(from / film.fps, ends)
      if (!already) requestAnimationFrame(tick)
    },
    pause: stop,
    seek(frame) {
      clock.seek(Math.min(last - 1, Math.max(0, frame)) / film.fps)
      show(true)
    },
    touch(frame) {
      clock.touch(frame / film.fps)
    },
    frame: frameNow,
    playing: clock.playing,
    async draw(shot, frame, size, passes = 4) {
      const id = ++asked
      const { promise, resolve } = later<ImageBitmap | null>()
      stills.set(id, resolve)
      drawer.ask({ kind: "still", ask: { scene: sceneOf(film), id, shot, frame, size, passes } })
      return promise
    },
    boxes: async () => (await look(-1, -1)).boxes,
    pick: async (x, y) => (await look(x, y)).hit,
    export: exported,
    async close() {
      closed = true
      clearTimeout(settling)
      clearTimeout(hushed)
      drawer.close()
      player.terminate()
      await clock.close()
    },
  }
}
