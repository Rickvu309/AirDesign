import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { parseSync, type Program } from "oxc-parser"
import { parse } from "yaml"

const sources = new URL("../", import.meta.url)

const doorOrigins = (pack: string): ReadonlyMap<string, string> => {
  const { door } = parse(readFileSync(new URL(`${pack}/pack.yml`, sources), "utf8")) as {
    readonly door: { readonly "index.ts": Readonly<Record<string, readonly string[]>> }
  }
  return new Map(
    Object.entries(door["index.ts"]).flatMap(([file, names]) =>
      names.map((name): [string, string] => [name.split(" as ").at(-1)!, `${pack}/${file.replace(/\.ts$/, ".js")}`]),
    ),
  )
}

const doors = new Map([
  ["tree/index.js", doorOrigins("tree")],
  ["parts/index.js", doorOrigins("parts")],
])

const checked = (target: string) => (target === "tree/block-tree.js" ? "block-tree.js" : target)

export function parseSource({ file, source }: { readonly file: string; readonly source: string }): Program {
  const { program, errors } = parseSync(file, source)
  if (errors.length > 0) throw new Error(`${file}: ${errors.map(({ message }) => message).join("\n")}`)
  return program
}

export async function importedOffenders(
  program: Program,
  file: string,
  rejects: (target: string, name: string, value: unknown) => boolean,
) {
  const reached: string[] = []
  for (const node of program.body) {
    if (node.type !== "ImportDeclaration" || node.importKind === "type") continue
    const from = node.source.value
    if (!from.startsWith(".")) continue
    const target = join(dirname(file), from)
    const door = doors.get(target)
    if (door === undefined && target !== "block-tree.js" && !target.startsWith("parts/")) continue
    const specifiers = node.specifiers.filter(
      (specifier) => specifier.type !== "ImportSpecifier" || specifier.importKind !== "type",
    )
    if (specifiers.length === 0) continue
    const exports: Readonly<Record<string, unknown>> = await import(
      new URL(from.replace(/\.js$/, ".ts"), new URL(file, sources)).href
    )
    const names = new Set(
      specifiers.flatMap((specifier) => {
        if (specifier.type === "ImportNamespaceSpecifier") return Object.keys(exports)
        if (specifier.type === "ImportDefaultSpecifier") return ["default"]
        const name = specifier.imported
        return [name.type === "Identifier" ? name.name : name.value]
      }),
    )
    for (const name of names) {
      const origin = checked(door?.get(name) ?? target)
      if (origin !== "block-tree.js" && !origin.startsWith("parts/")) continue
      if (rejects(origin, name, exports[name])) reached.push(`${file} imports ${name} from ${from}`)
    }
  }
  return reached
}
