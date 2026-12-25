import * as doom from "@airdesign/doom"
import type { filmCopy } from "@/copy/film-copy"
import { plainInks } from "./film-idea-art"

type Kept = doom.FilmShot
type KeptActor = Kept["actors"][number]
type Pattern = KeptActor["clone"]["how"]
type Camera = Kept["camera"]
type Eye = Camera["from"]
export type Thing = { readonly name: string; readonly colors: readonly doom.Hex[] }

export type IdeaGroup = keyof typeof filmCopy.groups
export type IdeaName = keyof typeof filmCopy.ideas
export type Idea = { readonly name: IdeaName; readonly shot: Kept }
type Make = (shot: Kept, thing: Thing) => Kept
type Ideas = readonly (readonly [IdeaName, Make])[]

const eye = (az: number, el: number, far: number, more: Partial<Eye> = {}): Eye => ({
  az,
  el,
  far,
  mm: 50,
  x: 0,
  y: 0,
  roll: 0,
  ...more,
})
const camera = (from: Eye, to: Eye, ease: Camera["ease"] = "glide"): Camera => ({ from, to, ease })
const move = (how: KeptActor["move"]["how"], amount = 1, every = 2): KeptActor["move"] => ({ how, amount, every })
const alone = { n: 1, how: "one", gap: 1, word: "", dress: 0 } as const
const centred = { x: 0, y: 0, turn: 0, tilt: 0 } as const

const hero = camera(eye(-16, 14, 4.6, { y: 0.42 }), eye(10, 10, 4.1, { y: 0.42 }), "push")
const front = camera(eye(-14, 6, 4.8), eye(10, 8, 4.2), "push")

const restOf = ({ beats }: Kept) => Math.min(32, Math.max(1, beats - 2))
const readable = 2
const silent = ({ word }: Kept): Kept["word"] => ({ ...word, place: "none" })
const isCrowd = ({ actors: [lead] }: Kept) => lead !== undefined && lead.clone.how !== "one"

function one(cast: string, more: Partial<KeptActor> = {}): KeptActor {
  return { cast, form: "solid", clone: alone, move: move("float"), size: 1, ...centred, at: 0, ...more }
}

const heard = ({ at, sound }: KeptActor) => ({ at, ...(sound === undefined ? {} : { sound }) })
const mostActors = 8

function played({ actors: [first, ...others] }: Kept, cast: readonly KeptActor[]): readonly KeptActor[] {
  const strangers = others.filter((actor) => actor.cast !== first?.cast)
  return [...cast.slice(0, Math.max(1, mostActors - strangers.length)), ...strangers]
}

type Crowd = { readonly n: number; readonly how: Exclude<Pattern, "one">; readonly dress: number }
const many = (
  cast: string,
  clone: Crowd & { readonly gap?: number; readonly word?: string },
  more: Partial<KeptActor>,
) => one(cast, { clone: { gap: 1, word: "", ...clone }, ...more })

const lead =
  (
    more: Partial<KeptActor> | ((shot: Kept) => Partial<KeptActor>),
    rest: (shot: Kept) => Partial<Kept> = () => ({}),
  ): Make =>
  (shot) => {
    const [first, ...others] = shot.actors
    if (first === undefined) return shot
    const change = typeof more === "function" ? more(shot) : more
    return { ...shot, ...rest(shot), actors: [{ ...first, ...change }, ...others] }
  }

const moving = (how: KeptActor["move"]["how"], amount?: number, every?: number) =>
  lead({ form: "solid", move: move(how, amount, every) })

const forCrowd: Ideas = [
  ["float", moving("float")],
  ["flip", moving("flip", 1, 1)],
  ["wave", moving("wave")],
  ["double", moving("double", 1, 1)],
  ["burst", moving("burst", 1, 4)],
  ["gather", lead((shot) => ({ form: "solid", move: move("gather", 1, restOf(shot)) }))],
  ["chase", moving("chase", 1, 2)],
  ["still", moving("still")],
]

const longEnough = ({ beats }: Kept) => ({ beats: Math.max(4, beats), floor: true })
const forOne: Ideas = [
  ["float", moving("float")],
  ["spin", moving("spin", 2)],
  ["drop", lead({ form: "solid", move: move("drop", 1, 9) }, () => ({ floor: true }))],
  [
    "out",
    lead({ form: "photo", move: move("out", 1, 9), ...centred, turn: 24, tilt: 8 }, (shot) => ({
      ...longEnough(shot),
      camera: camera(eye(-28, 52, 5.2, { y: 0.1, roll: -4 }), eye(10, 16, 4.6, { y: 0.72 })),
    })),
  ],
  [
    "back",
    lead({ form: "photo", move: move("back", 1, 9), ...centred, turn: -18, tilt: 6 }, (shot) => ({
      ...longEnough(shot),
      camera: camera(eye(-10, 16, 4.6, { y: 0.72 }), eye(22, 56, 5, { y: 0.1, roll: 4 })),
    })),
  ],
  [
    "cut",
    lead({ form: "cuts", move: move("still", 1, 1), ...centred }, () => ({
      floor: false,
      camera: camera(eye(-18, 10, 3.6), eye(-50, 18, 5), "push"),
    })),
  ],
  [
    "close",
    lead(
      (shot) => ({ form: "cuts", move: move("gather", 1.6, restOf(shot)), ...centred }),
      () => ({
        floor: false,
        camera: camera(eye(-52, 16, 5.4), eye(-8, 8, 4)),
      }),
    ),
  ],
  ["hop", lead({ form: "solid", move: move("hop", 1, 1) }, () => ({ floor: true }))],
]

function inkFor({ ground, word }: Kept, colors: Thing["colors"]): doom.Hex {
  const strength = (ink: doom.Hex) => doom.contrastRatio(doom.channels(ink), doom.channels(ground))
  if (strength(word.ink) >= readable) return word.ink
  return [...colors, ...plainInks].reduce((held, ink) => (strength(ink) > strength(held) ? ink : held))
}

const said = (shot: Kept, { name, colors }: Thing, place: Kept["word"]["place"], size: number): Kept["word"] => ({
  text: shot.word.text === "" ? [...name.toUpperCase()].slice(0, 40).join("") : shot.word.text,
  place,
  size,
  ink: inkFor(shot, colors),
})

type Around = (cast: string) => readonly KeptActor[]
const around =
  (company: Around, rest: (shot: Kept, thing: Thing) => Partial<Kept>): Make =>
  (shot, thing) => {
    const [first] = shot.actors
    if (first === undefined) return shot
    const crowd = isCrowd(shot)
    return {
      ...shot,
      word: silent(shot),
      camera: crowd ? hero : shot.camera,
      ...rest(shot, thing),
      actors: played(shot, [crowd ? one(first.cast, heard(first)) : first, ...company(first.cast)]),
    }
  }
const nobody: Around = () => []

const forAround: Ideas = [
  [
    "behind",
    around(nobody, (shot, thing) => ({ floor: true, word: said(shot, thing, "behind", 0.92), camera: front })),
  ],
  [
    "floor",
    around(nobody, (shot, thing) => ({
      floor: true,
      word: said(shot, thing, "floor", 0.8),
      camera: camera(eye(-10, 24, 4.6, { y: 0.26 }), eye(8, 20, 4.4, { y: 0.26 }), "push"),
    })),
  ],
  [
    "orbit",
    around(
      (cast) => [
        many(cast, { n: 14, how: "ring", gap: 1.1, dress: 0.6 }, { size: 0.62, y: 0.5, move: move("float", 0.6) }),
      ],
      () => ({ camera: camera(eye(-20, 16, 5.6, { mm: 45, y: 0.35 }), eye(16, 10, 5, { mm: 45, y: 0.35 }), "push") }),
    ),
  ],
  [
    "rain",
    around(
      (cast) => [many(cast, { n: 90, how: "rain", dress: 0.7 }, { size: 0.8, z: -1.5 })],
      () => ({ floor: false, camera: camera(eye(-10, 4, 5), eye(10, 8, 4.4), "even") }),
    ),
  ],
  [
    "flyby",
    around(
      (cast) => [many(cast, { n: 220, how: "swarm", dress: 0.6 }, { size: 0.8, z: -2.4, move: move("still") })],
      () => ({ floor: false, camera: camera(eye(-12, 2, 5.4, { mm: 45 }), eye(10, 6, 4.8, { mm: 45 }), "even") }),
    ),
  ],
  [
    "sunrise",
    around(
      (cast) => [many(cast, { n: 190, how: "sun", dress: 1 }, { size: 0.85, z: -1.7, move: move("burst", 1, 4) })],
      () => ({ floor: false, camera: camera(eye(-10, 2, 5.6), eye(8, 4, 4.8), "push") }),
    ),
  ],
  [
    "below",
    around(
      (cast) => [
        many(cast, { n: 150, how: "rows", gap: 1.1, dress: 0.7 }, { size: 0.8, y: -1.7, move: move("wave", 0.7) }),
      ],
      () => ({ floor: false, camera: camera(eye(-16, 24, 6.4, { mm: 45, y: -0.2 }), eye(12, 14, 5.2, { mm: 45 })) }),
    ),
  ],
  ["nothing", around(nobody, () => ({}))],
]

const cloned =
  (
    lots: (shot: Kept, thing: Thing) => Crowd,
    act: (shot: Kept) => KeptActor["move"],
    eyes: Camera,
    floor = false,
  ): Make =>
  (shot, thing) => {
    const [first] = shot.actors
    if (first === undefined) return shot
    const actors = played(shot, [many(first.cast, lots(shot, thing), { ...heard(first), move: act(shot) })])
    return { ...shot, floor, word: silent(shot), camera: eyes, actors }
  }

const spelled = ({ name }: Thing) => [...name.toUpperCase()].slice(0, 14).join("")
const far = { mm: 45 } as const
const forClone: Ideas = [
  [
    "single",
    (shot) => {
      const [first] = shot.actors
      return first === undefined
        ? shot
        : {
            ...shot,
            floor: true,
            word: silent(shot),
            camera: hero,
            actors: played(shot, [one(first.cast, heard(first))]),
          }
    },
  ],
  [
    "wall",
    cloned(
      () => ({ n: 128, how: "wall", dress: 0.4 }),
      ({ beats }) => move("double", 1, Math.max(0.5, beats / 8)),
      camera(eye(-14, 0, 2.6), eye(10, 6, 8.6)),
      true,
    ),
  ],
  [
    "crowd",
    cloned(
      () => ({ n: 240, how: "rows", dress: 0.4 }),
      () => move("wave"),
      camera(eye(-30, 34, 9.5, far), eye(18, 22, 7, far)),
      true,
    ),
  ],
  [
    "sun",
    cloned(
      () => ({ n: 260, how: "sun", dress: 0.45 }),
      () => move("burst", 1, 4),
      camera(eye(0, 0, 5.4, { roll: -16 }), eye(0, 0, 8.6, { roll: 14 }), "push"),
    ),
  ],
  [
    "ring",
    cloned(
      () => ({ n: 18, how: "ring", dress: 0.4 }),
      () => move("spin", 2),
      camera(eye(-20, 24, 10.4, far), eye(24, 12, 8.6, far)),
    ),
  ],
  [
    "globe",
    cloned(
      () => ({ n: 180, how: "sphere", dress: 0.4 }),
      () => move("beat", 1, 1),
      camera(eye(-40, 18, 9, far), eye(30, 6, 6.6, far), "push"),
    ),
  ],
  [
    "tunnel",
    cloned(
      () => ({ n: 260, how: "tunnel", dress: 0.3 }),
      () => move("float", 0.6),
      camera(eye(0, 0, 4, { mm: 26, roll: -20 }), eye(0, 0, -11, { mm: 26, roll: 40 })),
    ),
  ],
  [
    "flock",
    cloned(
      () => ({ n: 520, how: "swarm", dress: 0.25 }),
      () => move("still"),
      camera(eye(-20, -6, 9.5, { mm: 35, y: 0.4, roll: 5 }), eye(8, 3, 11, { mm: 35, y: 0.2, roll: -2 }), "even"),
    ),
  ],
  [
    "avalanche",
    cloned(
      () => ({ n: 420, how: "avalanche", dress: 0.4 }),
      () => move("still"),
      camera(eye(-16, 14, 10.5, { mm: 35, y: 0.8 }), eye(12, 6, 8.5, { mm: 35, y: 0.8 }), "even"),
      true,
    ),
  ],
  [
    "spell",
    cloned(
      (_, thing) => ({ n: Math.max(300, spelled(thing).length * 75), how: "word", word: spelled(thing), dress: 0.12 }),
      (shot) => move("gather", 1, restOf(shot)),
      camera(eye(8, 3, 11, { mm: 35, y: 0.2, roll: -2 }), eye(-8, 3, 13.6, { mm: 35 })),
      true,
    ),
  ],
]

const near = 4.4
function distanceTo({ actors: [first] }: Kept): number {
  if (first === undefined) return near
  const { how, n } = first.clone
  const wide = Math.sqrt(n)
  const stands: Partial<Record<Pattern, number>> = {
    one: near,
    word: 13,
    tunnel: 6,
    swarm: 9,
    rain: 6,
    sphere: 8.5,
    spiral: 8,
    avalanche: 7,
    ring: n <= 40 ? Math.max(5.4, n * 0.42) : 4 + 1.15 * wide,
    sun: 1.5 + wide * 0.78,
  }
  return Math.min(24, Math.max(3.4, (stands[how] ?? 1.5 + wide * 0.72) * first.size))
}

type Look = Omit<Partial<Eye>, "far"> & { readonly near: number }
const lenses: Partial<Record<Pattern, number>> = { word: 35, swarm: 35, avalanche: 35, tunnel: 26 }
const seen =
  (from: Look, to: Look, ease: Camera["ease"]): Make =>
  (shot) => {
    const distance = distanceTo(shot)
    const held = shot.camera.to
    const [lead] = shot.actors
    const at = ({ near: share, ...look }: Look): Eye =>
      eye(0, 8, distance * share, { mm: lenses[lead?.clone.how ?? "one"] ?? 50, y: held.y, ...look })
    return { ...shot, camera: camera(at(from), at(to), ease) }
  }

const forCamera: Ideas = [
  ["push", seen({ az: -6, near: 1.25 }, { az: 4, near: 0.72 }, "push")],
  ["pull", seen({ az: 6, el: 4, near: 0.5 }, { az: -8, el: 14, near: 1.15 }, "glide")],
  ["circle", seen({ az: -62, el: 14, near: 1 }, { az: 48, el: 10, near: 1 }, "glide")],
  ["low", seen({ az: -18, el: -4, mm: 28, near: 0.62 }, { az: 12, el: 2, mm: 28, near: 0.5 }, "push")],
  ["above", seen({ az: -10, el: 78, near: 1.1 }, { az: 14, el: 34, near: 1 }, "glide")],
  ["whip", seen({ az: -75, el: 6, near: 1.2 }, { az: 6, near: 0.85 }, "whip")],
  ["tilt", seen({ az: -16, roll: -14, near: 1 }, { az: 14, roll: 12, near: 0.8 }, "even")],
  ["hold", seen({ near: 0.95 }, { near: 0.92 }, "even")],
]

const ideas: Readonly<Record<IdeaGroup, (shot: Kept) => Ideas>> = {
  animate: (shot) => (isCrowd(shot) ? forCrowd : forOne),
  around: () => forAround,
  clone: () => forClone,
  camera: () => forCamera,
}

export function ideasFor(group: IdeaGroup, { set: _set, ...shot }: Kept, thing: Thing): readonly Idea[] {
  return ideas[group](shot).map(([name, make]) => ({ name, shot: make(shot, thing) }))
}
