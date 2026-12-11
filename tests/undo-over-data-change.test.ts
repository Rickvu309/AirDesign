import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck, type DoomRemote } from "@airdesign/live"
import { fitMeasure, placementRules, redrawBlocks, refitBlocks, startRules } from "@airdesign/taste"
import { expect, it } from "vitest"
import { placedPiece, rebuilt } from "./storm/blocks.js"
import { slide, start } from "./storm/deck.js"

it.each([2, 3, 4, 5, 6, 7, 8, 9, 10])(
  "keeps a chart linked when a person undoes its resize after another tab changed its data, data set %i",
  async (choice) => {
    const remote = memoryDoomRemote(start)
    const join = async (client: string, how: "create" | "open") => {
      let next = 0
      const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(remote as DoomRemote, "replay", {
        once: () => `${client}-${String((next += 1))}`,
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
    const a = await join("a", "create")
    const b = await join("b", "open")
    const intent = (tab: typeof a, made: doom.Intent) => {
      const writes = doom.intentWrites(tab.view(), [made], {
        mint: tab.mint,
        placement: placementRules,
        starts: startRules,
        measure: fitMeasure,
      })
      if (doom.isRefusal(writes)) throw new Error(JSON.stringify(writes))
      return tab.push(writes.writes)
    }
    intent(a, { op: "paste", piece: placedPiece(a.view(), 0)!, parent: slide })
    await a.sync()
    await b.catchUp()
    const root = doom.childrenOf(a.view(), slide).find((n) => doom.propOf(n, "origin") !== undefined)!.id
    const box = doom.propOf(a.view().nodes.get(root), "box")!
    expect(a.push([{ node: root, prop: "box", value: { ...box, w: box.w + 160, h: box.h + 90 } }]).ok).toBe(true)
    await a.sync()
    await b.catchUp()
    intent(b, rebuilt(b.view(), root, choice)!)
    await b.sync()
    await a.catchUp()
    expect(doom.propOf(a.server().nodes.get(root), "origin")).toBeDefined()
    expect(a.undo().ok).toBe(true)
    await a.sync()
    await a.catchUp()
    expect(doom.propOf(a.server().nodes.get(root), "origin")).toEqual(doom.propOf(b.view().nodes.get(root), "origin"))
    expect(doom.propOf(a.server().nodes.get(root), "box")).toEqual(box)
  },
)
