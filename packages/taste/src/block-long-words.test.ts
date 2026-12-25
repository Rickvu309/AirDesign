import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, blocks, formats, styles } from "./index.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const long = Array.from({ length: 30 }, (_, at) => `word${String(at + 1)}`).join(" ")

type Path = readonly (string | number)[]

function wordsIn(value: unknown, at: Path = []): readonly Path[] {
  if (typeof value === "string") return value.includes(" ") ? [at] : []
  if (Array.isArray(value)) return value.flatMap((each, index) => wordsIn(each, [...at, index]))
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, each]) => wordsIn(each, [...at, key]))
  return []
}

function lengthened(value: unknown, [step, ...rest]: Path): unknown {
  if (step === undefined) return long
  if (Array.isArray(value)) return value.map((each, index) => (index === step ? lengthened(each, rest) : each))
  const record = value as Readonly<Record<string, unknown>>
  return { ...record, [step]: lengthened(record[step], rest) }
}

const shapeOf = (path: Path) => path.map((step) => (typeof step === "number" ? "*" : step)).join(".")

function oneOfEachShape(paths: readonly Path[]): readonly Path[] {
  const first = new Map(paths.toReversed().map((path) => [shapeOf(path), path]))
  const last = new Map(paths.map((path) => [shapeOf(path), path]))
  return paths.filter((path) => {
    const shape = shapeOf(path)
    return first.get(shape) === path || (shape.endsWith("*.*") && last.get(shape) === path)
  })
}

const namesOf = (node: doom.TreeNode): readonly string[] => [node.name ?? "", ...(node.children ?? []).flatMap(namesOf)]

describe("a block given words longer than a layer name holds", () => {
  for (const { name, props } of blocks()) {
    const defaults = Object.fromEntries(Object.entries(props).map(([key, { default: value }]) => [key, value]))
    for (const path of oneOfEachShape(wordsIn(defaults)))
      it(`${name} ${path.join(".")} draws them or refuses them, and names no layer past Doom's limit`, () => {
        let tree: doom.TreeNode
        try {
          tree = block(name, lengthened(defaults, path), { theme, size })
        } catch (error) {
          if (error instanceof BlockPropertyError) return
          throw error
        }
        expect(namesOf(tree).filter((each) => each.length > doom.limits.name)).toEqual([])
      })
  }
})
