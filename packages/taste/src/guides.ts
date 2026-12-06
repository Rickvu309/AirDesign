import { familyGuide, needGuide, needMap } from "./blocks/catalog-guides.js"
import { blockGuide } from "./blocks/index.js"
import { exhibitSheet } from "./exhibit-sheet.js"
import { jobGuide } from "./job-guides.js"
import { jobMap } from "./blocks/slide-jobs.js"
import { filesDir, fs, nodePath } from "./package-files.js"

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
  readonly written: string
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

function readFolder(root: string, folderPath: string): Guide {
  const dir = nodePath().join(root, folderPath)
  const paths = filesUnder(dir).sort((a, b) => (a === manifest ? -1 : b === manifest ? 1 : a < b ? -1 : 1))
  const files = paths.map((path) => {
    const bytes = new Uint8Array(fs().readFileSync(nodePath().join(dir, path)))
    return guideFile(path, bytes)
  })
  const text = new TextDecoder().decode(files[0]!.bytes)
  const name = folderPath.slice(folderPath.lastIndexOf("/") + 1)
  const matched = frontmatterPattern.exec(text)
  if (matched === null || matched[1] !== name) {
    throw new Error(`${folderPath}/${manifest} must open with "name: ${name}" and a quoted description.`)
  }
  const body = text.slice(matched[0].length).trim()
  const markdown =
    name === "kit"
      ? body.replace("{{jobs}}", jobMap).replace("{{needs}}", needMap)
      : body.replace("{{exhibits}}", exhibitSheet())
  if (name === "kit" || markdown !== body)
    files[0] = guideFile(manifest, new TextEncoder().encode(matched[0] + "\n" + markdown + "\n"))
  return {
    name,
    description: JSON.parse(matched[2]!) as string,
    markdown,
    written: body,
    files,
    folder: folderPath.split("/")[0]!,
    listed: listedFolders.includes(folderPath.split("/")[0]!),
  }
}

export function guides(): readonly Guide[] {
  const root = filesDir()
  const read = filesUnder(root)
    .filter((path) => path.endsWith(`/${manifest}`))
    .map((path) => readFolder(root, path.slice(0, -manifest.length - 1)))
    .sort((a, b) => (a.name < b.name ? -1 : 1))
  const twice = read.find((each, index) => index > 0 && read[index - 1]!.name === each.name)
  if (twice !== undefined) throw new Error(`Two guides are named "${twice.name}"; each folder name must be unique.`)
  const bodies = new Map(read.map((each) => [each.name, each.written]))
  return read.map((each) => withEmbeds(each, bodies))
}

const embed = /\{\{guide:([a-z0-9-]+)\}\}/g

export function embedded(markdown: string, bodies: ReadonlyMap<string, string>): string {
  return markdown.replace(embed, (_, name: string) => {
    const body = bodies.get(name)
    if (body === undefined) throw new Error(`No guide named "${name}" to embed.`)
    const [heading, ...rest] = body.split("\n")
    return `**${heading!.replace(/^#\s+/, "")}.** ${rest.join("\n").trim()}`
  })
}

function withEmbeds(each: Guide, bodies: ReadonlyMap<string, string>): Guide {
  if (!embed.test(each.written)) return each
  embed.lastIndex = 0
  const markdown = embedded(each.markdown, bodies)
  const manifestText = new TextDecoder().decode(each.files[0]!.bytes)
  const front = manifestText.slice(0, manifestText.indexOf("\n---\n", 4) + 5)
  const files = [guideFile(manifest, new TextEncoder().encode(`${front}\n${markdown}\n`)), ...each.files.slice(1)]
  return { ...each, markdown, files }
}

function pieceGuide(name: string) {
  const kit = guides().find((each) => each.name === "kit")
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

export function guide(name: string): Guide | undefined {
  if (!name.startsWith("kit/")) return guides().find((candidate) => candidate.name === name)
  const page = name.slice("kit/".length)
  const detail = page.startsWith("jobs/")
    ? jobGuide(page.slice("jobs/".length))
    : (needGuide(page) ?? blockGuide(page) ?? familyGuide(page) ?? pieceGuide(page))
  if (detail === undefined) return undefined
  const { description, markdown } = detail
  const text = `---\nname: ${page.slice(page.lastIndexOf("/") + 1)}\ndescription: ${JSON.stringify(description)}\n---\n\n${markdown}\n`
  return {
    name,
    description,
    markdown,
    written: markdown,
    files: [guideFile(manifest, new TextEncoder().encode(text))],
    folder: "kit",
    listed: false,
  }
}
