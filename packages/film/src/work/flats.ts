import type { FlatShot } from "../flat/shot.js"
import type { Tools } from "../flat/brush.js"
import type { Picture } from "../flat/fills.js"
import { carriedOver } from "../flat/carried.js"
import { around } from "../flat/geometry.js"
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
type Held = { readonly painter: ReturnType<typeof painterOf>; readonly missing: readonly string[] }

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

  async function made({ before, ...own }: FlatShot): Promise<Held> {
    const { shot, ...kept } =
      before === undefined || own.same === undefined ? { shot: own } : carriedOver(before, own, own.same)
    const drawn = { ...shot, layers: [...shot.layers, ...("bodies" in kept ? kept.bodies.values() : [])] }
    const missing: string[] = []
    const gather = async <Value>(ids: Iterable<string>, get: (id: string) => Promise<Value>) => {
      const found = new Map<string, Value>()
      const each = [...ids].map(async (id) => {
        try {
          found.set(id, await get(id))
        } catch (error) {
          missing.push(`${id}: ${String(error)}`)
        }
      })
      await Promise.all(each)
      return found
    }
    const [pictures, icons] = await Promise.all([
      gather(imagesIn(drawn), async (id) => picture.get(id, async () => pictureOf(id))),
      gather(iconsIn(drawn), async (id) => icon.get(id, async () => iconOf(`${iconMark}${id}`))),
      ...[...facesIn(shot.layers).keys()].map(async (family) => {
        if (files.has(family)) return
        files.set(family, new Uint8Array(await (await media(`${faceMark}${family}`)).arrayBuffer()))
      }),
    ])
    const letters = await typeface
    missing.push(...unwritable(shot, letters))
    const assets = {
      typeface: letters,
      pictures: (id: string) => pictures.get(id),
      icons: (name: string, tint: string | undefined) =>
        icons.get(iconId(name, tint)) ?? [...icons].find(([id]) => id.startsWith(iconId(name)))?.[1],
    }
    return { painter: painterOf(shot, tools, assets, kept), missing }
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
    const { painter: own, missing } = await painter.get(nameOf(shot), async () => made(shot))
    if (again && missing.length > 0) painter.forget(nameOf(shot))
    const sheet = canvasFor(use, size)
    const [open, close] = [-0.5, 0.5].map((side) => beatsIn(scene, frame + 0.5 + side * shutterOpen))
    const steps = own.draw(sheet.getContext("2d")!, size, { open: open!, close: close!, most })
    return { taken: take(sheet), steps, missing }
  }

  async function findFlat(scene: Scene, shot: FlatShot, frame: number, at: { x: number; y: number }): Promise<Seen> {
    const { painter: own } = await painter.get(nameOf(shot), async () => made(shot))
    const [width, height] = [1, shot.size.h / shot.size.w]
    const ids = shot.layers.map(({ id }) => id)
    const boxes = own.cornersOf(ids, { width, height }, beatsIn(scene, frame + 0.5)).map((corners) => {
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
