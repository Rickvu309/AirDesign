import { type TreeNode, type Variables, categoryOf, misbinding } from "@airdesign/doom"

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

export function bindingProblem(name: string, field: readonly string[]): string | undefined {
  const wrong = misbinding(name, field)
  if (wrong === undefined) return undefined
  if (wrong.scopes.length === 0) return `${name} belongs to no category`
  if (wrong.scope === undefined) return `${field.join(".")} takes no variable`
  return `${name} may set ${wrong.scopes.join(" or ")}, not ${wrong.scope}`
}

type Named = (name: string, field: readonly string[]) => unknown

function resolveAliases(
  value: unknown,
  field: readonly string[],
  named: Named,
  bound?: Record<string, string>,
): unknown {
  if (typeof value === "string") {
    const name = alias.exec(value)?.[1]
    if (name === undefined) return value
    const resolved = named(name, field)
    if (bound !== undefined && resolved !== value && categoryOf(name) !== undefined) bound[field.join(".")] = name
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

export function resolveProps(props: unknown, named: Named): object {
  const bound: Record<string, string> = {}
  const resolved = resolveAliases(props, [], named, bound) as object
  return Object.keys(bound).length === 0 ? resolved : { ...resolved, bound }
}

export function pieceFromFile(name: string, file: PieceFile, variables: Variables): Piece {
  const { parameters = {}, ...tree } = file
  const named = (key: string, field: readonly string[]) => {
    const parameter = key.startsWith(parameterPrefix)
    const problem = parameter ? undefined : bindingProblem(key, field)
    if (problem !== undefined) throw new Error(`kit/${name} ${field.join(".")}: ${problem}`)
    const value = parameter ? parameters[key.slice(parameterPrefix.length)] : variables[key]
    if (value === undefined) throw new Error(`kit/${name} names ${key}, which is not defined`)
    return value
  }
  return { name, size: sizeOf(file), tree: resolveAliases(tree, [], named) as TreeNode }
}

export function piece(name: string, variables: Variables): Piece | undefined {
  const file = fileOf(name)
  return file === undefined ? undefined : pieceFromFile(name, file, variables)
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
