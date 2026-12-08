import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll } from "vitest"

const real = { HOME: process.env["HOME"], CLAUDE_CONFIG_DIR: process.env["CLAUDE_CONFIG_DIR"] }
const home = mkdtempSync(path.join(tmpdir(), "trial-test-home-"))
mkdirSync(path.join(home, ".claude"))
process.env["HOME"] = home
process.env["CLAUDE_CONFIG_DIR"] = path.join(home, ".claude")

afterAll(() => {
  for (const [name, value] of Object.entries(real))
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  rmSync(home, { recursive: true, force: true })
})
