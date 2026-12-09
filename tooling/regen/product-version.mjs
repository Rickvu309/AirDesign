import fs from "node:fs"
import path from "node:path"

export const versionFile = "packages/catalog/src/product-version.ts"

const rootVersion = (root) => JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version
const source = (version) => `export const productVersion = ${JSON.stringify(version)}\n`

export const versionStale = (root) => {
  const file = path.join(root, versionFile)
  if (!fs.existsSync(file)) return [{ file: versionFile, why: "is missing" }]
  const version = rootVersion(root)
  return fs.readFileSync(file, "utf8") === source(version)
    ? []
    : [{ file: versionFile, why: `does not say ${version}` }]
}

export const writeVersion = (root) => {
  fs.writeFileSync(path.join(root, versionFile), source(rootVersion(root)))
}
