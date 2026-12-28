import type { NodeId } from "@airdesign/doom"
import type { ShotTimes } from "@airdesign/film/layers"

type Stands = Pick<ShotTimes, "beats" | "still" | "least">
export type Room = Stands & { readonly made: number }
export type Lengths = ReadonlyMap<NodeId, number>

const half = 2
export const roomNow = ({ beats: made, still, least }: Stands, now: number): Room => ({
  made,
  beats: now,
  still: Math.max(0, still + now - made),
  least: Math.min(least, now),
})
const sum = (all: readonly number[]) => all.reduce((total, each) => total + each, 0)

const longestOf = (beats: number) => Math.max(64, beats)
export const limitsOf = ({ least, beats, made }: Room) => ({ min: least, max: longestOf(Math.max(beats, made)) })

function shared(
  lengths: number[],
  { total, lackOf }: { readonly total: number; readonly lackOf: (long: number, at: number) => number },
) {
  for (let open = Math.round((total - sum(lengths)) * half); open > 0; open -= 1) {
    const lacks = lengths.map(lackOf)
    const next = lacks.indexOf(Math.max(...lacks))
    if (lacks[next] === -Infinity) break
    lengths[next]! += 1 / half
  }
  return lengths
}

function wantedOut(wanted: readonly number[], least: readonly number[], total: number): readonly number[] {
  const lengths = wanted.map((long, at) => Math.max(Math.floor(long * half + 1e-6) / half, least[at]!))
  return shared(lengths, { total, lackOf: (long, at) => wanted[at]! - long })
}

function grownOut(rooms: readonly Room[], total: number): readonly number[] {
  const lengths = rooms.map(({ beats }) => beats)
  const wanted = lengths.map((beats) => (beats * total) / sum(lengths))
  const lackOf = (long: number, at: number) =>
    long < limitsOf(rooms[at]!).max ? (wanted[at]! - long) / wanted[at]! : -Infinity
  return shared(lengths, { total, lackOf })
}

function shrunk(rooms: readonly Room[], total: number): readonly number[] {
  const less = sum(rooms.map((room) => room.beats)) - total
  const quick = ({ beats: long, still, least }: Room) => Math.max(0, long - least - still)
  const slack = (room: Room) => Math.min(room.still, room.beats - room.least)
  const [stills, moves] = [sum(rooms.map(slack)), sum(rooms.map(quick))]
  const [rests, faster] = [
    stills === 0 ? 0 : Math.min(1, less / stills),
    moves === 0 ? 0 : Math.min(1, Math.max(0, less - stills) / moves),
  ]
  return wantedOut(
    rooms.map((room) => room.beats - slack(room) * rests - quick(room) * faster),
    rooms.map(({ least }) => least),
    total,
  )
}

export function sharedOut(rooms: readonly Room[], total: number): readonly number[] {
  const now = rooms.map(({ beats }) => beats)
  const grows = total >= sum(now)
  const back = rooms.map(({ beats, made }) => (grows ? Math.max(beats, made) : Math.min(beats, made)))
  const gap = total - sum(back)
  if (gap === 0) return back
  if (grows === gap > 0) {
    const there = rooms.map((room, at) => ({ ...roomNow(room, back[at]!), made: room.made }))
    return grows ? grownOut(there, total) : shrunk(there, total)
  }
  const share = (total - sum(now)) / (sum(back) - sum(now))
  return wantedOut(
    now.map((long, at) => long + (back[at]! - long) * share),
    rooms.map(({ least }) => least),
    total,
  )
}
