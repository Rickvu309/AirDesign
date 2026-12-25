import { readFile, readdir } from "node:fs/promises"
import path from "node:path"
import { expect, test } from "./deck-test"

const assets = "apps/web/dist/assets"
const built = /^packages\/[^/]+\/dist\/.*\.js$/

test("web scripts name public source maps whose sources are repo files, packages as TypeScript", async () => {
  const page = await readFile("apps/web/dist/index.html", "utf8")
  const entry = /<script type="module" crossorigin src="\/assets\/([^"]+\.js)"/.exec(page)?.[1]
  expect(entry).toBeDefined()

  const repo = path.resolve()
  const mapped = []
  const faults: string[] = []
  for (const script of (await readdir(assets)).filter((file) => file.endsWith(".js"))) {
    const named = /\/\/# sourceMappingURL=(\S+)\s*$/.exec(await readFile(path.join(assets, script), "utf8"))?.[1]
    if (named === undefined) continue
    expect(named).toBe(`${script}.map`)
    mapped.push(script)
    const map = JSON.parse(await readFile(path.join(assets, named), "utf8")) as {
      sources: string[]
      sourcesContent: (string | null)[]
    }
    for (const [index, source] of map.sources.entries()) {
      const file = path.relative(repo, path.resolve(assets, source))
      const traced = !path.isAbsolute(source) && !file.startsWith("..") && !built.test(file)
      if (!traced || (map.sourcesContent[index] ?? null) === null) faults.push(`${script}: ${source}`)
    }
  }
  expect(faults).toEqual([])
  expect(mapped).toContain(entry)
})
