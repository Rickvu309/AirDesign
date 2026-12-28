import type { FlatShot } from "../flat/shot.js"
import type { Tools } from "../flat/brush.js"
import type { Picture } from "../flat/fills.js"
import { around } from "../flat/geometry.js"
import type { Icon } from "../flat/icons.js"
import { drawnIn, playedOf, playerOf } from "../flat/played.js"
import { stillOf } from "../flat/still.js"
import { facesIn, openTypeface } from "../flat/typeface.js"
import { iconId, iconsIn, imagesIn, unwritable } from "../flat/wants.js"
import { beatsIn, type Scene } from "../film.js"
import type { Size } from "../light/show.js"
import { type Clip, clipOf, moves } from "../photo/clip.js"
import type { Media } from "../photo/sources.js"
import { faceMark, iconMark, type Seen } from "./messages.js"
import { rollsIn, screensOf } from "./recordings.js"

const heldPainters = 3
const heldPictures = 32
const heldReaders = 2
const shutterOpen = 0.5
const glance = 1e-4

const tools: Tools = {
  sheet: (width, height) => new OffscreenCanvas(width, height),
  path: (d) => new Path2D(d),
}

type Use = "film" | "seen"
type Drawn<Taken> = { readonly taken: Taken; readonly steps: number; readonly missing: readonly string[] }
type Held = {
  readonly player: ReturnType<typeof playerOf>
  readonly missing: readonly string[]
  readonly screens: ReturnType<typeof screensOf> | null
  readonly still: ReturnType<typeof stillOf>
}

function heldFor<Value>(most: number, dropped: (value: Value) => void = () => undefined) {
  const all = new Map<string, Promise<Value>>()
  const drop = (key: string) => {
    void all.get(key)?.then(dropped, () => undefined)
    all.delete(key)
  }
  const get = async (key: string, make: () => Promise<Value>): Promise<Value> => {
    const found = all.get(key) ?? make()
    all.delete(key)
    all.set(key, found)
    found.catch(() => all.delete(key))
    for (const old of all.keys()) {
      if (all.size <= most) break
      drop(old)
    }
    return found
  }
  return { get, forget: drop }
}

const shutter = (scene: Scene, frame: number, lasts = shutterOpen) => ({
  open: beatsIn(scene, frame + 0.5 - lasts / 2),
  close: beatsIn(scene, frame + 0.5 + lasts / 2),
})

export function flatsOf(media: Media) {
  const files = new Map<string, Uint8Array>()
  const typeface = openTypeface(files)
  const picture = heldFor<Picture | Blob>(heldPictures)
  const icon = heldFor<Icon>(heldPictures * 4)
  const painter = heldFor<Held>(heldPainters, ({ screens }) => {
    void inTurn.then(() => screens?.leave())
  })
  const names = new WeakMap<FlatShot, string>()
  const canvases = new Map<Use, OffscreenCanvas>()
  let inTurn: Promise<unknown> = Promise.resolve()

  const nameOf = (shot: FlatShot) => {
    const name = names.get(shot) ?? JSON.stringify(shot)
    names.set(shot, name)
    return name
  }

  async function pictureOf(id: string): Promise<Picture | Blob> {
    const file = await media(id)
    if (await moves(file)) return file
    const source = await createImageBitmap(file)
    return { source, width: source.width, height: source.height }
  }

  async function iconOf(id: string): Promise<Icon> {
    const file = await media(id)
    if (file.type !== "application/json") {
      const drawn = await pictureOf(id)
      return drawn instanceof Blob ? { shapes: [] } : { picture: drawn }
    }
    return { shapes: JSON.parse(await file.text()) }
  }

  async function made(asked: FlatShot): Promise<Held> {
    const missing: string[] = []
    const gather = async <Value>(ids: Iterable<string>, get: (id: string) => Promise<Value>) => {
      const found = new Map<string, Value>()
      const each = [...new Set(ids)].map(async (id) => {
        try {
          found.set(id, await get(id))
        } catch (error) {
          missing.push(`${id}: ${String(error)}`)
        }
      })
      await Promise.all(each)
      return found
    }
    const shown = [asked, asked.before, asked.next].filter((each) => each !== undefined)
    const pictures = await gather(
      shown.flatMap((each) => [...imagesIn(each)]),
      async (id) => picture.get(id, async () => pictureOf(id)),
    )
    const films = new Map([...pictures].flatMap(([id, file]) => (file instanceof Blob ? [[id, file] as const] : [])))
    const open = async (id: string): Promise<Clip> => clipOf(films.get(id)!, undefined, heldReaders)
    const opened = await gather(films.keys(), open)
    const { shot, rolls } = rollsIn(asked, opened)
    const screens = screensOf(rolls, open, opened)
    const played = playedOf(shot)
    const all = drawnIn(played)
    const families = new Set(all.flatMap(({ layers }) => [...facesIn(layers).keys()]))
    const [icons] = await Promise.all([
      gather(
        all.flatMap((each) => [...iconsIn(each)]),
        async (id) => icon.get(id, async () => iconOf(`${iconMark}${id}`)),
      ),
      ...[...families].map(async (family) => {
        if (files.has(family)) return
        files.set(family, new Uint8Array(await (await media(`${faceMark}${family}`)).arrayBuffer()))
      }),
    ])
    const letters = await typeface
    missing.push(...all.flatMap((each) => unwritable(each, letters)))
    const art = {
      typeface: letters,
      pictures: (id: string) => {
        const still = pictures.get(id)
        return still instanceof Blob ? undefined : (still ?? screens.picture(id))
      },
      icons: (name: string, tint: string | undefined) =>
        icons.get(iconId(name, tint)) ?? [...icons].find(([id]) => id.startsWith(iconId(name)))?.[1],
    }
    return {
      player: playerOf(played, tools, art),
      missing,
      screens: rolls.size === 0 ? null : screens,
      still: stillOf(played),
    }
  }

  function canvasFor(use: Use, { width, height }: Size): OffscreenCanvas {
    const held = canvases.get(use)
    if (held?.width === width && held.height === height) return held
    const canvas = new OffscreenCanvas(width, height)
    canvases.set(use, canvas)
    return canvas
  }

  async function standsStill(scene: Scene, shot: FlatShot, frame: number): Promise<boolean> {
    const { still, screens, missing } = await painter.get(nameOf(shot), async () => made(shot))
    return (
      screens === null && missing.length === 0 && still(shutter(scene, frame - 1).open, shutter(scene, frame).close)
    )
  }

  async function drawFlat<Taken>(
    use: Use,
    {
      scene,
      shot,
      frame,
      size,
      most,
      again,
      sharp = false,
      take,
    }: {
      readonly scene: Scene
      readonly shot: FlatShot
      readonly frame: number
      readonly size: Size
      readonly most: number
      readonly again: boolean
      readonly sharp?: boolean
      readonly take: (sheet: OffscreenCanvas) => Taken
    },
  ): Promise<Drawn<Taken>> {
    const held = await painter.get(nameOf(shot), async () => made(shot))
    const { missing } = held
    if (again && missing.length > 0) painter.forget(nameOf(shot))
    const sheet = canvasFor(use, size)
    const { open, close } = shutter(scene, frame, sharp ? glance : shutterOpen)
    const draw = () => {
      const steps = held.player.draw(sheet.getContext("2d")!, size, { open, close, most })
      return { taken: take(sheet), steps, missing }
    }
    const { screens } = held
    if (screens === null) return draw()
    const drawn = inTurn.then(async () => {
      const lost = await screens.turn(beatsIn(scene, frame + 0.5), 60 / scene.bpm)
      return { ...draw(), missing: [...missing, ...lost] }
    })
    inTurn = drawn.catch(() => undefined)
    return drawn
  }

  async function findFlat(scene: Scene, shot: FlatShot, frame: number, at: { x: number; y: number }): Promise<Seen> {
    const { player } = await painter.get(nameOf(shot), async () => made(shot))
    const beat = beatsIn(scene, frame + 0.5)
    const outer = player.outerAt(beat)
    const [width, height] = [1, shot.size.h / shot.size.w]
    const ids = shot.layers.map(({ id }) => id)
    const boxes = player.painter.cornersOf(ids, { width, height }, beat, outer).map((corners) => {
      if (corners === null) return null
      const { x, y, w, h } = around(corners)
      return { x, y: y / height, width: w, height: h / height }
    })
    const slot = boxes.findLastIndex(
      (box) =>
        box !== null && at.x >= box.x && at.x <= box.x + box.width && at.y >= box.y && at.y <= box.y + box.height,
    )
    return { boxes, letters: [], hit: slot < 0 ? null : { slot }, layers: player.placed(beat) }
  }

  return { drawFlat, findFlat, standsStill }
}
