import type { Pair, Thing } from "./split-pairs.js"
import { saidBy } from "./split-says.js"
import { isWritten } from "./split-units.js"

const room = 0.3
const across = 8
const anchorsAsked = 3
const enough = 2

const by = (things: readonly Thing[]) => {
  const found = new Map<string, Thing[]>()
  for (const each of things) {
    const says = `${each.sort} ${saidBy(each)}`
    const own = found.get(says)
    if (own === undefined) found.set(says, [each])
    else own.push(each)
  }
  return found
}

const off = ({ box: a }: Thing, { box: b }: Thing) =>
  Math.max(Math.min(Math.abs(a.x - b.x), Math.abs(a.x + a.w - b.x - b.w)), Math.abs(a.y - b.y))

const away = ({ box: a }: Thing, { box: b }: Thing) =>
  Math.abs(a.x + a.w / 2 - b.x - b.w / 2) / across + Math.abs(a.y + a.h / 2 - b.y - b.h / 2)

export function stillIn(now: readonly Thing[], was: readonly Thing[]): Pair[] {
  const said = (things: readonly Thing[]) => things.filter((each) => isWritten(each) && saidBy(each) !== "")
  const [fresh, old] = [by(said(now)), by(said(was))]
  const anchors = [...old].flatMap(([says, [each, ...more]]) => {
    const found = fresh.get(says) ?? []
    if (each === undefined || more.length > 0 || found.length > 1) return []
    const [other] = found
    const still = other !== undefined && off(other, each) < room * each.box.h
    return [{ each, moved: other !== undefined && !still, still }]
  })
  const stands = (thing: Thing) => {
    const near: { readonly far: number; readonly moved: boolean; readonly still: boolean }[] = []
    for (const { each, moved, still } of anchors) {
      if (each === thing) return still
      const far = away(each, thing)
      const at = near.findIndex((one) => one.far > far)
      if (at >= 0) near.splice(at, 0, { far, moved, still })
      else if (near.length < anchorsAsked) near.push({ far, moved, still })
      near.length = Math.min(near.length, anchorsAsked)
    }
    return near[0]?.moved !== true && near.filter(({ still }) => still).length >= Math.min(enough, near.length)
  }
  const taken = new Set<Thing>()
  return [...old].flatMap(([says, own]) =>
    own.flatMap((each) => {
      const others = (fresh.get(says) ?? []).filter((one) => !taken.has(one) && off(one, each) < room * each.box.h)
      const [other] = others.toSorted((a, b) => off(a, each) - off(b, each))
      if (other === undefined || !stands(each)) return []
      taken.add(other)
      return [{ now: other, was: each }]
    }),
  )
}
