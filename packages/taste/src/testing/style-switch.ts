import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { blocksByNeed } from "../blocks/block-list.js"
import type { Need } from "../blocks/needs.js"
import { block, formats, placementRules, rebuildOf, startRules, styles, variablesOf } from "../index.js"
import { switchStyle } from "./switch-style.js"

const [wide, standard] = formats.map(({ size }) => size) as [doom.Props["size"], doom.Props["size"]]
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

const families = styles.map(({ id, theme, variants }) => ({
  base: { id, theme },
  variants: variants.map(({ name, theme }) => ({ id: `${id}/${name}`, theme })),
}))
const looks = families.flatMap(({ base, variants }) => [base, ...variants])
const baseLooks = families.map(({ base }) => base)
const blocksWithSeparateSwitchTests: ReadonlySet<string> = new Set(["calendar", "calendar-heat-map", "waffle"])
type Rebuild = ReturnType<typeof rebuildOf>

function remembered<T>(known: Map<string, T>, key: string, make: () => T): T {
  if (!known.has(key)) known.set(key, make())
  return known.get(key)!
}

const deckNode = (fold: doom.Doom) => [...fold.nodes.values()].find((node) => node.type === "deck")!.id

function resized(fold: doom.Doom, size: doom.Props["size"]): doom.Doom {
  const landing = doom.land(fold, [{ node: deckNode(fold), prop: "size", value: size }], by())
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

const slideNamed = (fold: doom.Doom, name: string) =>
  doom.slidesOf(fold).find((each) => doom.propOf(each, "name") === name)!

const rootOf = (fold: doom.Doom, name: string) => doom.childrenOf(fold, slideNamed(fold, name).id)[0]!

type Painted = { readonly background: readonly doom.ResolvedPaint[]; readonly nodes: readonly unknown[] }

const withoutIds = (nodes: readonly doom.Resolved[]): readonly unknown[] =>
  nodes.map(({ id: _id, children, ...painted }) => ({ ...painted, children: withoutIds(children) }))

function paintedOf(fold: doom.Doom, name: string): Painted {
  const slide = slideNamed(fold, name).id
  return { background: doom.slideBackground(fold, slide), nodes: withoutIds(doom.resolveSlide(fold, slide, measure)) }
}

type Values = Readonly<Record<string, unknown>> | undefined

function oldValuesIn(painted: unknown, fresh: unknown, before: unknown, path = ""): readonly string[] {
  if (typeof painted !== "object" || painted === null)
    return painted !== fresh && painted === before ? [`${path} ${String(painted)}`] : []
  return Object.entries(painted).flatMap(([key, value]) =>
    oldValuesIn(value, (fresh as Values)?.[key], (before as Values)?.[key], `${path}/${key}`),
  )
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

function rebuilt(fold: doom.Doom, name: string, rebuilds: Map<string, Rebuild>): doom.Doom {
  const { theme, size } = doom.deckOf(fold)
  const root = rootOf(fold, name)
  const { w, h } = doom.propOf(root, "box")!
  const origin = doom.propOf(root, "origin")!
  const room = { w, h }
  const { base, next } = remembered(rebuilds, JSON.stringify([origin, theme, size, room]), () =>
    rebuildOf(origin, {}, { theme, size, room }),
  )
  let minted = 0
  const compiled = doom.intentWrites(fold, [{ op: "rebuild", target: root.id, base, next }], {
    mint: () => doom.nodeId(`rebuilt${String((minted += 1))}`),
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

function expectPainted(fold: doom.Doom, fresh: Placed, before: Placed, name: string, label: string) {
  const painted = paintedOf(fold, name)
  expect(oldValuesIn(painted, fresh.painted, before.painted), `${name} ${label}: old values`).toEqual([])
  expect(painted, `${name} ${label}: painted`).toEqual(fresh.painted)
}

function expectFresh(fold: doom.Doom, fresh: Placed, name: string, label: string) {
  const { theme, size } = doom.deckOf(fold)
  expect(doom.staleBindings(fold, variablesOf(theme, size)), `${name} ${label}`).toEqual([])
  expect(treeOf(fold, rootOf(fold, name)), `${name} ${label}`).toEqual(treeOf(fresh.fold, rootOf(fresh.fold, name)))
}

function testBlockSwitches(names: readonly string[]) {
  describe.each(names)("%s after a style or format switch", (name) => {
    const placements = new Map<string, Placed>()
    const rebuilds = new Map<string, Rebuild>()

    const placed = ({ id, theme }: Look, size: doom.Props["size"]) =>
      remembered(placements, `${id} ${String(size.w)}x${String(size.h)}`, () => {
        const fold = doom.doomFromTree({
          theme,
          size,
          slides: [{ name, children: [block(name, {}, { theme, size })] }],
        }).doom
        return { fold, painted: paintedOf(fold, name) }
      })

    const expectSwitched = (from: Placed, after: doom.Doom, fresh: Placed, label: string) => {
      expectPainted(after, fresh, from, name, label)
      expectFresh(after, fresh, name, label)
      expectFresh(rebuilt(after, name, rebuilds), fresh, name, `${label}, rebuilt`)
    }

    for (const format of formats) {
      const { name: formatName, size } = format
      const expectLook = (from: Look, to: Look) =>
        expectSwitched(
          placed(from, size),
          switchStyle(placed(from, size).fold, to.theme).after,
          placed(to, size),
          `${from.id} to ${to.id} / ${formatName}`,
        )

      describe(formatName, () => {
        for (const from of baseLooks) {
          const destinations = baseLooks.filter((to) => to !== from)
          if (blocksWithSeparateSwitchTests.has(name)) {
            for (const to of destinations)
              it(`matches fresh placement after ${from.id} switches to ${to.id}`, () => expectLook(from, to))
          } else {
            it(`matches fresh placement after ${from.id} switches to every other base style`, () => {
              for (const to of destinations) expectLook(from, to)
            })
          }
        }

        for (const { base, variants } of families)
          for (const variant of variants) {
            it(`matches fresh placement after ${base.id} switches to ${variant.id}`, () => expectLook(base, variant))
            it(`matches fresh placement after ${variant.id} switches to ${base.id}`, () => expectLook(variant, base))
          }
      })
    }

    it.each(looks)(
      "paints and holds what a fresh placement does, also rebuilt, after $id switches from wide to 4:3",
      (from) =>
        expectSwitched(
          placed(from, wide),
          resized(placed(from, wide).fold, standard),
          placed(from, standard),
          `${from.id} wide to 4:3`,
        ),
    )
  })
}

export const testStyleSwitches = (need: Need) =>
  testBlockSwitches(
    blocksByNeed[need].map(({ name }) => name).filter((name) => !blocksWithSeparateSwitchTests.has(name)),
  )

export const testBlockStyleSwitches = (name: string) => testBlockSwitches([name])
