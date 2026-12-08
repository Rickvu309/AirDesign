import fs from "node:fs"
import path from "node:path"
import { RegenError } from "./engine.mjs"

export const operationFolder = "packages/agent/src/operations"
export const operationList = `${operationFolder}/list.ts`
export const executeGuide = "packages/taste/files/procedures/execute/SKILL.md"
export const operationWrites = [operationList, executeGuide]
export const operationInputs = [`${operationFolder}/*.ts`, `${operationFolder}/*.md`, executeGuide]
const heading = "\n## Operations\n"

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const camelCase = (text) => text.replace(/-([a-z0-9])/g, (_, letter) => letter.toUpperCase())
const read = (root, file) => fs.readFileSync(path.join(root, file), "utf8")
const exists = (root, file) => fs.existsSync(path.join(root, file))

const filesIn = (root) => (exists(root, operationFolder) ? fs.readdirSync(path.join(root, operationFolder)) : [])

export const operationsIn = (root) => {
  const files = filesIn(root)
  const stems = files
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && file !== "list.ts")
    .map((file) => file.slice(0, -".ts".length))
    .sort(byText)
  const alone = files
    .filter((file) => file.endsWith(".md") && !stems.includes(file.slice(0, -".md".length)))
    .sort(byText)
  if (alone.length > 0)
    throw new RegenError(
      `${operationFolder}/${alone[0]} is a bullet with no operation, so add ${alone[0].slice(0, -".md".length)}.ts beside it or delete it`,
    )
  return stems.map((stem) => {
    const file = `${operationFolder}/${stem}.ts`
    const name = camelCase(stem)
    const text = read(root, file)
    if (!new RegExp(`^export const ${name} = defineOperation\\(`, "m").test(text))
      throw new RegenError(`${file} adds an operation, so it exports ${name} = defineOperation({ ... })`)
    if (!new RegExp(`^ {2}name: "${name}",$`, "m").test(text))
      throw new RegenError(`${file} adds the operation ${name}, so it writes its name: "${name}" line`)
    const guideFile = `${operationFolder}/${stem}.md`
    return {
      stem,
      name,
      guide: exists(root, guideFile) ? bulletOf(guideFile, name, read(root, guideFile)) : undefined,
    }
  })
}

function bulletOf(file, name, text) {
  const bullet = text.trimEnd()
  const lines = bullet.split("\n")
  if (!lines[0].startsWith(`- \`${name}(`) || lines.slice(1).some((line) => !line.startsWith("  ")))
    throw new RegenError(
      `${file} is ${name}'s bullet in the execute guide: one line starting "- \`${name}(", then lines indented two spaces`,
    )
  return bullet
}

export const listText = (operations) =>
  [
    ...operations.map(({ stem, name }) => `import { ${name} } from "./${stem}.js"`),
    "",
    `export const operations = { ${operations.map(({ name }) => name).join(", ")} }`,
    "",
  ].join("\n")

const bulletPattern = (name) => new RegExp(`^- \`${name}\\(.*(?:\\n {2}.*)*`, "m")

export function withBullets(guide, operations) {
  const start = guide.indexOf(heading)
  if (start === -1) throw new RegenError(`${executeGuide} has no "## Operations" heading`)
  const from = start + heading.length
  const next = guide.indexOf("\n## ", from)
  const to = next === -1 ? guide.length : next + 1
  let section = guide.slice(from, to)
  for (const { name, guide: bullet } of operations) {
    if (bullet === undefined) continue
    const pattern = bulletPattern(name)
    section = pattern.test(section)
      ? section.replace(pattern, () => bullet)
      : section.replace(/\n*$/, (tail) => `\n${bullet}${tail === "" ? "\n" : tail}`)
  }
  return `${guide.slice(0, from)}${section}${guide.slice(to)}`
}

export const operationFiles = (root) => {
  const operations = operationsIn(root)
  return new Map([
    [operationList, listText(operations)],
    [executeGuide, withBullets(read(root, executeGuide), operations)],
  ])
}

export const operationsStale = (root) =>
  [...operationFiles(root)].flatMap(([file, text]) => {
    if (!exists(root, file)) return [{ file, why: "is missing" }]
    return read(root, file) === text ? [] : [{ file, why: "does not match the operations in packages/agent" }]
  })

export const writeOperations = (root) => {
  for (const [file, text] of operationFiles(root)) {
    if (exists(root, file) && read(root, file) === text) continue
    fs.writeFileSync(path.join(root, file), text)
  }
}
