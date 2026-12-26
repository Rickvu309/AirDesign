import type { Product } from "@airdesign/doom"
import { familyGuide, needGuide, needMap } from "./catalog/catalog-guides.js"
import { blockGuide } from "./catalog/index.js"
import { forProduct, readBy } from "./for-product.js"
import { jobGuide } from "./job-guides.js"
import { jobMap } from "./families/kit/index.js"
import { filesDir, fs, nodePath } from "./variables/index.js"
import { quote } from "./tree/index.js"

type GuideFile = {
  readonly path: string
  readonly bytes: Uint8Array
  readonly digest: string
  readonly size: number
}

export type Guide = {
  readonly name: string
  readonly description: string
  readonly markdown: string
  readonly files: readonly GuideFile[]
  readonly folder: string
  readonly listed: boolean
}

const manifest = "SKILL.md"

const frontmatterPattern = /^---\nname: ([a-z0-9]+(?:-[a-z0-9]+)*)\ndescription: ("[^\n]*")\n---\n/

function filesUnder(dir: string, prefix = ""): string[] {
  const found: string[] = []
  for (const entry of fs().readdirSync(nodePath().join(dir, prefix), { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory()) found.push(...filesUnder(dir, relative))
    else if (entry.isFile()) found.push(relative)
  }
  return found
}

function digestOf(bytes: Uint8Array): string {
  const { createHash } = process.getBuiltinModule("node:crypto")
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`
}

function guideFile(path: string, bytes: Uint8Array): GuideFile {
  return { path, bytes, digest: digestOf(bytes), size: bytes.byteLength }
}

const listedFolders = ["air-mode", "playbooks"]

function readFolder(root: string, folderPath: string, product: Product): Guide {
  const dir = nodePath().join(root, folderPath)
  const paths = filesUnder(dir).sort((a, b) => (a === manifest ? -1 : b === manifest ? 1 : a < b ? -1 : 1))
  const files = paths.map((path) => {
    const bytes = new Uint8Array(fs().readFileSync(nodePath().join(dir, path)))
    return guideFile(path, bytes)
  })
  const written = new TextDecoder().decode(files[0]!.bytes)
  const text = forProduct(written, product)
  if (text !== written) files[0] = guideFile(manifest, new TextEncoder().encode(text))
  const name = nameOf(folderPath)
  const matched = frontmatterPattern.exec(text)
  if (matched === null || matched[1] !== name) {
    throw new Error(`${folderPath}/${manifest} must open with "name: ${name}" and a quoted description.`)
  }
  const body = text.slice(matched[0].length).trim()
  const markdown = name === "kit" ? body.replace("{{jobs}}", jobMap).replace("{{needs}}", needMap) : body
  if (name === "kit") files[0] = guideFile(manifest, new TextEncoder().encode(matched[0] + "\n" + markdown + "\n"))
  return {
    name,
    description: JSON.parse(matched[2]!) as string,
    markdown,
    files,
    folder: folderPath.split("/")[0]!,
    listed: listedFolders.includes(folderPath.split("/")[0]!),
  }
}

const nameOf = (folder: string) => folder.slice(folder.lastIndexOf("/") + 1)

const guideFolders = (root: string, product: Product) =>
  filesUnder(root)
    .filter((path) => path.endsWith(`/${manifest}`))
    .map((path) => path.slice(0, -manifest.length - 1))
    .filter((folder) => readBy(nameOf(folder), product))

export function guides(product: Product): readonly Guide[] {
  const root = filesDir()
  const read = guideFolders(root, product)
    .map((folder) => readFolder(root, folder, product))
    .sort((a, b) => (a.name < b.name ? -1 : 1))
  const twice = read.find((each, index) => index > 0 && read[index - 1]!.name === each.name)
  if (twice !== undefined)
    throw new Error(`Two guides are named ${quote(twice.name)}; each folder name must be unique.`)
  return read
}

function pieceGuide(name: string, product: Product) {
  const kit = guide("kit", product)
  const line = kit?.markdown.split("\n").find((each) => each.startsWith(`- \`kit/${name}\` (`))
  if (line === undefined) return undefined
  const said = line.slice(2)
  return {
    description: said.slice(said.indexOf(")") + 2),
    markdown: [
      `# ${name}`,
      "",
      said,
      "",
      `Copy it as editable layers with \`copy({ from: "kit/${name}", parent: slide })\`, adding \`box: { x, y }\` to place it; it returns the new id in a list. Read \`kit\` for the other pieces.`,
    ].join("\n"),
  }
}

export function guide(name: string, product: Product): Guide | undefined {
  if (!name.startsWith("kit/")) {
    const root = filesDir()
    const folder = guideFolders(root, product).find((each) => nameOf(each) === name)
    return folder === undefined ? undefined : readFolder(root, folder, product)
  }
  if (guide("kit", product) === undefined) return undefined
  const page = name.slice("kit/".length)
  const detail = page.startsWith("jobs/")
    ? jobGuide(page.slice("jobs/".length))
    : (needGuide(page) ?? blockGuide(page) ?? familyGuide(page) ?? pieceGuide(page, product))
  if (detail === undefined) return undefined
  const { description, markdown } = detail
  const text = `---\nname: ${page.slice(page.lastIndexOf("/") + 1)}\ndescription: ${JSON.stringify(description)}\n---\n\n${markdown}\n`
  return {
    name,
    description,
    markdown,
    files: [guideFile(manifest, new TextEncoder().encode(text))],
    folder: "kit",
    listed: false,
  }
}
