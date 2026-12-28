import type { NodeId } from "@airdesign/doom"
import type { ShotTimes } from "@airdesign/film/layers"

export type Room = Pick<ShotTimes, "beats" | "still" | "least">
export type Lengths = ReadonlyMap<NodeId, number>

const half = 2
export const roomNow = ({ beats, still, least }: Room, now: number): Room => ({
  beats: now,
  still: Math.max(0, still + now - beats),
  least: Math.min(least, now),
})
const sum = (all: readonly number[]) => all.reduce((total, each) => total + each, 0)

export const longestOf = (beats: number) => Math.max(64, beats)

function grownOut(rooms: readonly Room[], total: number): readonly number[] {
  const lengths = rooms.map(({ beats }) => beats)
  const most = lengths.map(longestOf)
  const wanted = lengths.map((beats) => (beats * total) / sum(lengths))
  for (let open = Math.round((total - sum(lengths)) * half); open > 0; open -= 1) {
    const lacks = lengths.map((long, at) => (long < most[at]! ? (wanted[at]! - long) / wanted[at]! : -Infinity))
    const next = lacks.indexOf(Math.max(...lacks))
    if (lacks[next] === -Infinity) break
    lengths[next]! += 1 / half
  }
  return lengths
}

export function sharedOut(rooms: readonly Room[], total: number): readonly number[] {
  const beats = sum(rooms.map((room) => room.beats))
  if (total >= beats) return grownOut(rooms, total)
  const less = beats - total
  const quick = ({ beats: long, still, least }: Room) => Math.max(0, long - least - still)
  const slack = (room: Room) => Math.min(room.still, room.beats - room.least)
  const [stills, moves] = [sum(rooms.map(slack)), sum(rooms.map(quick))]
  const [rests, faster] = [
    stills === 0 ? 0 : Math.min(1, less / stills),
    moves === 0 ? 0 : Math.min(1, Math.max(0, less - stills) / moves),
  ]
  const wanted = rooms.map((room) => room.beats - slack(room) * rests - quick(room) * faster)
  const lengths = wanted.map((long, at) => Math.max(Math.floor(long * half + 1e-6) / half, rooms[at]!.least))
  for (let open = Math.round((total - sum(lengths)) * half); open > 0; open -= 1) {
    const lacks = lengths.map((long, at) => wanted[at]! - long)
    lengths[lacks.indexOf(Math.max(...lacks))]! += 1 / half
  }
  return lengths
}
