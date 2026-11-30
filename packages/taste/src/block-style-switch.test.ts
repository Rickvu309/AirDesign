import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, placementRules, rebuildOf, startRules, styles, variablesOf } from "./index.js"

const [wide, standard] = formats.map(({ size }) => size) as [doom.Props["size"], doom.Props["size"]]
const measure = doom.measureWith({})
const names = blocks().map(({ name }) => name)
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

type Style = (typeof styles)[number]
type Rebuild = ReturnType<typeof rebuildOf>

function remembered<T>(known: Map<string, T>, key: string, make: () => T): T {
  if (!known.has(key)) known.set(key, make())
  return known.get(key)!
}

const deckNode = (fold: doom.Doom) => [...fold.nodes.values()].find((node) => node.type === "deck")!.id

function switched(fold: doom.Doom, prop: "theme" | "size", value: unknown): doom.Doom {
  const landing = doom.land(fold, [{ node: deckNode(fold), prop, value } as doom.Write], by())
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

const rootOf = (fold: doom.Doom, name: string) => {
  const slide = doom.slidesOf(fold).find((each) => doom.propOf(each, "name") === name)!
  return doom.childrenOf(fold, slide.id)[0]!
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

function expectFresh(fold: doom.Doom, fresh: doom.Doom, name: string, label: string) {
  const { theme, size } = doom.deckOf(fold)
  expect(doom.staleBindings(fold, variablesOf(theme, size)), `${name} ${label}`).toEqual([])
  expect(treeOf(fold, rootOf(fold, name)), `${name} ${label}`).toEqual(treeOf(fresh, rootOf(fresh, name)))
}

describe.each(names)("%s after a style or format switch", (name) => {
  const placements = new Map<string, doom.Doom>()
  const rebuilds = new Map<string, Rebuild>()

  const placed = ({ id, theme }: Style, size: doom.Props["size"]) =>
    remembered(
      placements,
      `${id} ${String(size.w)}x${String(size.h)}`,
      () => doom.doomFromTree({ theme, size, slides: [{ name, children: [block(name, {}, { theme, size })] }] }).doom,
    )

  const expectSwitched = (from: doom.Doom, prop: "theme" | "size", value: unknown, fresh: doom.Doom, label: string) => {
    const after = switched(from, prop, value)
    expectFresh(after, fresh, name, label)
    expectFresh(rebuilt(after, name, rebuilds), fresh, name, `${label}, rebuilt`)
  }

  it.each(styles)(
    "equals the block placed fresh, and rebuilt, after switching from $id to every other style and to 4:3",
    (from) => {
      for (const to of styles.filter((each) => each !== from))
        expectSwitched(placed(from, wide), "theme", to.theme, placed(to, wide), `${from.id} to ${to.id}`)
      expectSwitched(placed(from, wide), "size", standard, placed(from, standard), `${from.id} wide to 4:3`)
    },
  )
})
