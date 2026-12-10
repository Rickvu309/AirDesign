import fs from "node:fs"
import { factsOf } from "./site-docs.mjs"

await import("../../apps/api/src/source-hooks.ts")
const { catalog, projectTools, toolInputSchema } = await import("@airdesign/catalog")
const { guides } = await import("@airdesign/agent")
const { routes } = await import("../../apps/api/src/server.ts")
const { settings } = await import("../../apps/api/src/platform/settings-table.ts")

const facts = await factsOf({
  routes,
  tools: projectTools(catalog),
  inputSchemaOf: toolInputSchema,
  guides: guides(),
  settings,
})
fs.writeSync(1, JSON.stringify(facts))
process.exit(0)
