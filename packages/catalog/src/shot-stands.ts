import { knownKeys, recordOf } from "./wire.js"

export type StandingBox = readonly [x: number, y: number, w: number, h: number]
export type ShotMoment = {
  readonly beat: number
  readonly things: readonly (StandingBox | null)[]
  readonly letters: readonly (readonly [text: string, ...StandingBox])[]
}

const most = { moments: 24, things: 8, letters: 100, letter: 8, far: 1_000 } as const

const listOf = (raw: unknown, longest: number): readonly unknown[] | undefined =>
  Array.isArray(raw) && raw.length <= longest ? raw : undefined

const near = (raw: unknown): raw is number => typeof raw === "number" && Math.abs(raw) <= most.far

function readBox(raw: readonly unknown[]): StandingBox | undefined {
  const [x, y, w, h] = raw
  return raw.length === 4 && near(x) && near(y) && near(w) && near(h) ? [x, y, w, h] : undefined
}

function readMoment(raw: unknown): ShotMoment | undefined {
  const body = recordOf(raw)
  if (body === undefined || !knownKeys(body, ["beat", "things", "letters"]) || !near(body.beat)) return undefined
  const [asked, spelled] = [listOf(body.things, most.things), listOf(body.letters, most.letters)]
  if (asked === undefined || spelled === undefined) return undefined
  const things = asked.map((each) => (each === null ? null : readBox(listOf(each, 4) ?? [])))
  const letters = spelled.map((each) => {
    const [text, ...place] = listOf(each, 5) ?? []
    const box = readBox(place)
    return typeof text === "string" && text.length <= most.letter && box !== undefined
      ? ([text, ...box] as const)
      : undefined
  })
  if (things.includes(undefined) || letters.includes(undefined)) return undefined
  return { beat: body.beat, things: things as ShotMoment["things"], letters: letters as ShotMoment["letters"] }
}

export function readShotMoments(raw: unknown): readonly ShotMoment[] | undefined {
  const moments = listOf(raw, most.moments)?.map(readMoment)
  return moments === undefined || moments.includes(undefined) ? undefined : (moments as readonly ShotMoment[])
}
