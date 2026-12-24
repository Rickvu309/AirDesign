import fs from "node:fs"
import { parse } from "yaml"
import { factsOf } from "./site-docs.mjs"

await import("../../apps/api/src/source-hooks.ts")
const { catalog, projectTools, toolInputSchema, viewTools } = await import("@airdesign/catalog")
const { guides } = await import("@airdesign/taste")
const { routes } = await import("../../apps/api/src/server.ts")
const { settings } = await import("../../apps/api/src/platform/settings-table.ts")

const composed = parse(fs.readFileSync(new URL("../../compose.yaml", import.meta.url), "utf8")).services.app.environment
const facts = await factsOf({
  routes,
  tools: projectTools(catalog),
  appTools: Object.values(viewTools),
  inputSchemaOf: toolInputSchema,
  guides: guides("deck"),
  settings,
  composeSets: Object.entries(composed)
    .filter(([, value]) => !String(value).includes("${"))
    .map(([name]) => name),
})
fs.writeSync(1, JSON.stringify(facts))
process.exit(0)
