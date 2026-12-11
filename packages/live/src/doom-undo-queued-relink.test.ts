import * as doom from "@airdesign/doom"
import {
  block,
  fitMeasure,
  placementRules,
  rebuildOf,
  redrawBlocks,
  refitBlocks,
  startRules,
  style,
} from "@airdesign/taste"
import { expect, it } from "vitest"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import type { DoomDeck } from "./doom-deck-types.js"
import { type DoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"
import { deckNode, start } from "./testing/offline-tabs.js"

const theme = style("house")!.theme
const size = { w: 1920, h: 1080 }
const styled: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: theme },
    { node: deckNode, prop: "size", value: size },
  ],
}
const regions = ["North", "South", "East"]
const rowsOf = (values: readonly number[]) => regions.map((name, at) => [name, values[at]!])
const [first, next] = [rowsOf([337, 410, 120]), rowsOf([337, 300, 294])]

async function tabs() {
  const remote = memoryDoomRemote(styled)
  const cut = { sends: false }
  const join = async (client: string, how: "create" | "open", through: DoomRemote) => {
    let made = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(through, "replay", {
      once: () => `${client}-${String((made += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
      measure: () => fitMeasure,
      refit: refitBlocks,
      redraw: redrawBlocks,
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const mine = await join("a", "create", {
    ...remote,
    edit: async (...args: Parameters<DoomRemote["edit"]>) => {
      if (cut.sends) throw new TypeError("offline")
      return remote.edit(...args)
    },
  })
  return { cut, mine, theirs: await join("b", "open", remote) }
}

function intent(deck: DoomDeck, made: doom.Intent) {
  const writes = doom.intentWrites(deck.view(), [made], {
    mint: deck.mint,
    placement: placementRules,
    starts: startRules,
    measure: fitMeasure,
  })
  if (doom.isRefusal(writes)) throw new Error(JSON.stringify(writes))
  expect(deck.push(writes.writes).ok).toBe(true)
}

function charts(fold: doom.Doom) {
  return [...fold.nodes.values()]
    .filter((node) => doom.isLive(node) && doom.propOf(node, "origin")?.block === "bar")
    .map((node) => {
      const printed = (name: string) =>
        doom.propOf(
          doom.descendantsOf(fold, node.id).find((each) => doom.propOf(each, "name") === `Value: ${name}`),
          "text",
        )?.chars
      return {
        data: (doom.propOf(node, "origin")!.props as { readonly rows: unknown }).rows,
        printed: regions.map(printed),
      }
    })
}

it("never shows or stores a chart linked to the data it had before another tab's change, under that change's drawing, when an undo of a detach waited unsent behind the detach", async () => {
  const { cut, mine, theirs } = await tabs()
  const slide = doom.slidesOf(theirs.view())[0]!.id
  intent(theirs, {
    op: "paste",
    parent: slide,
    piece: block("bar", { rows: first }, { theme, size, room: { w: 1280 } }),
  })
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  const subtitle = doom.descendantsOf(mine.view(), root).find((each) => doom.propOf(each, "name") === "Subtitle")!

  cut.sends = true
  expect(mine.push([{ node: subtitle.id, prop: "parent", value: null }]).ok).toBe(true)
  expect(mine.undo().ok).toBe(true)
  await theirs.catchUp()
  const node = theirs.view().nodes.get(root)!
  const { w, h } = doom.propOf(node, "box")!
  const { base, next: drawn } = rebuildOf(doom.propOf(node, "origin")!, { rows: next }, { theme, size, room: { w, h } })
  intent(theirs, { op: "rebuild", target: root, base, next: drawn })
  expect(await theirs.sync()).toEqual({ ok: true })
  await mine.catchUp()
  const whileWaiting = charts(mine.view())

  cut.sends = false
  expect(await mine.sync()).toEqual({ ok: true })
  await mine.catchUp()
  await theirs.catchUp()
  const followed = { data: next, printed: ["337", "300", "294"] }
  expect(whileWaiting.every((chart) => doom.sameValue(chart, followed))).toBe(true)
  expect(charts(mine.server())).toEqual([followed])
  expect(charts(theirs.view())).toEqual([followed])
  expect(doom.parentOf(mine.server().nodes.get(subtitle.id))).toEqual(doom.parentOf(subtitle))
})
