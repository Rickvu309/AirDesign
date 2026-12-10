import { readFileSync } from "node:fs"
import path from "node:path"
import { readersOf } from "./test-reads.mjs"

const scriptTest = /^(?:scripts|tooling\/[^/]+)\/[^/]+\.test\.mjs$/
export const onlyOnCi = /\.ci\.test\.mjs$/
const script = /^(?:scripts|tooling\/[^/]+)\/[^/]+\.mjs$/

export const importersOf = (graph, targets) => {
  const found = new Set(targets)
  for (let grew = true; grew;) {
    grew = false
    for (const [file, imports] of Object.entries(graph)) {
      if (found.has(file) || !imports.some((imported) => found.has(imported))) continue
      found.add(file)
      grew = true
    }
  }
  return [...found].sort()
}

export const scriptFolders = (files) =>
  [...new Set([...files].filter((file) => script.test(file)).map((file) => path.posix.dirname(file)))].sort()

export const importGraph = (repo, files, folder, pattern) => {
  const graph = {}
  for (const file of files) {
    if (path.posix.dirname(file) !== folder || !pattern.test(file)) continue
    const text = readFileSync(path.join(repo, file), "utf8")
    const specifiers = [...text.matchAll(/(?:from|import\()\s*"(\.[^"]+)"/g)].map((match) => match[1])
    graph[file] = specifiers.map((specifier) => {
      const joined = path.posix.join(folder, specifier)
      return path.extname(joined) === "" && files.has(`${joined}.ts`) ? `${joined}.ts` : joined
    })
  }
  return graph
}

export const scriptTestsReached = (changed, scripts, reads) => {
  const touched = changed.filter((file) => script.test(file))
  const imported = importersOf(scripts, touched).filter((file) => file.endsWith(".test.mjs") && file in scripts)
  const readers = (file) => readersOf(reads, file).filter((test) => scriptTest.test(test))
  const read = changed.filter((file) => readers(file).length > 0)
  return {
    files: [...new Set([...imported, ...read.flatMap(readers)])].filter((file) => !onlyOnCi.test(file)).sort(),
    causes: [...new Set([...touched, ...read])],
  }
}
