import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const moved = fileURLToPath(new URL("../tooling/gate/pre-commit.mjs", import.meta.url))
process.exit(spawnSync(process.execPath, [moved, ...process.argv.slice(2)], { stdio: "inherit" }).status ?? 1)
