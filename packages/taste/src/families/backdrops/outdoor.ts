import { backdropFacts as f } from "./facts.js"
import { type Mark, type Thing, type Time, face, fineLine, flatRect, line, steps } from "./marks.js"

const wave = (seed: number) => (((Math.sin(seed * f.hashSalt) * f.hashPrime) % 1) + 1) % 1

function water(thing: Thing, time: Time): readonly Mark[] {
  const [x0, y0, z0] = thing.at
  const [w, d] = thing.size
  const [x1, y1] = [x0 + w, y0 + d]
  const marks: Mark[] = [face(flatRect(x0, y0, x1, y1, z0), time === "night" ? "shade" : "haze", "none")]
  const reach = Math.min(y1, y0 + f.rippleReach)
  for (const y of steps(y0 + f.ripple / 2, reach, f.ripple)) {
    const span = f.ripple * (1 + 2 * wave(y))
    for (const start of steps(x0, x1 - span, span * f.rippleSkip, span * wave(y + x0)))
      marks.push(
        fineLine([
          [start, y, z0],
          [start + (span * (1 + wave(start + y))) / 2, y, z0],
        ]),
      )
  }
  marks.push(
    face(flatRect(x0, y0, x1, y0 + f.foam, z0), "paper", "ring"),
    line([
      [x0, y0, z0],
      [x1, y0, z0],
    ]),
  )
  return marks
}

function field(thing: Thing, time: Time): readonly Mark[] {
  const [x0, y0, z0] = thing.at
  const [w, d] = thing.size
  const [x1, y1] = [x0 + w, y0 + d]
  const every = thing.every ?? f.row
  const reach = Math.min(y1, y0 + f.rowReach)
  return [
    face(flatRect(x0, y0, x1, y1, z0), time === "night" ? "tone" : "haze", "ring"),
    ...steps(x0 + every / 2, x1, every).map((x) =>
      fineLine([
        [x, y0, z0],
        [x, reach, z0],
      ]),
    ),
  ]
}

function path(thing: Thing, time: Time): readonly Mark[] {
  const [x0, y0, z0] = thing.at
  const [w, d] = thing.size
  const [x1, y1] = [x0 + w, y0 + d]
  return [
    face(flatRect(x0, y0, x1, y1, z0), time === "night" ? "tone" : "paper", "none"),
    ...[x0, x1].flatMap((x) => [
      line([
        [x, y0, z0],
        [x, y1, z0],
      ]),
      fineLine([
        [x + (x === x0 ? f.pathEdge : -f.pathEdge), y0, z0],
        [x + (x === x0 ? f.pathEdge : -f.pathEdge), y1, z0],
      ]),
    ]),
  ]
}

export function outdoorMarks(thing: Thing, time: Time): readonly Mark[] {
  if (thing.kind === "water") return water(thing, time)
  if (thing.kind === "field") return field(thing, time)
  return path(thing, time)
}
