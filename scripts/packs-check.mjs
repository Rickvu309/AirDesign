import path from "node:path"
import { fileURLToPath } from "node:url"
import { runCli } from "ts-packwerk"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
export const packsPage = "docs/packs.md"

const run = async (argv) => {
  const out = []
  const err = []
  const status = await runCli(argv, { out: (line) => out.push(line), err: (line) => err.push(line) })
  return { status, out: out.join("\n"), err }
}

export const checkPacks = async (folder, { page = packsPage } = {}) => {
  const checked = await run(["check", "--json", "--root", folder])
  if (checked.status === 2) return { status: 2, lines: checked.err }
  const verdict = JSON.parse(checked.out)
  const lines = [
    ...verdict.fresh.map(
      (item) => `${item.file}:${String(item.line)}:${String(item.column)}  ${item.rule}  ${item.message}`,
    ),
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
