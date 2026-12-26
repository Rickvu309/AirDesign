import type { FlatShot } from "../flat/shot.js"
import type { Brush, Tools } from "../flat/brush.js"
import { joinerOf } from "../flat/join/joiner.js"
import type { Moment } from "../flat/mean.js"
import type { Picture } from "../flat/fills.js"
import { carriedOver } from "../flat/carried.js"
import { around, type Matrix } from "../flat/geometry.js"
import type { Icon } from "../flat/icons.js"
import { painterOf } from "../flat/painter.js"
import { facesIn, openTypeface } from "../flat/typeface.js"
import { iconId, iconsIn, imagesIn, unwritable } from "../flat/wants.js"
import { beatsIn, type Scene } from "../film.js"
import type { Size } from "../light/show.js"
import type { Media } from "../photo/sources.js"
import { faceMark, iconMark, type Seen } from "./messages.js"

const heldPainters = 3
const heldPictures = 32
const shutterOpen = 0.5

const tools: Tools = {
  sheet: (width, height) => new OffscreenCanvas(width, height),
  path: (d) => new Path2D(d),
}

type Use = "film" | "seen"
type Drawn<Taken> = { readonly taken: Taken; readonly steps: number; readonly missing: readonly string[] }
type Joins = ({ readonly half: number; readonly lasts: number } & ReturnType<typeof joinerOf>) | null
type Held = {
  readonly painter: ReturnType<typeof painterOf>
  readonly missing: readonly string[]
  readonly into: Joins
  readonly out: Joins
}

function heldFor<Value>(most: number) {
  const all = new Map<string, Promise<Value>>()
  const get = async (key: string, make: () => Promise<Value>): Promise<Value> => {
    const found = all.get(key) ?? make()
    all.delete(key)
    all.set(key, found)
    found.catch(() => all.delete(key))
    for (const old of all.keys()) {
      if (all.size <= most) break
      all.delete(old)
    }
    return found
  }
  return { get, forget: (key: string) => all.delete(key) }
}

export function flatsOf(media: Media) {
  const files = new Map<string, Uint8Array>()
  const typeface = openTypeface(files)
  const picture = heldFor<Picture>(heldPictures)
  const icon = heldFor<Icon>(heldPictures * 4)
  const painter = heldFor<Held>(heldPainters)
  const names = new WeakMap<FlatShot, string>()
  const canvases = new Map<Use, OffscreenCanvas>()

  const nameOf = (shot: FlatShot) => {
    const name = names.get(shot) ?? JSON.stringify(shot)
    names.set(shot, name)
    return name
  }

  async function pictureOf(id: string): Promise<Picture> {
    const source = await createImageBitmap(await media(id))
    return { source, width: source.width, height: source.height }
  }

  async function iconOf(id: string): Promise<Icon> {
    const file = await media(id)
    if (file.type !== "application/json") return { picture: await pictureOf(id) }
    return { shapes: JSON.parse(await file.text()) }
  }

  async function made({ before, next, ...own }: FlatShot): Promise<Held> {
    const { shot, ...kept } =
      before === undefined || own.same === undefined ? { shot: own } : carriedOver(before, own, own.same)
    const bodies = "bodies" in kept ? [{ ...shot, layers: [...kept.bodies.values()] }] : []
    const all = [shot, ...bodies, ...[before, next].filter((each) => each !== undefined)]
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
    const families = new Set(all.flatMap(({ layers }) => [...facesIn(layers).keys()]))
    const [pictures, icons] = await Promise.all([
      gather(
        all.flatMap((each) => [...imagesIn(each)]),
        async (id) => picture.get(id, async () => pictureOf(id)),
      ),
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
    const assets = {
      typeface: letters,
      pictures: (id: string) => pictures.get(id),
      icons: (name: string, tint: string | undefined) =>
        icons.get(iconId(name, tint)) ?? [...icons].find(([id]) => id.startsWith(iconId(name)))?.[1],
    }
    const paint = (each: FlatShot, sees?: FlatShot) =>
      painterOf(each, tools, assets, sees === undefined ? {} : { sees })
    const joined = (from: FlatShot | undefined, to: FlatShot | undefined) =>
      from === undefined || to?.join === undefined
        ? null
        : {
            half: to.join.beats / 2,
            lasts: to.join.lasts ?? from.beats,
            ...joinerOf({ before: from, after: { ...to, join: to.join } }, paint, tools),
          }
    return {
      painter: painterOf(shot, tools, assets, kept),
      missing,
      into: joined(before, own),
      out: joined(own, next),
    }
  }

  function joinedNow(into: Joins, out: Joins, beat: number): Matrix | undefined {
    if (into !== null && beat < into.half) return into.placed("after", beat, 1)
    if (out !== null && beat > out.lasts - out.half) return out.placed("before", beat - out.lasts, 1)
    return undefined
  }

  function drawAt({ painter: own, into, out }: Held, brush: Brush, size: Size, when: Moment): number {
    const { open, close } = when
    const middle = (open + close) / 2
    if (into !== null && middle < into.half) return into.draw(brush, size, when)
    if (out !== null && middle > out.lasts - out.half)
      return out.draw(brush, size, { ...when, open: open - out.lasts, close: close - out.lasts })
    return own.draw(brush, size, when)
  }

  function canvasFor(use: Use, { width, height }: Size): OffscreenCanvas {
    const held = canvases.get(use)
    if (held?.width === width && held.height === height) return held
    const canvas = new OffscreenCanvas(width, height)
    canvases.set(use, canvas)
    return canvas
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
      take,
    }: {
      readonly scene: Scene
      readonly shot: FlatShot
      readonly frame: number
      readonly size: Size
      readonly most: number
      readonly again: boolean
      readonly take: (sheet: OffscreenCanvas) => Taken
    },
  ): Promise<Drawn<Taken>> {
    const held = await painter.get(nameOf(shot), async () => made(shot))
    const { missing } = held
    if (again && missing.length > 0) painter.forget(nameOf(shot))
    const sheet = canvasFor(use, size)
    const [open, close] = [-0.5, 0.5].map((side) => beatsIn(scene, frame + 0.5 + side * shutterOpen))
    const steps = drawAt(held, sheet.getContext("2d")!, size, { open: open!, close: close!, most })
    return { taken: take(sheet), steps, missing }
  }

  async function findFlat(scene: Scene, shot: FlatShot, frame: number, at: { x: number; y: number }): Promise<Seen> {
    const { painter: own, into, out } = await painter.get(nameOf(shot), async () => made(shot))
    const beat = beatsIn(scene, frame + 0.5)
    const outer = joinedNow(into, out, beat)
    const [width, height] = [1, shot.size.h / shot.size.w]
    const ids = shot.layers.map(({ id }) => id)
    const boxes = own.cornersOf(ids, { width, height }, beat, outer).map((corners) => {
      if (corners === null) return null
      const { x, y, w, h } = around(corners)
      return { x, y: y / height, width: w, height: h / height }
    })
    const slot = boxes.findLastIndex(
      (box) =>
        box !== null && at.x >= box.x && at.x <= box.x + box.width && at.y >= box.y && at.y <= box.y + box.height,
    )
    return { boxes, letters: [], hit: slot < 0 ? null : { slot } }
  }

  return { drawFlat, findFlat }
}
