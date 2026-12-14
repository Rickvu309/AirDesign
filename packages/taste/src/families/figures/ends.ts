import { quote } from "../../tree/index.js"
import type { Core, Work } from "./contact.js"
import { marksOf } from "./faces.js"
import { figureFacts as f } from "./facts.js"
import type { Range } from "./prisms.js"
import { type Found, type Sizes, amount } from "./rest.js"
import type { Detail, Scene } from "./scene.js"

type Flat = readonly [number, number]
type Region = { readonly core: readonly [Range, Range]; readonly round: number }
export type Sized = { readonly tail: number; readonly dot: number }
type Plain = Exclude<Detail, { kind: "knurl" }>
type Shape = { readonly points: readonly Flat[]; readonly ring?: { readonly at: Flat; readonly radius: number } }

function signed([x, y]: Flat, { core: [[x0, x1], [y0, y1]], round }: Region) {
  const [qx, qy] = [Math.max(x0 - x, x - x1), Math.max(y0 - y, y - y1)]
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - round
}

function shapesOf(detail: Plain, sized: Sized): readonly Shape[] {
  if (detail.kind === "ring") return [{ points: [], ring: { at: [detail.at[0], detail.at[1]], radius: detail.radius } }]
  const { lines, spots } = marksOf(detail, [0, 0, 0], sized)
  return [...lines, ...spots].map(({ points }) => ({ points: points.map(([x, y]): Flat => [x, y]) }))
}

const inside = ({ points, ring }: Shape, region: Region, slack: number) =>
  ring === undefined
    ? points.every((point) => signed(point, region) <= slack)
    : signed(ring.at, region) <= slack - ring.radius

function reach(from: Flat, [dx, dy]: Flat, region: Region, span: number) {
  let [low, high] = [0, span]
  for (let step = 0; step < f.searchSteps; step += 1) {
    const middle = (low + high) / 2
    if (signed([from[0] + dx * middle, from[1] + dy * middle], region) <= 0) low = middle
    else high = middle
  }
  return low
}

function placeWords(host: Core, sizes: Sizes) {
  const near = (value: number) => amount(value, sizes, "down")
  const [[x0, x1], [y0, y1]] = [host.bounds[0], host.bounds[1]]
  return host.core[0][0] === host.core[0][1]
    ? `within ${near(host.radius)} of x ${near(host.core[0][0])}, y ${near(host.core[1][0])}`
    : `between x ${near(x0)} and ${near(x1)} and y ${near(y0)} and ${near(y1)}`
}

function edgeFix(detail: Plain, shapes: readonly Shape[], region: Region, host: Core, sizes: Sizes, sized: Sized) {
  const move = `move its at onto the top of ${quote(host.name)}, ${placeWords(host, sizes)}, with every mark inside it.`
  const span = Math.hypot(host.bounds[0][1] - host.bounds[0][0], host.bounds[1][1] - host.bounds[1][0])
  const centre: Flat = [detail.at[0], detail.at[1]]
  const only = `${move.charAt(0).toUpperCase()}${move.slice(1)}`
  if (signed(centre, region) > 0) return only
  if (detail.kind === "ticks" && detail.axis !== "round") {
    const first = shapes.findIndex((shape) => !inside(shape, region, sizes.touch))
    if (first > 0) return `Shorten its length to ${amount((first - 1) * detail.every, sizes, "down")}, or ${move}`
    const sign = Math.sign(detail.mark)
    const fits = (mark: number) =>
      shapesOf({ ...detail, mark: sign * mark }, sized).every((shape) => inside(shape, region, sizes.touch))
    let [low, high] = [0, Math.abs(detail.mark)]
    for (let step = 0; step < f.searchSteps; step += 1) {
      const middle = (low + high) / 2
      if (fits(middle)) low = middle
      else high = middle
    }
    const most = Number(amount(low, sizes, "down"))
    return most > 0 && fits(most) ? `Set its mark to ${String(sign * most)}, or ${move}` : only
  }
  if (detail.kind === "ticks" || detail.kind === "ring")
    return `Make its radius at most ${amount(-signed(centre, region), sizes, "down")}, or ${move}`
  if (detail.kind === "needle") {
    const angle = detail.turn * Math.PI * 2
    const [dx, dy] = [-Math.sin(angle), -Math.cos(angle)]
    const most = Math.min(reach(centre, [dx, dy], region, span), reach(centre, [-dx, -dy], region, span) / sized.tail)
    return `Make its length at most ${amount(most, sizes, "down")}, or ${move}`
  }
  const fits = (columns: number, rows: number) =>
    shapesOf({ ...detail, columns, rows }, sized).every((shape) => inside(shape, region, sizes.touch))
  let columns = detail.columns
  while (columns > 1 && !fits(columns, 1)) columns -= 1
  let rows = detail.rows
  while (rows > 1 && !fits(columns, rows)) rows -= 1
  return fits(columns, rows) ? `Use at most ${String(columns)} columns and ${String(rows)} rows, or ${move}` : only
}

function plainProblem(detail: Plain, host: Core, sizes: Sizes, sized: Sized, tally: Work): Found | undefined {
  const off = (says: string): Found => ({ code: "figure-detail-off", says: `${quote(detail.name)} ${says}` })
  if (host.disk !== undefined && host.disk !== 2)
    return off(
      `sits on ${quote(host.name)}, a rod, which has no flat top for marks to lie on. Set its on to a box or a cylinder and its at on that part's top.`,
    )
  const region: Region = { core: [host.core[0], host.core[1]], round: host.radius }
  const top = host.bounds[2][1]
  const z = detail.at[2]
  if (Math.abs(z - top) > sizes.touch)
    return off(
      `lies ${amount(Math.abs(z - top), sizes, "down")} ${z > top ? "above" : "below"} the top of ${quote(host.name)}, so its marks ${z > top ? "hang in the air" : "are buried inside it"}. Set the z of its at to ${amount(top, sizes, "down")}.`,
    )
  const shapes = shapesOf(detail, sized)
  tally.work += shapes.length
  if (shapes.every((shape) => inside(shape, region, sizes.touch))) return undefined
  return off(
    `runs past the edge of ${quote(host.name)}, so marks stop in the air. ${edgeFix(detail, shapes, region, host, sizes, sized)}`,
  )
}

export function detailProblems(
  scene: Scene,
  solids: readonly Core[],
  sizes: Sizes,
  sized: Sized,
  tally: Work,
): readonly Found[] {
  const byName = new Map(solids.map((solid) => [solid.name, solid]))
  return scene.parts.flatMap((part) => {
    if (!("on" in part) || part.kind === "knurl") return []
    const found = plainProblem(part, byName.get(part.on)!, sizes, sized, tally)
    return found === undefined ? [] : [found]
  })
}
