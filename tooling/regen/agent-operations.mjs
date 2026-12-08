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
  const found = stems.map((stem) => {
    const file = `${operationFolder}/${stem}.ts`
    const name = camelCase(stem)
    const text = read(root, file)
    if (!new RegExp(`^export const ${name} = define(?:Account)?Operation\\(`, "m").test(text))
      throw new RegenError(
        `${file} adds an operation, so it exports ${name} = defineOperation({ ... }) or defineAccountOperation({ ... })`,
      )
    if (!new RegExp(`^ {2}name: "${name}",$`, "m").test(text))
      throw new RegenError(`${file} adds the operation ${name}, so it writes its name: "${name}" line`)
    const guideFile = `${operationFolder}/${stem}.md`
    if (scriptGlobals.has(name) || Object.hasOwn(globalThis, name))
      throw new RegenError(`${file} adds the operation ${name}, but every script already has a function named ${name}`)
    return {
      stem,
      file,
      name,
      bullets: exists(root, guideFile) ? bulletsOf(guideFile, name, read(root, guideFile)) : [],
    }
  })
  for (const [at, each] of found.entries()) {
    const twin = found.find((other, before) => before < at && other.name === each.name)
    if (twin !== undefined)
      throw new RegenError(
        `${twin.file} and ${each.file} both make the operation ${each.name}, so rename or delete one`,
      )
  }
  return found
}

const scriptGlobals = new Set(["print", "console"])

function bulletsOf(file, name, text) {
  const lines = text.trimEnd().split("\n")
  const bullets = []
  for (const line of lines) {
    if (line.startsWith("- ")) bullets.push(line)
    else if (line.startsWith("  ") && bullets.length > 0) bullets[bullets.length - 1] += `\n${line}`
    else bullets.push(undefined)
  }
  if (bullets.length === 0 || bullets.some((bullet) => bullet === undefined || !bullet.startsWith(`- \`${name}(`)))
    throw new RegenError(
      `${file} holds ${name}'s bullets in the execute guide: each a line starting "- \`${name}(", then lines indented two spaces`,
    )
  return bullets
}

const recordOf = (names) => {
  const line = `export const operations = { ${names.join(", ")} }`
  return line.length <= 120 ? line : `export const operations = {\n${names.map((name) => `  ${name},`).join("\n")}\n}`
}

export const listText = (operations) =>
  [
    ...operations.map(({ stem, name }) => `import { ${name} } from "./${stem}.js"`),
    "",
    recordOf(operations.map(({ name }) => name)),
    "",
  ].join("\n")

const bulletPattern = (name) => new RegExp(`^- \`${name}\\(.*(?:\\n {2}.*)*\\n?`, "gm")

export function withBullets(guide, operations) {
  const start = guide.indexOf(heading)
  if (start === -1) throw new RegenError(`${executeGuide} has no "## Operations" heading`)
  const from = start + heading.length
  const next = guide.indexOf("\n## ", from)
  const to = next === -1 ? guide.length : next + 1
  let section = guide.slice(from, to)
  for (const { name, bullets } of operations) {
    if (bullets.length === 0) continue
    let at = 0
    section = section.replace(bulletPattern(name), () => {
      const bullet = bullets[at]
      at += 1
      return bullet === undefined ? "" : `${bullet}\n`
    })
    const left = bullets.slice(at)
    if (left.length > 0) section = section.replace(/\n*$/, (tail) => `\n${left.join("\n")}${tail === "" ? "\n" : tail}`)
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
