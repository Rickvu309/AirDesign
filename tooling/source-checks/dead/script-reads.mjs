import fs from "node:fs"
import path from "node:path"

const namedFile =
  /(?<!(?:import\s*\(|from|require\s*\()\s*)["'`](?:[^"'`\s]*\/)?([a-z0-9]+(?:-[a-z0-9]+)+)\.(?:js|ts|tsx|mjs)["'`]/g

export const namedStems = (root, files) =>
  new Set(
    files.flatMap((file) =>
      [...fs.readFileSync(path.join(root, file), "utf8").matchAll(namedFile)].map(([, stem]) => stem),
    ),
  )

export const readNames = (text) => {
  const words = new Set()
  for (const match of text.matchAll(/(?<!\.)\.([A-Za-z_$][A-Za-z0-9_$]*)/g)) words.add(match[1])
  for (const match of text.matchAll(/\{([^}]+)\}\s*=\s*await\s+packageBuild\(/g))
    for (const word of match[1].match(/[A-Za-z_$][A-Za-z0-9_$]*/g) ?? []) words.add(word)
  return words
}

export const modulesIn = (text, folders) => [
  ...[...text.matchAll(/(packages|apps)\/([a-z-]+)\/dist\/([A-Za-z0-9_./-]+)\.js/g)].map(
    ([, top, name, rest]) => `${top}/${name}/src/${rest}`,
  ),
  ...[...text.matchAll(/packageBuild\([^,()]+,\s*"(@airdesign\/[a-z-]+)"(?:,\s*"([A-Za-z0-9_./-]+)\.js")?/g)]
    .filter(([, name]) => folders.has(name))
    .map(([, name, file]) => `${folders.get(name)}/src/${file ?? "index"}`),
]
