import type { TreeNode, Variables } from "@airdesign/doom"

import { filesDir, fs, nodePath } from "./package-files.js"

const piecesDir = () => nodePath().join(filesDir(), "kit")
const pieceName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const alias = /^\{([^{}]+)\}$/
const parameterPrefix = "parameters."

type Size = { readonly w: number; readonly h: number }

export type Piece = {
  readonly name: string
  readonly size: Size
  readonly tree: TreeNode
}

type PieceFile = Readonly<Record<string, unknown>> & {
  readonly props?: { readonly box?: Size }
  readonly parameters?: Readonly<Record<string, number>>
}

function fileOf(name: string): PieceFile | undefined {
  if (!pieceName.test(name)) return undefined
  const { existsSync, readFileSync } = fs()
  const file = nodePath().join(piecesDir(), `${name}.json`)
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as PieceFile) : undefined
}

function sizeOf(file: PieceFile): Size {
  return { w: file.props?.box?.w ?? 0, h: file.props?.box?.h ?? 0 }
}

function resolved(value: unknown, named: (name: string) => unknown): unknown {
  if (typeof value === "string") {
    const name = alias.exec(value)?.[1]
    return name === undefined ? value : named(name)
  }
  if (Array.isArray(value)) return value.map((each) => resolved(each, named))
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, resolved(each, named)]))
  return value
}

export function piece(name: string, variables: Variables): Piece | undefined {
  const file = fileOf(name)
  if (file === undefined) return undefined
  const { parameters = {}, ...tree } = file
  const named = (key: string) => {
    const value = key.startsWith(parameterPrefix) ? parameters[key.slice(parameterPrefix.length)] : variables[key]
    if (value === undefined) throw new Error(`kit/${name} names ${key}, which is not defined`)
    return value
  }
  return { name, size: sizeOf(file), tree: resolved(tree, named) as TreeNode }
}

export function pieces(): readonly Pick<Piece, "name" | "size">[] {
  return fs()
    .readdirSync(piecesDir())
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -5))
    .sort()
    .flatMap((name) => {
      const file = fileOf(name)
      return file === undefined ? [] : [{ name, size: sizeOf(file) }]
    })
}
