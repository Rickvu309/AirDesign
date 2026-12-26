import { readFilmName } from "./film.js"
import { readHex } from "./paint.js"
import {
  type Reader,
  boolean,
  describe,
  finite,
  integer,
  list,
  literal,
  matching,
  mismatch,
  naming,
  object,
  oneOf,
  reject,
  shapeOf,
  words,
} from "./read-kit.js"

export const shotBlock = "film/shot"

const share = finite(0, 1)
const degrees = finite(-180, 180)
const reach = finite(-8, 8)
const fewClones = 8
const setProps = 32
const readSetProp = matching(/^[a-z][A-Za-z0-9]{0,39}$/, 40)

function letters(most: number, lines?: number): Reader<string> {
  const bytes = words(most * 4)
  return describe(
    (raw) => {
      const text = bytes(raw)
      return [...text].length > most || text.split("\n").length > (lines ?? Infinity) ? reject("limit") : text
    },
    () => ({ letters: most, ...(lines === undefined ? {} : { lines }) }),
  )
}

const readFrame = object({
  az: degrees,
  el: finite(-60, 86),
  far: finite(-14, 40),
  mm: finite(18, 120),
  x: reach,
  y: reach,
  roll: finite(-60, 60),
})

const actorShape = object(
  {
    cast: readFilmName,
    form: literal(["solid", "cuts", "photo", "world", "print"]),
    clone: object({
      n: integer(1, 20_000),
      how: literal([
        "one",
        "ring",
        "rows",
        "sun",
        "wall",
        "tunnel",
        "word",
        "swarm",
        "rain",
        "spiral",
        "stack",
        "sphere",
        "line",
        "table",
        "avalanche",
      ]),
      gap: finite(0.3, 3),
      word: letters(14),
      dress: share,
    }),
    move: object({
      how: literal([
        "still",
        "float",
        "spin",
        "flip",
        "wave",
        "double",
        "burst",
        "gather",
        "drop",
        "out",
        "back",
        "wake",
        "roll",
        "melt",
        "chase",
        "shake",
        "open",
        "assemble",
        "beat",
        "orbit",
        "hop",
        "turn",
      ]),
      amount: finite(0, 3),
      every: finite(0.25, 32),
    }),
    size: finite(0.1, 4),
    turn: degrees,
    tilt: finite(-90, 90),
    x: reach,
    y: reach,
    at: finite(0, 64),
  },
  { z: finite(-8, 4), sound: readFilmName },
)

const readActor = describe(
  (raw: unknown) => {
    const actor = actorShape(raw)
    const { form, clone, move } = actor
    const alone = clone.how === "one"
    if (alone !== (clone.n === 1))
      return mismatch("clone.n", { code: "integer-range", min: alone ? 1 : 2, max: alone ? 1 : 20_000 })
    if ((form === "cuts" || form === "photo") && clone.n > fewClones)
      return mismatch("clone.n", { code: "integer-range", min: 1, max: fewClones })
    const leaves = move.how === "out" || move.how === "back"
    if (leaves && form !== "photo") return mismatch("form", { code: "one-of", options: ["photo"] })
    if (form === "photo" && !leaves && move.how !== "still")
      return mismatch("move.how", { code: "one-of", options: ["out", "back", "still"] })
    return actor
  },
  () => ({ actor: shapeOf(actorShape), alone: "one", few: fewClones, photo: ["out", "back", "still"] }),
)

const readSetValue = oneOf<string | number | boolean>(boolean, finite(-1_000_000, 1_000_000), letters(200))

const readSetProps: Reader<Readonly<Record<string, string | number | boolean>>> = describe(
  (raw) => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return reject()
    const entries = Object.entries(raw)
    if (entries.length > setProps) return reject("limit")
    return Object.fromEntries(
      entries.map(([name, value]) => [name, naming(name, () => (readSetProp(name), readSetValue(value)))]),
    )
  },
  () => ({ set: setProps, name: shapeOf(readSetProp), value: shapeOf(readSetValue) }),
)

const takeFields = {
  beats: finite(0.5, 64),
  actors: list(readActor, 8, 1),
  camera: object({
    from: readFrame,
    to: readFrame,
    ease: literal(["glide", "push", "whip", "even", "snap", "spring"]),
  }),
  ground: readHex,
  floor: boolean,
  word: object(
    {
      text: letters(40, 3),
      place: literal(["none", "behind", "front", "floor"]),
      size: finite(0.1, 1.4),
      ink: readHex,
    },
    {
      x: finite(-4, 4),
      y: finite(-4, 4),
      arrive: literal(["letters", "whole"]),
      make: literal(["solid", "painted"]),
      line: letters(60, 1),
    },
  ),
  light: object(
    { az: degrees, el: finite(10, 88), hard: share },
    { window: share, sky: finite(0, 1.5), sweep: degrees },
  ),
  sound: readFilmName,
}
const extraFields = {
  freeze: finite(0, 64),
  thaw: finite(0, 64),
  set: object({ name: readFilmName, props: readSetProps }),
}
const takeShape = object(takeFields, extraFields)

function timed<T extends ReturnType<typeof takeShape>>(shape: Reader<T>): Reader<T> {
  return describe(
    (raw) => {
      const take = shape(raw)
      if (!Number.isInteger(take.beats * 2)) return mismatch("beats", { code: "half-beats" })
      for (const [index, { at }] of take.actors.entries())
        if (at > take.beats)
          return mismatch(`actors.${String(index)}.at`, { code: "number-range", min: 0, max: take.beats })
      if ((take.freeze ?? 0) > take.beats) return mismatch("freeze", { code: "number-range", min: 0, max: take.beats })
      const { freeze, thaw } = take
      if (thaw !== undefined && freeze === undefined)
        return mismatch("freeze", { code: "number-range", min: 0, max: thaw })
      if (thaw !== undefined && (thaw < freeze! || thaw > take.beats))
        return mismatch("thaw", { code: "number-range", min: freeze!, max: take.beats })
      return take
    },
    () => ({ timed: shapeOf(shape), beats: 0.5, within: ["actors.at", "freeze", "thaw"], thaw: "freeze" }),
  )
}

export const readShot = timed(object(takeFields, { ...extraFields, takes: list(timed(takeShape), 3, 1) }))
export type Shot = ReturnType<typeof readShot>

export const castsOf = (shot: Shot): readonly string[] =>
  [shot, ...(shot.takes ?? [])].flatMap(({ actors }) => actors.map(({ cast }) => cast))

const recasting = (names: ReadonlyMap<string, string>) =>
  function recastTake<Take extends Pick<Shot, "actors">>(take: Take): Take {
    return { ...take, actors: take.actors.map((actor) => ({ ...actor, cast: names.get(actor.cast) ?? actor.cast })) }
  }

export function recast(shot: Shot, names: ReadonlyMap<string, string>): Shot {
  const recastTake = recasting(names)
  return { ...recastTake(shot), ...(shot.takes === undefined ? {} : { takes: shot.takes.map(recastTake) }) }
}
