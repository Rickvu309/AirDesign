import { quote } from "../../tree/index.js"
import { type Axis, type Core, type Work, coreOf, firstContact, meets } from "./contact.js"
import { figureFacts as f } from "./facts.js"
import { shareVolume } from "./overlap.js"
import { offsetsOf, prismsOf } from "./prisms.js"
import { roundsOf } from "./round.js"
import type { Scene } from "./scene.js"

export type Sizes = { readonly touch: number; readonly hair: number; readonly near: number; readonly unit: number }
export type Found = { readonly code: string; readonly says: string }

const axes = [0, 1, 2] as const

export function sizesOf(cores: readonly Core[]): Sizes {
  const span = Math.max(
    ...axes.map(
      (axis) =>
        Math.max(...cores.map(({ bounds }) => bounds[axis][1])) -
        Math.min(...cores.map(({ bounds }) => bounds[axis][0])),
    ),
  )
  const touch = span * f.touchLimit
  return { touch, hair: span * f.hairLimit, near: span * f.nearLimit, unit: f.decimal ** Math.floor(Math.log10(touch)) }
}

export function amount(value: number, { unit }: Sizes, round: "up" | "down"): string {
  const steps =
    round === "up"
      ? Math.ceil(value / unit - f.noise)
      : Math.floor(value / unit + Math.min(f.noise, f.slack / 2 / unit))
  const places = Math.max(0, -Math.floor(Math.log10(unit) + f.level))
  return String(Number((steps * unit).toFixed(places)))
}

export const quoted = (names: readonly string[]) => {
  const all = names.map((name) => `${quote(name)}`)
  return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)!}`
}

function briefly(names: readonly string[]) {
  if (names.length <= f.listed) return quoted(names)
  return `${quoted(names.slice(0, f.listed - 1))} and ${String(names.length - f.listed + 1)} more parts`
}

const boundsGap = (a: Core, b: Core) =>
  Math.hypot(...axes.map((at) => Math.max(0, a.bounds[at][0] - b.bounds[at][1], b.bounds[at][0] - a.bounds[at][1])))

export function linksOf(cores: readonly Core[], { touch }: Sizes, tally: Work): readonly (readonly number[])[] {
  const links: number[][] = cores.map(() => [])
  for (let i = 0; i < cores.length; i += 1)
    for (let j = i + 1; j < cores.length; j += 1) {
      tally.work += 1
      if (boundsGap(cores[i]!, cores[j]!) > touch || !meets(cores[i]!, cores[j]!, touch)) continue
      links[i]!.push(j)
      links[j]!.push(i)
    }
  return links
}

function riders(scene: Scene, moved: ReadonlySet<string>): readonly string[] {
  return scene.parts.flatMap((part) => ("on" in part && "at" in part && moved.has(part.on) ? [part.name] : []))
}

export function moveWords(scene: Scene, names: readonly string[], axis: Axis, sign: 1 | -1, by: string) {
  const details = riders(scene, new Set(names))
  const one = names.length === 1
  const what = one ? `${quote(names[0]!)}` : `${briefly(names)} together`
  const way = axis === 2 ? (sign > 0 ? "up" : "down") : `along ${sign > 0 ? "+" : "-"}${"xyz"[axis]!}`
  const change = sign > 0 ? `add ${by} to` : `subtract ${by} from`
  const also =
    details.length === 0
      ? ""
      : `, with the detail${details.length === 1 ? "" : "s"} ${briefly(details)} on ${one ? "it" : "them"}`
  return `Move ${what} ${way} by ${by} (${change} the ${"xyz"[axis]!} of ${one ? "its" : "each"} at in the figure's parts)${also}`
}

const volume = ({ bounds }: Core) => bounds.reduce((product, [low, high]) => product * (high - low), 1)

export function sinkSays(
  scene: Scene,
  cores: readonly Core[],
  pair: readonly [number, number],
  sizes: Sizes,
  tally: Work,
): string | undefined {
  const [a, b] = [cores[pair[0]]!, cores[pair[1]]!]
  const depth = (axis: Axis) =>
    Math.min(a.bounds[axis][1], b.bounds[axis][1]) - Math.max(a.bounds[axis][0], b.bounds[axis][0])
  const axis = axes.reduce((best, at) => (depth(at) < depth(best) - sizes.touch ? at : best), 2 as Axis)
  const deep = depth(axis)
  if (deep > sizes.hair) return undefined
  const middle = (core: Core) => core.bounds[axis][0] + core.bounds[axis][1]
  const first = axis === 2 ? middle(a) >= middle(b) : volume(a) < volume(b)
  const [mover, base] = first ? [pair[0], pair[1]] : [pair[1], pair[0]]
  const sign = middle(cores[mover]!) >= middle(cores[base]!) ? 1 : -1
  const ahead = (from: Core, other: Core) =>
    sign > 0
      ? other.bounds[axis][0] >= from.bounds[axis][1] - sizes.touch
      : other.bounds[axis][1] <= from.bounds[axis][0] + sizes.touch
  const carried = new Set([mover])
  const queue = [mover]
  while (queue.length > 0) {
    const from = cores[queue.pop()!]!
    cores.forEach((other, at) => {
      if (carried.has(at) || at === base || !ahead(from, other)) return
      tally.work += 1
      if (boundsGap(from, other) > sizes.touch || !meets(from, other, sizes.touch)) return
      carried.add(at)
      queue.push(at)
    })
  }
  const by = amount(deep, sizes, "up")
  const names = [...carried].map((at) => cores[at]!.name)
  return `${quote(cores[mover]!.name)} sinks ${by} into ${quote(cores[base]!.name)}. ${moveWords(scene, names, axis, sign, by)}, so they only touch.`
}

export function atRest(scene: Scene): readonly Core[] {
  const together = { ...scene, pose: { apart: 0 } }
  const rounds = (roundsOf(together, offsetsOf(together), Number.POSITIVE_INFINITY) ?? []).map(
    ({ part, bounds }): Core => ({ name: part.name, core: bounds, bounds, disk: undefined, radius: 0, round: true }),
  )
  return [...prismsOf(together).map(coreOf), ...rounds]
}

export function restProblems(
  scene: Scene,
  cores: readonly Core[],
  sizes: Sizes,
  tally: Work,
  links: readonly (readonly number[])[],
): readonly Found[] {
  const found: Found[] = []
  if (scene.pose.apart > 0)
    for (let i = 0; i < cores.length && found.length < f.listed; i += 1)
      for (let j = i + 1; j < cores.length && found.length < f.listed; j += 1) {
        tally.work += 1
        if (cores[i]!.round === true || cores[j]!.round === true) continue
        if (boundsGap(cores[i]!, cores[j]!) > 0 || !shareVolume(cores[i]!, cores[j]!)) continue
        const said =
          sinkSays(scene, cores, [i, j], sizes, tally) ??
          `${quote(cores[i]!.name)} and ${quote(cores[j]!.name)} pass through each other. Move one so they only touch, and write a shaft through a housing as the pieces that show, each ending on the housing's face.`
        found.push({ code: "figure-sunk", says: `Put together (apart 0), ${said}` })
      }
  const floor = Math.min(...cores.map(({ bounds }) => bounds[2][0]))
  const held = new Set<number>()
  const queue = cores.flatMap((core, at) => (core.bounds[2][0] <= floor + sizes.touch ? [at] : []))
  queue.forEach((at) => held.add(at))
  while (queue.length > 0)
    for (const next of links[queue.pop()!]!)
      if (!held.has(next)) {
        held.add(next)
        queue.push(next)
      }
  const seen = new Set(held)
  cores.forEach((_, start) => {
    if (seen.has(start)) return
    const island = [start]
    seen.add(start)
    for (let at = 0; at < island.length; at += 1)
      for (const next of links[island[at]!]!)
        if (!seen.has(next)) {
          seen.add(next)
          island.push(next)
        }
    const members = new Set(island)
    const low = Math.min(...island.map((at) => cores[at]!.bounds[2][0]))
    let drop = { by: low - floor, onto: "the floor" }
    const candidates = island
      .flatMap((at) =>
        cores.flatMap((other, index) => {
          const [mine, theirs] = [cores[at]!.bounds, other.bounds]
          if (members.has(index) || theirs[2][0] >= mine[2][0]) return []
          const xy = [0, 1].every(
            (axis) =>
              theirs[axis]![0] <= mine[axis]![1] + sizes.touch && mine[axis]![0] <= theirs[axis]![1] + sizes.touch,
          )
          return xy ? [{ at, index, least: Math.max(0, mine[2][0] - theirs[2][1]) }] : []
        }),
      )
      .toSorted((p, q) => p.least - q.least)
    for (const { at, index, least } of candidates) {
      if (least >= drop.by) break
      tally.work += 1
      const by = firstContact(cores[at]!, cores[index]!)
      if (by !== undefined && by < drop.by) drop = { by, onto: `${quote(cores[index]!.name)}` }
    }
    const names = [
      ...new Set(
        island.toSorted((p, q) => cores[p]!.bounds[2][0] - cores[q]!.bounds[2][0]).map((at) => cores[at]!.name),
      ),
    ]
    const one = names.length === 1
    const who = one ? `${quote(names[0]!)}` : briefly(names)
    const by = amount(drop.by, sizes, "down")
    const move = moveWords(scene, names, 2, -1, by)
    const rest = `so ${one ? "it rests" : "they rest"} on ${drop.onto}`
    found.push(
      drop.by <= sizes.hair
        ? {
            code: "figure-hairline-gap",
            says: `${who} ${one ? "floats" : "float"} ${by} above ${drop.onto}, a gap too thin to mean anything, so it reads as a mistake. ${move}, ${rest}.`,
          }
        : {
            code: "figure-unsupported",
            says: `${who} ${one ? "rests" : "rest"} on nothing: no part under or beside ${one ? "it" : "them"} leads down to the base, so ${one ? "it hangs" : "they hang"} ${by} above ${drop.onto}. ${move}, ${rest}, or add the part that holds ${one ? "it" : "them"}.`,
          },
    )
  })
  return found
}
