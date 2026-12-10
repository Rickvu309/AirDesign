import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../shared/git-files.mjs"
import { repoFloatingPins } from "../ci/pins.mjs"

const self = fileURLToPath(import.meta.url)

export const readByPlatform = [
  "Dockerfile",
  "railway.json",
  "railway.toml",
  "nixpacks.toml",
  "railpack.json",
  "Procfile",
]
const watched = new Set([".", "apps/api"])
const named = new Set(readByPlatform.map((name) => name.toLowerCase()))

export const hostingFaults = (files) =>
  files
    .filter((file) => watched.has(path.posix.dirname(file)) && named.has(path.posix.basename(file).toLowerCase()))
    .map(
      (file) =>
        `${file}: the hosting platform reads a file with this name in place of .railway/railway.ts, so the API build changes. Keep a self-host file under its self-host. name, such as self-host.${path.posix.basename(file)}.`,
    )

if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const root = path.resolve(path.dirname(self), "../..")
  const faults = hostingFaults(worktreeFiles(root))
  const floating = repoFloatingPins(root)
  for (const fault of [...faults, ...floating]) console.error(fault)
  if (faults.length > 0) console.error("The rule: tooling/source-checks/hosting-files.rule.md")
  if (floating.length > 0) console.error("The rule: tooling/ci/pins.rule.md")
  if (faults.length + floating.length > 0) process.exit(1)
}
