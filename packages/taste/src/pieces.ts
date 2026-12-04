import { type TreeNode, type Variables, bindable, misbinding } from "@airdesign/doom"

import { filesDir, fs, nodePath } from "./package-files.js"
import { style } from "./styles.js"
import { formats, variablesOf } from "./variables.js"

const piecesDir = () => nodePath().join(filesDir(), "kit")
const pieceName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const alias = /^\{([^{}]+)\}$/

type Size = { readonly w: number; readonly h: number }

export type Piece = {
  readonly name: string
  readonly size: Size
  readonly tree: TreeNode
}

type PieceFile = Readonly<Record<string, unknown>>

function fileOf(name: string): PieceFile | undefined {
  if (!pieceName.test(name)) return undefined
  const { existsSync, readFileSync } = fs()
  const file = nodePath().join(piecesDir(), `${name}.json`)
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as PieceFile) : undefined
}

function sizeOf(tree: TreeNode): Size {
  const box = (tree.props as { readonly box?: Size } | undefined)?.box
  return { w: box?.w ?? 0, h: box?.h ?? 0 }
}

export function bindingProblem(name: string, field: readonly string[]): string | undefined {
  const wrong = misbinding(name, field)
  if (wrong === undefined) return undefined
  if (wrong.scopes.length === 0) return `${name} belongs to no category`
  if (wrong.scope === undefined) return `${field.join(".")} takes no variable`
  return `${name} may set ${wrong.scopes.join(" or ")}, not ${wrong.scope}`
}

export type ReadBinding = (name: string, field: readonly string[]) => { readonly name: string; readonly value: unknown }

function resolveAliases(
  value: unknown,
  field: readonly string[],
  named: ReadBinding,
  bound?: Record<string, string>,
): unknown {
  if (typeof value === "string") {
    const name = alias.exec(value)?.[1]
    if (name === undefined) return value
    const { name: binding, value: resolved } = named(name, field)
    if (bound !== undefined && resolved !== value && bindable(binding, field.join(".")))
      bound[field.join(".")] = binding
    return resolved
  }
  if (Array.isArray(value)) return value.map((each, at) => resolveAliases(each, [...field, String(at)], named, bound))
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(
    Object.entries(value).map(([key, each]) => [
      key,
      key === "props" ? resolveProps(each, named) : resolveAliases(each, [...field, key], named, bound),
    ]),
  )
}

export function resolveProps(props: unknown, named: ReadBinding): object {
  const bound: Record<string, string> = {}
  const resolved = resolveAliases(props, [], named, bound) as object
  return Object.keys(bound).length === 0 ? resolved : { ...resolved, bound }
}

export function pieceFromFile(name: string, file: PieceFile, variables: Variables): Piece {
  const named = (key: string, field: readonly string[]) => {
    const problem = bindingProblem(key, field)
    if (problem !== undefined) throw new Error(`kit/${name} ${field.join(".")}: ${problem}`)
    const value = variables[key]
    if (value === undefined) throw new Error(`kit/${name} names ${key}, which is not defined`)
    return { name: key, value }
  }
  const tree = resolveAliases(file, [], named) as TreeNode
  return { name, size: sizeOf(tree), tree }
}

export function piece(name: string, variables: Variables): Piece | undefined {
  const file = fileOf(name)
  return file === undefined ? undefined : pieceFromFile(name, file, variables)
}

export function pieces(): readonly Pick<Piece, "name" | "size">[] {
  const shown = variablesOf(style("neutral")!.theme, formats[0]!.size)
  return fs()
    .readdirSync(piecesDir())
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length))
    .sort()
    .flatMap((name) => {
      const found = piece(name, shown)
      return found === undefined ? [] : [{ name, size: found.size }]
    })
}
