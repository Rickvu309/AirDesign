import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { same } from "../shared/same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "boundaries-link-"))
const link = path.join(folder, "checkout")
fs.symlinkSync(root, link)
const run = spawnSync(process.execPath, [path.join(link, "tooling/boundaries/check-boundaries.mjs")], {
  cwd: link,
  env: { ...process.env, PWD: link },
  encoding: "utf8",
})
fs.rmSync(folder, { recursive: true })
same("the fixtures fail on their listed lines in a checkout reached through a link", [run.status, run.stderr], [0, ""])
console.log("check-boundaries: passes in a checkout reached through a link")
