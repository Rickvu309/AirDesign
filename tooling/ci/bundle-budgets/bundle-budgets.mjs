import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"

export const budgets = { deckViewGzip: 251613, sharedChunks: 2123 }

export const budgetsFile = "tooling/ci/bundle-budgets/bundle-budgets.mjs"
export const command = "pnpm bundle-budgets"
const vlq = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
const webFolder = "apps/web"
const contributorLimit = 8

export const deckViewScripts = (dist) =>
  [
    ...fs.readFileSync(path.join(dist, "deck-view.html"), "utf8").matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g),
  ].flatMap(([, file]) => (file === undefined ? [] : [file]))

export const gzipBytes = (code) => gzipSync(code, { level: 9 }).length

export const deckViewGzip = (dist) => {
  const scripts = deckViewScripts(dist)
  const total = scripts.reduce((sum, file) => sum + gzipBytes(fs.readFileSync(path.join(dist, file))), 0)
  return { total, files: scripts.length }
}

export const sharedChunkCount = (dist) => {
  const scripts = fs.readdirSync(path.join(dist, "assets")).filter((file) => file.endsWith(".js"))
  const deckView = scripts.filter((file) => /^deck-view-[\w-]{8}\.js$/.test(file))
  const blocks = scripts.filter((file) => /^block-[a-z0-9-]+-[\w-]{8}\.js$/.test(file))
  return scripts.length - deckView.length - blocks.length
}

const webDependencyFolders = (root) => {
  const folders = new Map()
  for (const parent of ["apps", "packages"])
    for (const name of fs.readdirSync(path.join(root, parent))) {
      const manifest = path.join(root, parent, name, "package.json")
      if (fs.existsSync(manifest)) folders.set(JSON.parse(fs.readFileSync(manifest, "utf8")).name, `${parent}/${name}`)
    }
  const reached = new Set([webFolder])
  for (const folder of reached) {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, folder, "package.json"), "utf8"))
    for (const [name, version] of Object.entries(manifest.dependencies ?? {}))
      if (String(version).startsWith("workspace:") && folders.has(name)) reached.add(folders.get(name))
  }
  return reached
}

export const reachesWebBuild = (root, packages = []) => {
  const inputs = webDependencyFolders(root)
  return packages.some((folder) => inputs.has(folder))
}

export const largestGrowth = (head, base, limit = contributorLimit) =>
  [...new Set([...Object.keys(head), ...Object.keys(base)])]
    .map((name) => ({ name, bytes: (head[name] ?? 0) - (base[name] ?? 0) }))
    .filter(({ bytes }) => bytes > 0)
    .sort((left, right) => right.bytes - left.bytes || left.name.localeCompare(right.name))
    .slice(0, limit)

const grouped = (value) => value.toLocaleString("en-US")

export const verdictLines = ({ gzip, chunks, limits = budgets, growth, base }) => {
  const lines = [
    `deck view entry: ${String(gzip.total)} bytes gzip in ${String(gzip.files)} files, limit ${String(limits.deckViewGzip)}`,
    `shared chunks: ${String(chunks)}, limit ${String(limits.sharedChunks)}`,
  ]
  const over = gzip.total - limits.deckViewGzip
  const extra = chunks - limits.sharedChunks
  if (over <= 0 && extra <= 0)
    return {
      lines: [...lines, "bundle budgets: within both, the same numbers CI's browser part measures"],
      over: false,
    }
  const faults = [
    ...(over > 0
      ? [`the deck view entry is ${grouped(over)} bytes gzip over its budget of ${grouped(limits.deckViewGzip)}`]
      : []),
    ...(extra > 0
      ? [
          `the web build has ${String(extra)} more shared chunk${extra === 1 ? "" : "s"} than its cap of ${String(limits.sharedChunks)}: fold a new file into an existing file of its pack`,
        ]
      : []),
  ]
  const contributors =
    growth === undefined
      ? []
      : growth.length === 0
        ? [`no module of the deck view grew against ${base}`]
        : [
            `largest growth against ${base}, raw bytes before gzip:`,
            ...growth.map(({ name, bytes }) => `  +${grouped(bytes)} ${name}`),
          ]
  return {
    lines: [
      ...lines,
      ...faults,
      ...contributors,
      `When the growth is meant, run ${command} --raise, which writes these numbers into ${budgetsFile}, and say why in the commit. Otherwise shrink what grew.`,
    ],
    over: true,
  }
}

export const raisedBudgets = ({ gzip, chunks }, limits = budgets) => ({
  deckViewGzip: Math.max(gzip.total, limits.deckViewGzip),
  sharedChunks: Math.max(chunks, limits.sharedChunks),
})

export const raisedSource = (source, raised) =>
  source
    .replace(/deckViewGzip: \d+/, `deckViewGzip: ${String(raised.deckViewGzip)}`)
    .replace(/sharedChunks: \d+/, `sharedChunks: ${String(raised.sharedChunks)}`)

export const raisedLines = (raised, limits = budgets) => {
  const moved = Object.keys(raised).filter((name) => raised[name] !== limits[name])
  return moved.length === 0
    ? ["both budgets hold: nothing to raise"]
    : [
        ...moved.map((name) => `${name}: ${String(limits[name])} -> ${String(raised[name])}`),
        `wrote into ${budgetsFile}; say why in the commit`,
      ]
}

export const buildModeFault = (env) =>
  (env.NODE_ENV ?? "production") === "production"
    ? undefined
    : `NODE_ENV=${env.NODE_ENV} builds a different web bundle than CI's: unset NODE_ENV and run ${command} --build`

const segments = (line) =>
  line
    .split(",")
    .filter(Boolean)
    .map((segment) => {
      const fields = []
      let value = 0
      let shift = 0
      for (const letter of segment) {
        const digit = vlq.indexOf(letter)
        value += (digit & 31) << shift
        shift += 5
        if ((digit & 32) === 0) {
          fields.push(value & 1 ? -(value >>> 1) : value >>> 1)
          value = 0
          shift = 0
        }
      }
      return fields
    })

export const sourceSizes = (code, map) => {
  const sizes = {}
  const lines = code.split("\n")
  let source = 0
  map.mappings.split(";").forEach((mapped, at) => {
    const length = lines[at]?.length ?? 0
    const found = segments(mapped)
    let column = 0
    found.forEach((fields, index) => {
      column += fields[0]
      if (fields.length > 1) source += fields[1]
      const end = index + 1 < found.length ? column + found[index + 1][0] : length
      const name = fields.length > 1 ? (map.sources[source] ?? "(unmapped)") : "(unmapped)"
      sizes[name] = (sizes[name] ?? 0) + Math.max(0, end - column)
    })
  })
  return sizes
}

export const moduleSizes = (dist, root = path.resolve(dist, "..", "..", "..")) => {
  const sizes = {}
  for (const file of deckViewScripts(dist)) {
    const mapFile = path.join(dist, `${file}.map`)
    if (!fs.existsSync(mapFile)) continue
    const named = (source) =>
      source === "(unmapped)" ? source : path.relative(root, path.resolve(path.dirname(mapFile), source))
    const found = sourceSizes(
      fs.readFileSync(path.join(dist, file), "utf8"),
      JSON.parse(fs.readFileSync(mapFile, "utf8")),
    )
    for (const [name, bytes] of Object.entries(found)) sizes[named(name)] = (sizes[named(name)] ?? 0) + bytes
  }
  return sizes
}

const git = (root, args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim()

const quiet = (folder, program, args) => {
  const ran = spawnSync(program, args, { cwd: folder, encoding: "utf8" })
  if (ran.status !== 0)
    throw new Error(
      `${program} ${args.join(" ")} failed in ${folder}: ${(ran.stderr || ran.stdout).trim().split("\n").slice(-3).join(" ")}`,
    )
}

const baseSizes = (root, home) => {
  const base = git(root, ["merge-base", "origin/main", "HEAD"])
  const folder = path.join(home, ".cache", "airdesign", "bundle-base", path.basename(root))
  if (!fs.existsSync(folder)) quiet(root, "git", ["worktree", "add", "--detach", folder, base])
  else quiet(folder, "git", ["checkout", "--quiet", "--detach", base])
  console.log(`building ${base.slice(0, 10)}, the merge base with origin/main, in ${folder} to name what grew`)
  quiet(folder, "pnpm", ["install", "--frozen-lockfile", "--prefer-offline"])
  quiet(folder, "pnpm", ["build:browser"])
  return { sizes: moduleSizes(path.join(folder, webFolder, "dist")), base: `origin/main's ${base.slice(0, 10)}` }
}

const main = (argv, home = os.homedir()) => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..")
  const fault = buildModeFault(process.env)
  if (fault !== undefined) {
    console.error(fault)
    return 1
  }
  if (argv.includes("--build") || argv.includes("--raise")) quiet(root, "pnpm", ["build:browser"])
  const dist = path.join(root, webFolder, "dist")
  if (!fs.existsSync(path.join(dist, "deck-view.html"))) {
    console.error(`no web build in ${webFolder}/dist: run ${command} --build`)
    return 1
  }
  const gzip = deckViewGzip(dist)
  const chunks = sharedChunkCount(dist)
  if (argv.includes("--raise")) {
    const file = path.join(root, budgetsFile)
    const raised = raisedBudgets({ gzip, chunks })
    fs.writeFileSync(file, raisedSource(fs.readFileSync(file, "utf8"), raised))
    for (const line of raisedLines(raised)) console.log(line)
    return 0
  }
  const behind = spawnSync("git", ["rev-list", "--count", "HEAD..origin/main"], {
    cwd: root,
    encoding: "utf8",
  }).stdout.trim()
  if (Number(behind) > 0)
    console.log(
      `origin/main has ${behind} commits this branch lacks, and CI measures the branch merged into main: rebase onto origin/main to see CI's number`,
    )
  const first = verdictLines({ gzip, chunks })
  if (!first.over) {
    for (const line of first.lines) console.log(line)
    return 0
  }
  let compared
  try {
    compared = baseSizes(root, home)
  } catch (error) {
    console.error(`could not build the merge base to name what grew: ${error.message}`)
  }
  const growth = compared === undefined ? undefined : largestGrowth(moduleSizes(dist), compared.sizes)
  for (const line of verdictLines({ gzip, chunks, growth, base: compared?.base }).lines) console.error(line)
  return 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2))
