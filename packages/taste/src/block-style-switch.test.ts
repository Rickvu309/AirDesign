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

function placed(theme: doom.Theme, size: doom.Props["size"]): readonly doom.Doom[] {
  return names.map(
    (name) => doom.doomFromTree({ theme, size, slides: [{ name, children: [block(name, {}, { theme, size })] }] }).doom,
  )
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

function rebuilt(fold: doom.Doom, name: string): doom.Doom {
  const { theme, size } = doom.deckOf(fold)
  const root = rootOf(fold, name)
  const { w, h } = doom.propOf(root, "box")!
  const { base, next } = rebuildOf(doom.propOf(root, "origin")!, {}, { theme, size, room: { w, h } })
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

function expectFresh(folds: readonly doom.Doom[], fresh: readonly doom.Doom[], label: string) {
  folds.forEach((fold, at) => {
    const name = names[at]!
    const { theme, size } = doom.deckOf(fold)
    expect(doom.staleBindings(fold, variablesOf(theme, size)), `${name} ${label}`).toEqual([])
    expect(treeOf(fold, rootOf(fold, name)), `${name} ${label}`).toEqual(treeOf(fresh[at]!, rootOf(fresh[at]!, name)))
  })
}

const switchedAll = (folds: readonly doom.Doom[], prop: "theme" | "size", value: unknown) =>
  folds.map((fold) => switched(fold, prop, value))

const rebuiltAll = (folds: readonly doom.Doom[]) => folds.map((fold, at) => rebuilt(fold, names[at]!))

describe("every block after a style or format switch", () => {
  const wideDecks = new Map<string, readonly doom.Doom[]>()
  const wideDeck = ({ id, theme }: (typeof styles)[number]) => {
    let deck = wideDecks.get(id)
    if (deck === undefined) {
      deck = placed(theme, wide)
      wideDecks.set(id, deck)
    }
    return deck
  }

  for (const from of styles) {
    for (const to of styles.filter((each) => each !== from)) {
      it(`equals the block placed fresh, and rebuilt, after switching from ${from.id} to ${to.id}`, () => {
        const after = switchedAll(wideDeck(from), "theme", to.theme)
        const fresh = wideDeck(to)
        expectFresh(after, fresh, `${from.id} to ${to.id}`)
        expectFresh(rebuiltAll(after), fresh, `${from.id} to ${to.id}, rebuilt`)
      })
    }
  }

  for (const style of styles) {
    const { id, theme } = style
    it(`equals the block placed fresh, and rebuilt, after switching ${id} from wide to 4:3`, () => {
      const after = switchedAll(wideDeck(style), "size", standard)
      const fresh = placed(theme, standard)
      expectFresh(after, fresh, `${id} wide to 4:3`)
      expectFresh(rebuiltAll(after), fresh, `${id} wide to 4:3, rebuilt`)
    })
  }
})
