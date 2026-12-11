import { guardNetwork } from "../vitest/no-network.mjs"

const reached = []
guardNetwork({ reached })

process.on("exit", () => {
  if (reached.length === 0) return
  process.stderr.write(`${[...new Set(reached)].join("\n")}\n`)
  process.exitCode = 1
})
