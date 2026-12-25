import * as doom from "@airdesign/doom"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { blocksByNeed } from "../catalog/block-list.js"
import type { Need } from "../variables/index.js"
import { block, formats, placementRules, rebuildOf, roomOfLayer, startRules, variablesOf } from "../index.js"
import { sheetVariantsOf } from "./cards.js"
import { sampleOf } from "./samples.js"
import { switchStyle, switchVariables } from "./switch-style.js"
import { sweptStyles } from "./swept-styles.js"

const measure = doom.measureWith({})
let edits = 0

const by = () => {
  edits += 1
  return {
    author: { kind: "person", id: "quan" },
    once: `switch-${String(edits)}`,
    measure,
    starts: startRules,
    variables: variablesOf,
  } as doom.LandBy
}

type Look = { readonly id: string; readonly theme: doom.Theme }

const families = sweptStyles.map(({ id, theme, variants }) => ({
  base: { id, theme },
  variants: variants.map(({ name, theme }) => ({ id: `${id}/${name}`, theme })),
}))
const looks = families.flatMap(({ base, variants }) => [base, ...variants])
const baseLooks = families.map(({ base }) => base)
const sizedLooks = families.flatMap(({ base, variants }) => [
  base,
  ...variants.filter(({ theme }) => !doom.sameValue(theme.textStyles, base.theme.textStyles)),
])
const hub = baseLooks.find(({ id }) => id === "midnight")!
const destinationsOf = (from: Look) => {
  const next = baseLooks[(baseLooks.indexOf(from) + 1) % baseLooks.length]!
  return baseLooks.filter((to) => to !== from && (from === hub || to === hub || to === next))
}
const blocksWithSeparateSwitchTests: ReadonlySet<string> = new Set([
  "calendar",
  "calendar-heat-map",
  "high-availability",
  "waffle",
])
type Rebuild = ReturnType<typeof rebuildOf>

function remembered<T>(known: Map<string, T>, key: string, make: () => T): T {
  if (!known.has(key)) known.set(key, make())
  return known.get(key)!
}

const slideNamed = (fold: doom.Doom, name: string) =>
  doom.slidesOf(fold).find((each) => doom.propOf(each, "name") === name)!

const rootOf = (fold: doom.Doom, name: string) => doom.childrenOf(fold, slideNamed(fold, name).id)[0]!

type Painted = { readonly background: readonly doom.ResolvedPaint[]; readonly nodes: readonly unknown[] }

const withoutIds = (nodes: readonly doom.Resolved[], nameOf: (id: string) => unknown): readonly unknown[] =>
  nodes.map(({ id: _id, children, geometry, ...painted }) => ({
    ...painted,
    geometry:
      geometry !== null && geometry.kind === "line" && geometry.over !== undefined
        ? { ...geometry, over: nameOf(geometry.over) }
        : geometry,
    children: withoutIds(children, nameOf),
  }))

function paintedOf(fold: doom.Doom, name: string): Painted {
  const slide = slideNamed(fold, name).id
  const nameOf = (id: string) => doom.propOf(fold.nodes.get(doom.readNodeId(id)!), "name")
  return {
    background: doom.slideBackground(fold, slide),
    nodes: withoutIds(doom.resolveSlide(fold, slide, measure), nameOf),
  }
}

type Values = Readonly<Record<string, unknown>> | undefined

function oldValuesIn(painted: unknown, fresh: unknown, before: unknown, path = ""): readonly string[] {
  if (typeof painted !== "object" || painted === null)
    return painted !== fresh && painted === before ? [`${path} ${String(painted)}`] : []
  return Object.entries(painted).flatMap(([key, value]) =>
    oldValuesIn(value, (fresh as Values)?.[key], (before as Values)?.[key], `${path}/${key}`),
  )
}

function sameTree(painted: unknown, fresh: unknown): boolean {
  if (Object.is(painted, fresh)) return true
  if (typeof painted !== "object" || painted === null || typeof fresh !== "object" || fresh === null) return false
  if (Array.isArray(painted) || Array.isArray(fresh)) {
    if (!Array.isArray(painted) || !Array.isArray(fresh) || painted.length !== fresh.length) return false
    for (let index = 0; index < painted.length; index += 1) if (!sameTree(painted[index], fresh[index])) return false
    return true
  }
  const left = painted as Record<string, unknown>
  const right = fresh as Record<string, unknown>
  const keys = Object.keys(left)
  if (keys.length !== Object.keys(right).length) return false
  for (const key of keys) if (!Object.hasOwn(right, key) || !sameTree(left[key], right[key])) return false
  return true
}

const jsonText = new WeakMap<object, string>()

function jsonOf(value: object): string {
  const known = jsonText.get(value)
  if (known !== undefined) return known
  const text = JSON.stringify(value)
  jsonText.set(value, text)
  return text
}

function treeOf(fold: doom.Doom, node: doom.Node): Readonly<Record<string, unknown>> {
  const { id: _id, rev: _rev, parent: _parent, ...props } = node as doom.Node & { readonly parent?: unknown }
  const geometry = doom.propOf(node, "geometry")
  const named = (end: doom.End) =>
    "node" in end ? { ...end, node: doom.propOf(fold.nodes.get(end.node), "name") ?? end.node } : end
  return {
    ...props,
    ...(geometry?.kind === "line"
      ? { geometry: { ...geometry, start: named(geometry.start), end: named(geometry.end) } }
      : {}),
    children: doom.childrenOf(fold, node.id).map((child) => treeOf(fold, child)),
  }
}

function rebuildFor(fold: doom.Doom, root: doom.Node, rebuilds: Map<string, Rebuild>): Rebuild {
  const { theme, size } = doom.deckOf(fold)
  const room = roomOfLayer(root)
  const origin = doom.propOf(root, "origin")!
  return remembered(
    rebuilds,
    `${jsonOf(origin)}|${jsonOf(theme)}|${String(size.w)}x${String(size.h)}|${String(room.w)}x${String(room.h)}`,
    () => rebuildOf(origin, {}, { theme, size, room }),
  )
}

function rebuilt(fold: doom.Doom, name: string, rebuilds: Map<string, Rebuild>): doom.Doom {
  const root = rootOf(fold, name)
  const { base, next } = rebuildFor(fold, root, rebuilds)
  let minted = 0
  const compiled = doom.intentWrites(fold, [{ op: "rebuild", target: root.id, base, next }], {
    mint: () => doom.nodeId(`rebuilt:${String((minted += 1))}`),
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  const landing = doom.land(fold, compiled.writes, by())
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

type Placed = { readonly fold: doom.Doom; readonly painted: Painted }

const freshTrees = new WeakMap<Placed, Readonly<Record<string, unknown>>>()

function expectPainted(fold: doom.Doom, fresh: Placed, before: Placed, name: string, label: string) {
  const painted = paintedOf(fold, name)
  expect(
    sameTree(painted, fresh.painted) ? [] : oldValuesIn(painted, fresh.painted, before.painted),
    `${name} ${label}: old values`,
  ).toEqual([])
  expect(painted, `${name} ${label}: painted`).toEqual(fresh.painted)
}

function freshTree(placed: Placed, name: string) {
  const known = freshTrees.get(placed)
  if (known !== undefined) return known
  const tree = treeOf(placed.fold, rootOf(placed.fold, name))
  freshTrees.set(placed, tree)
  return tree
}

function expectFresh(fold: doom.Doom, fresh: Placed, name: string, label: string) {
  const { theme, size } = doom.deckOf(fold)
  expect(doom.staleBindings(fold, variablesOf(theme, size)), `${name} ${label}`).toEqual([])
  expect(treeOf(fold, rootOf(fold, name)), `${name} ${label}`).toEqual(freshTree(fresh, name))
}

function testBlockSwitches(names: readonly string[]) {
  const cases = names.flatMap((name) =>
    sheetVariantsOf(name).map((variant) => ({ name, variant, label: `${name}/${variant ?? "default"}` })),
  )
  describe.each(cases)("$label after a style or format switch", ({ name, variant }) => {
    const sample = sampleOf(name, variant)
    const sizes = sample.size === "poster" ? formats.filter((each) => each.name === "wide") : formats
    const placements = new Map<string, Placed>()
    const rebuilds = new Map<string, Rebuild>()
    const rebuiltFrom = new Set<Placed>()

    const placementKey = ({ id }: Look, size: doom.Props["size"]) => `${id} ${String(size.w)}x${String(size.h)}`
    const placed = (look: Look, size: doom.Props["size"]) => placements.get(placementKey(look, size))!

    for (const format of sizes) {
      const { size } = format
      for (const look of looks) {
        beforeAll(() => {
          const { theme } = look
          const fold = doom.doomFromTree({
            theme,
            size,
            slides: [{ name, children: [block(name, sample, { theme, size })] }],
          }).doom
          placements.set(placementKey(look, size), { fold, painted: paintedOf(fold, name) })
          rebuildFor(fold, rootOf(fold, name), rebuilds)
        })
      }
    }

    afterAll(() => {
      placements.clear()
      rebuiltFrom.clear()
      rebuilds.clear()
    })

    const expectSwitched = (from: Placed, after: doom.Doom, fresh: Placed, label: string) => {
      expectPainted(after, fresh, from, name, label)
      expectFresh(after, fresh, name, label)
      if (rebuiltFrom.has(fresh)) return
      rebuiltFrom.add(fresh)
      expectFresh(rebuilt(after, name, rebuilds), fresh, name, `${label}, rebuilt`)
    }

    for (const format of sizes) {
      const { name: formatName, size } = format
      const switchLook = (from: Look, to: Look) => {
        const before = placed(from, size)
        return {
          before,
          after: switchStyle(before.fold, to.theme).after,
          fresh: placed(to, size),
          label: `${from.id} to ${to.id} / ${formatName}`,
        }
      }
      const expectLook = ({ before, after, fresh, label }: ReturnType<typeof switchLook>) =>
        expectSwitched(before, after, fresh, label)

      describe(formatName, () => {
        const baseSwitches = new Map<Look, ReturnType<typeof switchLook>[]>()
        afterAll(() => baseSwitches.clear())

        for (const from of baseLooks) {
          const destinations = destinationsOf(from)
          if (blocksWithSeparateSwitchTests.has(name)) {
            for (const to of destinations)
              it(`matches fresh placement after ${from.id} switches to ${to.id}`, () =>
                expectLook(switchLook(from, to)))
          } else {
            beforeAll(() => {
              baseSwitches.set(
                from,
                destinations.map((to) => switchLook(from, to)),
              )
            })
            it(`matches fresh placement after ${from.id} switches to the next base style and to and from midnight`, () => {
              for (const switched of baseSwitches.get(from)!) expectLook(switched)
            })
          }
        }

        for (const { base, variants } of families)
          for (const variant of variants) {
            it(`matches fresh placement after ${base.id} switches to ${variant.id}`, () =>
              expectLook(switchLook(base, variant)))
            it(`matches fresh placement after ${variant.id} switches to ${base.id}`, () =>
              expectLook(switchLook(variant, base)))
          }
      })

      for (const to of sizes.filter((each) => each !== format)) {
        it.each(sizedLooks)(`matches fresh placement after $id switches from ${formatName} to ${to.name}`, (look) => {
          const from = placed(look, size)
          expectSwitched(
            from,
            switchVariables(from.fold, { op: "variables", size: to.size }).after,
            placed(look, to.size),
            `${look.id} ${formatName} to ${to.name}`,
          )
        })
      }
    }
  })
}

function shard<T>(items: readonly T[], file: number, total: number): readonly T[] {
  if (total <= 1) return items
  return items.filter((_, index) => index % total === file - 1)
}

export const testStyleSwitches = (need: Need, file = 1, total = 1) => {
  const names = shard(
    blocksByNeed[need].map(({ name }) => name).filter((name) => !blocksWithSeparateSwitchTests.has(name)),
    file,
    total,
  )
  if (names.length === 0) throw new Error(`no ${need} blocks in style-switch file ${String(file)} of ${String(total)}`)
  testBlockSwitches(names)
}

export const testBlockStyleSwitches = (name: string) => testBlockSwitches([name])
