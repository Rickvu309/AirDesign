import path from "node:path"

export const importingCode = /\.[cm]?[jt]sx?$/

const specifiers =
  /\b(from|import|require|require\.resolve|vi\.(?:mock|doMock|unmock|doUnmock|importActual|importMock))(\s*\(?\s*)(["'])([^"'\n]*)\3/g

const tails = ["", ".ts", ".tsx", ".mts", ".cts", ".d.ts", ".js", ".jsx", ".mjs", ".cjs", ".json"]
const indexes = ["/index.ts", "/index.tsx", "/index.js", "/index.mjs"]

const fileAt = (files, written) => {
  const bare = written.replace(/\.[cm]?jsx?$/, "")
  for (const stem of [written, bare])
    for (const tail of [...tails, ...indexes]) if (files.has(stem + tail)) return stem + tail
  return undefined
}

const nearestConfig = (files, file) => {
  for (let folder = path.posix.dirname(file); ; folder = path.posix.dirname(folder)) {
    const config = folder === "." ? "tsconfig.json" : `${folder}/tsconfig.json`
    if (files.has(config)) return config
    if (folder === ".") return undefined
  }
}

const aliasesIn = (text) => {
  try {
    return Object.entries(JSON.parse(text)?.compilerOptions?.paths ?? {})
  } catch {
    return []
  }
}

export const resolverAt = (files, read) => {
  const aliases = new Map()
  const aliasesOf = (config) => {
    if (!aliases.has(config)) aliases.set(config, config === undefined ? [] : aliasesIn(read(config) ?? ""))
    return aliases.get(config)
  }
  return (file, spec) => {
    if (spec.startsWith("./") || spec.startsWith("../"))
      return fileAt(files, path.posix.join(path.posix.dirname(file), spec))
    const config = nearestConfig(files, file)
    const root = config === undefined ? "." : path.posix.dirname(config)
    const found = aliasesOf(config).flatMap(([pattern, targets]) => {
      const star = pattern.indexOf("*")
      const matches = star < 0 ? spec === pattern : spec.startsWith(pattern.slice(0, star))
      if (!matches || !Array.isArray(targets)) return []
      const rest = star < 0 ? "" : spec.slice(star)
      return targets.flatMap((target) => fileAt(files, path.posix.join(root, target.replace("*", rest))) ?? [])
    })
    return found.length === 1 ? found[0] : undefined
  }
}

const relativePiece = String.raw`"(?:\.\.|\.\.?\/[^"\n]*)"`
const relativeRun = new RegExp(String.raw`${relativePiece}(?:\s*,\s*${relativePiece})*`, "g")

const folderMovedTo = (target, moves) => {
  const inside = moves.filter(([from]) => from.startsWith(`${target}/`))
  const homes = new Set(
    inside.map(([from, to]) =>
      to.endsWith(from.slice(target.length)) ? to.slice(0, -from.slice(target.length).length) : "",
    ),
  )
  return inside.length > 0 && homes.size === 1 && !homes.has("") ? [...homes][0] : undefined
}

const compared = /(?:[!=]==\s*|\b(?:startsWith|endsWith|includes)\(\s*)$/

export const resolvedRelatives = (text, folder, moves = []) => {
  const moved = new Map(moves)
  return text.replace(relativeRun, (run, at) => {
    const pieces = [...run.matchAll(/"([^"]*)"/g)].map((piece) => piece[1])
    if (pieces.length === 1 && compared.test(text.slice(Math.max(0, at - 16), at))) return run
    const target = path.posix.join(folder, ...pieces)
    if (target.startsWith("..")) return run
    return `"<repo>/${moved.get(target) ?? folderMovedTo(target, moves) ?? target}"`
  })
}

export const commitResolver = (git, at) => {
  const resolvers = new Map()
  return (commit) => {
    if (!resolvers.has(commit)) {
      const tracked = new Set(
        git(["ls-tree", "-r", "-z", commit])
          .split("\0")
          .map((row) => row.slice(row.indexOf("\t") + 1)),
      )
      resolvers.set(
        commit,
        resolverAt(tracked, (file) => at(commit, file)),
      )
    }
    return resolvers.get(commit)
  }
}

const readImports = (text, file, resolve, follow) => {
  const imports = []
  const shape = text.replace(specifiers, (_, word, gap, quote, spec) => {
    const target = resolve(file, spec)
    imports.push({ spec, target: target === undefined ? undefined : follow(target) })
    return `${word}${gap}${quote}${quote}`
  })
  return { shape, imports }
}

const nodeLoads = /\.[cm]?js$/
const stem = (file) => path.posix.basename(file).replace(/\..*$/, "")

export const followsMoves = ({ file, was = file, base, head, moves, resolveBase, resolveHead }) => {
  const why = "changes more than imports that follow a moved file"
  if (base === undefined || head === undefined) return `was ${base === undefined ? "added" : "removed"}`
  const moved = new Map(moves)
  const before = readImports(base, was, resolveBase, (target) => moved.get(target) ?? target)
  const after = readImports(head, file, resolveHead, (target) => target)
  if (before.shape !== after.shape || before.imports.length !== after.imports.length) return why
  const followed = before.imports.every(({ spec, target }, at) => {
    const now = after.imports[at]
    if (spec === now.spec && (was === file || now.target === target)) return true
    const reached = resolveBase(was, spec)
    if (target === undefined || now.target !== target || (was === file && !moved.has(reached))) return false
    if (!nodeLoads.test(file)) return true
    return path.posix.basename(now.spec) === path.posix.basename(spec).replace(stem(reached), stem(target))
  })
  return followed ? undefined : why
}
