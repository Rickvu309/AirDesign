import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { runCli } from "ts-packwerk"
import { parse } from "yaml"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
export const packsPage = "docs/packs.md"

const run = async (argv) => {
  const out = []
  const err = []
  const status = await runCli(argv, { out: (line) => out.push(line), err: (line) => err.push(line) })
  return { status, out: out.join("\n"), err }
}

const rootAdvice =
  "only a config file a tool needs there joins the root pack.yml layout, and source goes in a pack (tooling/boundaries/packs-check.rule.md)"

const rootMessage = (message) => {
  const parts = message.split("; ")
  return [parts[0], rootAdvice, ...parts.slice(1).filter((part) => !part.startsWith("add an entry"))].join("; ")
}

const budgetMessage = (item) =>
  `${item.message}; when a feature needs the names, say why in the pull request body (tooling/boundaries/packs-check.rule.md)`

const unitAdvice = (folder, pack) =>
  parse(readFileSync(path.join(folder, pack, "pack.yml"), "utf8"))?.metadata?.unit_advice

const messageOf = (item, folder) => {
  if (item.rule === "layout" && item.fromPack === ".") return rootMessage(item.message)
  if (item.rule === "unit") {
    const advice = unitAdvice(folder, item.fromPack)
    return advice === undefined ? item.message : `${item.message}; ${advice}`
  }
  if (item.rule === "door_budget") return budgetMessage(item)
  return item.message
}

export const findingLine = (item, folder = root) => {
  const message = messageOf(item, folder)
  return `${item.file}:${String(item.line)}:${String(item.column)}  ${item.rule}  ${message}`
}

export const checkPacks = async (folder, { page = packsPage } = {}) => {
  const checked = await run(["check", "--json", "--root", folder])
  if (checked.status === 2) return { status: 2, lines: checked.err }
  const verdict = JSON.parse(checked.out)
  const lines = [
    ...verdict.fresh.map((item) => findingLine(item, folder)),
    ...verdict.stale.map((entry) =>
      entry.rule === "home"
        ? `${entry.file}  stale  packwerk_todo.yml lists ${entry.file}, which now has a home or is gone; run ts-packwerk update-todo`
        : `${entry.file}  stale  ${entry.fromPack}/pack_todo.yml lists ${entry.rule} on ${entry.target}, which is fixed; run ts-packwerk update-todo`,
    ),
  ]
  const docs = await run(["docs", "--check", "--out", page, "--root", folder])
  if (docs.status !== 0) lines.push(...docs.err)
  return { status: lines.length === 0 ? 0 : 1, lines }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { status, lines } = await checkPacks(root)
  for (const line of lines) console.error(line)
  process.exitCode = status
}
