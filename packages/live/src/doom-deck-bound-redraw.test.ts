import * as doom from "@airdesign/doom"
import { placement, sharedFoldJson, starts } from "@airdesign/doom/testing"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { deckNode, slide, start, tabs, words } from "./testing/offline-tabs.js"

const neutral = style("neutral")!.theme
const wide = { w: 1920, h: 1080 }
const vars = variablesOf(neutral, wide)
const measure = doom.measureWith({})

const styled: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    { node: deckNode, prop: "theme", value: neutral },
    { node: deckNode, prop: "size", value: wide },
  ],
}

type Field = "box.w" | "radius" | "opacity"
type Look = Readonly<Record<Field, string>>

const drawn: Look = { "box.w": "layout.region.body.w", radius: "radius.card", opacity: "part.bar.faded" }
const hand: Readonly<Record<Field, number>> = { "box.w": 300, radius: 4, opacity: 0.9 }
const rebound: Readonly<Record<Field, readonly [Field, string]>> = {
  "box.w": ["radius", "radius.medium"],
  radius: ["box.w", "layout.region.kpi.w"],
  opacity: ["radius", "radius.medium"],
}

const sized = (w: number) => ({ x: 0, y: 0, w, h: 200, rotation: 0, flipH: false, flipV: false })
const valueOf = (look: Look, field: Field) => vars[look[field]] as number

const block = (look: Look, value: string): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: {
    box: sized(valueOf(look, "box.w")),
    radius: valueOf(look, "radius"),
    opacity: valueOf(look, "opacity"),
    origin: { block: "kpi", props: { value } },
    bound: look,
  },
  children: [{ type: "shape", name: "Value", props: { box: sized(200), text: words(value) } }],
})

const handWrite = (root: doom.NodeId, field: Field): readonly doom.Write[] =>
  field === "box.w"
    ? [{ node: root, prop: "box", value: sized(hand[field]) }]
    : [{ node: root, prop: field, value: hand[field] }]

const shown = (view: doom.Doom, root: doom.NodeId, field: Field) => {
  const node = view.nodes.get(root)
  const value = field === "box.w" ? doom.propOf(node, "box")?.w : doom.propOf(node, field)
  return { value, bound: doom.propOf(node, "bound")?.[field] }
}
const stale = (view: doom.Doom) => {
  const { theme, size } = doom.deckOf(view)
  return doom.staleBindings(view, variablesOf(theme, size))
}

type Tab = Awaited<ReturnType<typeof tabs>>["mine"]

async function settled(...all: readonly Tab[]) {
  for (const tab of all) expect(await tab.sync()).toEqual({ ok: true })
  for (const tab of all) await tab.catchUp()
  expect(sharedFoldJson(all[0]!.view())).toEqual(sharedFoldJson(all[1]!.view()))
}

async function placedBlock() {
  const made = await tabs(styled)
  const { mine, theirs } = made
  const pasted = doom.intentWrites(mine.view(), [{ op: "paste", piece: block(drawn, "42"), parent: slide }], {
    mint: mine.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(mine.push(pasted.writes).ok).toBe(true)
  await settled(mine, theirs)
  const root = doom.childrenOf(mine.view(), slide).at(-1)!.id
  return { ...made, root }
}

type Setup = Awaited<ReturnType<typeof placedBlock>>
type Other = (setup: Setup, field: Field) => Promise<void>

const agent: Other = async ({ remote, root }, field) => {
  const opened = await remote.open({ deck: "replay" })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  const [other, name] = rebound[field]
  const next = { ...drawn, [other]: name }
  const writes = doom.intentWrites(
    opened.fold,
    [{ op: "rebuild", target: root, base: block(drawn, "42"), next: block(next, "57") }],
    { mint: () => doom.nodeId(`agent:${String(Math.random()).slice(2)}`), placement, starts },
  )
  if ("refused" in writes) {
    expect(doom.propOf(opened.fold.nodes.get(root), "origin")).toBeUndefined()
    return
  }
  const landing = doom.land(opened.fold, writes.writes, {
    author: { kind: "agent", id: "agent", run: "run-1" },
    once: `agent-${field}`,
    phase: "start",
    measure,
    starts,
    variables: variablesOf,
  })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  expect(await remote.edit({ deck: "replay", edit: landing.edit })).toMatchObject({ ok: true })
}

const person: Other = async ({ theirs, root }, field) => {
  await theirs.catchUp()
  const [other, name] = rebound[field]
  const node = theirs.view().nodes.get(root)
  const value = vars[name] as number
  const write: doom.Write =
    other === "box.w"
      ? { node: root, prop: "box", value: { ...doom.propOf(node, "box")!, w: value } }
      : { node: root, prop: other, value }
  expect(
    theirs.push([write, { node: root, prop: "bound", value: { ...doom.propOf(node, "bound"), [other]: name } }]).ok,
  ).toBe(true)
  expect(await theirs.sync()).toEqual({ ok: true })
}

const fields: readonly Field[] = ["box.w", "radius", "opacity"]
const cases = fields.flatMap((field) =>
  (["agent", "person"] as const).flatMap((who) =>
    (["theirs first", "mine first"] as const).flatMap((order) =>
      (["behind", "up to date"] as const).map((tab) => ({ field, who, order, tab })),
    ),
  ),
)

it.each(cases)(
  "keeps a person's $field when $who changes the block's bindings, $order, with the tab $tab",
  async ({ field, who, order, tab }) => {
    const setup = await placedBlock()
    const { cut, mine, theirs, root } = setup
    const other = who === "agent" ? agent : person
    const [otherField] = rebound[field]
    let before: ReturnType<typeof shown>
    if (order === "theirs first") {
      if (tab === "behind") cut.off = true
      await other(setup, field)
      if (tab === "up to date") await mine.catchUp()
      before = shown(theirs.view(), root, field)
      expect(mine.push(handWrite(root, field)).ok).toBe(true)
      cut.off = false
      await settled(mine, theirs)
    } else {
      expect(mine.push(handWrite(root, field)).ok).toBe(true)
      expect(await mine.sync()).toEqual({ ok: true })
      before = { value: valueOf(drawn, field), bound: drawn[field] }
      await other(setup, field)
      await theirs.catchUp()
      if (tab === "up to date") await mine.catchUp()
    }
    expect(shown(theirs.view(), root, field)).toEqual({ value: hand[field], bound: undefined })
    expect(mine.notices()).toEqual([])
    expect(stale(theirs.view())).toEqual([])
    const otherNow = shown(theirs.view(), root, otherField)
    expect(mine.undo().ok).toBe(true)
    await settled(mine, theirs)
    expect(mine.notices()).toEqual([])
    expect(stale(mine.view())).toEqual([])
    expect(shown(mine.view(), root, field)).toEqual(before)
    expect(shown(mine.view(), root, otherField)).toEqual(otherNow)
  },
)
