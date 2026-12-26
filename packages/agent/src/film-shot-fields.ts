import * as doom from "@airdesign/doom"
import {
  filmCamera,
  filmCameras,
  filmInk,
  filmSets,
  filmSounds,
  paintedPhoto,
  photoBehind,
  photoColors,
  placeBehind,
} from "@airdesign/taste"

type Shot = doom.FilmShot
type Actor = Shot["actors"][number]
type Clone = Actor["clone"]
type Move = Actor["move"]
type Camera = Shot["camera"]
type Word = Shot["word"]
export type Photos = ReadonlyMap<string, ReturnType<typeof doom.materialsOf>[number][1]>
type Fields = Readonly<Record<string, unknown>>
type Wrong = (field: string, note: string) => never

const looks = [
  "beats",
  "camera",
  "ground",
  "floor",
  "words",
  "light",
  "sound",
  "freeze",
  "thaw",
  "set",
  "actors",
] as const
export const shotFields = ["name", "idea", "photo", ...looks] as const
const actorFields = ["photo", "form", "clone", "move", "size", "turn", "tilt", "x", "y", "z", "at", "sound"] as const

const inks: ReadonlyMap<Clone["how"], number> = new Map([
  ["ring", 18],
  ["wall", 128],
  ["rows", 240],
  ["sun", 260],
  ["tunnel", 260],
  ["swarm", 520],
  ["word", 300],
  ["avalanche", 420],
  ["sphere", 180],
  ["rain", 90],
])
const usualCrowd = 60

type Behind = { readonly photo: string; readonly paint?: string; readonly read?: true }

export function photoOf(photos: Photos, cast: string): Behind {
  const place = photos.get(cast)?.made?.depth === undefined ? undefined : placeBehind(cast)
  if (place !== undefined) return { photo: place, read: true }
  const behind = photoBehind(cast)
  return photos.has(behind.photo) ? behind : { photo: cast }
}

const quoted = (names: readonly string[]) => names.map((name) => `"${name}"`).join(", ")

function given(raw: unknown, field: string, names: readonly string[], wrong: Wrong): Fields {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return wrong(field, `Give ${field} as an object with any of ${names.join(", ")}.`)
  const unknown = Object.keys(raw).find((name) => !names.includes(name))
  if (unknown !== undefined) return wrong(`${field}.${unknown}`, `${field} takes ${names.join(", ")}.`)
  return Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== undefined))
}

function oneOf<const Name extends string>(raw: unknown, field: string, names: readonly Name[], wrong: Wrong): Name {
  return names.find((name) => name === raw) ?? wrong(field, `Give one of ${quoted(names)}.`)
}

const calm = { how: "float", amount: 1, every: 2 } as const satisfies Move
const alone = { n: 1, how: "one", gap: 1, word: "", dress: 0 } as const satisfies Clone
const leaves = (how: unknown) => how === "out" || how === "back"

function moveOf(raw: unknown, field: string, was: Move | undefined, beats: number, wrong: Wrong): Move {
  if (raw === null) return calm
  const asked = typeof raw === "string" ? { how: raw } : given(raw, field, ["how", "amount", "every"], wrong)
  const how = (asked.how ?? was?.how ?? calm.how) as Move["how"]
  const every = how === "gather" ? Math.min(32, Math.max(1, beats - 2)) : how === "drop" || leaves(how) ? 9 : calm.every
  return { ...(how === was?.how ? was : { how, amount: 1, every }), ...asked } as Move
}

function cloneOf(raw: unknown, field: string, was: Clone, wrong: Wrong): { clone: Clone; paint?: unknown } {
  if (raw === null) return { clone: alone, paint: undefined }
  const asked =
    typeof raw === "string" ? { how: raw } : given(raw, field, ["how", "n", "gap", "word", "dress", "paint"], wrong)
  const { paint, ...rest } = asked
  const how = (rest.how ?? (was.how === "one" && Number(rest.n) > 1 ? "rows" : was.how)) as Clone["how"]
  const n = how === "one" ? 1 : was.how === how ? was.n : (inks.get(how) ?? usualCrowd)
  const dress = typeof paint === "string" && was.dress === 0 ? 1 : was.dress
  const clone = { ...was, dress, n, ...rest, how } as Clone
  return Object.hasOwn(asked, "paint") ? { clone, paint } : { clone }
}

type Made = { readonly actor: Actor; readonly paints: Photos }

function actorOf(
  raw: unknown,
  field: string,
  was: Actor | undefined,
  { photos, lead, beats }: { readonly photos: Photos; readonly lead: string | undefined; readonly beats: number },
  wrong: Wrong,
): Made {
  const { photo, clone: askedClone, move: askedMove, ...rest } = given(raw, field, actorFields, wrong)
  const held = was === undefined ? undefined : photoOf(photos, was.cast)
  const shown = photo ?? held?.photo ?? lead
  const stays = held?.read === true && shown === held.photo
  if (typeof shown !== "string" || !(stays || photos.has(shown)))
    return wrong(
      `${field}.photo`,
      photos.size === 0
        ? 'Add a photo first with insert({ kind: "photo", image, cutOut: true }).'
        : `Give the id of one of the film's photos: ${quoted([...photos.keys()].filter((id) => photoOf(photos, id).paint === undefined))}.`,
    )
  const cloned =
    askedClone === undefined
      ? { clone: was?.clone ?? alone }
      : cloneOf(askedClone, `${field}.clone`, was?.clone ?? alone, wrong)
  const paint = "paint" in cloned ? cloned.paint : held?.paint
  if (paint != null && doom.readColor(paint) === undefined && !/^#[0-9a-f]{6}$/i.test(String(paint)))
    return wrong(`${field}.clone.paint`, "Give a color as #rrggbb.")
  const ink = typeof paint === "string" ? (paint.toLowerCase() as doom.Hex) : undefined
  const cast = stays ? was!.cast : ink === undefined ? shown : paintedPhoto(shown, ink)
  const paints: Photos = ink === undefined ? new Map() : new Map([[cast, { ...photos.get(shown)!, colors: [ink] }]])
  const move =
    askedMove === undefined ? (was?.move ?? calm) : moveOf(askedMove, `${field}.move`, was?.move, beats, wrong)
  const form = leaves(move.how) ? "photo" : was === undefined || leaves(was.move.how) ? "solid" : was.form
  if (rest.sound != null) oneOf(rest.sound, `${field}.sound`, filmSounds, wrong)
  const place = { size: 1, turn: 0, tilt: 0, x: 0, y: 0, at: 0 }
  const { sound, ...actor } = { ...place, ...was, form, ...rest, cast, clone: cloned.clone, move } as Actor
  return { actor: sound == null ? actor : { ...actor, sound }, paints }
}

const spelledSo: ReadonlyMap<string, string> = new Map([
  ["word", "words"],
  ["notes", "idea"],
  ["film.bpm", "tempo"],
])

export function askedField({ field, prop }: { readonly field?: string; readonly prop?: string }): string | undefined {
  const [top, ...inside] = (field ?? "").split(".")
  const path = top === "props" ? inside : prop === undefined ? [] : [prop.replace(/^film\.material\.[^.]+$/, "photo")]
  if (path[0] === "actors") return path.map((part) => (part === "cast" ? "photo" : part)).join(".")
  return path.length === 0
    ? field === undefined
      ? undefined
      : (spelledSo.get(field) ?? field)
    : [spelledSo.get(path[0]!) ?? path[0]!.replace(/^film\./, ""), ...path.slice(1)].join(".")
}

const eyeFields = ["az", "el", "far", "mm", "x", "y", "roll"] as const

function cameraOf(raw: unknown, shot: Pick<Shot, "actors" | "camera">, wrong: Wrong): Camera {
  if (typeof raw === "string") return filmCamera(oneOf(raw, "camera", filmCameras, wrong), shot)
  const { from, to, ease } = given(raw, "camera", ["from", "to", "ease"], wrong)
  const starts = {
    ...shot.camera.from,
    ...(from === undefined ? {} : given(from, "camera.from", eyeFields, wrong)),
  }
  const carried = from === undefined || to === undefined ? {} : given(from, "camera.from", eyeFields, wrong)
  return {
    from: starts,
    to: { ...shot.camera.to, ...carried, ...(to === undefined ? {} : given(to, "camera.to", eyeFields, wrong)) },
    ease: (ease ?? shot.camera.ease) as Camera["ease"],
  }
}

const mostLetters = 40
const mostLines = 3
const wordFields = ["text", "place", "size", "ink", "x", "y", "arrive", "make", "line"] as const
const lightFields = ["az", "el", "hard", "window", "sky", "sweep"] as const

const filled = <Kept extends object>(fields: Kept): Kept =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)) as Kept

function wordOf(raw: unknown, was: Word, wrong: Wrong): Word {
  if (raw === null || raw === "") return { text: "", place: "none", size: was.size, ink: was.ink }
  const asked = typeof raw === "string" ? { text: raw } : given(raw, "words", wordFields, wrong)
  if (typeof asked.text === "string" && [...asked.text].length > mostLetters)
    return wrong("words", `Words on a shot hold at most ${String(mostLetters)} letters.`)
  if (typeof asked.text === "string" && asked.text.split("\n").length > mostLines)
    return wrong("words.text", `Words on a shot stand in at most ${String(mostLines)} lines.`)
  if (typeof asked.line === "string" && asked.line.includes("\n"))
    return wrong("words.line", "The small line is one line. Take the line break out.")
  const says = typeof asked.text === "string" || typeof asked.line === "string"
  const place = was.place === "none" && says ? "behind" : was.place
  return filled({ ...was, place, ...asked }) as Word
}

function setOf(raw: unknown, was: Shot["set"], wrong: Wrong): NonNullable<Shot["set"]> {
  const { name = was?.name, props = {} } = given(raw, "set", ["name", "props"], wrong)
  const named = oneOf(name, "set.name", filmSets, wrong)
  const kept = named === was?.name ? was.props : {}
  if (typeof props !== "object" || props === null || Array.isArray(props))
    return wrong("set.props", "Give set.props as an object, or leave it out.")
  return { name: named, props: filled({ ...kept, ...(props as Readonly<Record<string, never>>) }) }
}

const level = { az: 0, el: 8, far: 4.4, mm: 50, x: 0, y: 0, roll: 0 } as const

const blank = (ground: doom.Hex): Shot => ({
  beats: 4,
  actors: [],
  camera: { from: level, to: level, ease: "push" },
  ground,
  floor: true,
  word: { text: "", place: "none", size: 0.92, ink: ground },
  light: { az: -38, el: 48, hard: 0.7 },
  sound: "none",
})

const mostActors = 8

const standing: ReadonlySet<Actor["form"]> = new Set(["solid", "cuts", "print"])

function middleOf({ actors: [lead], floor }: Pick<Shot, "actors" | "floor">): number {
  if (lead === undefined || !floor) return 0
  if (lead.clone.how === "line") return 0.3 * lead.size
  return lead.clone.how === "one" && standing.has(lead.form) ? 0.5 * Math.min(1, lead.size) : 0
}

function aimed(was: Shot | undefined, next: Pick<Shot, "actors" | "floor">): Camera {
  const y = middleOf(next)
  if (was === undefined) return { from: { ...level, y }, to: { ...level, y }, ease: "push" }
  const { from, to, ease } = was.camera
  const held = middleOf(was)
  return from.y === held && to.y === held ? { from: { ...from, y }, to: { ...to, y }, ease } : was.camera
}

export function shotFrom(
  asked: Fields,
  was: Shot | undefined,
  photos: Photos,
  wrong: Wrong,
): { readonly shot: Shot; readonly paints: Photos } {
  const { photo } = asked
  const lead = typeof photo === "string" ? photo : undefined
  const colors = (cast: string | undefined) => photos.get(cast ?? "")?.colors ?? photoColors([])
  const held = was ?? blank(colors(lead)[0]!)
  const beats = (asked.beats ?? held.beats) as number
  const listed = asked.actors ?? []
  if (!Array.isArray(listed) || listed.length > mostActors)
    return wrong("actors", `Give actors as a list of 1 to ${String(mostActors)}, each { ${actorFields.join(", ")} }.`)
  const made: Made[] = []
  for (let at = 0; at < Math.max(1, held.actors.length, listed.length); at += 1) {
    const raw = listed[at]
    const before = held.actors[at]
    if (raw === null) continue
    const own = raw === undefined ? {} : given(raw, `actors.${String(at)}`, actorFields, wrong)
    made.push(
      actorOf(
        at === 0 && photo !== undefined ? { photo, ...own } : own,
        `actors.${String(at)}`,
        before,
        { photos, lead, beats },
        wrong,
      ),
    )
  }
  const actors = made.map(({ actor }) => ({ ...actor, at: was === undefined ? actor.at : Math.min(actor.at, beats) }))
  if (actors.length === 0) return wrong("actors", "A shot keeps at least one actor.")
  const ground = (asked.ground ?? held.ground) as doom.Hex
  const word = asked.words === undefined ? held.word : wordOf(asked.words, held.word, wrong)
  const floor = (asked.floor ?? held.floor) as boolean
  const next = { ...held, beats, actors, camera: aimed(was, { actors, floor }) }
  const inked = typeof asked.words === "object" && asked.words !== null && "ink" in asked.words
  const readable = /^#[0-9a-f]{6}$/i.test(ground)
  const stops = held.freeze === undefined ? undefined : Math.min(held.freeze, beats)
  const freeze = asked.freeze === undefined ? stops : (asked.freeze as number | null)
  const recolored = asked.ground !== undefined || asked.words !== undefined || asked.photo !== undefined
  const set = asked.set === undefined ? held.set : asked.set === null ? undefined : setOf(asked.set, held.set, wrong)
  const sound = asked.sound === null ? "none" : (asked.sound ?? held.sound)
  if (asked.sound != null) oneOf(sound, "sound", filmSounds, wrong)
  const light =
    asked.light === undefined
      ? held.light
      : filled({ ...held.light, ...given(asked.light, "light", lightFields, wrong) })
  const { freeze: _freeze, thaw: thawed, set: _set, ...rest } = next
  const later = thawed !== undefined && freeze != null && thawed >= freeze && thawed <= beats ? thawed : undefined
  const thaw = asked.thaw === undefined ? later : asked.thaw
  if (thaw != null && freeze == null)
    return wrong("thaw", "Give freeze too, the beat everything stops. thaw is the beat it goes on.")
  const shot = {
    ...rest,
    camera:
      asked.camera === undefined && was !== undefined ? next.camera : cameraOf(asked.camera ?? "push", next, wrong),
    ground,
    floor,
    word:
      inked || !readable || (was !== undefined && !recolored)
        ? word
        : { ...word, ink: filmInk(word.ink, ground, colors(actors[0]?.cast)) },
    light,
    sound,
    ...(freeze == null ? {} : { freeze }),
    ...(thaw == null ? {} : { thaw }),
    ...(set === undefined ? {} : { set }),
  } as unknown as Shot
  return { shot, paints: new Map(made.flatMap(({ paints }) => [...paints])) }
}

export function toldShot({ actors, word, takes, ...shot }: Shot, photos: Photos): Fields {
  return {
    photo: actors[0] === undefined ? undefined : photoOf(photos, actors[0].cast).photo,
    ...shot,
    words: word,
    actors: actors.map(({ cast, clone, ...actor }) => {
      const { photo, paint } = photoOf(photos, cast)
      const { word: spelled, ...many } = clone
      return {
        photo,
        ...actor,
        clone: { ...many, ...(spelled === "" ? {} : { word: spelled }), ...(paint === undefined ? {} : { paint }) },
      }
    }),
    ...(takes === undefined ? {} : { takes: takes.length }),
  }
}
