import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const extensions = new Set([
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".json",
  ".jsonc",
  ".json5",
  ".css",
  ".scss",
  ".less",
  ".html",
  ".vue",
  ".md",
  ".mdx",
  ".yaml",
  ".yml",
  ".graphql",
  ".gql",
  ".astro",
])

const scripts = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts"])

const parser = await import("oxc-parser").catch(() => undefined)
const lint = await import("../tooling/oxlint-plugin-airdesign/rules/no-comments.js").catch(() => undefined)

export const commentLines = (file, source) => {
  if (parser === undefined || lint === undefined) return []
  const parsed = parser.parseSync(file, source)
  if (parsed.errors.length > 0) return []
  return parsed.comments
    .filter((comment) => !(lint.isTsExpectError(comment) && lint.allowsTsExpectError(file)))
    .map((comment) => source.slice(0, comment.start).split("\n").length)
}

const gateNote = "The gate's format step checks it before any push."

export const unparsed = (output, batch) => {
  const named = new Set([...output.matchAll(/-\[(?:\.\/)?([^\]]+?):\d+:\d+\]/g)].map(([, file]) => file))
  return batch.filter((file) => named.has(file))
}

const leftOf = (whole, format) => format(whole) ?? whole.filter((file) => (format([file]) ?? [file]).length > 0)

export const formatWhole = (whole, format) => {
  if (whole.length === 0) return { formatted: [], left: [] }
  const left = leftOf(whole, format)
  return { formatted: whole.filter((file) => !left.includes(file)), left }
}

export const formatStaged = (root, say = (line) => console.error(line)) => {
  const formatter = path.join(root, "node_modules", ".bin", "oxfmt")
  if (!fs.existsSync(formatter)) return
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  const files = git("diff", "--cached", "--name-only", "--no-renames", "--diff-filter=ACMR", "-z")
    .split("\0")
    .filter((file) => extensions.has(path.extname(file)))
  const unstaged = new Set(git("diff", "--name-only", "--no-renames", "-z").split("\0"))
  const whole = []
  for (const file of files) {
    if (fs.existsSync(path.join(root, file)) && fs.lstatSync(path.join(root, file)).isSymbolicLink()) continue
    if (!unstaged.has(file)) {
      whole.push(file)
      continue
    }
    const staged = git("show", `:${file}`)
    const formatted = spawnSync(formatter, ["--stdin-filepath", file], { cwd: root, input: staged, encoding: "utf8" })
    if (formatted.status !== 0 || formatted.stdout !== staged)
      say(`left ${file} as staged: it has unstaged changes. ${gateNote}`)
  }
  const { formatted, left } = formatWhole(whole, (batch) => {
    const run = spawnSync(formatter, ["--no-error-on-unmatched-pattern", ...batch.map((file) => `./${file}`)], {
      cwd: root,
      encoding: "utf8",
    })
    if (run.status === 0) return []
    const named = unparsed(`${run.stdout}${run.stderr}`, batch)
    return named.length > 0 ? named : undefined
  })
  for (const file of left) say(`left ${file} as staged: it does not parse yet. ${gateNote}`)
  if (formatted.length > 0) git("add", "--", ...formatted)
  for (const file of files.filter((each) => scripts.has(path.extname(each)))) {
    let lines = []
    try {
      lines = commentLines(file, git("show", `:${file}`))
    } catch {
      continue
    }
    for (const line of lines)
      say(`${file}:${line}: a comment; the gate's lint refuses it, so remove it before you push.`)
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  formatStaged(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."))
}
