import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../../scripts/git-files.mjs"

export const comparePaths = (left, right) => (left < right ? -1 : left > right ? 1 : 0)

export const referencePath = (item) => (typeof item === "string" ? item : (item?.path ?? ""))

export const sortedReferences = (references) =>
  [...(Array.isArray(references) ? references : [])].sort((left, right) =>
    comparePaths(referencePath(left), referencePath(right)),
  )

export const referenceOrderMessage = "Sort the references in tsconfig.json by path."

export const unsortedReferences = (references) => {
  const paths = (Array.isArray(references) ? references : []).map(referencePath)
  const sorted = [...paths].sort(comparePaths)
  if (paths.every((item, index) => item === sorted[index])) return []
  return [referenceOrderMessage]
}

export const referenceFolders = ["apps", "packages", "tooling"]

const composite = (root, project, configs) => {
  const file = path.posix.join(project, "tsconfig.json")
  if (!configs.has(file)) return false
  return JSON.parse(readFileSync(path.join(root, file), "utf8")).compilerOptions?.composite === true
}

const jsonOf = (file) => JSON.parse(readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""))

const referenced = (root, project, configsByProject) =>
  (configsByProject.get(project) ?? [])
    .flatMap((file) => jsonOf(path.join(root, file)).references ?? [])
    .map((item) => path.relative(root, path.resolve(root, project, referencePath(item))) || ".")
    .filter((folder) => configsByProject.get(folder)?.includes(path.posix.join(folder, "tsconfig.json")))

const reached = (root, project, configsByProject, seen = new Set()) => {
  for (const folder of referenced(root, project, configsByProject)) {
    if (seen.has(folder)) continue
    seen.add(folder)
    reached(root, folder, configsByProject, seen)
  }
  return seen
}

export const unbuiltDependencies = (root) => {
  const configs = worktreeFiles(root, [":(glob)**/tsconfig*.json"])
  const configSet = new Set(configs)
  const configsByProject = Map.groupBy(configs, (file) => path.posix.dirname(file))
  return worktreeFiles(
    root,
    referenceFolders.map((folder) => `:(glob)${folder}/*/package.json`),
  ).flatMap((file) => {
    const project = path.posix.dirname(file)
    const manifest = path.join(root, file)
    const { scripts = {}, dependencies = {}, devDependencies = {} } = jsonOf(manifest)
    if (!/\btsc -b\b/.test(scripts.build ?? "")) return []
    const built = reached(root, project, configsByProject)
    return Object.keys({ ...dependencies, ...devDependencies })
      .filter((name) => name.startsWith("@"))
      .map((name) => path.posix.join("packages", name.split("/")[1] ?? ""))
      .filter((folder) => composite(root, folder, configSet) && !built.has(folder))
      .map((folder) => {
        const target = path.posix.relative(project, folder)
        return `${project} depends on ${folder} but no tsconfig reference builds it. Add { "path": "${target}" }.`
      })
  })
}

export const handKeptMessage =
  "tsconfig.json lists references by hand. Delete them: pnpm typecheck builds the root project and every project under apps/ and packages/."

export const handKeptReferences = (tsconfig) =>
  tsconfig !== null && typeof tsconfig === "object" && "references" in tsconfig ? [handKeptMessage] : []

export const workspaceRoot = (start) => {
  let dir = path.resolve(start)
  for (;;) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) return undefined
    dir = parent
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = workspaceRoot(process.cwd())
  if (root === undefined) {
    console.error("pnpm-workspace.yaml not found")
    process.exit(1)
  }
  const tsconfig = JSON.parse(readFileSync(path.join(root, "tsconfig.json"), "utf8"))
  const problems = [
    ...handKeptReferences(tsconfig),
    ...unsortedReferences(tsconfig.references),
    ...unbuiltDependencies(root),
  ]
  if (problems.length > 0) {
    console.error(problems.join("\n"))
    process.exit(1)
  }
}
