import * as doom from "@airdesign/doom"
import { plainInks } from "./film-idea-art"
import { type IdeaGroup, type IdeaName, ideasFor, type Thing } from "./film-ideas"
import { lasting } from "./film-writes"

type Kept = doom.FilmShot
type Version = Omit<Kept, "takes">
type Lead = Kept["actors"][number]
type Plan = readonly [IdeaGroup, IdeaName]
export type Take = { readonly name: IdeaName | null; readonly shot: Version }

const mostOthers = 3
const photoBeats = 4

const rounds: readonly (readonly [Plan, Plan, Plan])[] = [
  [
    ["around", "behind"],
    ["clone", "tunnel"],
    ["animate", "out"],
  ],
  [
    ["around", "orbit"],
    ["clone", "wall"],
    ["animate", "drop"],
  ],
  [
    ["around", "sunrise"],
    ["clone", "spell"],
    ["animate", "cut"],
  ],
  [
    ["around", "rain"],
    ["clone", "flock"],
    ["animate", "close"],
  ],
  [
    ["around", "floor"],
    ["clone", "globe"],
    ["animate", "back"],
  ],
  [
    ["around", "flyby"],
    ["clone", "sun"],
    ["animate", "hop"],
  ],
  [
    ["around", "below"],
    ["clone", "crowd"],
    ["animate", "spin"],
  ],
]

type Names<Key extends string> = Partial<Record<Key, IdeaName>>
const leads: Names<Lead["clone"]["how"]> = {
  wall: "wall",
  rows: "crowd",
  sun: "sun",
  ring: "ring",
  sphere: "globe",
  tunnel: "tunnel",
  swarm: "flock",
  avalanche: "avalanche",
  word: "spell",
}
const company: Names<Lead["clone"]["how"]> = {
  ring: "orbit",
  rain: "rain",
  swarm: "flyby",
  sun: "sunrise",
  rows: "below",
}
const cuts: Names<Lead["move"]["how"]> = { still: "cut", gather: "close" }
const quiet: Names<Lead["move"]["how"]> = { float: "float", still: "still" }
const moves: Names<Lead["move"]["how"]> = { spin: "spin", drop: "drop", hop: "hop", out: "out", back: "back" }
const words: Names<Kept["word"]["place"]> = { behind: "behind", floor: "floor" }

export function nameOf({ actors: [lead, ...others], word }: Version): IdeaName | null {
  if (lead === undefined) return null
  const { form, clone, move } = lead
  if (clone.how !== "one") return leads[clone.how] ?? null
  const around = others.find(({ cast }) => cast === lead.cast)
  if (around !== undefined) return company[around.clone.how] ?? null
  if (form === "cuts") return cuts[move.how] ?? null
  return moves[move.how] ?? words[word.place] ?? quiet[move.how] ?? null
}

function versionOf({ takes: _takes, ...shot }: Kept): Version {
  return shot
}

function made([group, name]: Plan, from: Version, thing: Thing): Version | undefined {
  return ideasFor(group, from, thing).find((idea) => idea.name === name)?.shot
}

const plain = (from: Version, thing: Thing) => {
  const { freeze: _freeze, thaw: _thaw, set: _set, ...rest } = from
  return made(["clone", "single"], rest, thing)
}

function onlyAnIdea(take: Version, thing: Thing): boolean {
  const name = nameOf(take)
  const plan = rounds.flat().find(([, each]) => each === name)
  const from = plain(take, thing)
  return plan !== undefined && from !== undefined && doom.sameValue(made(plan, from, thing), take)
}

function* newTakes(shot: Version, thing: Thing, round: number, seen: ReadonlySet<IdeaName | null>) {
  const grounds = [...new Set([...thing.colors, plainInks[0]])].filter((color) => color !== shot.ground)
  const plans = rounds.flatMap((_, index) => rounds[(round + index) % rounds.length] ?? [])
  let count = 0
  for (const plan of plans) {
    const [, name] = plan
    if (seen.has(name) || ((name === "out" || name === "back") && shot.beats < photoBeats)) continue
    const ground = count === 0 ? shot.ground : (grounds[(round * 2 + count) % grounds.length] ?? shot.ground)
    const from = plain({ ...shot, ground }, thing)
    const take = from === undefined ? undefined : made(plan, from, thing)
    if (take === undefined || nameOf(take) !== name) continue
    count++
    yield { name, shot: take }
  }
}

const looksOf = ({ text: _text, place: _place, size: _size, ink: _ink, ...looks }: Version["word"]) => looks

const saysMore = ({ word, light, sound }: Version, plays: Version, { name }: Thing) =>
  !["", name.toUpperCase(), plays.word.text].includes(word.text) ||
  sound !== plays.sound ||
  !doom.sameValue(looksOf(word), looksOf(plays.word)) ||
  !doom.sameValue(light, plays.light)

const ownTakes = ({ takes = [], ...plays }: Kept, thing: Thing) =>
  takes.filter((take) => saysMore(take, plays, thing) || !onlyAnIdea(take, thing))

export const roomForNew = (kept: Kept, thing: Thing) => ownTakes(kept, thing).length < mostOthers

export function takesFor(kept: Kept, thing: Thing, first: number, again: number): readonly Take[] {
  const plays = versionOf(kept)
  const saved = kept.takes ?? []
  const others = again === 0 ? saved : ownTakes(kept, thing)
  const held = [plays, ...others.map((take) => lasting(take, plays.beats))].map((shot) => ({
    name: nameOf(shot),
    shot,
  }))
  const fresh = newTakes(plays, thing, first + again, new Set([plays, ...saved].map(nameOf)))
  return [...held, ...[...fresh].slice(0, mostOthers - others.length)]
}

export function withTake(takes: readonly Take[], index: number): Kept | null {
  const chosen = takes[index]?.shot
  const [plays, ...others] = takes.map(({ shot }) => shot)
  if (index === 0 || chosen === undefined || plays === undefined) return null
  return { ...chosen, takes: others.map((shot) => (shot === chosen ? plays : shot)) }
}
