import path from "node:path"
import { fileURLToPath } from "node:url"
import { loadWorkspace } from "ts-packwerk"
import { checkPacks } from "./packs-check.mjs"
import { same } from "./same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
let loads = 0
const load = (folder) => {
  loads += 1
  return loadWorkspace(folder)
}
same("the packs pass their rules and the page is current", await checkPacks(root, { load }), { status: 0, lines: [] })
same("the rules and the page come from one workspace load", loads, 1)
same("a stale page fails", await checkPacks(root, { page: "COMMANDS.md" }), {
  status: 1,
  lines: ["COMMANDS.md is stale; run ts-packwerk docs --out COMMANDS.md"],
})

console.log("packs-check tests passed")
