import { spawnSync } from "node:child_process"
import { expect, it } from "vitest"

const root = new URL("../../../", import.meta.url)
const command = "pnpm regen --only trusted-logos"

it(`keeps the list of bundled logo signatures equal to the logo set (${command})`, () => {
  const check = spawnSync(process.execPath, ["tooling/regen/regen.mjs", "--check", "--only", "trusted-logos"], {
    cwd: root,
    encoding: "utf8",
  })
  expect(`${check.stdout}${check.stderr}`, `the trusted logo list is stale: run ${command}`).toMatch(
    /regen --check: \d+ fresh\n$/,
  )
  expect(check.status).toBe(0)
}, 120_000)
