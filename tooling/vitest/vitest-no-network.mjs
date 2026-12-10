import { afterEach } from "vitest"
import { guardNetwork } from "./no-network.mjs"

const reached = []
guardNetwork({ reached })

afterEach(() => {
  const found = reached.splice(0)
  if (found.length > 0) throw new Error([...new Set(found)].join("\n"))
})
