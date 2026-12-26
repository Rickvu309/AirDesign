import * as doom from "@airdesign/doom"
import { say, type Said } from "@airdesign/taste"

type Shot = doom.FilmShot
type Eye = Shot["camera"]["from"]

const codes = ["shot-round", "shot-still", "shot-late", "shot-twice", "shot-empty"] as const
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

function wordsFor(shot: Shot, before: Shot | undefined): readonly (readonly [FilmProblem["code"], Said])[] {
  const { camera, actors, beats } = shot
  const [lead] = actors
  const found: (readonly [FilmProblem["code"], Said])[] = []
  if (lead !== undefined && actors.length === 1 && lead.clone.how === "one" && lead.form === "solid") {
    const seen = (swings.has(camera.ease) ? [camera.to] : [camera.from, camera.to]).map(({ az }) =>
      Math.round(Math.abs(((((az - lead.turn + 180) % 360) + 360) % 360) - 180)),
    )
    const most = Math.max(...seen)
    if (most > flatFrom && lead.move.how !== "spin")
      found.push([
        "shot-round",
        say`The camera stands ${most} degrees round a product made from one photo, which has no side. Keep it within ${flatFrom}.`,
      ])
  }
  const still = actors.every(({ move }) => move.how === "still" || move.amount === 0)
  if (still && nearly(camera.from, camera.to) && beats > 1 && shot.set === undefined)
    found.push(["shot-still", say`Nothing moves for ${beats} beats.`])
  for (const [index, { at, move }] of actors.entries()) {
    const end = at + (lands.has(move.how) ? move.every : 0)
    if (at >= beats || end > beats)
      found.push(["shot-late", say`Actor ${index + 1} arrives at beat ${end}, and the shot ends at beat ${beats}.`])
  }
  if (
    before !== undefined &&
    crowdOf(before) === crowdOf(shot) &&
    before.set?.name === shot.set?.name &&
    litAlike(before, shot) &&
    nearly(before.camera.from, camera.from) &&
    nearly(before.camera.to, camera.to)
  )
    found.push(["shot-twice", say`This shot is seen from the same place as the one before it.`])
  return found
}

export const shotIn = (view: doom.Doom, slide: doom.NodeId): Shot | undefined =>
  doom.shotOf(doom.descendantsOf(view, slide).find((node) => doom.shotOf(node) !== undefined))

export function filmProblems(view: doom.Doom, slides: readonly doom.NodeId[]): readonly FilmProblem[] {
  const wanted = new Set(slides)
  let before: Shot | undefined
  return doom.slidesOf(view).flatMap(({ id }) => {
    const shot = shotIn(view, id)
    const last = before
    before = shot
    if (!wanted.has(id)) return []
    if (shot === undefined) return [{ code: "shot-empty" as const, node: id, note: say`This shot is empty.` }]
    return wordsFor(shot, last).map(([code, note]) => ({ code, node: id, note }))
  })
}
