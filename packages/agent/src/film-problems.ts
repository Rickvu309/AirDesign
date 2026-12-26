import * as doom from "@airdesign/doom"
import { photoBehind, say, type Said } from "@airdesign/taste"

import { lostIn } from "./film-lost.js"

type Shot = doom.FilmShot
type Eye = Shot["camera"]["from"]

const codes = [
  "shot-round",
  "shot-still",
  "shot-late",
  "shot-twice",
  "shot-empty",
  "shot-bare",
  "shot-whole",
  "shot-short",
  "shot-place",
  "shot-press",
  "shot-sun",
  "shot-stale",
  "shot-people",
  "move-lost",
] as const
export type FilmProblem = { readonly code: (typeof codes)[number]; readonly node: doom.NodeId; readonly note: Said }

const flatFrom = 15
const swings: ReadonlySet<string> = new Set(["whip", "snap"])
const lands: ReadonlySet<string> = new Set(["gather", "assemble"])

const nearly = (one: Eye, other: Eye): boolean =>
  Math.abs(one.az - other.az) < 6 &&
  Math.abs(one.el - other.el) < 6 &&
  Math.abs(one.far - other.far) < 0.12 * Math.max(1, Math.abs(one.far)) &&
  Math.abs(one.mm - other.mm) < 8 &&
  Math.hypot(one.x - other.x, one.y - other.y) < 0.2

const litAlike = ({ light: one }: Shot, { light: other }: Shot): boolean =>
  Math.abs(one.az - other.az) < 20 && Math.abs(one.el - other.el) < 15

const crowdOf = ({ actors: [lead] }: Shot) => lead?.clone.how

const leapLands = 5
const screenNeeds = 12
const screenVerbs = ["stand", "tear", "pull", "sort", "pour"]
const seenFalling = 0.6
const comesIn = ({ at, move }: Shot["actors"][number], beats: number) =>
  at + (move.how === "drop" && move.amount > 0.3 ? seenFalling * Math.min(1, (beats - at) / 2) : 0)

const repeats = ({ set: was, actors: [one] }: Shot, { set, actors: [other] }: Shot) =>
  was?.name === set?.name && (set === undefined || one?.cast === other?.cast)

const nearSide = 20
const widestGap = 180

const fastTurn = 45

function seenAround(sides: readonly { readonly turn: number }[] = []): "slow" | "fast" | undefined {
  const turns = [0, ...sides.map(({ turn }) => (turn + 360) % 360)].sort((one, other) => one - other)
  const besides = turns.some((turn) => Math.abs((turn % 180) - 90) <= nearSide)
  if (besides) return "slow"
  return Math.max(...turns.map((turn, at) => (turns[at + 1] ?? 360) - turn)) <= widestGap ? "fast" : undefined
}

function isPlace(value: unknown): boolean {
  if (typeof value !== "string") return false
  const shares = value
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  const [, , width = 0, height = 0] = shares
  return shares.length === 4 && shares.every((share) => share >= 0 && share <= 1) && width * height > 0
}

function screenFaults(
  props: Readonly<Record<string, unknown>>,
  beats: number,
): readonly (readonly [FilmProblem["code"], Said])[] {
  const { press, verb } = props
  const place = say`"x y width height", in shares of the screenshot from 0 to 1`
  const found: (readonly [FilmProblem["code"], Said])[] = []
  if (beats < screenNeeds)
    found.push([
      "shot-short",
      say`screen presses, builds and lands in ${beats} beats, too few to follow. Give it ${screenNeeds} or more beside a pause.`,
    ])
  if (press === undefined)
    found.push([
      "shot-press",
      say`screen guesses the button. Say where the person presses: set.props.press as ${place}.`,
    ])
  for (const name of ["press", "words", "hero"] as const)
    if (props[name] !== undefined && !isPlace(props[name]))
      found.push(["shot-press", say`screen can't read set.props.${name}, so it guesses. Write it as ${place}.`])
  if (verb !== undefined && !screenVerbs.some((each) => each === verb))
    found.push([
      "shot-press",
      say`screen doesn't know that verb, so things stand up. It knows stand, tear, pull, sort and pour.`,
    ])
  return found
}

function wordsFor(
  shot: Shot,
  before: Shot | undefined,
  { uncut, round }: { readonly uncut: ReadonlySet<string>; readonly round: ReadonlyMap<string, "slow" | "fast"> },
): readonly (readonly [FilmProblem["code"], Said])[] {
  const { camera, actors, beats } = shot
  const [lead] = actors
  const found: (readonly [FilmProblem["code"], Said])[] = []
  const fast = swings.has(camera.ease) || Math.abs(camera.to.az - camera.from.az) >= fastTurn * beats
  const around = lead === undefined ? undefined : round.get(lead.cast)
  if (
    lead !== undefined &&
    actors.length === 1 &&
    lead.clone.how === "one" &&
    lead.form === "solid" &&
    around !== "slow" &&
    !(around === "fast" && fast)
  ) {
    const seen = (swings.has(camera.ease) ? [camera.to] : [camera.from, camera.to]).map(({ az }) =>
      Math.round(Math.abs(((((az - lead.turn + 180) % 360) + 360) % 360) - 180)),
    )
    const most = Math.max(...seen)
    if (most > flatFrom && lead.move.how !== "spin")
      found.push([
        "shot-round",
        say`The camera stands ${most} degrees round a product that no photo shows from the side. Keep it within ${flatFrom}, or add a photo of its side.`,
      ])
  }
  const still = actors.every(({ move }) => move.how === "still" || move.amount === 0)
  if (still && nearly(camera.from, camera.to) && beats > 1 && shot.set === undefined)
    found.push(["shot-still", say`Nothing moves for ${beats} beats.`])
  const acted = shot.thaw === undefined ? beats : beats - (shot.thaw - (shot.freeze ?? shot.thaw))
  for (const [index, { at, move }] of actors.entries()) {
    const end = at + (lands.has(move.how) ? move.every : 0)
    if (at >= acted || end > acted)
      found.push([
        "shot-late",
        acted === beats
          ? say`Actor ${index + 1} arrives at beat ${end}, and the shot ends at beat ${beats}.`
          : say`Actor ${index + 1} arrives after ${end} beats of moving, and the shot has ${acted} beside its pause.`,
      ])
  }
  const bare = Math.min(...actors.map((actor) => comesIn(actor, beats)))
  const worded = shot.word.place !== "none" && shot.word.text.trim() !== ""
  if (bare > (before === undefined ? 0.5 : 1) && bare < beats && !worded && shot.set === undefined)
    found.push(["shot-bare", say`The picture is empty until beat ${Math.round(bare * 10) / 10}.`])
  const places = shot.word.text.split("_").length - 1
  const kept = shot.word.place === "behind" && lead?.clone.how === "one" && shot.set === undefined
  if (worded && places > (kept ? 1 : 0))
    found.push([
      "shot-place",
      say`_ is written as a line here. It keeps one place, for one product with its words behind it.`,
    ])
  const read = shot.set?.name === "place" ? shot.set.props : {}
  if (read.light === "unsure")
    found.push([
      "shot-sun",
      say`The sun could not be read from this photo, so the product throws no clear shadow. Look at the photo and say where the sun is in set.props.light, seen from the camera, as in "behind-left low". Shadows point away from it. Give "soft" when nothing in the photo throws a clear shadow.`,
    ])
  if (read.product !== undefined && lead !== undefined && photoBehind(lead.cast).photo !== read.product)
    found.push([
      "shot-stale",
      say`The product changed after this place was read, so its size and spot are the old one's. Give set.props.height, how tall this product is in metres.`,
    ])
  if (read.people === "near")
    found.push([
      "shot-people",
      say`People or animals stand near the product in this photo, and they stay frozen for the whole shot. Take a photo with nobody near.`,
    ])
  if (shot.set?.name === "leap" && beats <= leapLands)
    found.push([
      "shot-short",
      say`leap lands on beat ${leapLands}, and this shot ends at beat ${beats}. Give it 6 or more.`,
    ])
  if (shot.set?.name === "screen") found.push(...screenFaults(shot.set.props, acted))
  if (shot.set?.name === "leap" && lead !== undefined && uncut.has(lead.cast))
    found.push([
      "shot-whole",
      say`leap needs a photo with its background and the product cut out of it. This photo lacks one of the two, so nothing jumps.`,
    ])
  if (
    before !== undefined &&
    crowdOf(before) === crowdOf(shot) &&
    repeats(before, shot) &&
    litAlike(before, shot) &&
    nearly(before.camera.from, camera.from) &&
    nearly(before.camera.to, camera.to)
  )
    found.push(["shot-twice", say`This shot is seen from the same place as the one before it.`])
  return found
}

export const timingOf = (view: doom.Doom, slide: doom.NodeId) => doom.propOf(view.nodes.get(slide), "timing")

export const shotIn = (view: doom.Doom, slide: doom.NodeId): Shot | undefined =>
  doom.shotOf(doom.descendantsOf(view, slide).find((node) => doom.shotOf(node) !== undefined))

export function filmProblems(view: doom.Doom, slides: readonly doom.NodeId[]): readonly FilmProblem[] {
  const wanted = new Set(slides)
  const photos = doom.materialsOf(doom.propOf(doom.deckNode(view), "film"))
  const uncut = new Set(photos.flatMap(([id, { made }]) => (made?.cut === undefined ? [id] : [])))
  const round = new Map(
    photos.flatMap(([id, { sides }]) => {
      const around = seenAround(sides)
      return around === undefined ? [] : [[id, around] as const]
    }),
  )
  let before: Shot | undefined
  return doom.slidesOf(view).flatMap(({ id }, index, slides) => {
    const shot = shotIn(view, id)
    const last = before
    before = shot
    if (!wanted.has(id)) return []
    if (shot === undefined && timingOf(view, id) !== undefined && doom.childrenOf(view, id).length > 0)
      return lostIn(view, id, slides[index - 1]?.id).map((note) => ({ code: "move-lost" as const, node: id, note }))
    if (shot === undefined) return [{ code: "shot-empty" as const, node: id, note: say`This shot is empty.` }]
    return wordsFor(shot, last, { uncut, round }).map(([code, note]) => ({ code, node: id, note }))
  })
}
