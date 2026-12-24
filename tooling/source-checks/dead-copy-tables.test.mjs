import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { deadCopy } from "./dead-code.mjs"
import { same } from "../shared/same.mjs"

const repo = fs.mkdtempSync(path.join(os.tmpdir(), "dead-copy-tables-"))
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
  fs.writeFileSync(path.join(repo, file), text)
}
fs.mkdirSync(path.join(repo, "packages"))
execFileSync("git", ["init", "-q"], { cwd: repo })

try {
  write(
    "apps/web/src/copy/tables.ts",
    `type Words = { readonly unit: string }\nconst forEachProduct = <Copy>(say: (words: Words) => Copy): Readonly<Record<"deck" | "page", Copy>> => ({ deck: say({ unit: "slide" }), page: say({ unit: "page" }) })\nexport const tables = forEachProduct(({ unit }) => ({ indexed: unit, named: unit, planted: unit }) as const)\nexport const loaded = forEachProduct(({ unit }) => {\n  return { spread: unit, planted: unit }\n})\nexport const passed = forEachProduct(({ unit }) => ({ one: unit }))\nexport const typed = forEachProduct(({ unit }): Record<"stale" | "full", string> => ({ stale: unit, full: unit }))\n`,
  )
  write(
    "apps/web/src/table-use.ts",
    `import { passed, tables, typed } from "./copy/tables.ts"\nexport const shownIn = (product: "deck" | "page") => {\n  const words = tables[product]\n  return [tables[product].indexed, words.named, Object.values(passed[product]), typed[product].stale, tables.planted]\n}\n`,
  )
  write(
    ".agents/skills/look/bin/tables.mjs",
    `import { createRequire } from "node:module"\nconst tables = createRequire(import.meta.url)("../../../../apps/web/src/copy/tables.ts")\nexport const loaded = { ...tables.loaded.deck }\nloaded.spread\n`,
  )
  same("a key of a per-product table is unused until some screen reads it for a product", deadCopy(repo), [
    { file: "apps/web/src/copy/tables.ts", key: "tables.planted", line: 3 },
    { file: "apps/web/src/copy/tables.ts", key: "loaded.planted", line: 5 },
    { file: "apps/web/src/table-use.ts", key: "tables.planted", line: 4, missing: true },
  ])
} finally {
  fs.rmSync(repo, { recursive: true, force: true })
}
