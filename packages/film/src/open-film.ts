import { asPlayed, checkFilm, checkShot, type Film, type FilmShot, isFlat, lengthOf, sceneOf } from "./film.js"
import { layersIn, type Placed } from "./flat/under.js"
import type { FlatShot } from "./flat/shot.js"
import type { Flashing } from "./keep/flash-watch.js"
import { flashesAcross } from "./keep/flashes.js"
import { join, voiceLateness } from "./keep/join.js"
import { type Piece, pieceAt, piecesOf, type Quality } from "./keep/pieces.js"
import { keptKeys } from "./keep/store.js"
import type { Size } from "./light/show.js"
import { type Later, later } from "./later.js"
import type { Media } from "./photo/sources.js"
import { asksOf } from "./play/asks.js"
import { clockOf } from "./play/clock.js"
import { crewOf } from "./play/crew.js"
import { type Icon, namedIcon } from "./play/drawer.js"
import { latest } from "./play/latest.js"
import { type Cost, paceOf } from "./play/pace.js"
import { qualityFor } from "./play/quality.js"
import { type Trial, trialOf } from "./play/trial.js"
import type { Box } from "./stage/seen.js"
import type { Hit } from "./stage/set.js"
import {
  type FromDrawer,
  type FromPlayer,
  type LookAsk,
  nothingSeen,
  type Seen,
  type ToPlayer,
} from "./work/messages.js"

type FilmNews =
  | { readonly kind: "frame"; readonly frame: number }
  | { readonly kind: "stopped"; readonly frame: number }
  | { readonly kind: "ready"; readonly share: number }
  | { readonly kind: "failed" | "silent"; readonly reason: string }

type FilmSource = {
  readonly film: Film<FilmShot>
  readonly media: Media
  readonly canvas: HTMLCanvasElement
  readonly face?: (family: string) => Promise<Blob>
  readonly icon?: Icon
  readonly short?: number
  readonly passes?: number
  readonly sound?: (
    film: Film<FilmShot>,
    signal: AbortSignal | undefined,
    context: BaseAudioContext,
  ) => Promise<AudioBuffer | null>
  readonly on?: (news: FilmNews) => void
}
type Look = { readonly short?: number; readonly passes?: number }
type Which = { readonly film?: Film<FilmShot> }
type ExportWish = Look &
  Which & {
    readonly signal?: AbortSignal
    readonly onProgress?: (share: number) => void
    readonly onFlashes?: (found: Flashing["found"]) => void
  }
export type OpenFilm = {
  readonly set: (film: Film<FilmShot>, frame?: number) => void
  readonly play: (from?: number, to?: number) => Promise<boolean>
  readonly pause: () => void
  readonly seek: (frame: number) => void
  readonly touch: (frame: number) => void
  readonly loud: (share: number) => void
  readonly frame: () => number
  readonly playing: () => boolean
  readonly draw: (shot: FilmShot, frame: number, size: Size, passes?: number) => Promise<ImageBitmap | null>
  readonly boxes: () => Promise<readonly (Box | null)[]>
  readonly stands: (shot: FilmShot, frame: number) => Promise<Pick<Seen, "boxes" | "letters">>
  readonly pick: (x: number, y: number) => Promise<Hit | null>
  readonly layers: () => Promise<{
    readonly layers: readonly Placed[]
    readonly under: (x: number, y: number) => readonly Placed[]
  }>
  readonly try: (shot: FlatShot | null) => void
  readonly flashes: (look?: Look) => Promise<Flashing>
  readonly estimate: (look?: Look & Which) => Promise<number | null>
  readonly export: (wish?: ExportWish) => Promise<Blob>
  readonly close: () => Promise<void>
}

const settles = 400
const sharpens = 150
const tryBudget = 40
const quietly = 260
const liveShare = 0.8
const patience = 90
const lateness = 0.1
const fewestSamples = 4
const mostSamples = 64

type Waiting = {
  readonly left: Set<string>
  readonly whole: Later<undefined>
  readonly tell: () => void
}

function samplesIn(passes: number): number {
  if (!Number.isFinite(passes)) throw new Error(`no such number of samples: ${passes}`)
  return Math.min(mostSamples, Math.max(fewestSamples, Math.round(passes)))
}

const noIcon = async (name: string): Promise<Blob> => {
  throw new Error(`no icon ${name}`)
}

const noFace = async (family: string): Promise<Blob> => {
  throw new Error(`no typeface ${family}`)
}

export async function openFilm(source: FilmSource): Promise<OpenFilm> {
  const {
    media,
    canvas,
    face = noFace,
    icon = noIcon,
    short = 1080,
    passes: most = 64,
    sound,
    on = () => undefined,
  } = source
  const pen = canvas.getContext("2d", { alpha: false })
  if (pen === null) throw new Error("no canvas")
  let { film } = source
  checkFilm(film)
  const madeAt = async (of: Film<FilmShot>, look: Look = {}) =>
    qualityFor(of, look.short ?? short, look.passes === undefined ? most : samplesIn(look.passes))
  let quality: Quality = await madeAt(film)
  let newest = film
  let pieces: readonly Piece[] = []
  const done = await keptKeys()
  const clock = clockOf()
  const pace = paceOf()
  let edit = 0
  let asked = 0
  let oldest = 0
  let dragged = -1
  let shownAt = -1
  let fed = -1
  let fedAfter = 0
  let last = lengthOf(film)
  let over: string | null = null
  let exporting: readonly Piece[] | null = null
  let running: { readonly work: Promise<Blob>; readonly signal: AbortSignal | undefined } | null = null
  let mode: "live" | "kept" = "live"
  let drawing = false
  let settling: ReturnType<typeof setTimeout> | undefined
  let sharpening: ReturnType<typeof setTimeout> | undefined
  let tried: Trial | null = null
  let landing: Promise<void> = Promise.resolve()
  let hushed: ReturnType<typeof setTimeout> | undefined
  let mixing = new AbortController()
  let waiting: Waiting | null = null
  let extra: { readonly film: Film<FilmShot>; readonly pieces: readonly Piece[]; readonly quality: Quality } | null =
    null
  const partly = new Map<string, number>()
  const asks = asksOf((order) => drawer.ask(order))

  function finish(reason: string) {
    over ??= reason
    mixing.abort()
    asks.end()
    drawing = false
    waiting?.whole.reject(new Error(reason))
  }

  const drawer = crewOf(
    { media, face, icon: namedIcon(icon) },
    heardDrawer,
    () => {
      drawing = false
      asks.again()
      drawRest()
      show(true)
    },
    (reason) => {
      finish(reason)
      on({ kind: "failed", reason })
    },
  )
  const player = new Worker(new URL("./work/play.worker.js", import.meta.url), { type: "module" })
  const askPlayer = (message: ToPlayer) => {
    player.postMessage(message)
  }

  const frameNow = () => Math.min(last - 1, Math.max(0, clock.at() * film.fps + 1e-6))

  const isLate = () => clock.playing() && (fed > shownAt || shownAt - fed > lateness * film.fps)

  function paint(image: ImageBitmap | VideoFrame) {
    pen!.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.close()
  }

  function heardDrawer(message: Exclude<FromDrawer, { kind: "media" | "lost" }>) {
    switch (message.kind) {
      case "live":
        drawing = false
        if (
          (mode === "live" || isLate()) &&
          message.shown > fedAfter &&
          message.shown >= (clock.playing() ? asked - patience : oldest)
        ) {
          oldest = Math.max(oldest, message.shown)
          paint(message.image)
        } else message.image.close()
        return
      case "still":
      case "looked":
        asks.hear(message)
        return
      case "drawn":
        partly.set(message.key, message.done)
        if (message.cost !== null) measure(message.key, message.cost)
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
        if (message.key !== null) partly.delete(message.key)
        if (message.key !== null && waiting?.left.has(message.key) === true)
          waiting.whole.reject(new Error(message.reason))
        on({ kind: "failed", reason: message.reason })
        return
    }
    on({ kind: "ready", share: shareOf(pieces) })
    waiting?.tell()
  }

  player.addEventListener("message", ({ data }: MessageEvent<FromPlayer>) => {
    switch (data.kind) {
      case "frame":
        if (mode === "kept" && (clock.playing() || data.frame === Math.floor(frameNow()))) {
          fed = data.frame
          fedAfter = asked
          paint(data.image)
        } else data.image.close()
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

  player.addEventListener("error", ({ message }) => {
    on({ kind: "failed", reason: message })
  })

  function measure(key: string, cost: Cost) {
    for (const work of [extra, { pieces, quality }]) {
      const piece = work?.pieces.find((each) => each.key === key)
      if (work === null || piece === undefined) continue
      pace.drew(piece.shot, cost, work.quality)
      return
    }
  }

  function shareOf(all: readonly Piece[]): number {
    const whole = all.reduce((sum, { drawn }) => sum + drawn, 0)
    return all.reduce((sum, { key, drawn }) => sum + drawn * (done.has(key) ? 1 : (partly.get(key) ?? 0)), 0) / whole
  }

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
    const waits = tried !== null && extra === null && !clock.playing()
    const left = waits ? [] : all.filter(({ key }) => !done.has(key)).sort((a, b) => far(a) - far(b))
    for (const key of partly.keys()) if (!left.some((each) => each.key === key)) partly.delete(key)
    drawer.ask({
      kind: "pieces",
      scene: sceneOf(from),
      pieces: left.filter(({ key }, at) => left.findIndex((each) => each.key === key) === at),
      quality: wanted,
      spare: [...pieces, ...(exporting ?? [])].map(({ key }) => key),
      now: extra !== null,
    })
  }

  function show(again = false) {
    const frame = Math.floor(frameNow())
    if (frame === shownAt && !again) return
    const piece = pieceAt(pieces, frame)
    if (piece === undefined) return
    shownAt = frame
    on({ kind: "frame", frame })
    const trial = triedFor(piece)
    if (trial === null || dragged !== frame) oldest = asked + 1
    dragged = trial === null ? -1 : frame
    clearTimeout(sharpening)
    const sharpenSoon = (shot: FilmShot) => {
      sharpening = setTimeout(() => {
        if (trial !== triedFor(piece) || frame !== shownAt || clock.playing()) return
        mode = "live"
        askLive(piece, frame, shot, true, patience)
      }, sharpens)
    }
    if (trial !== null) {
      mode = "live"
      askLive(piece, frame, trial, false, tryBudget)
      sharpenSoon(trial)
      return
    }
    if (done.has(piece.key)) {
      mode = "kept"
      askPlayer({ kind: "frame", frame })
      if (!isFlat(piece.shot)) return
      if (!clock.playing()) sharpenSoon(piece.shot)
      else if (isLate()) drawNow(piece, frame)
      return
    }
    mode = "live"
    if (clock.playing()) drawNow(piece, frame)
    else {
      drawing = true
      askLive(piece, frame, piece.shot, true, patience)
    }
  }

  function drawNow(piece: Piece, frame: number) {
    if (drawing) return
    drawing = true
    askLive(piece, frame, piece.shot, false, (liveShare * 1000) / film.fps)
  }

  const triedFor = ({ shot }: Piece) => (clock.playing() ? null : (tried?.shownFor(shot) ?? null))

  function endTrial(trial: Trial | null) {
    if (trial === null || tried !== trial) return
    tried = null
    drawRest()
    show(true)
  }

  function askLive({ from, at }: Piece, frame: number, shot: FilmShot, rests: boolean, budget: number) {
    const size = { width: canvas.width, height: canvas.height }
    const ask = {
      scene: sceneOf(film),
      shot,
      frame: from + frame - at,
      shown: ++asked,
      size,
      budget,
      rests,
      sharp: !clock.playing(),
    }
    drawer.ask({ kind: "live", ask })
  }

  function stop() {
    const was = clock.playing()
    clock.stop()
    if (!was) return
    on({ kind: "stopped", frame: Math.floor(frameNow()) })
    if (tried !== null) drawRest()
    show(true)
  }

  function tick() {
    if (!clock.playing()) return
    show()
    if (clock.at() >= ends) stop()
    else requestAnimationFrame(tick)
  }
  let ends = 0
  let toEnd = true
  let wished: number | null = null

  function remix(wait: number) {
    if (sound === undefined) return
    clearTimeout(hushed)
    mixing.abort()
    hushed = setTimeout(() => {
      mixing = new AbortController()
      const { signal } = mixing
      sound(newest, signal, clock.context).then(
        (mixed) => {
          if (!signal.aborted) clock.use(mixed)
        },
        (error: unknown) => {
          if (!signal.aborted) on({ kind: "silent", reason: String(error) })
        },
      )
    }, wait)
  }

  async function set(next: Film<FilmShot>, trial = tried) {
    checkFilm(next)
    const mine = ++edit
    const wanted = next.shape === film.shape && next.fps === film.fps ? quality : await madeAt(next)
    const cut = await piecesOf(next, wanted)
    if (mine !== edit || over !== null) return
    const at = (wished ?? frameNow()) / next.fps
    if (tried === trial) tried = trial?.after(film, next) ?? null
    film = next
    quality = wanted
    pieces = cut
    last = lengthOf(next)
    const ended = ends
    ends = toEnd ? last / next.fps : Math.min(ends, last / next.fps)
    if (wished !== null || ends !== ended || !clock.playing()) clock.seek(Math.min(at, (last - 1) / next.fps), ends)
    wished = null
    tellPlayer()
    show(true)
    on({ kind: "ready", share: shareOf(pieces) })
    clearTimeout(settling)
    settling = setTimeout(drawRest, settles)
  }

  async function look(x: number, y: number): Promise<Seen> {
    const frame = Math.floor(frameNow())
    const piece = pieceAt(pieces, frame)
    if (piece === undefined) return nothingSeen
    return lookAt({
      scene: sceneOf(film),
      shot: triedFor(piece) ?? piece.shot,
      frame: piece.from + frame - piece.at,
      x,
      y,
    })
  }

  const everything = latest(async () => look(-1, -1))

  async function lookAt(at: Omit<LookAsk, "id">): Promise<Seen> {
    return over === null ? asks.look(at) : nothingSeen
  }

  async function drawnFor(now: Film<FilmShot>, all: readonly Piece[], wanted: Quality, wish: ExportWish) {
    const { signal, onProgress = () => undefined } = wish
    const held = await keptKeys()
    for (const { key } of all) if (!held.has(key)) done.delete(key)
    const left = new Set(all.filter(({ key }) => !done.has(key)).map(({ key }) => key))
    const tell = () => {
      onProgress(shareOf(all))
    }
    signal?.throwIfAborted()
    tell()
    signal?.throwIfAborted()
    if (left.size === 0) {
      drawRest()
      return
    }
    if (over !== null) throw new Error(over)
    const whole = later<undefined>()
    const halt = () => {
      whole.reject(signal?.reason)
    }
    signal?.addEventListener("abort", halt)
    waiting = { left, whole, tell }
    extra = { film: now, pieces: all, quality: wanted }
    try {
      drawRest()
      await whole.promise
    } finally {
      signal?.removeEventListener("abort", halt)
      waiting = null
      extra = null
      if (over === null) drawRest()
    }
  }

  async function exported(wish: ExportWish = {}) {
    while (running?.signal?.aborted === true) await running.work.catch(() => undefined)
    if (over !== null) throw new Error(over)
    if (exporting !== null) throw new Error("the film is being exported already")
    const work = exportOf(wish.film ?? newest, wish)
    running = { work, signal: wish.signal }
    try {
      return await work
    } finally {
      if (running?.work === work) running = null
    }
  }

  async function exportOf(now: Film<FilmShot>, wish: ExportWish) {
    exporting = []
    try {
      checkFilm(now)
      if (sound !== undefined) await voiceLateness()
      const wanted = await madeAt(now, wish)
      const all = await piecesOf(now, wanted)
      exporting = all
      await drawnFor(now, all, wanted, wish)
      const looked = await flashesAcross(all, wanted, now.fps).catch(() => null)
      if (looked !== null) wish.onFlashes?.(looked.found)
      const mixed = sound === undefined ? null : await sound(now, wish.signal, clock.context)
      return await join(all, now.fps, wanted, mixed, wish.signal)
    } finally {
      exporting = null
    }
  }

  let closing: Promise<void> | null = null
  async function close() {
    finish("the film is closed")
    clearTimeout(settling)
    clearTimeout(sharpening)
    clearTimeout(hushed)
    drawer.close()
    player.terminate()
    closing ??= clock.close()
    await closing
  }

  try {
    await set(film)
  } catch (error) {
    await close()
    throw error
  }
  remix(0)

  return {
    set(next, frame) {
      if (over !== null) {
        on({ kind: "failed", reason: over })
        return
      }
      newest = next
      if (frame !== undefined) wished = frame
      const trial = tried
      landing = set(next, trial).catch((error: unknown) => {
        endTrial(trial)
        on({ kind: "failed", reason: String(error) })
      })
      remix(quietly)
    },
    async play(from, to = lengthOf(newest)) {
      ends = to / film.fps
      toEnd = to >= lengthOf(newest)
      const already = clock.playing()
      if (already && from === undefined) {
        clock.seek(wished === null ? clock.at() : wished / film.fps, ends)
        return true
      }
      if (from !== undefined) wished = null
      const started = await clock.start((from ?? (frameNow() >= last - 1 ? 0 : frameNow())) / film.fps, ends)
      if (started && !already) {
        if (tried !== null) drawRest()
        requestAnimationFrame(tick)
      }
      return started
    },
    pause: stop,
    seek(frame) {
      wished = null
      clock.seek(Math.min(last - 1, Math.max(0, frame)) / film.fps)
      show(true)
    },
    touch(frame) {
      clock.touch(frame / film.fps)
    },
    loud: clock.loud,
    frame: frameNow,
    playing: clock.playing,
    async draw(shot, frame, size, passes = 4) {
      if (over !== null) return null
      checkShot(shot)
      return asks.still({ scene: sceneOf(newest), shot: asPlayed(newest, shot), frame, size, passes })
    },
    boxes: async () => (await look(-1, -1)).boxes,
    async stands(shot, frame) {
      checkShot(shot)
      const { boxes, letters } = await lookAt({
        scene: sceneOf(newest),
        shot: asPlayed(newest, shot),
        frame,
        x: -1,
        y: -1,
      })
      return { boxes, letters }
    },
    pick: async (x, y) => (await look(x, y)).hit,
    async layers() {
      for (let seen = null; seen !== landing;) await (seen = landing)
      return layersIn((await everything()).layers)
    },
    try(shot) {
      if (shot !== null) checkShot(shot)
      if (over !== null) return
      if (shot === null) {
        endTrial(tried)
        return
      }
      const begins = tried === null
      tried = trialOf(newest, shot)
      if (begins) drawRest()
      show(true)
    },
    async flashes(look) {
      const now = newest
      checkFilm(now)
      const wanted = await madeAt(now, look)
      return flashesAcross(await piecesOf(now, wanted), wanted, now.fps)
    },
    async estimate(look) {
      const now = look?.film ?? newest
      checkFilm(now)
      const wanted = await madeAt(now, look)
      const all = new Map((await piecesOf(now, wanted)).map((piece) => [piece.key, piece]))
      const left = [...all.values()].filter(({ key }) => !done.has(key))
      const parts = left.map(({ key, shot, drawn }) => ({ shot, drawn, share: 1 - (partly.get(key) ?? 0) }))
      const seconds = pace.secondsFor(parts, wanted)
      return seconds === null ? null : seconds / drawer.hands(left)
    },
    export: exported,
    close,
  }
}
