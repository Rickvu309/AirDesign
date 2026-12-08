import fs from "node:fs"
import path from "node:path"
import { RegenError } from "./engine.mjs"

const taste = "packages/taste"
export const blockFolder = `${taste}/src/blocks`
export const measureFolder = `${taste}/src/testing/measures`
export const fixtureFolder = `${taste}/src/testing/fixtures`
export const perBlockFolders = [measureFolder, fixtureFolder]
export const partFolder = `${taste}/src/parts`
export const partVariableFolder = `${taste}/files/variables/by-part`
export const partList = `${partFolder}/list.ts`
export const partVariables = `${taste}/src/part-variables.ts`
export const blockNames = `${taste}/files/blocks/names.json`
export const needs = ["compare", "explain", "plan", "prove", "show", "state"]
export const blockList = (need) => `${blockFolder}/by-need/${need}.ts`
export const perBlockList = (folder, need) => `${folder}/by-need/${need}.ts`

export const catalogWrites = [
  ...needs.map(blockList),
  ...perBlockFolders.flatMap((folder) => needs.map((need) => perBlockList(folder, need))),
  partList,
  partVariables,
  blockNames,
]
export const catalogInputs = [
  `${blockFolder}/*.ts`,
  ...perBlockFolders.map((folder) => `${folder}/*.ts`),
  `${partFolder}/*.ts`,
  `${partVariableFolder}/*.json`,
  blockNames,
]

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const camelCase = (text) => text.replace(/-([a-z0-9])/g, (_, letter) => letter.toUpperCase())
const keyOf = (name) => (/^[a-z][a-zA-Z0-9]*$/.test(name) ? name : JSON.stringify(name))

const stems = (root, folder, extension) =>
  (fs.existsSync(path.join(root, folder)) ? fs.readdirSync(path.join(root, folder)) : [])
    .filter((file) => file.endsWith(extension) && !/\.test\.[a-z]+$/.test(file))
    .map((file) => file.slice(0, -extension.length))
    .sort(byText)

const read = (root, file) => fs.readFileSync(path.join(root, file), "utf8")

export const blocksIn = (root) =>
  stems(root, blockFolder, ".ts").flatMap((stem) => {
    const file = `${blockFolder}/${stem}.ts`
    const ident = camelCase(stem)
    const text = read(root, file)
    const need = /^ {2}need: "([a-z]+)",$/m.exec(text)?.[1]
    if (need === undefined) return []
    const name = /^ {2}name: "([^"]+)",$/m.exec(text)?.[1]
    if (!new RegExp(`^export const ${ident}\\b`, "m").test(text) || name === undefined)
      throw new RegenError(`${file} defines a block, so it exports ${ident} and writes its name: "..." line`)
    if (!needs.includes(need))
      throw new RegenError(`${file} gives need "${need}", which is not one of ${needs.join(", ")}`)
    return [{ stem, ident, name, need }]
  })

export const partsIn = (root) =>
  stems(root, partFolder, ".ts").filter((stem) =>
    new RegExp(`^export const ${camelCase(stem)} = definePart\\b`, "m").test(read(root, `${partFolder}/${stem}.ts`)),
  )

const imports = (items, from) =>
  items.map(({ stem, ident }) => `import { ${ident} } from "${from}${stem}.js"`).join("\n")

const array = (head, idents) => {
  const line = `${head}[${idents.join(", ")}]`
  return line.length <= 120 ? line : `${head}[\n${idents.map((ident) => `  ${ident},`).join("\n")}\n]`
}

const record = (head, entries) =>
  entries.length === 0
    ? `${head}{}`
    : `${head}{\n${entries.map(([key, ident]) => (key === ident ? `  ${key},` : `  ${keyOf(key)}: ${ident},`)).join("\n")}\n}`

const namesWith = (root, blocks) => {
  const at = path.join(root, blockNames)
  const text = fs.existsSync(at) ? fs.readFileSync(at, "utf8") : "{}\n"
  const names = JSON.parse(text)
  const added = blocks.filter(({ name }) => !Object.hasOwn(names, name))
  if (added.length === 0) return text
  const all = { ...names, ...Object.fromEntries(added.map(({ name }) => [name, name])) }
  const sorted = Object.fromEntries(
    Object.keys(all)
      .sort(byText)
      .map((name) => [name, all[name]]),
  )
  return `${JSON.stringify(sorted, null, 2)}\n`
}

export const catalog = (root) => {
  const blocks = blocksIn(root).sort((a, b) => byText(a.name, b.name))
  const owned = perBlockFolders.map((folder) => ({ folder, stems: new Set(stems(root, folder, ".ts")) }))
  const files = new Map()
  for (const need of needs) {
    const own = blocks.filter((block) => block.need === need)
    files.set(
      blockList(need),
      `${imports(own, "../")}\n\n${array(
        `export const ${need} = `,
        own.map(({ ident }) => ident),
      )}\n`,
    )
    for (const { folder, stems: present } of owned) {
      const listed = own.filter(({ stem }) => present.has(stem))
      const head = listed.length === 0 ? "" : `${imports(listed, "../")}\n\n`
      files.set(
        perBlockList(folder, need),
        `${head}${record(
          `export const ${need} = `,
          listed.map(({ name, ident }) => [name, ident]),
        )}\n`,
      )
    }
  }
  const parts = partsIn(root).map((stem) => ({ stem, ident: camelCase(stem) }))
  files.set(
    partList,
    `import type { Part } from "./kit.js"\n${imports(parts, "./")}\n\n${array(
      "export const parts: readonly Part[] = ",
      parts.map(({ ident }) => ident),
    )}\n`,
  )
  const variables = stems(root, partVariableFolder, ".json").map((stem) => ({ stem, ident: camelCase(stem) }))
  files.set(
    partVariables,
    [
      'import type { VariableLayer } from "@airdesign/doom"',
      "",
      ...variables.map(
        ({ stem, ident }) => `import ${ident} from "../files/variables/by-part/${stem}.json" with { type: "json" }`,
      ),
      "",
      record(
        "export const partVariablesByName: Readonly<Record<string, VariableLayer>> = ",
        variables.map(({ stem, ident }) => [stem, ident]),
      ),
      "",
    ].join("\n"),
  )
  files.set(blockNames, namesWith(root, blocks))
  return files
}

export const catalogStale = (root) =>
  [...catalog(root)].flatMap(([file, text]) => {
    const at = path.join(root, file)
    if (!fs.existsSync(at)) return [{ file, why: "is missing" }]
    return fs.readFileSync(at, "utf8") === text
      ? []
      : [{ file, why: "does not list the blocks and parts their files define" }]
  })

export const writeCatalog = (root) => {
  for (const [file, text] of catalog(root)) {
    const at = path.join(root, file)
    if (fs.existsSync(at) && fs.readFileSync(at, "utf8") === text) continue
    fs.mkdirSync(path.dirname(at), { recursive: true })
    fs.writeFileSync(at, text)
  }
}
