import type * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { blockDefinitions } from "./catalog/index.js"
import { BlockPropertyError, block, blocks, formats, style } from "./index.js"

const { theme } = style("consulting")!
const size = formats[0]!.size

const standIn =
  /\bto\s+be\s+(?:agreed|confirmed|decided|defined|determined|named|set)\b|\bTB[CD]\b|\bnot\s+yet\b|\bno\s+(?:\p{L}+\s+){1,2}yet\b|\bunknown\b|\bunassigned\b|\bnot\s+(?:known|given|stated|set)\b|^\s*(?:none|n\/a|[-–—])\s*$/iu

const kept: Readonly<Record<string, string>> = {
  "Not yet rated": "risk-register: a risk without a rating reads as no risk when its cell is blank",
  "Not yet tested": "hypothesis: the first of the four statuses an agent picks from, so a blank status is that status",
  "Assumed: not yet shown": "cause-and-effect: the tag of a cause the agent marks as assumed by giving it no evidence",
  "Not known": "competitor-grid and feature-matrix: the key word of the not-known answer mark, one of four marks",
}

type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json }
type Path = readonly (string | number)[]
type Variant = { readonly shape: string; readonly props: Json }

const leaves = (value: Json, at: Path = []): readonly Path[] => {
  if (typeof value === "string") return [at]
  if (Array.isArray(value)) return value.flatMap((each, index) => leaves(each as Json, [...at, index]))
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, each]) => leaves(each, [...at, key]))
  return []
}

const shapeOf = (path: Path) => path.map((step) => (typeof step === "number" ? "*" : step)).join(".")
const edgeCells = (paths: readonly Path[]) => {
  const rows = [...new Set(paths.map((path) => path.at(-2)))]
  return paths.filter((path) => path.at(-1) === 0 || path.at(-2) === rows[0] || path.at(-2) === rows.at(-1))
}
const same = (one: Path, two: Path) => one.length === two.length && one.every((step, at) => step === two[at])

const rewritten = (value: Json, change: (node: Json, at: Path) => Json): Json => {
  const walk = (node: Json, at: Path): Json => {
    const changed = change(node, at)
    if (Array.isArray(changed)) return changed.map((each, index) => walk(each as Json, [...at, index]))
    if (typeof changed === "object" && changed !== null)
      return Object.fromEntries(Object.entries(changed).map(([key, each]) => [key, walk(each, [...at, key])]))
    return changed
  }
  return walk(value, [])
}

const blanked = (value: Json, paths: readonly Path[]): Json =>
  rewritten(value, (node, at) => (typeof node === "string" && paths.some((path) => same(path, at)) ? "" : node))

const optionalOf = (type: string) =>
  [...type.matchAll(/(\p{L}+)\?/gu)].map(([, field]) => field!).filter((field) => field !== "")

const withEmpty = (value: Json, list: string, field: string): Json =>
  rewritten(value, (node, at) =>
    at.length === 2 && at[0] === list && typeof node === "object" && node !== null && !Array.isArray(node)
      ? { ...node, [field]: "" }
      : node,
  )

const variantsOf = (name: string, sample: Json): readonly Variant[] => {
  const all = leaves(sample)
  const shapes = [...new Set(all.map(shapeOf))]
  const byShape = shapes.flatMap((shape) => {
    const matching = all.filter((path) => shapeOf(path) === shape)
    const every = { shape, props: blanked(sample, matching) }
    if (matching.length === 1) return [every]
    const cells = shape.endsWith("*.*")
      ? edgeCells(matching).map((path) => ({ shape: `${shape} at ${path.join(".")}`, props: blanked(sample, [path]) }))
      : [{ shape: `${shape} (first)`, props: blanked(sample, matching.slice(0, 1)) }]
    return [every, ...cells]
  })
  const optional = Object.entries(blockDefinitions.get(name)!.props).flatMap(([list, prop]) =>
    Array.isArray(prop.default)
      ? optionalOf(prop.type).map((field) => ({
          shape: `${list}.*.${field} given empty`,
          props: withEmpty(sample, list, field),
        }))
      : [],
  )
  return [...new Map([...optional, ...byShape].map((variant) => [JSON.stringify(variant.props), variant])).values()]
}

const drawnText = (node: doom.TreeNode): readonly string[] => {
  const own = (node.props as { text?: { chars?: string } | string }).text
  const chars = typeof own === "string" ? own : own?.chars
  return [...(chars ? [chars] : []), ...((node.children ?? []) as doom.TreeNode[]).flatMap(drawnText)]
}

const texts = (name: string, props: Json): readonly string[] | undefined => {
  try {
    return drawnText(block(name, props, { theme, size }))
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
}

const plain = (words: string) => words.replace(/\s+/gu, " ").trim()

const typed = (props: Json): string =>
  leaves(props)
    .map((path) => path.reduce<Json>((node, step) => (node as Record<string | number, Json>)[step]!, props) as string)
    .map(plain)
    .join("\n")
    .toLowerCase()

function standInsOf(name: string): readonly string[] {
  const sample = Object.fromEntries(
    Object.entries(blockDefinitions.get(name)!.props).map(([field, prop]) => [field, prop.default as Json]),
  ) as Json
  return [{ shape: "sample", props: sample }, ...variantsOf(name, sample)].flatMap(({ shape, props }) => {
    const said = typed(props)
    return (texts(name, props) ?? [])
      .flatMap((words) => words.split("\n"))
      .map(plain)
      .filter((line) => kept[line] === undefined)
      .flatMap((line) => {
        const words = standIn.exec(line)?.[0]?.trim().toLowerCase()
        return words === undefined || said.includes(words) ? [] : [`${name} ${shape}: ${line}`]
      })
  })
}

it("draws no stand-in for any field an agent leaves empty, in any kit block", () => {
  const found = blocks().flatMap(({ name }) => standInsOf(name))
  expect([...new Set(found.map((each) => each.replace(/ at [\d.\w]+:| \(first\):/u, ":")))]).toEqual([])
}, 600_000)
