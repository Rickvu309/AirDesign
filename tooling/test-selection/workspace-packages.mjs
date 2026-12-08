import fs from "node:fs"
import path from "node:path"

export const ownerOf = (file, packages) =>
  packages.filter((pkg) => file.startsWith(`${pkg.dir}/`)).sort((a, b) => b.dir.length - a.dir.length)[0]

export const shipped = (file, packages) => {
  const owner = ownerOf(file, packages)
  const inside = owner && file.slice(owner.dir.length + 1)
  return owner?.ships?.some((entry) => path.posix.matchesGlob(inside, `${entry}{,/**}`)) ?? false
}

const workspaceDirs = (root, files) => {
  const patterns = []
  let inPackages = false
  for (const line of fs.readFileSync(path.join(root, "pnpm-workspace.yaml"), "utf8").split("\n")) {
    if (/^\S/.test(line)) inPackages = line.startsWith("packages:")
    const entry = inPackages && line.match(/^\s+-\s+["']?([^"'\s]+)/)
    if (entry) patterns.push(entry[1])
  }
  return files
    .filter((file) => file.endsWith("/package.json"))
    .map((file) => path.posix.dirname(file))
    .filter((dir) => patterns.some((pattern) => path.posix.matchesGlob(dir, pattern)))
}

export const readPackages = (root, files) =>
  workspaceDirs(root, files).map((dir) => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, dir, "package.json"), "utf8"))
    const deps = { ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies }
    return {
      name: manifest.name,
      dir,
      deps: Object.keys(deps).filter((dep) => String(deps[dep]).startsWith("workspace:")),
      ships: (manifest.files ?? []).filter((entry) => entry !== "dist"),
    }
  })
