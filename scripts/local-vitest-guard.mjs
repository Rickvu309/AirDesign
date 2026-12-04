import path from "node:path"

export const localMaxWorkers = 4
export const localUnitFileLimit = 6
export const allowFullUnitVariable = "AIRDESIGN_ALLOW_FULL_UNIT"

const vitestCliPattern = /^vitest(?:\.[cm]?js)?$/
const subcommands = new Set(["run", "watch", "dev", "related", "list", "bench", "typecheck", "init"])
const allowedSubcommands = new Set(["list", "init", "typecheck"])
const maxWorkerFlags = new Set(["--maxWorkers", "--max-workers"])
const valueFlags = new Set([
  "-r",
  "--root",
  "-c",
  "--config",
  "-p",
  "--project",
  "-t",
  "--testNamePattern",
  "--test-name-pattern",
  "--reporter",
  "--reporters",
  "--outputFile",
  "--output-file",
  "--maxWorkers",
  "--max-workers",
  "--minWorkers",
  "--min-workers",
  "--pool",
  "--environment",
  "--shard",
  "--changed",
  "--timeout",
  "--testTimeout",
  "--hookTimeout",
  "--teardownTimeout",
  "--bail",
  "--retry",
  "--dir",
  "--mode",
  "--configLoader",
  "--exclude",
  "--include",
  "--browser",
  "--api",
  "--uiBase",
])

const onCi = (env) => env.CI === "true" || env.CI === "1"

const allowedBroad = (env) => onCi(env) || env[allowFullUnitVariable] === "1"

export const localVitestMaxWorkers = (env = process.env) => (allowedBroad(env) ? undefined : localMaxWorkers)

const toPosix = (value) => value.split(path.sep).join("/")

const isVitestCli = (argv) => vitestCliPattern.test(path.basename(argv[1] ?? ""))

const parseVitestArgs = (args) => {
  let subcommand
  let requestedWorkers
  const filters = []
  let afterDoubleDash = false
  for (let index = 0; index < args.length; index += 1) {
    const token = args[index]
    if (afterDoubleDash) {
      filters.push(token)
      continue
    }
    if (token === "--") {
      afterDoubleDash = true
      continue
    }
    if (token.startsWith("-")) {
      const equalAt = token.indexOf("=")
      const flag = equalAt === -1 ? token : token.slice(0, equalAt)
      const inlineValue = equalAt === -1 ? undefined : token.slice(equalAt + 1)
      if (maxWorkerFlags.has(flag)) {
        requestedWorkers = inlineValue ?? args[index + 1]
        if (inlineValue === undefined) index += 1
        continue
      }
      if (inlineValue === undefined && valueFlags.has(flag)) index += 1
      continue
    }
    if (subcommand === undefined && filters.length === 0 && subcommands.has(token)) {
      subcommand = token
      continue
    }
    filters.push(token)
  }
  return { subcommand, requestedWorkers, filters }
}

const normalizeFilter = (raw, root, cwd, files) => {
  const stripped = raw.replace(/:\d+(?::\d+)?$/, "")
  if (stripped === "" || stripped === "." || stripped === "./" || stripped === "/") return ""
  if (path.isAbsolute(stripped)) {
    const relative = toPosix(path.relative(root, stripped)).replace(/\/+$/, "")
    return relative === "" ? "" : relative
  }
  if (cwd !== root) {
    const relative = toPosix(path.relative(root, path.resolve(cwd, stripped))).replace(/\/+$/, "")
    if (
      !relative.startsWith("..") &&
      (relative === "" || files.some((file) => file === relative || file.startsWith(`${relative}/`)))
    ) {
      return relative
    }
  }
  return toPosix(stripped)
    .replace(/^(?:\.\/)+/, "")
    .replace(/\/+$/, "")
}

const safeRegex = (pattern) => {
  try {
    return new RegExp(pattern, "i")
  } catch {
    return undefined
  }
}

const matchesFilter = (file, filter, regex) =>
  filter === "" || file.toLowerCase().includes(filter.toLowerCase()) || Boolean(regex?.test(file))

const guidance = `GitHub CI runs the full unit suite on PRs and main. Locally, run specific test files (pnpm exec vitest run <file.test.ts>), pnpm gate, or pnpm land. Set ${allowFullUnitVariable}=1 only for an intentional full local run.`

export const localVitestRefusal = ({ root, files, argv = process.argv, env = process.env, cwd = process.cwd() }) => {
  if (allowedBroad(env) || !isVitestCli(argv)) return undefined
  const { subcommand, requestedWorkers, filters } = parseVitestArgs(argv.slice(2))
  if (subcommand !== undefined && allowedSubcommands.has(subcommand)) return undefined
  if (requestedWorkers !== undefined) {
    const valid = /^[1-9]\d*$/.test(requestedWorkers) && Number(requestedWorkers) <= localMaxWorkers
    if (!valid) {
      return {
        kind: "workers",
        message: `Local Vitest runs allow at most ${String(localMaxWorkers)} workers (--maxWorkers=${requestedWorkers}). ${guidance}`,
      }
    }
  }
  if (filters.length === 0) {
    return {
      kind: "full",
      message: `Local full-suite Vitest runs are disabled on this shared machine. ${guidance}`,
    }
  }
  const normalized = filters.map((filter) => normalizeFilter(filter, root, cwd, files))
  for (const filter of normalized) {
    if (filter === "") {
      return {
        kind: "broad",
        message: `Local Vitest filter matches the whole repo (over the ${String(localUnitFileLimit)}-file local limit). ${guidance}`,
      }
    }
    const folderCount = files.filter((file) => file.startsWith(`${filter}/`)).length
    if (folderCount > 1) {
      return {
        kind: "folder",
        message: `Local Vitest folder run "${filter}" spans ${String(folderCount)} test files. Pass explicit test file paths instead. ${guidance}`,
      }
    }
  }
  const compiled = normalized.map((filter) => ({ filter, regex: safeRegex(filter) }))
  const matched = files.filter((file) => compiled.some(({ filter, regex }) => matchesFilter(file, filter, regex)))
  if (matched.length > localUnitFileLimit) {
    return {
      kind: "broad",
      message: `Local Vitest run matched ${String(matched.length)} test files, over the local limit of ${String(localUnitFileLimit)}. ${guidance}`,
    }
  }
  return undefined
}

export const enforceLocalVitestGuard = (options) => {
  const refusal = localVitestRefusal(options)
  if (refusal === undefined) return
  console.error(refusal.message)
  process.exit(1)
}
