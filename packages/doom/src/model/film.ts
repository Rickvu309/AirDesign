import { cellOf } from "./cell-kinds.js"
import { type NodeId, readNodeId } from "./ids.js"
import { readWebAddress } from "./link.js"
import { readHex } from "./paint.js"
import {
  type Reader,
  describe,
  finite,
  integer,
  list,
  matching,
  mismatch,
  naming,
  object,
  oneOf,
  reject,
  shapeOf,
  words,
  wrongForm,
} from "./read-kit.js"

const filmLimits = { materials: 64, tracks: 32, bytes: 200_000 } as const

const idPattern = "[a-z0-9][a-z0-9-]{0,39}"
const entryPattern = new RegExp(`^(material|track)\\.${idPattern}$`)

export const readFilmName = matching(new RegExp(`^${idPattern}$`), 40, { code: "short-name" })
export const readNodeRef: Reader<NodeId> = describe(
  (raw) => readNodeId(raw) ?? wrongForm({ code: "node-id" }),
  () => "node-id",
)
const readBeat = finite(0, 100_000)

const share = finite(0, 1)
const seconds = finite(0, 36_000)
const lastFrame = 10_000_000
const videoFrame = integer(0, lastFrame)
const readMedia = matching(/^[0-9a-f]{64}$/, 64)
const readName = words(256, 1)

const rates = [24, 25, 30, 60] as const
const readRate: Reader<number> = describe(
  (raw) => rates.find((rate) => rate === raw) ?? wrongForm({ code: "one-of", options: rates.map(String) }),
  () => [...rates],
)

const framesShape = object({ from: videoFrame, to: videoFrame })
const readFrames: Reader<ReturnType<typeof framesShape>> = describe(
  (raw) => {
    const frames = framesShape(raw)
    return frames.from <= frames.to
      ? frames
      : mismatch("to", { code: "integer-range", min: frames.from, max: lastFrame })
  },
  () => ({ forward: shapeOf(framesShape) }),
)

const readMaterial = object(
  {
    name: readName,
    from: oneOf<{ readonly media: string } | { readonly shot: NodeId; readonly beat: number }>(
      object({ media: readMedia }),
      object({ shot: readNodeRef, beat: readBeat }),
    ),
    thick: finite(0, 2),
    colors: list(readHex, 8, 1),
  },
  {
    frames: readFrames,
    made: object(
      {},
      { cut: readMedia, empty: readMedia, depth: readMedia, solid: readMedia, by: integer(1, 1_000_000) },
    ),
    face: readMedia,
    sides: list(object({ cut: readMedia, turn: finite(-180, 360) }), 7, 1),
    credit: object({ page: readWebAddress }, { by: readName }),
    peel: readMedia,
    core: readHex,
  },
)

const readTrack = object(
  { media: readMedia, at: readBeat, gain: finite(0, 2) },
  { name: readName, shot: readNodeRef, from: seconds, lasts: seconds, fadeIn: seconds, fadeOut: seconds },
)

const filmWide = {
  bpm: finite(60, 190),
  fps: readRate,
  engine: integer(1, 1_000_000),
  key: integer(0, 11),
  music: readFilmName,
  face: readFilmName,
  "level.music": share,
  "level.moves": share,
} as const satisfies Readonly<Record<string, Reader<unknown>>>

type Material = ReturnType<typeof readMaterial>
type Track = ReturnType<typeof readTrack>
export type FilmWriteKey = `film.${string}`
export type Film = { readonly [K in keyof typeof filmWide]?: ReturnType<(typeof filmWide)[K]> } & {
  readonly [K in `material.${string}`]?: Material
} & { readonly [K in `track.${string}`]?: Track }

function entryReader(entry: string): Reader<unknown> | undefined {
  if (Object.hasOwn(filmWide, entry)) return filmWide[entry as keyof typeof filmWide]
  const found = entryPattern.exec(entry)
  if (found === null) return undefined
  return found[1] === "material" ? readMaterial : readTrack
}

export function readFilmWriteKey(raw: unknown): FilmWriteKey | undefined {
  const cell = typeof raw === "string" ? cellOf(raw) : undefined
  return cell?.kind === "film" && entryReader(cell.entry) !== undefined ? (raw as FilmWriteKey) : undefined
}

export const filmWriteKey = (entry: string): FilmWriteKey => `film.${entry}`

export const readFilmEntry = (entry: string, raw: unknown): unknown => (entryReader(entry) ?? reject())(raw)

export const readFilm: Reader<Film> = describe(
  (raw: unknown): Film => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return reject()
    const entries = Object.entries(raw)
    if (entries.length === 0) return reject()
    const film = Object.fromEntries(
      entries.map(([entry, value]) => [entry, naming(entry, () => readFilmEntry(entry, value))]),
    ) as Film
    return fitsFilm(film) ? film : reject("limit")
  },
  () => ({
    film: Object.fromEntries(Object.entries(filmWide).map(([entry, read]) => [entry, shapeOf(read)])),
    material: shapeOf(readMaterial),
    track: shapeOf(readTrack),
    entry: entryPattern.source,
    limits: { ...filmLimits },
  }),
)

export function withFilmEntry(film: Film | undefined, entry: string, value: unknown): Film | undefined {
  const next: Record<string, unknown> = { ...film }
  if (value === null) delete next[entry]
  else next[entry] = value
  return Object.keys(next).length === 0 ? undefined : (next as Film)
}

const held = <T>(film: Film | undefined, kind: "material" | "track"): readonly (readonly [string, T])[] =>
  Object.entries(film ?? {}).flatMap(([entry, value]) =>
    entry.startsWith(`${kind}.`) ? [[entry.slice(kind.length + 1), value as T] as const] : [],
  )

export const materialsOf = (film: Film | undefined) => held<Material>(film, "material")
export const tracksOf = (film: Film | undefined) => held<Track>(film, "track")

export const songsOf = (film: Film | undefined) => tracksOf(film).filter(([, { shot }]) => shot === undefined)

export const fitsFilm = (film: Film): boolean =>
  materialsOf(film).length <= filmLimits.materials &&
  tracksOf(film).length <= filmLimits.tracks &&
  JSON.stringify(film).length <= filmLimits.bytes

export function mediaInFilm(film: Film | undefined): readonly string[] {
  const pictures = materialsOf(film).flatMap(([, { from, made, face, sides, peel }]) => [
    "media" in from ? from.media : undefined,
    made?.cut,
    made?.empty,
    made?.depth,
    made?.solid,
    face,
    ...(sides ?? []).map(({ cut }) => cut),
    peel,
  ])
  const sounds = tracksOf(film).map(([, { media }]) => media)
  return [...pictures, ...sounds].filter((media) => media !== undefined)
}
