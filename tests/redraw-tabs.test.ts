import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck, type DoomRemote } from "@airdesign/live"
import { placement, sharedFoldJson, starts, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

const id = doom.nodeId
const [deckNode, row, slide] = [id("w:1"), id("w:2"), id("w:3")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const box = (y: number) => ({ x: 0, y, w: 300, h: 80, rotation: 0, flipH: false, flipV: false })
const words = (chars: string, spans: doom.Text["spans"] = []): doom.Text => ({
  chars,
  spans,
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})
const solid = (color: doom.ColorVar) => [{ kind: "solid" as const, color: { var: color } }]

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: deckNode, prop: "theme", value: testTheme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
  ],
}

const block = (value: string, text: doom.Text = words(value)): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: { box: box(0), origin: { block: "kpi", props: { value } } },
  children: [
    { type: "shape", name: "Value", props: { box: box(0), text, fills: solid("accent1") } },
    { type: "shape", name: "Label", props: { box: box(100), text: words("Revenue") } },
  ],
})

async function tabs() {
  const remote: DoomRemote = memoryDoomRemote(start)
  const join = async (client: string, how: "create" | "open") => {
    let next = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, "replay", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const mine = await join("a", "create")
  const theirs = await join("b", "open")
  return { mine, theirs }
}

type Tab = Awaited<ReturnType<typeof tabs>>["mine"]

function written(tab: Tab, intent: doom.Intent): readonly doom.Write[] {
  const made = doom.intentWrites(tab.view(), [intent], { mint: tab.mint, placement, starts })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

const layer = (view: doom.Doom, root: doom.NodeId, name: string) =>
  doom.childrenOf(view, root).find((child) => doom.propOf(child, "name") === name)!

it.each(["the data change", "the recolour"])(
  "keeps a recolour made in one tab and shows new words from a data change in the other, when %s reaches the deck first",
  async (first) => {
    const { mine, theirs } = await tabs()
    const savedEarlier = block("42 m", words("42 m", [{ end: 4, bold: true }]))
    expect(mine.push(written(mine, { op: "paste", piece: savedEarlier, parent: slide })).ok).toBe(true)
    expect(await mine.sync()).toEqual({ ok: true })
    await theirs.catchUp()
    const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
    const value = layer(mine.view(), root, "Value").id
    const change = written(mine, { op: "rebuild", target: root, base: block("42 m"), next: block("57 m") })
    const recolour: readonly doom.Write[] = [{ node: value, prop: "fills", value: solid("accent3") }]
    const [one, two] = first === "the data change" ? [mine, theirs] : [theirs, mine]
    expect(mine.push(change).ok).toBe(true)
    expect(theirs.push(recolour).ok).toBe(true)
    expect(await one.sync()).toEqual({ ok: true })
    expect(await two.sync()).toEqual({ ok: true })
    await one.catchUp()
    await two.catchUp()
    expect(sharedFoldJson(theirs.view())).toEqual(sharedFoldJson(mine.view()))
    const shown = mine.view().nodes.get(value)
    expect(doom.propOf(shown, "text")?.chars).toBe("57 m")
    expect(doom.propOf(shown, "fills")).toEqual(solid("accent3"))
    expect(doom.propOf(mine.view().nodes.get(root), "origin")).toEqual({ block: "kpi", props: { value: "57 m" } })
  },
)
