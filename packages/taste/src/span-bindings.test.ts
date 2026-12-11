import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"
import { block, formats, placementRules, startRules, style, variablesOf } from "./index.js"

vi.mock("../files/procedures/choose-style/styles/clinical.json", async (original) => {
  const { default: clinical } = await original<{
    default: typeof import("../files/procedures/choose-style/styles/clinical.json")
  }>()
  return {
    default: {
      ...clinical,
      variants: {
        ...clinical.variants,
        dense: { ...clinical.variants.dense, variables: { "font.mono": "Courier Prime" } },
      },
    },
  }
})

const size = formats[1]!.size
const clinical = style("clinical")!
const dense = clinical.variants.find(({ name }) => name === "dense")!.theme
const measure = doom.measureWith({})
const by = { author: { kind: "person", id: "test" }, once: "restyle", measure, starts: startRules } as const
const placed = () =>
  doom.doomFromTree({
    theme: clinical.theme,
    size,
    slides: [{ children: [block("api-example", {}, { theme: clinical.theme, size })] }],
  })

const mono = (fold: doom.Doom) =>
  [...fold.nodes.values()].flatMap((node) =>
    (doom.propOf(node, "text")?.spans ?? []).flatMap(({ font }, index) =>
      font === "Source Code Pro" ? [{ node: node.id, path: `text.spans.${String(index)}.font`, index }] : [],
    ),
  )

function switchedToDense(before: doom.Doom) {
  const compiled = doom.intentWrites(before, [{ op: "variables", theme: dense }], {
    ...by,
    placement: placementRules,
    mint: () => {
      throw new Error("Switching fonts creates no layers")
    },
  })
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  const switched = doom.land(before, compiled.writes, { ...by, variables: variablesOf })
  if (doom.isRefusal(switched)) throw new Error(JSON.stringify(switched))
  return switched.after
}

it("binds every mono span and changes its family when a mode overrides it", () => {
  const before = placed().doom
  const spans = mono(before)
  expect(spans.length).toBeGreaterThan(1)
  const after = switchedToDense(before)
  for (const { node, path, index } of spans) {
    expect(doom.propOf(after.nodes.get(node), "text")?.spans[index]?.font).toBe("Courier Prime")
    expect(doom.propOf(after.nodes.get(node), "bound")?.[path]).toBe("font.mono")
  }
  expect(doom.staleBindings(after, variablesOf(dense, size))).toEqual([])
})

it("reports an unbound mono span when its template requires a binding", () => {
  const before = placed().doom
  const { node, path } = mono(before)[0]!
  const remaining = Object.fromEntries(
    Object.entries(doom.propOf(before.nodes.get(node), "bound") ?? {}).filter(([field]) => field !== path),
  )
  const planted = doom.land(before, [{ node, prop: "bound", value: remaining }], by)
  if (doom.isRefusal(planted)) throw new Error(JSON.stringify(planted))
  const expected = new Map([[node, { [path]: "font.mono" }]])
  expect(doom.staleBindings(planted.after, variablesOf(dense, size), expected)).toContainEqual({
    node,
    field: path,
    name: "font.mono",
    value: "Source Code Pro",
    wanted: "Courier Prime",
  })
})

it("recovers legacy mono bindings and keeps a manually set font", () => {
  const placedBlock = placed()
  const [hand, ...original] = mono(placedBlock.doom)
  const legacy = placedBlock.edit.writes.filter((write) => doom.cellOf(write.prop)?.kind !== "mark")
  const writes = legacy.map((write) => {
    if (write.prop === "bound")
      return {
        ...write,
        value: Object.fromEntries(
          Object.entries(doom.propOf(placedBlock.doom.nodes.get(write.node), "bound") ?? {}).filter(
            ([, name]) => name !== "font.mono",
          ),
        ),
      }
    if (write.node !== hand!.node || write.prop !== "text") return write
    const text = doom.propOf(placedBlock.doom.nodes.get(write.node), "text")!
    return {
      ...write,
      value: { ...text, spans: text.spans.map((span, at) => (at === hand!.index ? { ...span, font: "Inter" } : span)) },
    }
  })
  const before = doom.applyEdit(doom.emptyDoom, { ...placedBlock.edit, writes, rev: placedBlock.doom.rev })
  if (doom.isRefusal(before)) throw new Error(JSON.stringify(before))
  const after = switchedToDense(before)
  expect(doom.propOf(after.nodes.get(hand!.node), "text")?.spans[hand!.index]?.font).toBe("Inter")
  expect(doom.propOf(after.nodes.get(hand!.node), "bound")?.[hand!.path]).toBeUndefined()
  for (const { node, index, path } of original) {
    expect(doom.propOf(after.nodes.get(node), "text")?.spans[index]?.font).toBe("Courier Prime")
    expect(doom.propOf(after.nodes.get(node), "bound")?.[path]).toBe("font.mono")
  }
})
