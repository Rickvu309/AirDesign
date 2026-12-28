import { framesIn, isFlat, type Scene, type Shot, sizeOf } from "../film.js"
import { type Later, later } from "../later.js"
import { byHand, isBlack, looker } from "../keep/by-hand.js"
import { cleanCheck } from "../keep/clean.js"
import type { Piece, Quality } from "../keep/pieces.js"
import { pressOf } from "../keep/press.js"
import { keep } from "../keep/store.js"
import { type Picture, yuvOf } from "../keep/yuv.js"
import { openShow, type Size } from "../light/show.js"
import { type Cost, swiftPasses } from "../play/pace.js"
import { openSet } from "../stage/set.js"
import { momentIn } from "../flat/moment.js"
import type { FlatShot } from "../flat/shot.js"
import { castsOf, type Detail, type Ready } from "./casts.js"
import { flatsOf } from "./flats.js"
import {
  type FromDrawer,
  type LiveAsk,
  type LookAsk,
  nothingSeen,
  type PictureAsk,
  type StillAsk,
  type ToDrawer,
} from "./messages.js"
import { pauses } from "./pauses.js"
import { watchOf } from "./watch.js"

const scales = [1, 0.5, 0.25]
const sharpening = [8, 24, 64]
const leastPasses = 2
const firstLook = 4
const queuedFrames = 3
const flatSamples = 64
const roughFor = ({ width, height, passes }: Quality): Detail => ({
  whole: false,
  short: Math.min(540, width, height),
  passes: Math.min(8, passes),
})
let roughly: Detail = { whole: false, short: 540, passes: 8 }
const closeOf = ({ width, height }: Size, passes: number): Detail => {
  const short = Math.min(1440, width, height)
  return short > roughly.short ? { whole: false, short, passes: Math.min(32, Math.max(8, passes)) } : roughly
}
const fullOf = ({ width, height, passes }: Quality): Detail => ({
  whole: true,
  short: Math.min(1440, width, height),
  passes: Math.min(32, passes),
})

const canvas = new OffscreenCanvas(16, 16)
const show = openShow(canvas)
const gl = show.renderer.getContext() as WebGL2RenderingContext
const say = (message: FromDrawer, move: Transferable[] = []) => {
  if (gl.isContextLost() && message.kind !== "lost") return
  self.postMessage(message, { transfer: move })
}
canvas.addEventListener("webglcontextlost", () => {
  say({ kind: "lost" })
})
const pause = pauses(gl)
const asked = new Map<string, Later<Blob>>()

async function media(id: string): Promise<Blob> {
  const waiting = asked.get(id) ?? later<Blob>()
  if (!asked.has(id)) say({ kind: "media", id })
  asked.set(id, waiting)
  return waiting.promise
}

const set = openSet()
const ready = castsOf(media, shownStill, set.forget)
const { drawFlat, standsStill } = flatsOf(media)

let live: LiveAsk | null = null
type StageAsk = LiveAsk & { readonly shot: Shot }
type Rough = { readonly ask: StageAsk; readonly seen: number }
let rough: Rough | null = null
const stills: StillAsk[] = []
const looks: LookAsk[] = []
const pictures: PictureAsk[] = []
let jobs: Piece[] = []
let wanted = new Set<string>()
const ended: string[] = []
let spare: ReadonlySet<string> = new Set()
type Work = { readonly scene: Scene; readonly quality: Quality }
let film: { quality: Quality; yuv: ReturnType<typeof yuvOf>; check: ReturnType<typeof cleanCheck> } | null = null
let awaited = false
let flatSheet: OffscreenCanvas | null = null
let helper: { readonly of: Size; readonly picture: ReturnType<typeof byHand> } | null = null
const looksBlack = looker()
let working = false
const watch = watchOf()
let running = ""
const pace = new Map<number, number>()
const flatPace = new Map<number, number>()
type FlatAsk = Pick<LiveAsk, "scene" | "frame"> & { readonly shot: FlatShot }

const exportWaits = () => awaited && (jobs.length > 0 || wanted.has(running))
const unpolished = () => rough !== null && !exportWaits()
const hurried = () => live !== null || stills.length > 0 || looks.length > 0 || pictures.length > 0 || unpolished()

async function stageOf(scene: Scene, shot: Shot, frame: number, size: Size, detail = roughly) {
  const { castFor: found, letters } = await readyFor(scene, shot, frame, detail)
  return set.stageFor(scene, shot, found, letters, size)
}

async function readyFor(scene: Scene, shot: Shot, frame: number, detail: Detail): Promise<Ready> {
  const found = await ready(scene, shot, detail)
  const { play, missing } = found
  if (detail.whole && missing.length > 0) throw new Error(missing.join(", "))
  for (const reason of missing) say({ kind: "failed", key: null, reason })
  await play(frame)
  return found
}

let inTurn: Promise<unknown> = Promise.resolve()

const lifted = (sheet: OffscreenCanvas) => sheet.transferToImageBitmap()

async function flatStill(scene: Scene, shot: FlatShot, beat: number, { short, passes }: Detail): Promise<ImageBitmap> {
  const [width, height] = sizeOf(scene.shape, short)
  const frame = Math.floor(framesIn(scene, Math.min(beat, shot.beats)) + 1e-6)
  const size = { width, height }
  const { taken, missing } = await drawFlat("seen", {
    scene,
    shot,
    frame,
    size,
    most: passes,
    again: true,
    take: lifted,
  })
  if (missing.length > 0) throw new Error(missing.join(", "))
  return taken
}

async function shownStill(scene: Scene, id: string, beat: number, detail: Detail): Promise<ImageBitmap> {
  const shot = scene.shown.find((each) => each.id === id)
  if (shot === undefined) throw new Error("this shot is gone")
  if (isFlat(shot)) return flatStill(scene, shot, beat, detail)
  const { castFor: found, letters, play, missing } = await ready(scene, shot, detail)
  if (missing.length > 0) throw new Error(missing.join(", "))
  const { short, passes } = detail
  const [width, height] = sizeOf(scene.shape, short)
  const frame = Math.floor(framesIn(scene, Math.min(beat, shot.beats)) + 1e-6)
  const drawn = inTurn.then(async () => {
    await play(frame)
    const stage = set.stageFor(scene, shot, found, letters, { width, height })
    show.start("shown", stage, frame, { width, height })
    while (show.passesDone() < passes) {
      show.more(leastPasses)
      await pause.untilDrawn()
    }
    show.end(null)
    return canvas.transferToImageBitmap()
  })
  inTurn = drawn.catch(() => undefined)
  return drawn
}

const scaled = ({ width, height }: Size, by: number): Size => ({
  width: Math.max(8, Math.round(width * by)),
  height: Math.max(8, Math.round(height * by)),
})

const scaleFor = (budget: number) =>
  scales.find((scale) => (pace.get(scale) ?? 0) * leastPasses <= budget) ?? scales.at(-1)!

function tellLive(shown: number) {
  show.end(null)
  const image = canvas.transferToImageBitmap()
  say({ kind: "live", shown, image }, [image])
}

async function sharpen(ask: StageAsk, seen = 0) {
  const { scene, shot, shown, size } = ask
  for (const enough of sharpening) {
    while (show.passesDone() < enough) {
      show.more(leastPasses)
      await pause.untilDrawn()
      if (live !== null) return
      const done = show.passesDone()
      if (done >= sharpening[0]! && done < sharpening.at(-1)! && exportWaits()) {
        rough = { ask, seen: Math.max(done, seen) }
        if (done > seen) tellLive(shown)
        return
      }
      if (!hurried()) continue
      await show.aside(async () => {
        await errands()
        return stageOf(scene, shot, ask.frame, size)
      })
    }
    if (show.passesDone() > seen) tellLive(shown)
  }
}

async function polish({ ask, seen }: Rough) {
  show.start("live", await stageOf(ask.scene, ask.shot, ask.frame, ask.size), ask.frame, ask.size)
  await sharpen(ask, seen)
}

async function seenFlat(ask: FlatAsk & { readonly sharp?: boolean }, size: Size, most: number): Promise<ImageBitmap> {
  const again = most === flatSamples
  const { taken, missing } = await drawFlat("seen", { ...ask, size, most, again, take: lifted })
  for (const reason of missing) say({ kind: "failed", key: null, reason })
  return taken
}

async function liveFlat(ask: LiveAsk & FlatAsk, time: Pick<Performance, "now">) {
  const { shown, size, budget, rests } = ask
  const scale = rests ? 1 : (scales.find((each) => (flatPace.get(each) ?? 0) <= budget) ?? scales.at(-1)!)
  const began = time.now()
  const image = await seenFlat(ask, scaled(size, scale), rests ? flatSamples : firstLook * 2)
  say({ kind: "live", shown, image }, [image])
  if (rests) return
  const spent = time.now() - began
  flatPace.set(scale, (flatPace.get(scale) ?? spent) * 0.6 + spent * 0.4)
}

async function drawLive(ask: LiveAsk, time: Pick<Performance, "now"> = performance) {
  const { scene, shot, frame, shown, size, budget, rests } = ask
  if (isFlat(shot)) {
    await liveFlat({ ...ask, shot }, time)
    return
  }
  const scale = scaleFor(budget)
  const stage = await stageOf(scene, shot, frame, size)
  const began = time.now()
  show.start("live", stage, frame, scaled(size, scale))
  const passes = Math.min(8, Math.max(leastPasses, Math.floor(budget / (pace.get(scale) ?? budget))))
  show.more(passes)
  tellLive(shown)
  await pause.untilDrawn()
  const each = (time.now() - began) / passes
  pace.set(scale, (pace.get(scale) ?? each) * 0.6 + each * 0.4)
  if (!rests) return
  if (scale < 1) show.start("live", stage, frame, size)
  await sharpen({ ...ask, shot })
}

async function drawStill({ scene, id, shot, frame, size, passes }: StillAsk) {
  if (isFlat(shot)) {
    const image = await seenFlat({ scene, shot, frame }, size, Math.max(passes, swiftPasses))
    say({ kind: "still", id, image }, [image])
    return
  }
  const stage = await stageOf(scene, shot, frame, size, closeOf(size, passes))
  show.start("still", stage, frame, size)
  show.more(passes)
  show.end(null)
  const image = canvas.transferToImageBitmap()
  say({ kind: "still", id, image }, [image])
  await pause.untilDrawn()
}

async function drawPicture({ scene, id, shots, short }: PictureAsk) {
  const moment = momentIn(shots)
  const shot = shots.find((each) => each.id === moment?.shot)
  if (moment === null || shot === undefined) {
    say({ kind: "still", id, image: null })
    return
  }
  const [width, height] = sizeOf(scene.shape, short)
  const frame = Math.floor(framesIn(scene, moment.beat) + 1e-6)
  const image = await seenFlat({ scene, shot, frame, sharp: true }, { width, height }, flatSamples)
  say({ kind: "still", id, image }, [image])
}

async function find({ scene, id, shot, frame, x, y }: LookAsk) {
  const [width, height] = sizeOf(scene.shape, 360)
  const stage = await stageOf(scene, shot, frame, { width, height })
  stage.pose(frame + 0.5, { when: "alone" })
  const camera = show.still(stage, frame, { width, height })
  say({
    kind: "looked",
    id,
    seen: { boxes: set.boxes(shot, camera), letters: set.letterBoxes(camera), hit: set.pick(camera, x, y), layers: [] },
  })
}

async function errands() {
  while (looks.length > 0 || stills.length > 0) {
    const look = looks.shift()
    if (look !== undefined && !(await attempt(null, async () => find(look))))
      say({ kind: "looked", id: look.id, seen: nothingSeen })
    if (live !== null) return
    const still = stills.shift()
    if (still !== undefined && !(await attempt(null, async () => drawStill(still))))
      say({ kind: "still", id: still.id, image: null })
  }
  const picture = pictures.shift()
  if (picture !== undefined && !(await attempt(null, async () => drawPicture(picture))))
    say({ kind: "still", id: picture.id, image: null })
}

async function hurry() {
  while (hurried()) {
    await pause.turn()
    const now = live
    live = null
    if (now !== null) await attempt(null, async () => drawLive(now))
    await errands()
    const left = rough
    if (left === null || live !== null || exportWaits()) continue
    rough = null
    await attempt(null, async () => polish(left))
  }
}

async function attempt(key: string | null, work: () => Promise<void>): Promise<boolean> {
  try {
    await work()
    return true
  } catch (error) {
    if (key !== null) ended.push(key)
    say({ kind: "failed", key, reason: String(error) })
    return false
  }
}

function filmFor(quality: Quality) {
  if (film?.quality.width !== quality.width || film.quality.height !== quality.height) {
    film?.yuv.free()
    film?.check.free()
    const { width, height } = quality
    film = { quality, yuv: yuvOf(show, width, height), check: cleanCheck(show, width, height) }
  }
  film.quality = quality
  return film
}

async function flatFrame(ask: FlatAsk, key: string, { quality, yuv }: NonNullable<typeof film>, first: boolean) {
  if (hurried()) await watch.away(hurry)
  if (!wanted.has(key)) return null
  const began = watch.at()
  if (!first && (await standsStill(ask.scene, ask.shot, ask.frame)))
    return { drawing: watch.at() - began, passes: 1, swift: false, still: true }
  const most = quality.passes < swiftPasses ? swiftPasses : flatSamples
  const { steps, missing } = await drawFlat("film", {
    ...ask,
    size: quality,
    most,
    again: true,
    take: (sheet) => {
      flatSheet = sheet
      show.flat(sheet, yuv.picture)
    },
  })
  if (missing.length > 0) throw new Error(missing.join(", "))
  return { drawing: watch.at() - began, passes: steps, swift: false, still: false }
}

async function drawFrame(
  { key, shot, from }: Piece,
  scene: Scene,
  frame: number,
  made: NonNullable<typeof film>,
): Promise<(Omit<Cost, "around"> & { readonly still: boolean }) | null> {
  const { quality, check, yuv } = made
  if (isFlat(shot)) return flatFrame({ scene, shot, frame }, key, made, frame === from)
  const stage = await stageOf(scene, shot, frame, quality, fullOf(quality))
  const least = Math.min(quality.passes, stage.samples ?? 0)
  let limit = quality.passes
  let swift = false
  show.start("film", stage, frame, quality)
  const began = watch.at()
  while (show.passesDone() < limit) {
    show.more(Math.min(2, limit - show.passesDone()))
    await pause.untilDrawn()
    if (!wanted.has(key)) return null
    if (hurried()) {
      await watch.away(async () =>
        show.aside(async () => {
          await hurry()
          return stageOf(scene, shot, frame, quality, fullOf(quality))
        }),
      )
    }
    const done = show.passesDone()
    if (done < firstLook || done >= Math.max(limit, swiftPasses) || !Number.isInteger(Math.log2(done))) continue
    show.end(check.next())
    if (done === firstLook) continue
    const seen = check.look()
    if (done === firstLook * 2 && seen.swift) {
      swift = true
      limit = Math.max(limit, swiftPasses)
    }
    if (seen.clean && done >= Math.max(least, swift ? swiftPasses : 0)) break
  }
  show.end(yuv.picture)
  return { drawing: watch.at() - began, passes: show.passesDone(), swift, still: false }
}

function seenRight(picture: Picture, { width, height }: Quality): Picture {
  if (flatSheet === null || !isBlack(picture.glance) || looksBlack(flatSheet)) return picture
  if (helper?.of.width !== width || helper.of.height !== height)
    helper = { of: { width, height }, picture: byHand(width, height) }
  picture.frame.close()
  return helper.picture(flatSheet)
}

async function drawPiece(piece: Piece, { scene, quality }: Work) {
  const { fps } = scene
  const press = pressOf(quality, fps)
  const made = filmFor(quality)
  let mark = watch.at()
  let last: Picture | null = null
  try {
    for (let index = 0; index < piece.drawn; index++) {
      const drawn = await drawFrame(piece, scene, piece.from + index, made)
      if (drawn === null) return
      const { still, ...drew } = drawn
      if (!still || last === null) {
        const taken = made.yuv.take()
        await pause.until(taken.done)
        last?.frame.close()
        last = isFlat(piece.shot) ? seenRight(taken.picture(), quality) : taken.picture()
      }
      const shown = { timestamp: Math.round((index * 1e6) / fps), duration: Math.round(1e6 / fps) }
      press.add({ ...last, frame: new VideoFrame(last.frame, shown) }, index)
      while (press.waiting() > queuedFrames) {
        await watch.away(hurry)
        await pause.turn()
      }
      const now = watch.at()
      const around = now - mark - drew.drawing
      const cost = index === 0 && piece.drawn > 1 ? null : { ...drew, around }
      mark = now
      say({ kind: "drawn", key: piece.key, done: (index + 1) / piece.drawn, cost })
    }
    if (gl.isContextLost()) return
    await keep(piece.key, await press.finish(), spare)
    ended.push(piece.key)
    say({ kind: "ready", key: piece.key })
  } finally {
    last?.frame.close()
    press.drop()
  }
}

let task: Work | null = null

async function work() {
  if (working) return
  working = true
  for (;;) {
    await hurry()
    const piece = jobs.shift()
    if (piece === undefined || task === null) break
    const now = task
    running = piece.key
    await attempt(piece.key, async () => drawPiece(piece, now))
    running = ""
    await pause.turn()
  }
  working = false
}

self.addEventListener("message", ({ data }: MessageEvent<ToDrawer>) => {
  switch (data.kind) {
    case "media":
      if (data.blob === null) asked.get(data.id)?.reject(new Error(`no picture ${data.id}`))
      else asked.get(data.id)?.resolve(data.blob)
      asked.delete(data.id)
      return
    case "pieces":
      wanted = new Set(data.pieces.map(({ key }) => key))
      jobs = data.pieces.filter(({ key }) => key !== running && !ended.includes(key, data.heard))
      spare = new Set(data.spare)
      task = { scene: data.scene, quality: data.quality }
      roughly = roughFor(data.quality)
      awaited = data.now
      break
    case "live":
      live = data.ask
      rough = null
      break
    case "still":
      stills.push(data.ask)
      break
    case "look":
      looks.push(data.ask)
      break
    case "picture":
      pictures.push(data.ask)
      break
  }
  void work()
})
