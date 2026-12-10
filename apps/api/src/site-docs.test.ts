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

it(`keeps the docs pages for tools, routes and settings equal to the code (${command})`, () => {
  const check = spawnSync(process.execPath, ["tooling/regen/regen.mjs", "--check", "--only", "site-docs"], {
    cwd: root,
    encoding: "utf8",
  })
  expect(`${check.stdout}${check.stderr}`, `a docs page is stale: run ${command}`).toMatch(
    /regen --check: \d+ fresh\n$/,
  )
  expect(check.status).toBe(0)
}, 60_000)

it("lists every route the server answers, and marks what each needs from a caller", () => {
  const rows = page("routes")
  for (const route of routes) expect(rows).toContain(` | \`${route.path}\` |\n`)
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
  for (const tool of projectTools(catalog)) expect(tools).toContain(`## ${tool.name}\n\n**${tool.title}.**`)
  for (const name of Object.values(viewTools)) expect(tools).toContain(`\`${name}\``)
  for (const guide of guides().filter((each) => each.listed)) expect(tools).toContain(`| \`${guide.name}\` |`)
  const listed = page("settings")
  for (const setting of settings) expect(listed).toContain(`### ${setting.name}\n`)
})
