import type { Box, Shot } from "./character.js"
import { mangaFacts as f } from "./facts.js"
import type { Piece } from "./ink.js"
import { sides } from "./skeleton.js"
import type { Flat } from "./view.js"

export const pointsOf = (d: string): readonly Flat[] => {
  const numbers = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g)?.map(Number) ?? []
  return Array.from({ length: Math.floor(numbers.length / 2) }, (_, i): Flat => [numbers[i * 2]!, numbers[i * 2 + 1]!])
}

type Framed = { readonly pieces: readonly Piece[]; readonly marks: Readonly<Record<string, Flat>> }

function featureOf(pieces: readonly Piece[], names: readonly string[]): Flat | undefined {
  const points = pieces.flatMap(({ strokes }) =>
    strokes.filter((stroke) => names.includes(stroke.name)).flatMap(({ d }) => pointsOf(d)),
  )
  if (points.length === 0) return undefined
  const across = points.map(([x]) => x)
  const down = points.map(([, y]) => y)
  return [(Math.min(...across) + Math.max(...across)) * f.middle, (Math.min(...down) + Math.max(...down)) * f.middle]
}

export function frameOf({ pieces, marks }: Framed, shot: Shot, box: Box, held: readonly string[]) {
  const points = pieces.flatMap(({ strokes }) => strokes.flatMap(({ d }) => pointsOf(d)))
  if (shot === "eyes" || shot === "mouth") {
    const at =
      featureOf(pieces, shot === "eyes" ? ["Iris", "Brow"] : ["Mouth", "Lower lip", "Lip"]) ??
      marks.head ??
      ([0, 0] as Flat)
    const reach = shot === "eyes" ? f.eyesReach : f.mouthReach
    const scale = Math.min(box.w, box.h) / (reach * 2)
    return { scale, at: [box.w / 2 - scale * at[0], box.h / 2 - scale * at[1]] as Flat }
  }
  if (shot === "hands") {
    const [a, b] = (held.length === 0 ? sides.map((side) => `${side}Grip`) : held).map((name) => marks[name] ?? [0, 0])
    const [c, d] = [a!, b ?? a!]
    const [cx, cy] = [(c[0] + d[0]) * f.middle, (c[1] + d[1]) * f.middle]
    const reach = f.handsReach + Math.hypot(c[0] - d[0], c[1] - d[1]) * f.middle
    const scale = Math.min(box.w, box.h) / (reach * 2)
    return { scale, at: [box.w / 2 - scale * cx, box.h / 2 - scale * cy] as Flat }
  }
  const seen =
    shot === "full"
      ? points
      : pieces.filter(({ bare }) => bare !== true).flatMap(({ strokes }) => strokes.flatMap(({ d }) => pointsOf(d)))
  const top = Math.min(...seen.map(([, down]) => down)) - f.room
  const lowest = (...names: string[]) => Math.max(...names.map((name) => marks[name]?.[1] ?? -Infinity))
  const bottom = {
    face: (marks.head?.[1] ?? 0) + f.faceDrop,
    bust: lowest("chest") + f.bustDrop,
    waist: lowest("pelvis") + f.waistDrop,
    knees: lowest("leftKnee", "rightKnee") + f.kneeDrop,
    full: Math.max(...points.map(([, down]) => down)) + f.room,
  }[shot]
  const inside = seen.filter(([, down]) => down >= top && down <= bottom)
  const centre = marks.head?.[0] ?? 0
  const face = shot === "face"
  const least = face ? centre - f.faceReach : Math.min(...inside.map(([across]) => across)) - f.room
  const most = face ? centre + f.faceReach : Math.max(...inside.map(([across]) => across)) + f.room
  const scale = Math.min(box.h / (bottom - top), box.w / (most - least))
  const lift = shot === "full" ? box.h / 2 - (scale * (top + bottom)) / 2 : -scale * top
  return { scale, at: [box.w / 2 - (scale * (least + most)) / 2, lift] as Flat }
}
