import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { catalog, projectTools, viewTools } from "@airdesign/catalog"
import { guides } from "@airdesign/taste"
import { expect, it } from "vitest"

import { settings } from "./platform/settings-table.js"
import { routes } from "./server.js"

const root = new URL("../../../", import.meta.url)
const command = "pnpm regen --only site-docs"
const page = (name: string) => readFileSync(new URL(`apps/site/src/docs/${name}.md`, root), "utf8")
const source = (file: string) => readFileSync(new URL(file, root), "utf8")
const stale = `a docs page is stale: run ${command}`

it(`keeps the docs pages for tools, routes and settings equal to the code (${command})`, () => {
  const check = spawnSync(process.execPath, ["tooling/regen/regen.mjs", "--check", "--only", "site-docs"], {
    cwd: root,
    encoding: "utf8",
  })
  expect(`${check.stdout}${check.stderr}`, stale).toMatch(/regen --check: \d+ fresh\n$/)
  expect(check.status).toBe(0)
}, 60_000)

it("reads the route table, the settings table and the catalog the pages come from", () => {
  expect(source("apps/api/src/server.ts")).toContain("export const routes")
  expect(source("apps/api/src/platform/settings-table.ts")).toContain("export const settings")
  expect(source("packages/catalog/src/index.ts")).toContain("projectTools")
})

it("lists every route the server answers, and marks what each needs from a caller", () => {
  const rows = page("routes")
  for (const route of routes) expect(rows, stale).toContain(` | \`${route.path}\` |\n`)
  expect(rows).toContain("| POST | our page | yes | `/decks/list` |")
  expect(rows).toContain("| POST | our page | yes | `/doom/edit` |")
  expect(rows).toContain("| POST | our page | no | `/sign-in/email` |")
  expect(rows).toContain("| GET | anyone | no | `/health` |")
  expect(rows).toContain("| any | agent | yes | `/mcp` |")
  expect(rows).toContain("| POST | link or token | link or token | `/smoke/session` |")
  expect(rows).toContain("| GET | link or token | link or token | `/decks/present/fold` |")
})

it("lists every tool with its title, every listed guide and every setting", () => {
  const tools = page("tools")
  for (const tool of projectTools(catalog)) expect(tools, stale).toContain(`## ${tool.name}\n\n**${tool.title}.**`)
  for (const name of Object.values(viewTools)) expect(tools, stale).toContain(`\`${name}\``)
  for (const guide of guides("deck").filter((each) => each.listed))
    expect(tools, stale).toContain(`| \`${guide.name}\` |`)
  const listed = page("settings")
  for (const setting of settings) expect(listed, stale).toContain(`### ${setting.name}\n`)
})
