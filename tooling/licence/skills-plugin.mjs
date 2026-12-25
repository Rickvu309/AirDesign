import fs from "node:fs"
import path from "node:path"

import { forProduct, readBy } from "../../packages/taste/src/for-product.ts"

export const pluginRoot = "plugins/airdesign"
export const marketplaceFile = ".claude-plugin/marketplace.json"
export const guideFolder = "packages/taste/files"
export const guideGroups = ["air-mode", "playbooks", "principles", "procedures", "rules"]
const repository = "https://github.com/Rickvu309/AirDesign"
const slug = "Rickvu309/AirDesign"
const server = "https://studio.airdesign.app/mcp"
const description =
  "The guides an agent reads to design decks with AirDesign, and the AirDesign MCP server that makes and edits decks and pages."

const filesUnder = (root, folder) =>
  fs
    .readdirSync(path.join(root, folder), { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith("."))
    .flatMap((entry) =>
      entry.isDirectory()
        ? filesUnder(root, `${folder}/${entry.name}`)
        : entry.isFile()
          ? [`${folder}/${entry.name}`]
          : [],
    )
    .sort()

const guideRoots = (root) =>
  guideGroups.flatMap((group) => {
    const folder = `${guideFolder}/${group}`
    if (fs.existsSync(path.join(root, folder, "SKILL.md"))) return [folder]
    return fs
      .readdirSync(path.join(root, folder), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, folder, entry.name, "SKILL.md")))
      .map((entry) => `${folder}/${entry.name}`)
      .sort()
  })

const servedList = {
  "{{jobs}}":
    'The server fills this list in: read this page with `airdesign_read_skill({ name: "kit" })` for every slide job.',
  "{{needs}}":
    'The server fills this list in: read this page with `airdesign_read_skill({ name: "kit" })` for every need.',
}

const filled = (text) => Object.entries(servedList).reduce((done, [mark, line]) => done.replace(mark, line), text)

const readme = (version) =>
  [
    "# AirDesign skills",
    "",
    "The guides an agent reads to design decks with AirDesign, packed as an agent plugin. They are the same guides the AirDesign MCP server serves, so your agent knows them before it connects. The server also serves the guides for pages. In Claude Code the plugin also adds the AirDesign MCP server.",
    "",
    `Version ${version}, the same as AirDesign's.`,
    "",
    "## Install",
    "",
    "Claude Code:",
    "",
    "```sh",
    `claude plugin marketplace add ${slug} && claude plugin install airdesign@airdesign`,
    "```",
    "",
    "Codex:",
    "",
    "```sh",
    `codex plugin marketplace add ${slug} && codex plugin add airdesign@airdesign`,
    "```",
    "",
    `Codex takes the skills from the plugin. Connect it to the server too, with the line for Codex on [airdesign.app/mcp](https://airdesign.app/mcp). Any other agent can copy the \`skills\` folder where it reads skills, and add \`${server}\` as a remote MCP server.`,
    "",
    "## Licence",
    "",
    "MIT, in [LICENSE](LICENSE). This folder is written from the guides in `packages/taste/files` by `pnpm regen`; change the guides there.",
    "",
  ].join("\n")

export const pluginFiles = (root, { version, licence }) => {
  const files = new Map()
  for (const folder of guideRoots(root)) {
    const name = folder.slice(folder.lastIndexOf("/") + 1)
    if (!readBy(name, "deck")) continue
    const manifest = forProduct(fs.readFileSync(path.join(root, folder, "SKILL.md"), "utf8"), "deck")
    for (const file of filesUnder(root, folder)) {
      const own = file.slice(folder.length)
      const text = own === "/SKILL.md" ? filled(manifest) : fs.readFileSync(path.join(root, file), "utf8")
      files.set(`${pluginRoot}/skills/${name}${own}`, text)
    }
  }
  const plugin = {
    name: "airdesign",
    version,
    description,
    homepage: "https://airdesign.app",
    repository,
    license: "MIT",
  }
  files.set(`${pluginRoot}/.claude-plugin/plugin.json`, `${JSON.stringify(plugin, null, 2)}\n`)
  files.set(
    `${pluginRoot}/.mcp.json`,
    `${JSON.stringify({ mcpServers: { airdesign: { type: "http", url: server } } }, null, 2)}\n`,
  )
  files.set(`${pluginRoot}/README.md`, readme(version))
  files.set(`${pluginRoot}/LICENSE`, licence)
  const marketplace = {
    name: "airdesign",
    owner: { name: "AirDesign", url: "https://airdesign.app" },
    metadata: { description: "AirDesign's agent plugin.", version },
    plugins: [{ name: "airdesign", source: `./${pluginRoot}`, description, version, license: "MIT" }],
  }
  files.set(marketplaceFile, `${JSON.stringify(marketplace, null, 2)}\n`)
  return files
}

export const pluginOwns = (file) => file === marketplaceFile || file.startsWith(`${pluginRoot}/`)
