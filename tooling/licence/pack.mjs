import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { secretShapes } from "../release/changelog.mjs"
import { answerFaults, licenceFaults } from "./licence.mjs"
import { pluginRoot } from "./skills-plugin.mjs"

const shipped =
  /^(?:LICENSE|README\.md|\.mcp\.json|\.claude-plugin\/plugin\.json|skills\/[a-z0-9-]+\/[A-Za-z0-9-]+(?:\/[A-Za-z0-9-]+)*\.(?:md|json))$/
const privateWords = /(?:^|\/)(?:verdicts?|judges?|gold|fixtures|testing|cards)(?:\/|$)/
const privateText = [/\/home\/[a-z]/, /\/Users\/[A-Za-z]/, /ANTHROPIC_(?:API_KEY|AUTH_TOKEN)\s*=/]

export const packFaults = (entries) =>
  entries.flatMap(({ file, text }) => [
    ...(shipped.test(file) ? [] : [`${file} is not a file the plugin ships`]),
    ...(privateWords.test(file) ? [`${file} looks like a judge, test or card file`] : []),
    ...[...secretShapes, ...privateText]
      .filter((shape) => shape.test(text))
      .map((shape) => `${file} holds text shaped like ${String(shape)}`),
  ])

const git = (root, args, options = {}) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, ...options })

export const packPlugin = ({ root, out }) => {
  const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version
  const tree = `HEAD:${pluginRoot}`
  const files = git(root, ["ls-tree", "-r", "--name-only", tree]).split("\n").filter(Boolean)
  const entries = files.map((file) => ({ file, text: git(root, ["show", `${tree}/${file}`]) }))
  fs.mkdirSync(out, { recursive: true })
  const archive = path.join(out, `airdesign-plugin-${version}.tar.gz`)
  git(root, ["archive", "--format=tar.gz", "--prefix=airdesign/", "-o", archive, tree])
  return {
    archive,
    version,
    files: files.length,
    bytes: fs.statSync(archive).size,
    faults: [...packFaults(entries), ...licenceFaults(root), ...answerFaults(root)],
  }
}

export const packReport = ({ archive, version, files, bytes, faults }) =>
  [
    `Packed the skills plugin ${version}: ${String(files)} files, ${(bytes / 1024).toFixed(1)} KB, in ${archive}. Nothing was published.`,
    ...(faults.length === 0
      ? ["It is ready to publish."]
      : ["It is not ready to publish:", ...faults.map((fault) => `  ${fault}`)]),
    "",
    "Publishing is the owner's step, once main holds this version:",
    `  claude plugin tag ${pluginRoot}`,
    "  git push origin airdesign--v" + version,
    "Agents then install it from GitHub with the commands in plugins/airdesign/README.md.",
  ].join("\n")
