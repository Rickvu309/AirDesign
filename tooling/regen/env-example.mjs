import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

export const exampleFile = ".env.example"
export const settingsFile = "apps/api/src/platform/settings-table.ts"

const rendered = async (root) => {
  await import("../../apps/api/src/source-hooks.ts")
  const { envExample } = await import(pathToFileURL(path.join(root, settingsFile)).href)
  return envExample()
}

export const exampleStale = async (root) => {
  const file = path.join(root, exampleFile)
  if (!fs.existsSync(file)) return [{ file: exampleFile, why: "is missing" }]
  return fs.readFileSync(file, "utf8") === (await rendered(root))
    ? []
    : [{ file: exampleFile, why: `differs from the settings in ${settingsFile}` }]
}

export const writeExample = async (root) => {
  fs.writeFileSync(path.join(root, exampleFile), await rendered(root))
}
