import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { docs, findings, judge, loadWorkspace, readTodos } from "ts-packwerk"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
export const packsPage = "docs/packs.md"

export const checkPacks = async (folder, { load = loadWorkspace, page = packsPage } = {}) => {
  const workspace = await load(folder)
  if (workspace.problems.length > 0)
    return { status: 2, lines: workspace.problems.map((problem) => `config  ${problem}`) }
  const verdict = judge(findings(workspace), readTodos(folder, workspace.packs))
  const lines = [
    ...verdict.fresh.map(
      (item) => `${item.file}:${String(item.line)}:${String(item.column)}  ${item.rule}  ${item.message}`,
    ),
    ...verdict.stale.map(
      (entry) =>
        `${entry.file}  stale  ${entry.fromPack}/pack_todo.yml lists ${entry.rule} on ${entry.target}, which is fixed; run ts-packwerk update-todo`,
    ),
  ]
  const file = path.resolve(folder, page)
  if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== docs(workspace))
    lines.push(`${page} is stale; run ts-packwerk docs --out ${page}`)
  return { status: lines.length === 0 ? 0 : 1, lines }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { status, lines } = await checkPacks(root)
  for (const line of lines) console.error(line)
  process.exitCode = status
}
