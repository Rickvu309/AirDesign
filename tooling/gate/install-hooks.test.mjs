import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { installHooks } from "./install-hooks.mjs"
import { same } from "../../scripts/same.mjs"

const root = fs.mkdtempSync(path.join(os.tmpdir(), "install-hooks-"))
process.on("exit", () => fs.rmSync(root, { recursive: true, force: true }))
execFileSync("git", ["init", "-q"], { cwd: root })
installHooks(root)
const hook = path.join(root, ".git/hooks/pre-push")
const marker = path.join(root, "ran.txt")
const place = (folder) => {
  fs.mkdirSync(path.join(root, folder), { recursive: true })
  fs.writeFileSync(
    path.join(root, folder, "pre-push.mjs"),
    `import fs from "node:fs"\nfs.writeFileSync(${JSON.stringify(marker)}, ${JSON.stringify(folder)})\n`,
  )
}
const ran = () => {
  fs.rmSync(marker, { force: true })
  const run = spawnSync(hook, [], { cwd: root, encoding: "utf8" })
  return [run.status, fs.existsSync(marker) ? fs.readFileSync(marker, "utf8") : run.stderr.trim()]
}

same("with no hook script in the checkout, the hook lets the push through and says so", ran(), [
  0,
  "pre-push: no gate in this checkout (tooling/gate/pre-push.mjs or scripts/pre-push.mjs), so this hook checks nothing",
])
place("scripts")
same("a checkout from before the move runs scripts/pre-push.mjs", ran(), [0, "scripts"])
place("tooling/gate")
same("a checkout after the move runs tooling/gate/pre-push.mjs", ran(), [0, "tooling/gate"])
fs.rmSync(path.join(root, "scripts"), { recursive: true })
same("and needs no scripts folder", ran(), [0, "tooling/gate"])

console.log("install-hooks tests passed")
