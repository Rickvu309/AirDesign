import path from "node:path"
import { fileURLToPath } from "node:url"
import { checkPacks } from "./packs-check.mjs"
import { same } from "./same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
same("the packs pass their rules and the page is current", await checkPacks(root), { status: 0, lines: [] })
same("a stale page fails", await checkPacks(root, { page: "COMMANDS.md" }), {
  status: 1,
  lines: ["COMMANDS.md is stale; run ts-packwerk docs --out COMMANDS.md"],
})

console.log("packs-check tests passed")
