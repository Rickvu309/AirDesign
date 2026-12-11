import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { RegenError } from "./engine.mjs"

export const trustedFile = "apps/api/logos/trusted-logos.json"
export const trustedInputs = [
  "apps/api/logos/logo-set.json.gz",
  "packages/doom/src/media/**/*.ts",
  "tooling/regen/trusted-logos.mjs",
  "tooling/regen/trusted-logos-facts.mjs",
]

const made = (root) => {
  const run = spawnSync(
    process.execPath,
    ["--import", "./apps/api/src/source-hooks.ts", "tooling/regen/trusted-logos-facts.mjs"],
    { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  )
  if (run.status !== 0) throw new RegenError(`trusted logos could not be listed: ${run.stderr.slice(0, 400)}`)
  return run.stdout
}

export const trustedStale = (root) => {
  const file = path.join(root, trustedFile)
  if (!fs.existsSync(file)) return [{ file: trustedFile, why: "is missing" }]
  return fs.readFileSync(file, "utf8") === made(root)
    ? []
    : [{ file: trustedFile, why: "does not list the bundled logos' signatures" }]
}

export const writeTrusted = (root) => {
  fs.writeFileSync(path.join(root, trustedFile), made(root))
}
