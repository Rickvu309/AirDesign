import { readStoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { readPhoto } from "@airdesign/taste"

import { told } from "./answer.js"
import { type PhotoPlaced, type PlaceAsk, placeMoves, type Traced } from "./deck-host.js"
import { type Fields, listed, photosIn, wrongIn } from "./film-photos.js"
import { shotIn } from "./film-problems.js"
import { type Photos, photoOf } from "./film-shot-fields.js"
import type { OperationContext } from "./operation.js"

const asks = ["in", "size", "height", "camera", "light"] as const
const views = [1, 2, 3, 4, 5, 6].map((each) => `view${String(each)}`)
const sizes = ["true", "monument"] as const
const sides = ["ahead", "ahead-right", "right", "behind-right", "behind", "behind-left", "left", "ahead-left"]
const heights = new Map([
  ["low", 15],
  ["middle", 35],
  ["high", 60],
])
const [lowest, highest] = [0.01, 50]
const outlineAt = 160
const solid = 128

const instead: Readonly<Record<PlaceAsk["size"], string>> = {
  monument: ' Give size: "monument", where the product is as tall as a house.',
  true: ' Give size: "true".',
}

const reasons: Readonly<Record<string, string>> = {
  water:
    "The only level surface in this photo is water, so nothing can stand there. Use a photo with some shore, a deck or a path.",
  sky: "The camera looks up, so no ground is in the picture. Use a photo with the ground in its lower half.",
  "no-ground":
    "There is no ground in this photo to stand something on. Use one with floor, road or grass in its lower half.",
  "no-room": "There is no clear, level place here that is big enough for the product.",
  "straight-down":
    "This photo looks almost straight down, so nothing of the place would be seen around the product. Use one taken from lower.",
  "too-small":
    "At its real size the product would be lost in this place, and going closer would lose the place. Use a photo taken closer to the ground.",
  "too-soft":
    "Going close enough to the product would smear the things around it. Use a photo taken from closer to the ground.",
  blocked: "Things stand in the way of every clear place. Use a photo taken from an open side.",
  "close-up":
    "This is a close-up, with no open ground for something as tall as a house. Use a photo of the whole place.",
  "only-ground":
    "This photo shows ground and little else, so there is no room above it for something as tall as a house.",
  "no-open-space":
    "There is no open space here for something as tall as a house. Use a photo with a street, a square or a field in it.",
  "too-long": "This picture is too long and thin to be read as a place. Use an ordinary photo.",
  "small-photo": "This photo is too small: it would be a blur on the whole film. Use one at least 1600 pixels wide.",
}

type Look = { readonly look: Fields; readonly read: Photos }
type Material = NonNullable<ReturnType<Photos["get"]>>

const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function outlineOf({ rgba, width, height }: Traced): { readonly wide: number; readonly tall: number } | undefined {
  let [left, right, top, bottom] = [width, 0, height, 0]
  for (let at = 0; at < width * height; at += 1) {
    if (rgba[at * 4 + 3]! < solid) continue
    left = Math.min(left, at % width)
    right = Math.max(right, (at % width) + 1)
    top = Math.min(top, Math.floor(at / width))
    bottom = Math.max(bottom, Math.floor(at / width) + 1)
  }
  return right > left && bottom > top ? { wide: right - left, tall: bottom - top } : undefined
}

function sunOf(at: OperationContext, light: unknown): PlaceAsk["sun"] {
  if (light == null || light === "read" || light === "unsure") return undefined
  if (light === "soft") return light
  const [side = "", height = "middle", ...rest] = typeof light === "string" ? light.split(/[ ,]+/) : []
  const [turn, high] = [sides.indexOf(side) * 45, heights.get(height)]
  if (turn < 0 || high === undefined || rest.length > 0)
    return wrongIn(at)(
      "set.props.light",
      `Say where the sun is, seen from the camera: one of ${sides.join(", ")}, then low, middle or high, as in "behind-left low". Give "soft" when nothing throws a clear shadow.`,
    )
  return [turn > 180 ? turn - 360 : turn, high]
}

async function askOf(at: OperationContext, product: Material, given: Fields): Promise<PlaceAsk> {
  const wrong = wrongIn(at)
  const { size = "monument", height, camera = "still" } = given
  const known = sizes.find((each) => each === size)
  const move = placeMoves.find((each) => each === camera)
  if (known === undefined)
    return wrong("set.props.size", 'Give "true", its real size, or "monument", as tall as a house.')
  if (move === undefined) return wrong("set.props.camera", `Give one of ${listed(placeMoves)}.`)
  if (typeof height !== "number" || !(height >= lowest && height <= highest))
    return wrong("set.props.height", "Give how tall the product is in real life, in metres: 0.14 for a small bottle.")
  const cut = readStoredPicture(product.made?.cut ?? ("media" in product.from ? product.from.media : undefined))
  const pixels = cut === undefined ? undefined : await at.traceImage(cut, outlineAt)
  if (pixels === "many")
    return wrong("set", "This call has looked at as many photos as it can. Place this product in the next call.")
  const outline = typeof pixels === "object" ? outlineOf(pixels) : undefined
  if (outline === undefined) return wrong("photo", "The product's outline could not be read. Try again.")
  const wide = (height * outline.wide) / outline.tall
  const { w, h } = doom.deckOf(at.view).size
  const metres = (value: number) => Math.round(Math.min(highest, Math.max(lowest / 2, value)) * 1e4) / 1e4
  return {
    wide: metres(wide),
    tall: height,
    deep: metres(product.thick * Math.min(wide, height)),
    size: known,
    move,
    ratio: Math.round((w / h) * 1e3) / 1e3,
  }
}

const refusedWords = ({ why, instead: other }: Extract<PhotoPlaced, { readonly works: false }>) =>
  `${reasons[why] ?? "This photo cannot carry the product."}${other === null ? "" : instead[other]}`

const inPlace = (shot: doom.FilmShot | undefined) => (shot?.set?.name === "place" ? shot : undefined)

const leadIn = (shot: doom.FilmShot | undefined, photos: Photos) =>
  shot?.actors[0] === undefined ? undefined : photoOf(photos, shot.actors[0].cast).photo

export const placesOf = (view: doom.Doom, photo: string): readonly doom.NodeId[] =>
  doom.slidesOf(view).flatMap(({ id }) => (leadIn(inPlace(shotIn(view, id)), photosIn(view)) === photo ? [id] : []))

function leaving(look: Fields, was: doom.FilmShot | undefined, photos: Photos): Fields {
  const held = inPlace(was)
  if (held === undefined) return look
  const given = Array.isArray(look.actors) ? (look.actors as readonly unknown[]) : []
  const actors = held.actors.map(({ cast }, at) => given[at] ?? (photoOf(photos, cast).read === true ? null : {}))
  return { ...look, actors: [...actors, ...given.slice(actors.length)] }
}

function leadOf(at: OperationContext, { actors }: Fields): Fields {
  if (!Array.isArray(actors)) return {}
  const [lead = {}, ...others] = actors as readonly unknown[]
  if (!isObject(lead) || others.length > 0)
    return wrongIn(at)(
      "actors",
      "In a place the only actor is the product. Give set.props.in to change the place, or set: null to leave it.",
    )
  return lead
}

export async function placedShot(
  at: OperationContext,
  look: Fields,
  was: doom.FilmShot | undefined,
  photos: Photos,
): Promise<Look> {
  const as = { look, read: new Map() }
  const set = look.set === undefined ? was?.set : look.set
  if (set === null || (isObject(set) && (set.name ?? was?.set?.name) !== "place"))
    return { ...as, look: leaving(look, was, photos) }
  if (!isObject(set)) return as
  const own = leadOf(at, look)
  const given = isObject(look.set) && isObject(look.set.props) ? look.set.props : {}
  const before = inPlace(was)?.set?.props
  const lead = leadIn(was, photos)
  const product = own.photo ?? look.photo ?? lead
  if (before !== undefined && product === before.product && asks.every((name) => given[name] === undefined)) return as
  const wrong = wrongIn(at)
  const kept = given.in === undefined || given.in === before?.in ? before : { ...before, light: undefined }
  const settings: Fields = { ...kept, ...given }
  const held = typeof product === "string" ? photos.get(product) : undefined
  const behind = given.in === undefined ? photos.get(inPlace(was)?.actors[1]?.cast ?? "") : undefined
  const ground = typeof settings.in === "string" ? (photos.get(settings.in) ?? behind) : undefined
  if (typeof product !== "string" || held === undefined)
    return wrong("photo", "Give photo, the id of the product that stands in the place.")
  if (typeof settings.in !== "string" || ground === undefined || !("media" in ground.from) || settings.in === product)
    return wrong(
      "set.props.in",
      'Give the id of the photo of the place. Add it first with insert({ kind: "photo", image, cutOut: false }).',
    )
  const media = readStoredPicture(ground.from.media)
  if (at.photo === undefined || media === undefined)
    return wrong("set.name", "This server does not read photos of places. Use another set.")
  const sun = sunOf(at, settings.light)
  const ask = { ...(await askOf(at, held, settings)), ...(sun === undefined ? {} : { sun }) }
  const placed = await at.photo.place(media, ask)
  if (!placed.ok)
    return at.refuse(told(false, { ok: false, refusal: placed.refusal, field: "set.props.in", note: placed.note }))
  if (!placed.works) return wrong("set.props.in", refusedWords(placed))
  const id = readPhoto(settings.in, placed.depth)
  const props = {
    ...Object.fromEntries(views.map((view) => [view, null])),
    ...placed.props,
    ...given,
    in: settings.in,
    product,
    size: ask.size,
    height: ask.tall,
    camera: ask.move,
    hand: settings.hand ?? 1,
    light: sun === undefined ? (placed.props.light ?? null) : settings.light,
  }
  const still = { how: "still", amount: 1, every: 1 }
  const crowd = before === undefined && was !== undefined ? was.actors.slice(2).map(() => null) : []
  return {
    look: {
      ...look,
      set: { name: "place", props },
      actors: [
        { ...own, photo: product, form: "solid", clone: null, move: still },
        { photo: id, form: "photo", clone: null, move: still },
        ...crowd,
      ],
    },
    read: new Map([[id, { ...ground, made: { depth: placed.depth } } as Material]]),
  }
}
