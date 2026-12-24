import fs from "node:fs"
import path from "node:path"
import { RegenError } from "./engine.mjs"

const taste = "packages/taste"
export const blockFolder = `${taste}/src/blocks`
export const measureFolder = `${taste}/src/testing/measures`
export const fixtureFolder = `${taste}/src/testing/fixtures`
export const perBlockFolders = [measureFolder, fixtureFolder]
const ownFile = new Map([
  [measureFolder, "measure"],
  [fixtureFolder, "fixture"],
])
export const partFolder = `${taste}/src/parts`
export const partVariableFolder = `${taste}/files/variables/by-part`
export const partList = `${partFolder}/list.ts`
export const partVariables = `${taste}/src/variables/formats/part-variables.ts`
export const blockNames = `${taste}/files/blocks/names.json`
export const needs = ["compare", "explain", "plan", "prove", "show", "state"]
export const blockList = (need) => `${taste}/src/catalog/by-need/${need}.ts`
export const perBlockList = (folder, need) => `${folder}/by-need/${need}.ts`
export const blockLoaders = `${taste}/src/catalog/block-loaders.ts`

export const catalogWrites = [
  ...needs.map(blockList),
  blockLoaders,
  ...perBlockFolders.flatMap((folder) => needs.map((need) => perBlockList(folder, need))),
  partList,
  partVariables,
  blockNames,
]
export const catalogInputs = [
  `${blockFolder}/*/*/block.ts`,
  `${blockFolder}/*/*/block.json`,
  `${blockFolder}/*/*/testing/*.ts`,
  `${partFolder}/*/part.ts`,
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

const blockOf = (root, need, stem) => {
  const file = `${blockFolder}/${need}/${stem}/block.ts`
  const ident = camelCase(stem)
  const text = read(root, file)
  const name = /^ {2}name: "([^"]+)",$/m.exec(text)?.[1]
  if (!new RegExp(`^export const ${ident}\\b`, "m").test(text) || name === undefined)
    throw new RegenError(`${file} defines a block, so it exports ${ident} and writes its name: "..." line`)
  if (/^ {2}need: "/m.test(text))
    throw new RegenError(`${file} writes a need line, but its folder names its need; remove the line`)
  return { stem, ident, name, need }
}

const dataBlockOf = (root, need, stem) => {
  const file = `${blockFolder}/${need}/${stem}/block.json`
  const definition = JSON.parse(read(root, file))
  const name = definition?.definition
  if (definition?.kind !== "block" || typeof name !== "string")
    throw new RegenError(`${file} defines a block, so it writes "kind": "block" and its "definition" name`)
  if (typeof definition.block === "object" && Object.hasOwn(definition.block ?? {}, "need"))
    throw new RegenError(`${file} writes a need, but its folder names its need; remove it`)
  return { stem, ident: camelCase(stem), name, need, data: true }
}

const blockIn = (root, need, stem) => {
  const has = (file) => fs.existsSync(path.join(root, blockFolder, need, stem, file))
  if (has("block.ts") && has("block.json"))
    throw new RegenError(`${blockFolder}/${need}/${stem} holds block.ts and block.json; keep one`)
  if (has("block.ts")) return [blockOf(root, need, stem)]
  return has("block.json") ? [dataBlockOf(root, need, stem)] : []
}

const foldersIn = (root, folder) =>
  fs.existsSync(path.join(root, folder))
    ? fs
        .readdirSync(path.join(root, folder), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort(byText)
    : []

export const blocksIn = (root) =>
  needs.flatMap((need) => foldersIn(root, `${blockFolder}/${need}`).flatMap((stem) => blockIn(root, need, stem)))

export const partsIn = (root) =>
  foldersIn(root, partFolder).filter(
    (stem) =>
      fs.existsSync(path.join(root, partFolder, stem, "part.ts")) &&
      new RegExp(`^export const ${camelCase(stem)} = definePart\\b`, "m").test(
        read(root, `${partFolder}/${stem}/part.ts`),
      ),
  )

const imports = (items, from) => items.map((item) => `import { ${item.ident} } from "${from(item)}"`).join("\n")
const listImport = ({ need, stem, ident, data }) =>
  data
    ? `import ${ident} from "../../blocks/${need}/${stem}/block.json" with { type: "json" }`
    : `import { ${ident} } from "../../blocks/${need}/${stem}/block.js"`
const listEntry = ({ ident, data }) => (data ? `dataBlock(${ident})` : ident)
export const bundledBlocks = new Set(["table"])
const loaderEntry = ({ need, stem, name, data }) => {
  const load = data
    ? `import("../blocks/${need}/${stem}/block.json", { with: { type: "json" } }),`
    : `import("../blocks/${need}/${stem}/block.js"),`
  const line = `    ${keyOf(name)}: () => ${load}`
  return line.length <= 120 ? line : `    ${keyOf(name)}: () =>\n      ${load}`
}
const loaders = (blocks) => {
  const bundled = blocks.filter(({ name, data }) => bundledBlocks.has(name) && !data)
  const loaded = blocks.filter((block) => !bundled.includes(block))
  return [
    ...(bundled.length === 0
      ? []
      : [
          ...bundled.map(({ need, stem, ident }) => `import { ${ident} } from "../blocks/${need}/${stem}/block.js"`),
          "",
        ]),
    record(
      "export const bundledBlocks = ",
      bundled.map(({ name, need, ident }) => [name, `["${need}", ${ident}] as const`]),
    ),
    "",
    "export const blockLoaders = {",
    ...needs.flatMap((need) => {
      const own = loaded.filter((block) => block.need === need)
      return own.length === 0 ? [`  ${need}: {},`] : [`  ${need}: {`, ...own.map(loaderEntry), "  },"]
    }),
    "}",
    "",
  ].join("\n")
}
const ownPath =
  (folder) =>
  ({ need, stem }) =>
    `../../../blocks/${need}/${stem}/testing/${ownFile.get(folder)}.js`
const owns = (root, folder, { need, stem }) =>
  fs.existsSync(path.join(root, blockFolder, need, stem, "testing", `${ownFile.get(folder)}.ts`))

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
  const files = new Map()
  for (const need of needs) {
    const own = blocks.filter((block) => block.need === need)
    files.set(
      blockList(need),
      `import { ${own.some(({ data }) => data) ? "dataBlock, " : ""}inNeed } from "../../families/kit/index.js"\n${own.map(listImport).join("\n")}\n\n${array(
        `export const ${need} = inNeed("${need}", `,
        own.map(listEntry),
      )})\n`,
    )
    for (const folder of perBlockFolders) {
      const listed = own.filter((block) => owns(root, folder, block))
      const head = listed.length === 0 ? "" : `${imports(listed, ownPath(folder))}\n\n`
      files.set(
        perBlockList(folder, need),
        `${head}${record(
          `export const ${need} = `,
          listed.map(({ name, ident }) => [name, ident]),
        )}\n`,
      )
    }
  }
  files.set(blockLoaders, loaders(blocks))
  const parts = partsIn(root).map((stem) => ({ stem, ident: camelCase(stem) }))
  files.set(
    partList,
    `import type { Part } from "./kit.js"\n${imports(parts, ({ stem }) => `./${stem}/part.js`)}\n\n${array(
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
        ({ stem, ident }) =>
          `import ${ident} from "../../../files/variables/by-part/${stem}.json" with { type: "json" }`,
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
