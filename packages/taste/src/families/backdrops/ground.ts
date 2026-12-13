import { type Flat, type Point, clipFrame } from "./camera.js"
import { backdropFacts as f } from "./facts.js"
import {
  type Mark,
  type Paint,
  type Thing,
  type Time,
  face,
  fineLine,
  flatRect,
  line,
  pairLine,
  steps,
} from "./marks.js"

function hullOf(points: readonly Flat[]): readonly Flat[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Flat, a: Flat, b: Flat) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: readonly Flat[]) => {
    const kept: Flat[] = []
    for (const point of list) {
      while (kept.length >= 2 && cross(kept.at(-2)!, kept.at(-1)!, point) <= 0) kept.pop()
      kept.push(point)
    }
    return kept.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.toReversed())]
}

function shadowsOn(thing: Thing, casters: readonly Thing[], light: Flat, paint: Paint): readonly Mark[] {
  const [x0, y0, z0] = thing.at
  const [w, d] = thing.size
  return casters.flatMap((caster): readonly Mark[] => {
    const [cx, cy] = caster.at
    const [cw, cd, ch] = caster.size
    const reach = ch / f.sunRise
    const base: readonly Flat[] = [
      [cx, cy],
      [cx + cw, cy],
      [cx + cw, cy + cd],
      [cx, cy + cd],
    ]
    const cast = hullOf([...base, ...base.map(([x, y]): Flat => [x - light[0] * reach, y - light[1] * reach])])
    const kept = clipFrame(
      cast.map(([x, y]): Flat => [x - x0, y - y0]),
      w,
      d,
    )
    return kept.length < f.triangle
      ? []
      : [
          {
            ...face(
              kept.map(([x, y]): Point => [x + x0, y + y0, z0]),
              paint,
              "none",
            ),
            cast: true,
          },
        ]
  })
}

function road(thing: Thing, time: Time): readonly Mark[] {
  const [x0, y0, z0] = thing.at
  const [w, d] = thing.size
  const [x1, y1] = [x0 + w, y0 + d]
  const lanes = thing.lanes ?? 2
  const marks: Mark[] = [face(flatRect(x0, y0, x1, y1, z0), time === "night" ? "tone" : "haze", "none")]
  for (const x of [x0, x1])
    marks.push(
      line([
        [x, y0, z0],
        [x, y1, z0],
      ]),
      pairLine(
        [
          [x, y0, z0 + f.kerb],
          [x, y1, z0 + f.kerb],
        ],
        f.kerb,
      ),
    )
  const reach = Math.min(y1, y0 + f.markReach)
  for (let i = 1; i < lanes; i++) {
    const x = x0 + (w * i) / lanes
    for (const y of steps(y0, reach - f.dash, f.dash + f.dashSkip))
      marks.push(face(flatRect(x - f.mark / 2, y, x + f.mark / 2, y + f.dash, z0), "paper", "ring", "thin"))
  }
  if (thing.crossing !== undefined) {
    const y = y0 + thing.crossing
    for (const x of steps(x0 + f.stripeSkip, x1 - f.stripe, f.stripe + f.stripeSkip))
      marks.push(face(flatRect(x, y, x + f.stripe, y + f.stripeDepth, z0), "paper", "ring", "thin"))
  }
  return marks
}

export function flat(thing: Thing, time: Time, casters: readonly Thing[], light: Flat): readonly Mark[] {
  const [x0, y0, z0] = thing.at
  const [w, d] = thing.size
  const [x1, y1] = [x0 + w, y0 + d]
  const night = time === "night"
  if (thing.kind === "road") {
    const [surface, ...rest] = road(thing, time)
    return [surface!, ...rest, ...shadowsOn(thing, casters, light, night ? "shade" : "haze")]
  }
  if (thing.kind === "tiles") {
    const every = thing.every ?? f.tile
    return [
      ...steps(x0, x1, every).map((x) =>
        fineLine([
          [x, y0, z0],
          [x, y1, z0],
        ]),
      ),
      ...steps(y0, y1, every).map((y) =>
        fineLine([
          [x0, y, z0],
          [x1, y, z0],
        ]),
      ),
    ]
  }
  if (thing.kind === "tracks") {
    const reach = Math.min(y1, y0 + f.sleeperReach)
    return [
      ...steps(y0, reach, f.sleeperEvery).map((y) =>
        face(flatRect(x0, y, x1, y + f.sleeper, z0), night ? "tone" : "mist", "ring"),
      ),
      ...[x0 + f.rail2, x1 - f.rail2].map((x) =>
        pairLine(
          [
            [x, y0, z0 + f.rail],
            [x, y1, z0 + f.rail],
          ],
          w - 2 * f.rail2,
        ),
      ),
    ]
  }
  const [columns, rows] = thing.grid ?? [
    Math.max(1, Math.round(w / f.lampEvery)),
    Math.max(1, Math.round(d / f.lampEvery)),
  ]
  const [cw, cd] = [w / columns, d / rows]
  const lamps: Mark[] = []
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const [cx, cy] = [x0 + cw * i + cw / 2, y0 + cd * j + cd / 2]
      lamps.push(
        face(
          flatRect(cx - f.fixtureDepth / 2, cy - f.fixture / 2, cx + f.fixtureDepth / 2, cy + f.fixture / 2, z0),
          "paper",
          "ring",
        ),
      )
    }
  return lamps
}
