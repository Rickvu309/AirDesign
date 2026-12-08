import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../../scripts/git-files.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const listsNames = /"--name-(?:only|status)"/g
const keepsBothPaths = /"--no-renames"|"-M"|"merge-tree"/

const faults = worktreeFiles(root, ["scripts", ".agents/skills"])
  .filter((file) => /\.mjs$/.test(file) && !/\.test\.mjs$/.test(file))
  .flatMap((file) => {
    const source = fs.readFileSync(path.join(root, file), "utf8")
    return [...source.matchAll(listsNames)].flatMap(({ index }) => {
      const from = source.lastIndexOf("git", index)
      const to = source.slice(index).search(/[)\]]/) + index
      const call = source.slice(from, to)
      const line = source.slice(0, index).split("\n").length
      return keepsBothPaths.test(call) ? [] : [`${file}:${line}: ${call.replace(/\s+/g, " ")}`]
    })
  })

if (faults.length > 0)
  throw new Error(
    `these git calls list changed files with rename detection on, so a renamed file shows only its new path. Add "--no-renames":\n${faults.join("\n")}`,
  )
