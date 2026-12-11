import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const product = (folder) => new RegExp(`^${folder}/(?!.*(?:\\.test\\.[cm]?[jt]sx?|\\.md)$)`)

const readByTheProof = [
  product("packages"),
  product("apps/api/src"),
  product(".agents/skills/verify-airdesign/bin"),
  /^apps\/api\/fonts\//,
  /^apps\/[^/]+\/package\.json$/,
  /^tooling\/pdf\/font-shelf\.mjs$/,
  /^tooling\/shared\/package-build\.mjs$/,
  /^tooling\/(?:ci\/offline|vitest\/no-network)\.mjs$/,
  /^tooling\/test-selection\/block-proof\.mjs$/,
  /^\.github\/workflows\/block-proof\.yml$/,
  /^\.github\/actions\/playwright\//,
  /^(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.node-version)$/,
]

const reachesManyBlocks = [
  product("packages/taste/src/parts"),
  product("packages/doom/src/layout"),
  /^packages\/taste\/src\/older-drawing\.ts$/,
  product("packages/taste/src/saved-decks"),
]

const blockFile = /^packages\/taste\/src\/blocks\/[^/]+\/([^/]+)\/(?!.*\.test\.[cm]?[jt]sx?$)/

export const blockProofReads = (changed) =>
  changed === null
    ? "the change could not be read"
    : changed.find((file) => readByTheProof.some((pattern) => pattern.test(file)))

const blockName = (root, folder) => {
  const read = (file) => {
    try {
      return fs.readFileSync(path.join(root, folder, file), "utf8")
    } catch {
      return undefined
    }
  }
  const data = read("block.json")
  if (data !== undefined) return JSON.parse(data).definition
  return /defineBlock\(\{\s*name: "([^"]+)"/.exec(read("block.ts") ?? "")?.[1] ?? path.basename(folder)
}

export const blockProofCommand = (root, changed) => {
  const many = changed.find((file) => reachesManyBlocks.some((pattern) => pattern.test(file)))
  if (many !== undefined) return `pnpm prove --set BLOCK, since ${many} reaches many blocks`
  const folders = [
    ...new Set(changed.flatMap((file) => (blockFile.test(file) ? [file.split("/").slice(0, 6).join("/")] : []))),
  ].filter((folder) => fs.existsSync(path.join(root, folder)))
  if (folders.length === 0) return undefined
  return `pnpm prove --block ${[...new Set(folders.map((folder) => blockName(root, folder)))].sort().join(",")}`
}

export const blockProofLine = (root, changed) => {
  const command = blockProofCommand(root, changed)
  return command === undefined ? undefined : `the block proof on main after merge (run it here first: ${command})`
}

export const pushReads = (root, before) => {
  const listed = /^0*$/.test(before ?? "")
    ? { status: 1 }
    : spawnSync("git", ["diff", "--name-only", "--no-renames", `${before}..HEAD`], { cwd: root, encoding: "utf8" })
  const file = blockProofReads(listed.status === 0 ? listed.stdout.split("\n").filter(Boolean) : null)
  return file === undefined
    ? { reads: false, said: "the block proof skips: this push changes nothing it reads" }
    : { reads: true, said: `the block proof runs: ${file}` }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { reads, said } = pushReads(process.cwd(), process.argv[2])
  console.error(said)
  console.log(`reads=${String(reads)}`)
}
