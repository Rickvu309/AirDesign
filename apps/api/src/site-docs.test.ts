import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const root = new URL("../../../", import.meta.url)
const command = "pnpm regen --only site-docs"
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

it("marks what a route needs from its caller on the routes page", () => {
  const rows = source("apps/site/src/docs/routes.md")
  expect(rows).toContain("| POST | our page | yes | `/decks/list` |")
  expect(rows).toContain("| POST | our page | yes | `/doom/edit` |")
  expect(rows).toContain("| POST | our page | no | `/sign-in/email` |")
  expect(rows).toContain("| GET | anyone | no | `/health` |")
  expect(rows).toContain("| any | agent | yes | `/mcp` |")
  expect(rows).toContain("| POST | link or token | link or token | `/smoke/session` |")
  expect(rows).toContain("| GET | link or token | link or token | `/decks/present/fold` |")
})
