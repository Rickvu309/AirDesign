import * as doom from "@airdesign/doom"
import { sharedFoldJson } from "@airdesign/doom/testing"
import { placementRules, startRules, style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { card, deckNode, frame, start, tabs, title, words } from "./testing/offline-tabs.js"

const wide = { w: 1920, h: 1080 }
const themeOf = (name: string) => style(name)!.theme
const clinical = themeOf("clinical")
const neutral = themeOf("neutral")
const accent = (theme: doom.Theme) => variablesOf(theme, wide)["part.slice.series.7"] as string

const opened: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: clinical },
    { node: deckNode, prop: "size", value: wide },
  ],
}

const fields = {
  stroke: [
    { node: card, prop: "strokes", value: [{ kind: "solid", color: accent(clinical) }] },
    { node: card, prop: "bound", value: { "strokes.0.color": "part.slice.series.7" } },
  ],
  fill: [
    { node: frame, prop: "fills", value: [{ kind: "solid", color: accent(clinical) }] },
    { node: frame, prop: "bound", value: { "fills.0.color": "part.slice.series.7" } },
  ],
  text: [
    { node: title, prop: "text", value: { ...words("Title"), spans: [{ end: 5, color: accent(clinical) }] } },
    { node: title, prop: "bound", value: { "text.spans.0.color": "part.slice.series.7" } },
  ],
} satisfies Record<string, readonly doom.Write[]>

const colorOf = (view: doom.Doom, name: keyof typeof fields) => {
  const node = view.nodes.get(fields[name][0]!.node)
  if (name === "text") return doom.propOf(node, "text")?.spans[0]?.color
  const paints = doom.propOf(node, name === "stroke" ? "strokes" : "fills")
  return paints?.[0]?.kind === "solid" ? paints[0].color : undefined
}

type Tab = Awaited<ReturnType<typeof tabs>>["theirs"]

async function boundBehindSwitch(name: keyof typeof fields, atHeal?: (theirs: Tab) => Promise<void>) {
  const opening = await tabs(opened)
  const { cut, mine, theirs } = opening
  cut.off = true
  const made = doom.intentWrites(mine.view(), [{ op: "variables", theme: neutral }], {
    mint: mine.mint,
    placement: placementRules,
    starts: startRules,
  })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  expect(mine.push(made.writes).ok).toBe(true)
  expect(theirs.push(fields[name]).ok).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
  cut.off = false
  opening.inFlight.before = async () => {
    opening.inFlight.before = atHeal && (() => atHeal(theirs))
  }
  expect(await mine.sync()).toEqual({ ok: true })
  return opening
}

it.each(Object.keys(fields) as (keyof typeof fields)[])(
  "a %s bound to the style while another tab switched it follows the new style",
  async (name) => {
    const { mine, theirs, remote } = await boundBehindSwitch(name)
    await mine.catchUp()
    expect(await mine.sync()).toEqual({ ok: true })
    const server = await remote.open({ deck: "replay" })
    if (!server.ok) throw new Error("no deck")
    const { theme, size, values } = doom.deckOf(server.fold)
    expect(doom.staleBindings(server.fold, variablesOf(theme, size, values))).toEqual([])
    expect(colorOf(server.fold, name)).toBe(accent(neutral))
    await theirs.catchUp()
    expect(colorOf(theirs.view(), name)).toBe(accent(neutral))
    expect(sharedFoldJson(mine.view())).toEqual(sharedFoldJson(server.fold))
    expect(mine.notices()).toEqual([])
  },
)

it("a fill set by hand while the heal is on its way wins, and the heal never paints over it", async () => {
  const red = [{ kind: "solid", color: { var: "negative" } }]
  let raced = false
  const { mine, remote } = await boundBehindSwitch("fill", async (theirs) => {
    raced = true
    await theirs.catchUp()
    expect(theirs.push([{ node: frame, prop: "fills", value: red }]).ok).toBe(true)
    expect(await theirs.sync()).toEqual({ ok: true })
  })
  await mine.catchUp()
  expect(await mine.sync()).toEqual({ ok: true })
  expect(raced).toBe(true)
  const server = await remote.open({ deck: "replay" })
  if (!server.ok) throw new Error("no deck")
  expect(doom.propOf(server.fold.nodes.get(frame), "fills")).toEqual(red)
  expect(doom.propOf(server.fold.nodes.get(frame), "bound")).toBeUndefined()
  expect(sharedFoldJson(mine.view())).toEqual(sharedFoldJson(server.fold))
})
