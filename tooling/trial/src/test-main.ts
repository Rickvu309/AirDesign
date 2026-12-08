import { runCli } from "./cli.ts"
import { installStops } from "./exec.ts"

installStops((line) => console.error(line))

process.exitCode = await runCli(
  process.argv.slice(2),
  { out: (text) => console.log(text), err: (text) => console.error(text) },
  { wiped: [] },
)
