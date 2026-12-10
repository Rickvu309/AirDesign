import fs from "node:fs"
import { runMutants } from "./check-mutation.mjs"
import { requestVariable } from "./mutation-within.mjs"

const { done, ...request } = JSON.parse(process.env[requestVariable])
try {
  fs.writeFileSync(done, JSON.stringify({ mutants: await runMutants({ ...request, stream: true }) }))
} catch (error) {
  fs.writeFileSync(done, JSON.stringify({ error: String(error?.message ?? error) }))
}
process.exit(0)
