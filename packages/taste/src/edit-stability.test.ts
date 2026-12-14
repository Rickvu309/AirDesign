import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blockDefinitions } from "./catalog/index.js"
import { deck } from "./testing/laid-block.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Item = string | Readonly<Record<string, unknown>>
type Props = Readonly<Record<string, unknown>>
type Placed = { readonly box: Box; readonly within: string }

const measure = doom.measureWith({})
const partLists = [
  "elements",
  "parts",
  "nodes",
  "instances",
  "devices",
  "entities",
  "classifiers",
  "contexts",
  "states",
  "cases",
  "neighbours",
  "participants",
  "subnets",
  "accounts",
  "workloads",
  "access",
  "partitions",
  "current",
  "commits",
  "layers",
  "bands",
  "domains",
  "roles",
  "cells",
]

const family = [...blockDefinitions.values()].filter(({ family }) => family === "architecture-diagrams")

const keyOf = (item: Item) =>
  typeof item === "string"
    ? item
    : typeof item.name === "string"
      ? item.name
      : typeof item.id === "string"
        ? item.id
        : ""

const defaultsOf = (name: string): Props =>
  Object.fromEntries(Object.entries(blockDefinitions.get(name)!.props).map(([field, prop]) => [field, prop.default]))

const namedList = (list: unknown): list is Item[] =>
  Array.isArray(list) && list.length > 1 && list.every((item: Item) => keyOf(item) !== "")

const fieldsOf = (props: Props) => partLists.filter((field) => namedList(props[field]))

const idsOf = (item: Item) =>
  typeof item === "string" ? [item] : [item.name, item.id].filter((value): value is string => typeof value === "string")

const naming = (item: Item, ids: readonly string[]) =>
  typeof item === "string"
    ? ids.includes(item)
    : Object.values(item).some(
        (value) =>
          (typeof value === "string" && ids.includes(value)) ||
          (Array.isArray(value) && value.some((entry) => ids.includes(entry))),
      )

const spareName = "Spare part"
const spareId = "9f8e7d6"

const spare = (item: Item): Item =>
  typeof item === "string"
    ? spareName
    : { ...item, ...("name" in item ? { name: spareName } : {}), ...("id" in item ? { id: spareId } : {}) }

const renamed = (item: Readonly<Record<string, unknown>>, from: Item): Item => {
  const swap = (value: unknown) =>
    typeof from === "string"
      ? value === from
        ? spareName
        : value
      : value === from.name
        ? spareName
        : value === from.id
          ? spareId
          : value
  return Object.fromEntries(Object.entries(item).map(([field, value]) => [field, swap(value)]))
}

const removals = (props: Props, field: string, at: number): Props[] => {
  const list = props[field] as Item[]
  const ids = idsOf(list[at]!)
  const alone = { ...props, [field]: list.filter((_, index) => index !== at) }
  const purged = Object.fromEntries(
    Object.entries(alone).map(([other, value]) => [
      other,
      other !== field && Array.isArray(value) ? (value as Item[]).filter((item) => !naming(item, ids)) : value,
    ]),
  )
  return [alone, purged]
}

const additions = (props: Props, field: string, at: number): Props[] => {
  const list = props[field] as Item[]
  const ids = idsOf(list[at]!)
  const alone = { ...props, [field]: [...list.slice(0, at + 1), spare(list[at]!), ...list.slice(at + 1)] }
  const linked = Object.fromEntries(
    Object.entries(alone).map(([other, value]) => [
      other,
      other !== field && Array.isArray(value)
        ? (value as Item[]).flatMap((item) =>
            typeof item !== "string" && naming(item, ids) ? [item, renamed(item, list[at]!)] : [item],
          )
        : value,
    ]),
  )
  return [alone, linked]
}

const laid = (name: string, props: Props) => {
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, props, deck)] }] })
  const slide = grown.slides[0]!
  const placed = new Map<string, Placed[]>()
  const walk = (layer: doom.Resolved, x: number, y: number, within: string) => {
    const name = doom.propOf(grown.doom.nodes.get(doom.readNodeId(layer.id)!), "name") ?? ""
    const box = { x: x + layer.box.x, y: y + layer.box.y, w: layer.box.w, h: layer.box.h }
    placed.set(name, [...(placed.get(name) ?? []), { box, within }])
    for (const child of layer.children ?? []) walk(child, box.x, box.y, `${within}/${name}`)
  }
  for (const layer of doom.resolveSlide(grown.doom, slide, measure)) walk(layer, 0, 0, "")
  return placed
}

const accepted = (name: string, tries: readonly Props[]) => {
  for (const props of tries) {
    try {
      return { props, placed: laid(name, props) }
    } catch {
      continue
    }
  }
  return undefined
}

const before = (left: Box, right: Box) => left.x + left.w <= right.x + 0.5
const above = (top: Box, bottom: Box) => top.y + top.h <= bottom.y + 0.5

const moved = (keys: readonly string[], was: Map<string, Placed[]>, now: Map<string, Placed[]>) => {
  const find = (map: Map<string, Placed[]>, key: string) =>
    map.get(key)?.[0] ??
    [...map].find(([name]) => name.endsWith(`: ${key}`))?.[1][0] ??
    [...map].find(([name]) => name.startsWith(`${key} `) || name.startsWith(`${key}: `))?.[1][0]
  const kept = keys.filter((key) => find(was, key) !== undefined && find(now, key) !== undefined)
  const at = (map: Map<string, Placed[]>, key: string) => find(map, key)!
  const faults = kept
    .filter((key) => at(was, key).within !== at(now, key).within)
    .map((key) => `${key} left ${at(was, key).within} for ${at(now, key).within}`)
  for (const one of kept)
    for (const other of kept) {
      const [a, b] = [at(was, one).box, at(was, other).box]
      const [c, d] = [at(now, one).box, at(now, other).box]
      if (before(a, b) && before(d, c)) faults.push(`${one} crossed ${other} sideways`)
      if (above(a, b) && above(d, c)) faults.push(`${one} crossed ${other} vertically`)
    }
  return { kept: kept.length, faults }
}

const edits = (name: string) => {
  const props = defaultsOf(name)
  const was = laid(name, props)
  for (const field of fieldsOf(props)) {
    const list = props[field] as Item[]
    const removed = accepted(
      name,
      list.flatMap((_, at) => removals(props, field, at)),
    )
    const added = accepted(
      name,
      list.flatMap((_, at) => additions(props, field, at)),
    )
    if (removed === undefined && added === undefined) continue
    return { field, keys: list.map(keyOf), added, removed, was }
  }
  return { field: undefined, keys: [], added: undefined, removed: undefined, was }
}

const refusing = new Set([
  "bpmn-process",
  "cache-pattern",
  "control-data-plane",
  "deployment-view",
  "git-graph",
  "high-availability",
  "kubernetes-cluster",
  "microservices-map",
  "migration-current-target",
  "mlops-lifecycle",
  "multi-agent-system",
  "multi-region-failover",
  "request-path",
  "service-mesh",
  "state-machine",
  "tenancy-model",
])
const moving = new Set(["context-map", "data-flow", "event-driven"])
const stepping = new Set(["container-view"])
const postering = new Set(["cell-architecture", "hpc-cluster"])
const toPoster = new Set(["observability-pipeline"])

const stability = (name: string) => {
  const { field, keys, added, removed, was } = edits(name)
  const left = removed === undefined ? [] : (removed.props[field!] as Item[]).map(keyOf)
  const afterRemoval =
    removed === undefined
      ? { kept: 0, faults: [] }
      : moved(
          keys.filter((key) => left.includes(key)),
          was,
          removed.placed,
        )
  const afterAdding = added === undefined ? { kept: 0, faults: [] } : moved(keys, was, added.placed)
  return {
    edited: removed !== undefined || added !== undefined,
    kept: afterRemoval.kept + afterAdding.kept,
    faults: [...afterRemoval.faults, ...afterAdding.faults],
  }
}

const names = family.map(({ name }) => name)

describe("adding or removing one part keeps every other part in its row, column and zone", { timeout: 30_000 }, () => {
  it("covers the whole architecture family", () => {
    expect(family.length).toBeGreaterThanOrEqual(46)
    expect(
      [...refusing, ...moving, ...stepping, ...postering, ...toPoster].filter((name) => !names.includes(name)),
    ).toEqual([])
  })

  it.each(
    names.filter(
      (name) =>
        !refusing.has(name) && !moving.has(name) && !stepping.has(name) && !postering.has(name) && !toPoster.has(name),
    ),
  )("%s", (name) => {
    const { edited, kept, faults } = stability(name)
    expect(edited, `${name} refuses adding or removing any one part`).toBe(true)
    expect(faults).toEqual([])
    expect(kept).toBeGreaterThan(0)
  })

  it.each([...postering])("%s moves only into its poster when one part passes the slide's capacity", (name) => {
    const { edited, kept, faults } = stability(name)
    expect(edited).toBe(true)
    expect(kept).toBeGreaterThan(0)
    expect(faults.filter((fault) => !/ left \/.+ for \/\w+ poster\//.test(fault))).toEqual([])
  })

  it.each([...stepping])("%s keeps its parts in place while one row holds them", (name) => {
    const props = defaultsOf(name)
    const field = fieldsOf(props)[0]!
    const list = props[field] as Item[]
    const keys = list.map(keyOf)
    const was = laid(name, props)
    const removed = accepted(
      name,
      list.flatMap((_, at) => removals(props, field, at)),
    )
    expect(removed).toBeDefined()
    const left = (removed!.props[field!] as Item[]).map(keyOf)
    const { kept, faults } = moved(
      keys.filter((key) => left.includes(key)),
      was,
      removed!.placed,
    )
    expect(faults).toEqual([])
    expect(kept).toBeGreaterThan(0)
  })

  it.fails.each([...moving])("%s keeps its parts in place", (name) => {
    expect(stability(name).faults).toEqual([])
  })

  it.each([...toPoster])("%s crosses its slide capacity with one more part and turns into its poster", (name) => {
    const { edited, faults } = stability(name)
    expect(edited).toBe(true)
    expect(faults.length).toBeGreaterThan(0)
    expect(faults.filter((fault) => !fault.includes("/Poster/"))).toEqual([])
  })

  it.each([...refusing])("%s refuses a one-part edit by its own rules", (name) => {
    expect(stability(name).edited).toBe(false)
  })
})
