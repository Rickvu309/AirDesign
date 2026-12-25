import type { Shot } from "../film.js"
import { type Later, later } from "../later.js"
import { cleanCheck } from "../keep/clean.js"
import type { Piece, Quality } from "../keep/pieces.js"
import { pressOf } from "../keep/press.js"
import { yuvOf } from "../keep/yuv.js"
import { openShow, type Size } from "../light/show.js"
import { sizeOf } from "../film.js"
import { openSet } from "../stage/set.js"
import { wordFace } from "../pose/word-points.js"
import { castsOf } from "./casts.js"
import type { FromDrawer, LiveAsk, LookAsk, Scene, StillAsk, ToDrawer } from "./messages.js"
import { pauses } from "./pauses.js"

const scales = [1, 0.5, 0.25]
const sharpening = [8, 24, 64]
const leastPasses = 2
const queuedFrames = 3

const say = (message: FromDrawer, move: Transferable[] = []) => {
  self.postMessage(message, { transfer: move })
}
const canvas = new OffscreenCanvas(16, 16)
canvas.addEventListener("webglcontextlost", () => {
  say({ kind: "lost" })
})
const show = openShow(canvas)
const pause = pauses(show.renderer.getContext() as WebGL2RenderingContext)
const asked = new Map<string, Later<Blob>>()

async function media(id: string): Promise<Blob> {
  const waiting = asked.get(id) ?? later<Blob>()
  if (!asked.has(id)) say({ kind: "media", id })
  asked.set(id, waiting)
  return waiting.promise
}

const casts = castsOf(media)
const set = openSet((material) => casts.of(material))
const opened = later<undefined>()

let live: LiveAsk | null = null
type Rough = { readonly ask: LiveAsk; readonly seen: number }
let rough: Rough | null = null
const stills: StillAsk[] = []
const looks: LookAsk[] = []
let jobs: Piece[] = []
let wanted = new Set<string>()
let spare: ReadonlySet<string> = new Set()
type Work = { readonly scene: Scene; readonly quality: Quality }
let film: { quality: Quality; yuv: ReturnType<typeof yuvOf>; check: ReturnType<typeof cleanCheck> } | null = null
let awaited = false
let working = false
let running = ""
const pace = new Map<number, number>()

const exportWaits = () => awaited && (jobs.length > 0 || wanted.has(running))
const unpolished = () => rough !== null && !exportWaits()
const hurried = () => live !== null || stills.length > 0 || looks.length > 0 || unpolished()

async function stageOf(scene: Scene, shot: Shot, size: Size, whole = false) {
  await opened.promise
  const missing = await casts.missing(scene.material.filter(({ id }) => shot.actors.some(({ cast }) => cast === id)))
  if (whole && missing.length > 0) throw new Error(missing.join(", "))
  for (const reason of missing) say({ kind: "failed", key: null, reason })
  return set.stageFor(scene, shot, size)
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

async function sharpen(ask: LiveAsk, seen = 0) {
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
        return stageOf(scene, shot, size)
      })
    }
    if (show.passesDone() > seen) tellLive(shown)
  }
}

async function polish({ ask, seen }: Rough) {
  show.start("live", await stageOf(ask.scene, ask.shot, ask.size), ask.frame, ask.size)
  await sharpen(ask, seen)
}

async function drawLive(ask: LiveAsk, time: Pick<Performance, "now"> = performance) {
  const { scene, shot, frame, shown, size, budget, rests } = ask
  const scale = scaleFor(budget)
  const stage = await stageOf(scene, shot, size)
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
  await sharpen(ask)
}

async function drawStill({ scene, id, shot, frame, size, passes }: StillAsk) {
  const stage = await stageOf(scene, shot, size)
  show.start("still", stage, frame, size)
  show.more(passes)
  show.end(null)
  const image = canvas.transferToImageBitmap()
  say({ kind: "still", id, image }, [image])
  await pause.untilDrawn()
}

async function find({ scene, id, shot, frame, x, y }: LookAsk) {
  const [width, height] = sizeOf(scene.shape, 360)
  const stage = await stageOf(scene, shot, { width, height })
  stage.pose(frame + 0.5, { when: "alone" })
  const camera = show.still(stage, frame, { width, height })
  say({ kind: "looked", id, seen: { boxes: set.boxes(shot, camera), hit: set.pick(camera, x, y) } })
}

async function errands() {
  while (looks.length > 0 || stills.length > 0) {
    const look = looks.shift()
    if (look !== undefined && !(await attempt(null, async () => find(look))))
      say({ kind: "looked", id: look.id, seen: { boxes: [], hit: null } })
    if (live !== null) return
    const still = stills.shift()
    if (still !== undefined && !(await attempt(null, async () => drawStill(still))))
      say({ kind: "still", id: still.id, image: null })
  }
}

async function hurry() {
  while (hurried()) {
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

async function drawFrame(
  { key, shot }: Piece,
  scene: Scene,
  frame: number,
  made: NonNullable<typeof film>,
): Promise<boolean> {
  const { quality, check, yuv } = made
  show.start("film", await stageOf(scene, shot, quality, true), frame, quality)
  while (show.passesDone() < quality.passes) {
    show.more(Math.min(2, quality.passes - show.passesDone()))
    await pause.untilDrawn()
    if (!wanted.has(key)) return false
    if (hurried())
      await show.aside(async () => {
        await hurry()
        return stageOf(scene, shot, quality, true)
      })
    const done = show.passesDone()
    if (done < 4 || done === quality.passes || !Number.isInteger(Math.log2(done))) continue
    show.end(check.next())
    if (done > 4 && check.clean()) break
  }
  show.end(yuv.picture)
  return true
}

async function drawPiece(piece: Piece, { scene, quality }: Work) {
  const { fps } = scene
  const press = pressOf(quality, fps)
  const made = filmFor(quality)
  try {
    for (let index = 0; index < piece.drawn; index++) {
      if (!(await drawFrame(piece, scene, piece.from + index, made))) return
      const taken = made.yuv.take()
      while (!taken.done()) await pause.turn()
      press.add(taken.frame(Math.round((index * 1e6) / fps), Math.round(1e6 / fps)), index)
      while (press.waiting() > queuedFrames) await pause.turn()
      say({ kind: "drawn", key: piece.key, done: (index + 1) / piece.drawn })
    }
    await press.finish(piece.key, spare)
    say({ kind: "ready", key: piece.key })
  } finally {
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

async function open(face: ArrayBuffer | null) {
  if (face !== null)
    (self as unknown as { readonly fonts: FontFaceSet }).fonts.add(
      await new FontFace(wordFace, face, { weight: "100 900" }).load(),
    )
  opened.resolve(undefined)
}

self.addEventListener("message", ({ data }: MessageEvent<ToDrawer>) => {
  switch (data.kind) {
    case "open":
      void open(data.face).catch((error: unknown) => {
        say({ kind: "failed", key: null, reason: String(error) })
        opened.resolve(undefined)
      })
      return
    case "media":
      if (data.blob === null) asked.get(data.id)?.reject(new Error(`no picture ${data.id}`))
      else asked.get(data.id)?.resolve(data.blob)
      asked.delete(data.id)
      return
    case "pieces":
      wanted = new Set(data.pieces.map(({ key }) => key))
      jobs = data.pieces.filter(({ key }) => key !== running)
      spare = new Set(data.spare)
      task = { scene: data.scene, quality: data.quality }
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
  }
  void work()
})
